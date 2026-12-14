"""Tests of the lines into Rocket League's own chat (ingame.py): files only, no game needed."""

import json
import os
import shutil
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import ingame as G  # noqa: E402


class Clock:
    def __init__(self, t=1_800_000_000.0):
        self.t = t

    def __call__(self):
        return self.t


def write_status(box, at_ms, bot_chat=True, loaded=True):
    st = {"v": 1, "kind": "rlcareercore-status", "at": at_ms, "loaded": loaded}
    if bot_chat:
        st["botChat"] = True
    with open(os.path.join(box, "status.json"), "w", encoding="utf-8") as f:
        json.dump(st, f)


class InGame(unittest.TestCase):
    def setUp(self):
        self.box = tempfile.mkdtemp(prefix="rlcc-botchat-")

    def tearDown(self):
        shutil.rmtree(self.box, ignore_errors=True)

    def test_ready_only_with_a_fresh_status_that_takes_bot_chat(self):
        clock = Clock()
        now = clock.t * 1000.0
        self.assertFalse(G.plugin_ready(os.path.join(self.box, "status.json"), now), "no status: not ready")
        write_status(self.box, now - 1000)
        self.assertTrue(G.plugin_ready(os.path.join(self.box, "status.json"), now))
        write_status(self.box, now - 9000)
        self.assertFalse(G.plugin_ready(os.path.join(self.box, "status.json"), now), "an old status: not running")
        write_status(self.box, now - 1000, bot_chat=False)
        self.assertFalse(G.plugin_ready(os.path.join(self.box, "status.json"), now), "an older plugin build")
        write_status(self.box, now - 1000, loaded=False)
        self.assertFalse(G.plugin_ready(os.path.join(self.box, "status.json"), now), "unloaded")

    def test_send_writes_a_command_the_plugin_reads(self):
        clock = Clock()
        write_status(self.box, clock.t * 1000.0)
        chat = G.GameChat(self.box, clock)
        self.assertTrue(chat.ready())
        self.assertTrue(chat.send("Nexto", 0, "Schöner Schuss!", False))
        self.assertTrue(chat.send("Nexto", 0, "Hab ihn!", True))
        files = sorted(os.listdir(os.path.join(self.box, "to-game")))
        self.assertEqual(len(files), 2)
        self.assertTrue(all(f.endswith(".json") for f in files), "no .tmp left behind")
        with open(os.path.join(self.box, "to-game", files[0]), encoding="utf-8") as f:
            cmd = json.load(f)
        self.assertEqual(cmd["kind"], "rlcareercore-command")
        self.assertEqual(cmd["cmd"], "bot-chat")
        self.assertEqual(cmd["v"], 1)
        self.assertEqual(cmd["name"], "Nexto")
        self.assertEqual(cmd["text"], "Schöner Schuss!")
        self.assertFalse(cmd["teamOnly"])
        self.assertEqual(cmd["at"], int(clock.t * 1000))

    def test_status_looked_at_only_now_and_then(self):
        clock = Clock()
        chat = G.GameChat(self.box, clock)
        self.assertFalse(chat.ready())
        write_status(self.box, clock.t * 1000.0)
        clock.t += 1.0
        self.assertFalse(chat.ready(), "not looked at again yet")
        clock.t += G.LOOK_EVERY
        write_status(self.box, clock.t * 1000.0)
        self.assertTrue(chat.ready())

    def test_team_only_for_a_team_mates_calls(self):
        self.assertTrue(G.team_only("got_it", True))
        self.assertTrue(G.team_only("defending", True))
        self.assertFalse(G.team_only("nice_shot", True), "praise goes to everyone")
        self.assertFalse(G.team_only("what_save", False))
        self.assertFalse(G.team_only("got_it", False), "an opponent never writes to the user's team")


if __name__ == "__main__":
    unittest.main()
