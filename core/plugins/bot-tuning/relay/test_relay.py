"""The relay over real sockets: a fake RLBotServer, the relay, and a fake bot started as a command the way
the hub's command is started. Needs the rlbot package (the hub's bundled Python); skipped without it."""

import json
import math
import os
import socket
import subprocess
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

import bots_relay as B  # noqa: E402

FAKE_BOT = r'''
import os, socket, sys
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
send(flat.ConnectionSettings(agent_id=os.environ.get("RLBOT_AGENT_ID", "fake"), wants_ball_predictions=False,
                             wants_comms=False, close_between_matches=True))
while True:
    head = read(s, 2)
    if head is None:
        break
    body = read(s, int.from_bytes(head, "big"))
    if body is None:
        break
    msg = flat.CorePacket.unpack(body).message
    if isinstance(msg, flat.GamePacket):
        send(flat.PlayerInput(player_index=1, controller_state=flat.ControllerState(throttle=1.0, steer=0.25, boost=True)))
'''


def vec(x=0.0, y=0.0, z=0.0):
    return flat.Vector3(x, y, z)


def player(team, human, x, y, yaw, speed, goals=0, name="p", saves=0, assists=0):
    phys = flat.Physics(location=vec(x, y, 17.0), rotation=flat.Rotator(0.0, yaw, 0.0),
                        velocity=vec(math.cos(yaw) * speed, math.sin(yaw) * speed, 0.0), angular_velocity=vec())
    return flat.PlayerInfo(physics=phys, team=team, is_bot=not human, boost=50.0, name=name,
                           score_info=flat.ScoreInfo(goals=goals, saves=saves, assists=assists), air_state=flat.AirState.OnGround)


def packet(frame, cars, ball=(0.0, 3000.0, 93.0, 0.0, 500.0, 0.0), remaining=300, overtime=False):
    b = flat.BallInfo(physics=flat.Physics(location=vec(*ball[:3]), rotation=flat.Rotator(0.0, 0.0, 0.0),
                                           velocity=vec(*ball[3:]), angular_velocity=vec()))
    info = flat.MatchInfo(seconds_elapsed=frame / 120.0, match_phase=flat.MatchPhase.Active, frame_num=frame,
                          game_time_remaining=remaining, is_overtime=overtime)
    return flat.GamePacket(players=cars, balls=[b], match_info=info, teams=[flat.TeamInfo(0, 0), flat.TeamInfo(1, 0)])


def send(sock, msg):
    sock.sendall(B.framed(flat.CorePacket(msg).pack()))


