"""Light bots (BoostHub): what our relay does so the bots keep up on a slow PC.

Every bot is its own process, and in front of it run one or two relays (ours, and for the botpack bots the hub's), all
on the hub's Python. RLBotServer sends each of them the whole game 120 times a second, and a ball prediction of about
120 KB as often to every bot that asks. On a PC that can't keep up, RLBot's queue to a bot fills, the bot plays on an
old picture of the game, and it looks like it stands still, drives in circles or ignores the ball. Rocket League itself
then gets less of the CPU too.

The levels (the plugin's "Light bots" setting, main.js works out "auto"):

  light     - every bot process and its helpers run one thread for the maths (torch, OpenMP, MKL, OpenBLAS; a pack bot
              otherwise starts as many as the PC has cores, each, and lets them spin), and Windows may not slow them
              down as background processes (power throttling, efficiency cores);
            - a bot still thinking about an older game state gets the newest one next, never the backlog, and a bot
              that answers every state gets the next once it has answered (at most 50 ms later), so states can't pile
              up in the network buffer between us and it;
            - ball predictions go on 60 times a second, the newest each time (bots look the ball up by game time);
            - our rules decide 20 times a second instead of 30.
            The bots, their strength and what they send are not changed.
  lightest  - as light, and the bots see the game 60 times a second instead of 120 (they still act on every state
              they see; Nexto and Ripple decide every 4 to 14 ticks anyway), ball predictions 30 times a second, our
              rules 15 times a second. Halves what every bot and the hub's relay in front of it read and think.

Nothing here is ever in the way: any message we can't classify goes on whole and in order, as if we were not there.

Adapted with thanks from Light Bots by r1nnit (MIT, https://github.com/r1nnit/Light-Bots-Standalone-RLCH): reading a
message's type from its first bytes (union_type, Kinds), passing a bot that is still busy only the newest game state,
holding the next one until a bot that answers every state has answered, thinning ball predictions, and the per-bot
reply times in the log. See THIRD_PARTY_NOTICES.md.
"""

import os
import threading
import time

clock = time.perf_counter  # time.monotonic() only moves every 15.6 ms on Windows, longer than a tick

TICK_S = 1.0 / 120
HOLD_S = 0.050            # longest the next game state waits for a bot still thinking about the last one
SPARE_S = 0.020           # a game state held back by "every" goes on after this if no newer one comes
ANSWERS_MIN = 60          # game states sent before we judge whether a bot answers every one
ANSWER_SHARE = 0.9        # the share of them it must answer for the hold to apply
WINDOW = 480              # the answer count halves every so many states, so it follows the bot as it is now


class Level:
    __slots__ = ("name", "predictions", "every", "decide")

    def __init__(self, name, predictions, every, decide):
        self.name = name
        self.predictions = predictions    # ball predictions a second to the bot (0: all)
        self.every = every                # 1: every game state; 2: every second one
        self.decide = decide              # ticks between our rules' decisions

    def __repr__(self):
        return f"Level({self.name})"


LEVELS = {
    "light": Level("light", predictions=60, every=1, decide=6),
    "lightest": Level("lightest", predictions=30, every=2, decide=8),
}

# One thread for the maths in every process under us. torch reads OMP_NUM_THREADS when it starts; the pack bots load
# torch_cpu with Intel's OpenMP, which otherwise starts one thread per core in every car and keeps them spinning
# (KMP_BLOCKTIME) after each step. OPENBLAS is what the hub already sets for Nexto and Ripple.
THREAD_ENV = {
    "OMP_NUM_THREADS": "1",
    "MKL_NUM_THREADS": "1",
    "OPENBLAS_NUM_THREADS": "1",
    "NUMEXPR_NUM_THREADS": "1",
    "KMP_BLOCKTIME": "0",
    "OMP_WAIT_POLICY": "PASSIVE",
}


def level_of(spec):
    """The spec's level, or None for off (also for anything unknown)."""
    perf = spec.get("perf") if isinstance(spec, dict) else None
    name = perf.get("level") if isinstance(perf, dict) else None
    return LEVELS.get(name) if isinstance(name, str) else None


def cap_threads(env):
    """`env` (a dict, e.g. os.environ) with one thread for the maths; returns the keys changed."""
    changed = []
    for k, v in THREAD_ENV.items():
        if env.get(k) != v:
            env[k] = v
            changed.append(k)
    return changed


# ---------------------------------------------------------------- Windows: no power throttling

