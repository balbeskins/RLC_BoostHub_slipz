"""Light bots (light.py): the levels, the gate to the bot, reading a message's type from its first bytes, and the
relay at a light level over real sockets. The flatbuffer parts need the rlbot package (the hub's bundled Python)."""

import json
import os
import socket
import sys
import tempfile
import threading
import time
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

try:
    import rlbot.flat as flat
except ImportError:          # not the hub's Python
    flat = None

import light as L  # noqa: E402


class Clock:
    def __init__(self):
        self.t = 100.0

    def __call__(self):
        return self.t


def drain(gate, clock):
    """What the gate lets on right now, without waiting."""
    out = []
    while True:
        item, _ = gate.ready(clock())
        if item is None:
            return out
        out.append((item[0], item[1]))


class Levels(unittest.TestCase):
    def test_off_and_unknown_are_none(self):
        self.assertIsNone(L.level_of({}))
        self.assertIsNone(L.level_of({"perf": {"level": "off"}}))
        self.assertIsNone(L.level_of({"perf": {"level": "turbo"}}))
        self.assertIsNone(L.level_of({"perf": "light"}))
        self.assertEqual(L.level_of({"perf": {"level": "light"}}).name, "light")
        lightest = L.level_of({"perf": {"level": "lightest"}})
        self.assertEqual((lightest.every, lightest.predictions), (2, 30))

    def test_lightest_is_lighter_in_everything(self):
        a, b = L.LEVELS["light"], L.LEVELS["lightest"]
        self.assertGreaterEqual(b.every, a.every)
        self.assertLessEqual(b.predictions, a.predictions)
        self.assertGreaterEqual(b.decide, a.decide)
        self.assertEqual(a.every, 1, "light shows every game state: same strength")

    def test_one_thread_for_the_maths(self):
        env = {"OMP_NUM_THREADS": "8", "PATH": "x"}
        changed = L.cap_threads(env)
        self.assertEqual(env["OMP_NUM_THREADS"], "1")
        self.assertEqual(env["MKL_NUM_THREADS"], "1")
        self.assertEqual(env["KMP_BLOCKTIME"], "0")
        self.assertEqual(env["PATH"], "x")
        self.assertIn("OMP_NUM_THREADS", changed)
        self.assertEqual(L.cap_threads(env), [], "twice changes nothing")

    def test_no_throttle_never_raises(self):
        self.assertIsInstance(L.no_throttle(os.getpid()), bool)
        self.assertFalse(L.no_throttle(0x7FFFFFF0), "no such process")

    def test_the_tree_measures_this_process(self):
        tree = L.Tree(os.getpid())
        if tree.psutil is None:
            self.skipTest("no psutil")
        self.assertIsNone(tree.look(), "the first look has nothing to compare with")
        end = time.perf_counter() + 0.1
        while time.perf_counter() < end:
            pass
        share, mb, n = tree.look()
        self.assertGreater(share, 0.2)
        self.assertGreater(mb, 1)
        self.assertGreaterEqual(n, 1)