@unittest.skipIf(flat is None, "needs the rlbot package (run with the hub's bundled Python)")
class Relay(unittest.TestCase):
    def test_ranked_timeline(self):
        with tempfile.TemporaryDirectory() as folder:
            filename = os.path.join(folder, "events.json")
            brain = B.Brain({"timeline": filename}, flat)
            brain.own = {2}
            cars = [player(0, True, 0, 0, 0, 0), player(0, False, 0, 0, 0, 0, name="Mate"),
                    player(1, False, 0, 0, 0, 0, name="Keeper")]

            def tick(seconds, remaining, overtime=False):
                msg = packet(seconds * 120, cars, remaining=remaining, overtime=overtime)
                brain.observe(flat.CorePacket.unpack(flat.CorePacket(msg).pack()).message)

            tick(1, 300)
            cars[2] = player(1, False, 0, 0, 0, 0, name="Keeper", saves=1)
            tick(21, 280)
            tick(301, 0, True)
            cars[0] = player(0, True, 0, 0, 0, 0, goals=1)
            tick(312, 11, True)
            cars[1] = player(0, False, 0, 0, 0, 0, name="Mate", assists=1)
            tick(313, 11, True)
            tick(314, 11, True)
            with open(filename, encoding="utf8") as report:
                events = json.load(report)
            self.assertEqual([(e["kind"], e["at"]) for e in events], [("Save", 20), ("OT", 300), ("Goal", 311)])
            self.assertEqual(events[0]["team"], 1)
            self.assertTrue(events[-1]["me"])
            self.assertEqual(events[-1]["assist"]["name"], "Mate")
            self.assertEqual(events[-1]["speed"], 18)

    def test_passes_through_steers_clear_and_talks(self):
        tmp = tempfile.mkdtemp(prefix="bots-relay-test-")
        script = os.path.join(tmp, "fake_bot.py")
        with open(script, "w", encoding="utf-8") as f:
            f.write(FAKE_BOT)
        server_sock = socket.create_server(("127.0.0.1", 0))
        server_sock.settimeout(20.0)
        server = ("127.0.0.1", server_sock.getsockname()[1])
        spec = {"v": 1, "cmd": f'"{sys.executable}" "{script}"', "cwd": tmp, "hold": 0,
                "rules": {"noBump": True, "yieldBall": True, "yieldWhen": "normal", "boostDiscipline": True,
                          "passHelp": True, "teamwork": True},
                "chat": {"amount": "many", "lang": "en", "opponents": False}}
        listener = socket.create_server(("127.0.0.1", 0))
        listener.settimeout(0.5)
        brain = B.Brain(spec, flat)
        result = {}
        relay = threading.Thread(target=lambda: result.setdefault(
            "code", B.serve(spec, flat, listener, server, brain, child_env=dict(os.environ))), daemon=True)
        relay.start()

        conn, _ = server_sock.accept()
        conn.settimeout(20.0)
        hello = flat.InterfacePacket.unpack(B.read_message(conn)).message
        self.assertIsInstance(hello, flat.ConnectionSettings, "the bot's hello passes through")
        send(conn, flat.ControllableTeamInfo(team=0, controllables=[flat.ControllableInfo(index=1, identifier=7)]))
        send(conn, flat.FieldInfo(boost_pads=[], goals=[]))

        def step(frame, cars, ball=(0.0, 3000.0, 93.0, 0.0, 500.0, 0.0)):
            """One packet; returns the bot's input for it and any quick chat that came with it."""
            send(conn, packet(frame, cars, ball))
            comms = []
            while True:
                msg = flat.InterfacePacket.unpack(B.read_message(conn)).message
                if isinstance(msg, flat.PlayerInput):
                    return msg.controller_state, comms
                if isinstance(msg, flat.MatchComm):
                    comms.append(msg)

        # nothing to do: the bot's controls go through as they came
        calm = lambda goals=0: [player(0, True, -3000.0, -3000.0, 0.0, 0.0, goals), player(0, False, 3000.0, -3000.0, 0.0, 0.0),
                                player(1, False, 0.0, 4000.0, -math.pi / 2, 0.0)]
        frame = 100
        for _ in range(6):
            cs, _ = step(frame, calm())
            frame += 4
            self.assertAlmostEqual(cs.steer, 0.25)
            self.assertTrue(cs.boost)

        # the human straight ahead, closing fast: our car steers clear and lets off
        def head_on():
            return [player(0, True, 40.0, 500.0, -math.pi / 2, 900.0), player(0, False, 0.0, 0.0, math.pi / 2, 1500.0),
                    player(1, False, 0.0, 4000.0, -math.pi / 2, 0.0)]
        seen = []
        for _ in range(6):
            cs, _ = step(frame, head_on(), ball=(3000.0, -3000.0, 93.0, 0.0, 0.0, 0.0))
            frame += 4
            seen.append(cs)
        self.assertTrue(any(not c.boost and abs(c.steer) == 1.0 for c in seen[2:]), seen)

        # the human scores: a team-mate says so (one of a few chances in a row, each likely)
        said = []
        goals = 0
        for _ in range(8):
            goals += 1
            for _ in range(2):
                _, comms = step(frame, calm(goals))
                said += comms
                frame += 4 * 120          # far enough apart in game time for the next line
        lines = [c.display for c in said]
        self.assertTrue(lines, "a quick chat line")
        self.assertTrue(all(c.index == 1 and c.team == 0 for c in said))
        self.assertTrue(set(lines) <= {"Nice shot!", "What a shot!", "Great shot!", "Wow!"}, lines)

        # the server hangs up: the relay and the bot end
        conn.close()
        relay.join(15.0)
        self.assertFalse(relay.is_alive())
        self.assertEqual(result.get("code"), 0)
        server_sock.close()
        listener.close()
        self.assertFalse(brain.broken)

    def test_when_the_relay_cannot_start_the_hubs_command_runs_as_it_is(self):
        tmp = tempfile.mkdtemp(prefix="bots-relay-test-")
        mark = os.path.join(tmp, "ran.txt")
        script = os.path.join(tmp, "plain.py")
        with open(script, "w", encoding="utf-8") as f:
            f.write("import os\nopen(%r, 'w').write(os.environ.get('RLBOT_SERVER_PORT', ''))\n" % mark)
        spec_path = os.path.join(tmp, "spec.json")
        with open(spec_path, "w", encoding="utf-8") as f:
            json.dump({"cmd": f'"{sys.executable}" "{script}"', "cwd": tmp, "rules": {}}, f)
        real = socket.create_server
        socket.create_server = lambda *a, **k: (_ for _ in ()).throw(OSError("no sockets today"))
        os.environ["RLBOT_SERVER_PORT"] = "23299"
        try:
            self.assertEqual(B.boot(spec_path), 0)
        finally:
            socket.create_server = real
            os.environ.pop("RLBOT_SERVER_PORT", None)
        with open(mark, encoding="utf-8") as f:
            self.assertEqual(f.read(), "23299", "the bot talks to the server itself")

    def test_lines_go_into_the_games_chat_while_our_plugin_runs(self):
        box = tempfile.mkdtemp(prefix="bots-relay-box-")
        status = os.path.join(box, "status.json")

        def plugin(alive):
            with open(status, "w", encoding="utf-8") as f:
                json.dump({"v": 1, "kind": "rlcareercore-status", "loaded": True, "botChat": True,
                           "at": time.time() * 1000.0 - (0 if alive else 60000)}, f)

        def run(spec):
            brain = B.Brain(spec, flat)
            brain.server_message(flat.CorePacket(flat.ControllableTeamInfo(
                team=0, controllables=[flat.ControllableInfo(index=1, identifier=7)])).pack())
            out, frame = [], 100
            for goals in range(1, 9):     # the human scores again and again: the team-mate praises it
                for _ in range(2):
                    cars = [player(0, True, -3000.0, -3000.0, 0.0, 0.0, goals), player(0, False, 3000.0, -3000.0, 0.0, 0.0, name="Ripple"),
                            player(1, False, 0.0, 4000.0, -math.pi / 2, 0.0)]
                    out += brain.server_message(flat.CorePacket(packet(frame, cars)).pack())
                    frame += 4 * 120
            self.assertFalse(brain.broken)
            return out

        chat = {"amount": "many", "lang": "en", "opponents": False, "where": "game", "box": box}
        plugin(True)
        self.assertEqual(run({"rules": {}, "chat": chat}), [], "nothing for RLBot to draw")
        files = sorted(f for f in os.listdir(os.path.join(box, "to-game")) if f.endswith(".json"))
        self.assertTrue(files, "the lines are in the plugin's inbox")
        for name in files:
            with open(os.path.join(box, "to-game", name), encoding="utf-8") as f:
                cmd = json.load(f)
            self.assertEqual((cmd["cmd"], cmd["name"], cmd["team"]), ("bot-chat", "Ripple", 0))
            self.assertIn(cmd["text"], {"Nice shot!", "What a shot!", "Great shot!", "Wow!"})
            self.assertFalse(cmd["teamOnly"], "praise goes to the whole match")

        plugin(False)                     # Rocket League closed, or an older plugin: RLBot's text as before
        self.assertTrue(run({"rules": {}, "chat": chat}))
        self.assertTrue(run({"rules": {}, "chat": dict(chat, where="rlbot")}), "RLBot's text when chosen")

    def test_a_relay_that_cannot_work_passes_everything(self):
        brain = B.Brain({"rules": {}, "chat": {"amount": "many"}}, flat)
        brain.server_message(b"\x00\x01garbage")
        self.assertTrue(brain.broken)
        self.assertEqual(brain.server_message(flat.CorePacket(flat.ControllableTeamInfo(team=0)).pack()), [])
        self.assertIsNone(brain.controls(1, flat.ControllerState(steer=0.3)))