def no_throttle(pid):
    """Asks Windows not to slow process `pid` down as a background process (EcoQoS: lower clocks, efficiency cores).
    Its priority stays normal: a bot starved of the CPU is exactly what stands still. True when it was set."""
    if os.name != "nt":
        return False
    try:
        import ctypes
        from ctypes import wintypes

        class State(ctypes.Structure):
            _fields_ = [("Version", wintypes.ULONG), ("ControlMask", wintypes.ULONG), ("StateMask", wintypes.ULONG)]

        k32 = ctypes.WinDLL("kernel32", use_last_error=True)
        k32.OpenProcess.restype = wintypes.HANDLE
        k32.OpenProcess.argtypes = (wintypes.DWORD, wintypes.BOOL, wintypes.DWORD)
        k32.SetProcessInformation.restype = wintypes.BOOL
        k32.SetProcessInformation.argtypes = (wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD)
        k32.CloseHandle.argtypes = (wintypes.HANDLE,)
        PROCESS_SET_INFORMATION = 0x0200
        ProcessPowerThrottling = 4
        EXECUTION_SPEED = 0x1
        handle = k32.OpenProcess(PROCESS_SET_INFORMATION, False, int(pid))
        if not handle:
            return False
        try:
            state = State(1, EXECUTION_SPEED, 0)    # we control execution speed, and it is off
            return bool(k32.SetProcessInformation(handle, ProcessPowerThrottling, ctypes.byref(state),
                                                  ctypes.sizeof(state)))
        finally:
            k32.CloseHandle(handle)
    except Exception:
        return False


class Tree:
    """The bot's processes under this relay: power throttling off for each as it appears, and what they use (CPU
    share of one core, memory) for the log. Needs psutil (the hub's Python has it); without it, nothing."""

    def __init__(self, pid):
        self.pid = pid
        self.seen = set()
        self.cpu = {}             # pid -> cpu seconds at the last look
        self.at = None
        try:
            import psutil
            self.psutil = psutil
        except Exception:
            self.psutil = None

    def processes(self):
        ps = self.psutil
        if ps is None:
            return []
        try:
            root = ps.Process(self.pid)
            return [root] + root.children(recursive=True)
        except ps.Error:
            return []

    def look(self):
        """Throttling off for new processes; returns (share of one core since the last look, MB in use, processes)
        or None the first time."""
        now = clock()
        procs = self.processes()
        cpu, mem = {}, 0
        for p in procs:
            if p.pid not in self.seen:
                self.seen.add(p.pid)
                no_throttle(p.pid)
            try:
                t = p.cpu_times()
                cpu[p.pid] = t.user + t.system
                mem += p.memory_info().rss
            except Exception:
                continue
        out = None
        if self.at is not None and now > self.at:
            used = sum(max(0.0, v - self.cpu.get(pid, 0.0)) for pid, v in cpu.items())
            out = (used / (now - self.at), mem / (1024 * 1024), len(cpu))
        self.cpu, self.at = cpu, now
        return out


def watch(tree, log, label, stop, looks=(2.0, 8.0, 30.0, 120.0), every=60.0):
    """In a thread: the tree's throttling off as its processes start (a pack bot unpacks itself first, up to two
    minutes), then a line a minute with what the bot uses."""
    started = clock()
    marks = list(looks)
    last_line = started
    tree.look()
    while not stop.wait(1.0):
        now = clock()
        if marks and now - started >= marks[0]:
            marks.pop(0)
            tree.look()
            last_line = now
            continue
        if now - last_line >= every:
            last_line = now
            got = tree.look()
            if got:
                log(f"{label}: {got[0] * 100:.0f}% of one core, {got[1]:.0f} MB in {got[2]} processes")


# ---------------------------------------------------------------- loading while a match runs (co-op)

SOFT_LOAD_S = 25.0            # a bot that never says it has loaded gets its normal priority back after this
BELOW_NORMAL = 0x4000         # BELOW_NORMAL_PRIORITY_CLASS: Windows hands it on to everything the bot starts


def soft_flags(spec):
    """How the bot's process starts: behind the game while it loads, when the hub asks for it (spec "softLoad"). In a
    lobby with friends everybody already drives while the bots load their brains (alone, the kickoff waits for them),
    and that load took the CPU from the game that is the server of the match. 0: as always."""
    if os.name != "nt" or not isinstance(spec, dict) or spec.get("softLoad") is not True:
        return 0
    try:
        import psutil  # noqa: F401  (without it nobody could give the priority back)
    except Exception:
        return 0
    return BELOW_NORMAL