class GateTest(unittest.TestCase):
    def gate(self, level="light"):
        clock = Clock()
        return L.Gate(L.LEVELS[level], now=clock), clock

    def test_order_kept_and_a_busy_bot_gets_the_newest_state(self):
        g, c = self.gate()
        g.put("other", b"hello")
        g.put("packet", b"p1")
        g.put("other", b"config")
        g.put("packet", b"p2")
        g.put("packet", b"p3")
        self.assertEqual(drain(g, c), [("other", b"hello"), ("packet", b"p3"), ("other", b"config")])
        self.assertEqual(g.n["replaced"], 2)

    def test_ball_predictions_thinned_newest_kept(self):
        g, c = self.gate("light")     # 60 a second
        sent = []
        for i in range(120):         # one second of them, 120 a second
            g.put("prediction", b"b%d" % i)
            sent += drain(g, c)
            c.t += 1 / 120
        self.assertTrue(55 <= len(sent) <= 61, len(sent))
        g2, c2 = self.gate("light")
        g2.put("prediction", b"old")
        c2.t += 0.001
        g2.put("prediction", b"new")
        self.assertEqual(drain(g2, c2), [("prediction", b"new")], "one waiting: the newer takes its place")

    def test_lightest_shows_every_second_state_and_never_loses_the_last(self):
        g, c = self.gate("lightest")
        got = []
        for i in range(1, 121):
            g.put("packet", b"p%d" % i)
            got += drain(g, c)
            c.t += 1 / 120
        self.assertEqual(len(got), 60)
        self.assertEqual(got[0], ("packet", b"p2"))
        g.put("packet", b"p121")     # an odd one, and then nothing more (a pause, the end)
        self.assertEqual(drain(g, c), [])
        item, wait = g.ready(c())
        self.assertIsNone(item)
        self.assertGreater(wait, 0)
        c.t += L.SPARE_S + 1e-6
        self.assertEqual(drain(g, c), [("packet", b"p121")], "held back, then sent when nothing newer came")

    def test_a_bot_that_answers_every_state_gets_the_next_once_it_answered(self):
        g, c = self.gate()
        for i in range(L.ANSWERS_MIN):            # learn that it answers
            g.put("packet", b"x")
            g.take()
            c.t += 0.001
            g.answered()
            c.t += 1 / 120
        g.put("packet", b"a")
        self.assertEqual(g.take(), ("packet", b"a"))
        c.t += 1 / 120
        g.put("packet", b"b")
        c.t += 1 / 120
        g.put("packet", b"c")
        item, wait = g.ready(c())
        self.assertIsNone(item, "still thinking about a: the next waits")
        self.assertTrue(0 < wait <= L.HOLD_S)
        g.answered()
        self.assertEqual(drain(g, c), [("packet", b"c")], "then the newest")
        # a bot that never answers is never held for long
        c.t += 1
        g.put("packet", b"d")
        g.take()
        g.put("packet", b"e")
        c.t += L.HOLD_S + 1e-6
        self.assertEqual(drain(g, c), [("packet", b"e")])

    def test_a_bot_that_answers_only_some_states_is_never_held(self):
        g, c = self.gate()
        for i in range(200):
            g.put("packet", b"x")
            self.assertIsNotNone(g.ready(c())[0], f"state {i} goes on at once")
            g.sent_at = c()                       # what take() does
            g.sent_n += 1
            if i % 4 == 0:
                g.answered()
            c.t += 1 / 120

    def test_take_blocks_until_closed(self):
        g = L.Gate(L.LEVELS["light"])
        out = []
        t = threading.Thread(target=lambda: out.append(g.take()))
        t.start()
        time.sleep(0.05)
        g.close()
        t.join(2)
        self.assertEqual(out, [None])

    def test_summary_has_a_verdict(self):
        g, c = self.gate()
        self.assertEqual(g.verdict(), "no game played")
        for i in range(100):
            g.put("packet", b"x")
            g.take()
            c.t += 0.002
            g.answered()
            c.t += 1 / 120
        self.assertTrue(g.summary().startswith("kept up"), g.summary())
        g2, c2 = self.gate()
        for i in range(100):
            g2.put("packet", b"x")
            g2.take()
            c2.t += 0.030                         # thinks for 30 ms, longer than a tick
            g2.answered()
        self.assertTrue(g2.summary().startswith("BEHIND"), g2.summary())


def vec(x=0.0, y=0.0, z=0.0):
    return flat.Vector3(x, y, z)


def game_packet(frame, n_cars=2):
    cars = [flat.PlayerInfo(physics=flat.Physics(location=vec(0, 0, 17), rotation=flat.Rotator(0, 0, 0),
                                                 velocity=vec(), angular_velocity=vec()),
                            team=i % 2, is_bot=True, name=f"c{i}", score_info=flat.ScoreInfo(),
                            air_state=flat.AirState.OnGround) for i in range(n_cars)]
    ball = flat.BallInfo(physics=flat.Physics(location=vec(0, 3000, 93), rotation=flat.Rotator(0, 0, 0),
                                              velocity=vec(0, 500, 0), angular_velocity=vec()))
    info = flat.MatchInfo(seconds_elapsed=frame / 120.0, match_phase=flat.MatchPhase.Active, frame_num=frame)
    return flat.GamePacket(players=cars, balls=[ball], match_info=info, teams=[flat.TeamInfo(0, 0), flat.TeamInfo(1, 0)])


