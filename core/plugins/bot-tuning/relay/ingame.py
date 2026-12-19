"""Bots (BoostHub): quick chat lines into Rocket League's own chat, through our BakkesMod plugin.

The plugin (bakkesmod/src/botchat_game.cpp) reads commands from its inbox, data\\rlcareercore\\to-game\\, about
five times a second. A "bot-chat" command there becomes a real chat message of that bot in the game's chat feed,
under its name (team-mates' lines with [TEAM]). The relay writes the files itself: a line is short-lived and
comes many times a match, so it does not go through the core.

Written only while the plugin says it can (status.json fresh, with "botChat"); otherwise the relay shows the
line as RLBot's text, as before. Pure files: no game, no rlbot package, tested on its own (test_ingame.py).
"""

import json
import os
import time

PROTOCOL = 1
ALIVE_MS = 5000            # status.json older than this: the plugin (or Rocket League) is not running
LOOK_EVERY = 3.0           # seconds between two looks at status.json
TEAM_KINDS = {"got_it", "yours", "take_shot", "defending", "centering", "sorry", "thanks"}


def plugin_ready(status_file, now_ms):
    """Does the plugin run now and take "bot-chat"?"""
    try:
        with open(status_file, "r", encoding="utf-8-sig") as f:
            st = json.load(f)
    except (OSError, ValueError):
        return False
    if not isinstance(st, dict) or st.get("kind") != "rlcareercore-status" or st.get("loaded") is False:
        return False
    at = st.get("at")
    return bool(st.get("botChat")) and isinstance(at, (int, float)) and 0 <= now_ms - at < ALIVE_MS


def team_only(kind, same_team):
    """A team-mate's call goes to the team; praise (and anything from an opponent) to the whole match."""
    return bool(same_team) and kind in TEAM_KINDS


def command(name, team, text, only_team, at_ms, extra=None):
    out = {"v": PROTOCOL, "kind": "rlcareercore-command", "cmd": "bot-chat", "at": at_ms,
           "name": str(name), "team": int(team), "text": str(text), "teamOnly": bool(only_team)}
    if isinstance(extra, dict):
        for k, v in extra.items():
            if k not in out and v is not None:
                out[k] = v
    return out


def write_command(box, cmd, fields, clock=time.time):
    """One command file into the plugin's inbox (box/to-game); False when the folder is not there or it failed."""
    if not isinstance(box, str) or not box or not os.path.isdir(box):
        return False
    inbox = os.path.join(box, "to-game")
    ms = int(clock() * 1000)
    write_command.count = getattr(write_command, "count", 0) + 1
    file = os.path.join(inbox, f"{ms:013d}-{os.getpid()}-l{write_command.count}.json")
    tmp = file + ".tmp"
    # "relay": this relay's process. Not "pid": in the plugin's inbox "pid" names the game a command is for (two games
    # on one PC), so the plugin skipped every "bot-start" / "bot-ready" as another game's: the kickoff never knew its
    # bots had loaded, and a co-op start waited a full minute, then reset the match everyone was already playing
    body = {"v": PROTOCOL, "kind": "rlcareercore-command", "cmd": str(cmd), "at": ms, "relay": os.getpid()}
    body.update(fields or {})
    try:
        os.makedirs(inbox, exist_ok=True)
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(body, f, ensure_ascii=False)
        os.replace(tmp, file)
        return True
    except OSError:
        try:
            os.remove(tmp)
        except OSError:
            pass
        return False


class BotLoad:
    """Tells the plugin this relay's bot started ("bot-start") and when it has loaded ("bot-ready"): the plugin
    holds the first kickoff until every bot is ready, so no car stands still at the start (kickoff_game.cpp)."""

    def __init__(self, box, name, clock=time.time):
        self.box = box if isinstance(box, str) and box else None
        self.name = str(name or "bot")
        self.clock = clock
        self.started = False
        self.ready = False

    def start(self):
        if self.box and not self.started:
            self.started = write_command(self.box, "bot-start", {"name": self.name}, self.clock)
        return self.started

    def loaded(self):
        """Once: the bot said it has loaded (RLBot's InitComplete)."""
        if self.ready:
            return False
        self.ready = True
        return bool(self.box) and write_command(self.box, "bot-ready", {"name": self.name}, self.clock)


class GameChat:
    """One relay's way into the plugin's inbox."""

    def __init__(self, box, clock=time.time):
        self.inbox = os.path.join(box, "to-game")
        self.status = os.path.join(box, "status.json")
        self.clock = clock
        self.looked = -1e9
        self.ok = False
        self.count = 0

    def ready(self):
        now = self.clock()
        if now - self.looked >= LOOK_EVERY:
            self.looked = now
            self.ok = plugin_ready(self.status, now * 1000.0)
        return self.ok

    def send(self, name, team, text, only_team, extra=None):
        """Writes the line for the plugin; False when that failed (then it is not tried again until the next look)."""
        ms = int(self.clock() * 1000)
        self.count += 1
        # names sort by time, as the plugin reads them; pid and count keep two relays' files apart
        file = os.path.join(self.inbox, f"{ms:013d}-{os.getpid()}-{self.count}.json")
        tmp = file + ".tmp"       # not ".json": the plugin leaves it until it is renamed
        try:
            os.makedirs(self.inbox, exist_ok=True)
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(command(name, team, text, only_team, ms, extra), f, ensure_ascii=False)
            os.replace(tmp, file)
            return True
        except OSError:
            try:
                os.remove(tmp)
            except OSError:
                pass
            self.ok = False
            return False