def soft_end(tree, load, stop, limit=SOFT_LOAD_S, step=0.2):
    """In a thread: the normal priority back for all of the bot's processes once it has loaded (or after `limit`). A
    bot that plays must never wait for the CPU. Returns how many processes got it."""
    end = clock() + limit
    while not load.ready and clock() < end and not stop.wait(step):
        pass
    done = 0
    for _ in range(2):        # twice: a process started in between still inherited the low one
        for p in tree.processes():
            try:
                if p.nice() == BELOW_NORMAL:
                    p.nice(0x20)  # NORMAL_PRIORITY_CLASS
                    done += 1
            except Exception:
                continue
        if stop.wait(step):
            break
    return done


# ---------------------------------------------------------------- what a message is, from its first bytes

def union_type(body):
    """The type byte of a CorePacket's / InterfacePacket's message, read from the flatbuffer itself without
    unpacking it: the root table, its vtable, the first field (the union's type). None if it can't be read."""
    try:
        if len(body) < 8:
            return None
        table = int.from_bytes(body[0:4], "little")
        vtable = table - int.from_bytes(body[table:table + 4], "little", signed=True)
        vt_size = int.from_bytes(body[vtable:vtable + 2], "little")
        if vt_size < 6:
            return 0
        off = int.from_bytes(body[vtable + 4:vtable + 6], "little")
        return body[table + off] if off else 0
    except (IndexError, ValueError):
        return None


class Kinds:
    """Which type byte is which kind of message, learnt from the first message of each type (unpacked once with the
    rlbot library). of() gives the kind, or None when it can't tell: then the caller unpacks it as before."""

    def __init__(self, unpack, table):
        self.unpack = unpack        # body -> the message (e.g. lambda b: flat.CorePacket.unpack(b).message)
        self.table = table          # [(class, kind)], anything else is "other"
        self.known = {}

    def of(self, body):
        t = union_type(body)
        if t is None:
            return None
        k = self.known.get(t)
        if k is None:
            try:
                msg = self.unpack(body)
            except Exception:
                return None
            k = next((kind for cls, kind in self.table if isinstance(msg, cls)), "other")
            self.known[t] = k
        return k


def server_kinds(flat):
    return Kinds(lambda b: flat.CorePacket.unpack(b).message,
                 [(flat.GamePacket, "packet"), (flat.BallPrediction, "prediction"),
                  (flat.ControllableTeamInfo, "setup"), (flat.FieldInfo, "setup")])


def bot_kinds(flat):
    table = [(flat.PlayerInput, "input")]
    if hasattr(flat, "InitComplete"):
        table.append((flat.InitComplete, "init"))  # the bot has loaded (the kickoff waits for it)
    return Kinds(lambda b: flat.InterfacePacket.unpack(b).message, table)


# ---------------------------------------------------------------- the way to the bot

def pct(values, p):
    if not values:
        return 0.0
    v = sorted(values)
    return v[min(len(v) - 1, int(len(v) * p))]