def prediction(t0=0.0):
    slices = [flat.PredictionSlice(game_seconds=t0 + i / 120.0, physics=flat.Physics(
        location=vec(0, 0, 93), rotation=flat.Rotator(0, 0, 0), velocity=vec(), angular_velocity=vec()))
        for i in range(720)]
    return flat.BallPrediction(slices=slices)


@unittest.skipIf(flat is None, "needs the rlbot package (run with the hub's bundled Python)")
class Kinds(unittest.TestCase):
    def test_every_kind_read_from_its_first_bytes(self):
        k = L.server_kinds(flat)
        cases = [(game_packet(5), "packet"), (prediction(), "prediction"),
                 (flat.ControllableTeamInfo(team=0, controllables=[flat.ControllableInfo(index=1, identifier=7)]),
                  "setup"), (flat.FieldInfo(boost_pads=[], goals=[]), "setup"), (flat.MatchComm(index=0, team=0,
                  team_only=False, display="hi", content=b""), "other")]
        for _ in range(2):                         # learnt once, then known
            for msg, kind in cases:
                body = flat.CorePacket(msg).pack()
                self.assertEqual(L.union_type(body), L.union_type(body))
                self.assertEqual(k.of(body), kind, msg.__class__.__name__)
        self.assertEqual(len(k.known), 5)
        up = L.bot_kinds(flat)
        inp = flat.InterfacePacket(flat.PlayerInput(player_index=1, controller_state=flat.ControllerState())).pack()
        hello = flat.InterfacePacket(flat.ConnectionSettings(agent_id="x", wants_ball_predictions=True,
                                                             wants_comms=False, close_between_matches=True)).pack()
        self.assertEqual(up.of(inp), "input")
        self.assertEqual(up.of(hello), "other")

    def test_what_cannot_be_read_is_left_to_unpacking(self):
        k = L.server_kinds(flat)
        self.assertIsNone(L.union_type(b"\x01\x02"))
        self.assertIsNone(k.of(b"\x01\x02"))
        self.assertIsNone(k.of(b"\xff" * 16))

    def test_reading_the_type_is_much_cheaper_than_unpacking(self):
        body = flat.CorePacket(prediction()).pack()
        k = L.server_kinds(flat)
        k.of(body)
        t0 = time.perf_counter()
        for _ in range(200):
            k.of(body)
        sniff = time.perf_counter() - t0
        t0 = time.perf_counter()
        for _ in range(200):
            flat.CorePacket.unpack(body)
        unpack = time.perf_counter() - t0
        self.assertLess(sniff * 5, unpack, f"sniff {sniff * 5000:.3f} ms, unpack {unpack * 5000:.3f} ms a message")


@unittest.skipIf(flat is None, "needs the rlbot package (run with the hub's bundled Python)")
class BrainReadsLess(unittest.TestCase):
    def brain(self, level=None):
        import bots_relay as B
        spec = {"rules": {"teamwork": True}, "chat": {"amount": "off"}}
        if level:
            spec["perf"] = {"level": level}
        return B.Brain(spec, flat)

    def count_unpacks(self, brain, frames):
        n = [0]
        real = flat.CorePacket.unpack

        class Counting:
            @staticmethod
            def unpack(body):
                n[0] += 1
                return real(body)

        brain.flat = type("F", (), {k: getattr(flat, k) for k in dir(flat) if not k.startswith("_")})
        brain.flat.CorePacket = Counting
        own = flat.CorePacket(flat.ControllableTeamInfo(team=0, controllables=[flat.ControllableInfo(index=0,
                                                                                                    identifier=1)])).pack()
        brain.server_message(own)
        pred = flat.CorePacket(prediction()).pack()
        for f in range(frames):
            brain.server_message(flat.CorePacket(game_packet(f)).pack())
            brain.server_message(pred)
        return n[0] - 1, brain

    def test_off_reads_every_fourth_state_and_no_prediction(self):
        n, brain = self.count_unpacks(self.brain(), 120)
        self.assertEqual(n, 30, "30 a second, as before; ball predictions are never unpacked")
        self.assertEqual(brain.frame, 119, "the frame moves on between the states we read")

    def test_light_levels_read_less(self):
        self.assertEqual(self.count_unpacks(self.brain("light"), 120)[0], 20)
        self.assertEqual(self.count_unpacks(self.brain("lightest"), 120)[0], 15)