if __name__ == "__main__":
    unittest.main()


@unittest.skipIf(flat is None, "needs the rlbot package (run with the hub's bundled Python)")
class HumanShaping(unittest.TestCase):
    def test_a_weak_bot_is_shaped_a_champion_is_not(self):
        cars = [player(0, True, -3000.0, -3000.0, 0.0, 0.0), player(0, False, 0.0, -2000.0, 0.0, 0.0)]
        for rank, changed in ((7, True), (17, False)):
            brain = B.Brain({"rules": {}, "chat": {"amount": "off"}, "human": {"rank": rank}}, flat)
            brain.server_message(flat.CorePacket(flat.ControllableTeamInfo(
                team=0, controllables=[flat.ControllableInfo(index=1, identifier=7)])).pack())
            # a high ball right in front of the bot, which wants to jump for it
            brain.server_message(flat.CorePacket(packet(200, cars, ball=(0.0, -1800.0, 1400.0, 0.0, 0.0, 0.0))).pack())
            wanted = flat.ControllerState(throttle=1.0, jump=True)
            outs = [brain.controls(1, wanted) for _ in range(40)]
            if changed:
                self.assertTrue(all(o is not None and not o.jump for o in outs[-5:]), "no jump for a ball that high at Gold")
            else:
                self.assertTrue(all(o is None for o in outs), "Champion and up: the bot's own controls")