class Gate:
    """What goes on to one bot connection, and when. put() from the thread reading the server, take() from the one
    writing to the bot, answered() from the one reading the bot. Order is kept; only game states and ball predictions
    are ever left out, and only for a newer one."""

    def __init__(self, level, now=clock):
        self.level = level
        self.now = now
        self.pred_gap = 1.0 / level.predictions if level.predictions else 0.0
        self.cv = threading.Condition()
        self.queue = []              # [kind, data, arrived]; at most one unsent game state and one prediction
        self.spare = None            # [data, arrived]: a game state "every" held back
        self.seq = 0
        self.closed = False
        self.last_pred = None
        self.sent_at = None          # when the last game state went to the bot, until it answers
        self.sent_n = 0              # game states sent ...
        self.answered_n = 0          # ... and answered, both halved every WINDOW
        self.n = {"packets": 0, "replaced": 0, "thinned": 0, "sent": 0, "predictions": 0, "predictions sent": 0,
                  "inputs": 0}
        self.replies = []            # ms from a game state reaching the bot to its answer (sampled)
        self.max_wait = 0.0
        self.first_at = self.last_at = None

    # ---- the server's side
    def put(self, kind, data):
        with self.cv:
            try:
                self._put(kind, data)
            except Exception:            # never lose a message over us: it goes on as it came
                self.queue.append(["other", data, self.now()])
            self.cv.notify_all()

    def _put(self, kind, data):
        now = self.now()
        if kind == "packet":
            self.n["packets"] += 1
            self.first_at = self.first_at if self.first_at is not None else now
            self.last_at = now
            self.seq += 1
            if self.level.every > 1 and self.seq % self.level.every:
                self.spare = [data, now]
                self.n["thinned"] += 1
                return
            self.spare = None
            self._packet(data, now)
        elif kind == "prediction":
            self.n["predictions"] += 1
            waiting = next((e for e in self.queue if e[0] == "prediction"), None)
            if waiting is not None:
                waiting[1], waiting[2] = data, now
            elif self.last_pred is None or now - self.last_pred >= self.pred_gap:
                self.last_pred = now
                self.queue.append(["prediction", data, now])
            else:
                return
        else:
            self.queue.append([kind, data, now])

    def _packet(self, data, now):
        for e in self.queue:
            if e[0] == "packet":         # the bot hasn't had the last one yet: this one takes its place
                e[1], e[2] = data, now
                self.n["replaced"] += 1
                return
        self.queue.append(["packet", data, now])

    # ---- the bot's side
    def holding(self):
        """Whether a bot that answers every game state has one it hasn't answered yet."""
        return (self.sent_at is not None and self.sent_n >= ANSWERS_MIN
                and self.answered_n >= ANSWER_SHARE * self.sent_n)

    def ready(self, now):
        """(the next [kind, data, arrived] to send, None) or (None, seconds to wait at most; None: until told)."""
        if not self.queue:
            if self.spare is not None:
                left = SPARE_S - (now - self.spare[1])
                if left > 0:
                    return None, left
                data, at = self.spare
                self.spare = None
                self.queue.append(["packet", data, at])
            else:
                return None, None
        if self.queue[0][0] == "packet" and self.holding():
            left = HOLD_S - (now - self.sent_at)
            if left > 0:
                return None, left
        return self.queue.pop(0), None

    def take(self):
        """Blocks until something may go to the bot: (kind, data), or None once closed."""
        with self.cv:
            while not self.closed:
                item, wait = self.ready(self.now())
                if item is not None:
                    kind, data, arrived = item
                    now = self.now()
                    if kind == "packet":
                        self.n["sent"] += 1
                        self.max_wait = max(self.max_wait, now - arrived)
                        self.sent_at = now
                        self.sent_n += 1
                        if self.sent_n >= WINDOW:
                            self.sent_n //= 2
                            self.answered_n //= 2
                    elif kind == "prediction":
                        self.n["predictions sent"] += 1
                    return kind, data
                self.cv.wait(wait)
            return None

    def answered(self):
        """The bot sent an input: the first after a game state is its answer to it."""
        with self.cv:
            self.n["inputs"] += 1
            if self.sent_at is None:
                return
            ms = (self.now() - self.sent_at) * 1000.0
            self.sent_at = None
            self.answered_n += 1
            if len(self.replies) < 20000 or self.n["inputs"] % 4 == 0:
                self.replies.append(ms)
            self.cv.notify_all()

    def close(self):
        with self.cv:
            self.closed = True
            self.cv.notify_all()

    # ---- for the log
    def verdict(self):
        n = self.n
        if not n["packets"]:
            return "no game played"
        left_out = 100.0 * n["replaced"] / max(1, n["packets"] - n["thinned"])
        if len(self.replies) >= ANSWERS_MIN:
            p95 = pct(self.replies, 0.95)
            budget = TICK_S * self.level.every * 1000.0
            if p95 > budget:
                return (f"BEHIND: the bot needs longer than a game state lasts to think (95% within {p95:.0f} ms, "
                        f"a state lasts {budget:.1f} ms): this bot is heavy for this PC")
            if left_out >= 5:
                return f"kept up, but {left_out:.0f}% of game states came together (the PC was busy, not the bot)"
            return "kept up"
        return "kept up" if left_out < 5 else f"BEHIND: {left_out:.0f}% of game states skipped"

    def summary(self):
        n = self.n
        out = f"{self.verdict()} - {n['sent']} of {n['packets']} game states sent ({n['replaced']} replaced by a newer one)"
        if self.first_at is not None and n["inputs"] and self.last_at > self.first_at:
            out += f", {n['inputs'] / (self.last_at - self.first_at):.0f} inputs a second"
        if self.replies:
            r = self.replies
            out += f", replies {sum(r) / len(r):.1f} ms average, 95% within {pct(r, 0.95):.1f} ms, slowest {max(r):.0f} ms"
        if self.max_wait:
            out += f", longest wait to reach the bot {self.max_wait * 1000:.0f} ms"
        if n["predictions"]:
            out += f", {n['predictions sent']} of {n['predictions']} ball predictions sent"
        return out