FAKE_BOT = r'''
import json, os, socket, sys
import rlbot.flat as flat
def read(s, n):
    b = bytearray()
    while len(b) < n:
        c = s.recv(n - len(b))
        if not c:
            return None
        b += c
    return bytes(b)
s = socket.create_connection(("127.0.0.1", int(os.environ["RLBOT_SERVER_PORT"])))
def send(msg):
    body = flat.InterfacePacket(msg).pack()
    s.sendall(len(body).to_bytes(2, "big") + body)
send(flat.ConnectionSettings(agent_id=json.dumps({k: os.environ.get(k) for k in ("OMP_NUM_THREADS", "KMP_BLOCKTIME")}),
                             wants_ball_predictions=True, wants_comms=False, close_between_matches=True))
while True:
    head = read(s, 2)
    if head is None:
        break
    body = read(s, int.from_bytes(head, "big"))
    if body is None:
        break
    msg = flat.CorePacket.unpack(body).message
    if isinstance(msg, flat.GamePacket):
        send(flat.PlayerInput(player_index=1, controller_state=flat.ControllerState(
            throttle=1.0, steer=(msg.match_info.frame_num % 100) / 100.0)))
'''


@unittest.skipIf(flat is None, "needs the rlbot package (run with the hub's bundled Python)")
class RelayAtLightest(unittest.TestCase):
    def test_the_bot_gets_every_second_state_one_thread_and_answers(self):
        import bots_relay as B
        tmp = tempfile.mkdtemp(prefix="bots-light-test-")
        script = os.path.join(tmp, "fake_bot.py")
        with open(script, "w", encoding="utf-8") as f:
            f.write(FAKE_BOT)
        server_sock = socket.create_server(("127.0.0.1", 0))
        server_sock.settimeout(20.0)
        server = ("127.0.0.1", server_sock.getsockname()[1])
        spec = {"v": 1, "cmd": f'"{sys.executable}" "{script}"', "cwd": tmp, "hold": 0, "rules": {},
                "chat": {"amount": "off"}, "perf": {"level": "lightest", "label": "Test (t1s0)"}}
        listener = socket.create_server(("127.0.0.1", 0))
        listener.settimeout(0.5)
        env = dict(os.environ)
        L.cap_threads(env)                         # what boot() does to its own environment
        brain = B.Brain(spec, flat)
        threading.Thread(target=lambda: B.serve(spec, flat, listener, server, brain, child_env=env),
                         daemon=True).start()

        conn, _ = server_sock.accept()
        conn.settimeout(20.0)
        hello = flat.InterfacePacket.unpack(B.read_message(conn)).message
        self.assertEqual(json.loads(hello.agent_id), {"OMP_NUM_THREADS": "1", "KMP_BLOCKTIME": "0"},
                         "the bot starts with one thread for its maths")
        B_send = lambda m: conn.sendall(B.framed(flat.CorePacket(m).pack()))  # noqa: E731
        B_send(flat.ControllableTeamInfo(team=1, controllables=[flat.ControllableInfo(index=1, identifier=7)]))
        answers = []
        for f in range(1, 41):
            B_send(game_packet(f))
            B_send(prediction(f / 120.0))
            if f % 2 == 0:
                msg = flat.InterfacePacket.unpack(B.read_message(conn)).message
                self.assertIsInstance(msg, flat.PlayerInput)
                answers.append(round(msg.controller_state.steer * 100))
            time.sleep(1 / 120)
        self.assertEqual(answers, list(range(2, 41, 2)), "every second state, in order, each answered")
        conn.close()
        server_sock.close()


if __name__ == "__main__":
    unittest.main()
