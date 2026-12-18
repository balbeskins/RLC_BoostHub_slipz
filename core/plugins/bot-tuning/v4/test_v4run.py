"""The v4 bridge without a match: a v5 packet in, v4's view for a small v4 bot, its controls back as v5's.

    python test_v4run.py        (the hub's Python, for its rlbot package)
"""

import os
import sys
import tempfile
import textwrap
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import v4run  # noqa: E402

v4run.install_shim()
import rlbot.flat as flat  # noqa: E402
from rlbot.utils.structures import ball_prediction_struct as B  # noqa: E402
from rlbot.utils.structures import game_data_struct as G  # noqa: E402

BOT = '''
from rlbot.agents.base_agent import BaseAgent, SimpleControllerState
from rlbot.utils.structures.game_data_struct import GameTickPacket
from rlbot.utils.structures.quick_chats import QuickChats
import helper  # the bot's own module beside it

class Tiny(BaseAgent):
    def initialize_agent(self):
        self.field = self.get_field_info()
        self.started = True

    @staticmethod
    def create_agent_configurations(config):
        config.add_header_name("Bot Parameters").add_value("aggression", float, default=0.5)

    def load_config(self, header):
        self.aggression = header.getfloat("aggression")

    def get_output(self, packet: GameTickPacket):
        me = packet.game_cars[self.index]
        ball = packet.game_ball.physics.location
        pred = self.get_ball_prediction_struct()
        self.send_quick_chat(QuickChats.CHAT_EVERYONE, QuickChats.Information_IGotIt)
        self.renderer.begin_rendering()
        self.renderer.draw_line_3d(1, 2, self.renderer.white())
        self.renderer.end_rendering()
        c = SimpleControllerState()
        c.throttle = helper.towards(me.physics.location.x, ball.x) * 3  # clamped to 1 by the bridge
        c.boost = packet.game_info.is_kickoff_pause and me.has_wheel_contact
        c.jump = pred.num_slices == 360 and abs(pred.slices[60].game_seconds - pred.slices[0].game_seconds - 1.0) < 1e-6
        c.steer = self.aggression
        return c
'''


def v(x, y, z):
    return flat.Vector3(x, y, z)


def physics(loc, vel=(0, 0, 0)):
    return flat.Physics(v(*loc), flat.Rotator(0.1, 0.2, 0.3), v(*vel), v(0, 0, 0))


def packet():
    # v5's objects are read-only: everything goes in through the constructors
    me = flat.PlayerInfo(
        physics=physics((-100, 0, 17)), air_state=flat.AirState.OnGround, has_jumped=False, has_dodged=True, boost=33.4,
        team=0, name="Botimus", player_id=77, latest_touch=flat.Touch(game_seconds=12.0, location=v(1, 2, 3), normal=v(0, 0, 1), ball_index=0),
    )
    other = flat.PlayerInfo(
        physics=physics((300, 500, 17)), air_state=flat.AirState.InAir, team=1, name="Kamael", demolished_timeout=2.5,
        latest_touch=flat.Touch(game_seconds=14.5, location=v(4, 5, 6), normal=v(1, 0, 0), ball_index=0),
    )
    ball = flat.BallInfo(physics=physics((250, 0, 93)))
    mi = flat.MatchInfo(match_phase=flat.MatchPhase.Kickoff, seconds_elapsed=42.0, game_time_remaining=258.0)
    return flat.GamePacket(
        players=[me, other], balls=[ball], boost_pads=[flat.BoostPadState(is_active=False, timer=3.0)], match_info=mi,
        teams=[flat.TeamInfo(team_index=0, score=2), flat.TeamInfo(team_index=1, score=1)],
    )


def prediction():
    return flat.BallPrediction(slices=[flat.PredictionSlice(game_seconds=42.0 + i / 120.0, physics=physics((i, 0, 93))) for i in range(720)])


class V4Bridge(unittest.TestCase):
    def test_packet(self):
        g = G.packet_from_v5(packet())
        self.assertEqual(g.num_cars, 2)
        me, other = g.game_cars[0], g.game_cars[1]
        self.assertAlmostEqual(me.physics.location.x, -100)
        self.assertAlmostEqual(me.physics.rotation.yaw, 0.2, places=5)
        self.assertTrue(me.has_wheel_contact and me.double_jumped and not me.jumped)
        self.assertEqual((me.boost, me.name, me.spawn_id), (33, "Botimus", 77))
        self.assertTrue(other.is_demolished and not other.has_wheel_contact)
        self.assertEqual(g.game_ball.latest_touch.player_name, "Kamael")  # the newest touch
        self.assertEqual(g.game_ball.latest_touch.team, 1)
        self.assertTrue(g.game_info.is_round_active and g.game_info.is_kickoff_pause and not g.game_info.is_match_ended)
        self.assertEqual((g.teams[0].score, g.teams[1].score), (2, 1))
        self.assertEqual(g.num_boost, 1)
        self.assertFalse(g.game_boosts[0].is_active)
        self.assertEqual(len(g.game_cars), G.MAX_PLAYERS)

    def test_a_bot_may_hang_its_own_values_on_the_data(self):
        g = G.packet_from_v5(packet())
        g.game_ball.physics.lastTouch = 1.0  # Kamael does this (v4's ctypes structures allowed it)
        g.game_cars[0].mine = True
        g.game_ball.collision_shape.extra = 2
        self.assertEqual(g.game_ball.physics.lastTouch, 1.0)

    def test_prediction(self):
        b = B.prediction_from_v5(prediction())
        self.assertEqual(b.num_slices, 360)  # v4's 1/60 s spacing over the same 6 s
        self.assertAlmostEqual(b.slices[60].game_seconds - b.slices[0].game_seconds, 1.0)

    def test_field_info(self):
        f = flat.FieldInfo(
            boost_pads=[flat.BoostPad(location=v(0, -4240, 70), is_full_boost=True), flat.BoostPad(location=v(0, -2816, 70), is_full_boost=False)],
            goals=[flat.GoalInfo(team_num=0, location=v(0, -5120, 320), direction=v(0, 1, 0), width=892.7, height=642.7)],
        )
        g = G.field_info_from_v5(f)
        self.assertEqual((g.num_boosts, g.num_goals), (2, 1))
        self.assertTrue(g.boost_pads[0].is_full_boost)
        self.assertAlmostEqual(g.goals[0].location.y, -5120)

    def test_a_v4_bot_plays(self):
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "tiny.py"), "w", encoding="utf-8") as fh:
                fh.write(textwrap.dedent(BOT))
            with open(os.path.join(d, "helper.py"), "w", encoding="utf-8") as fh:
                fh.write("def towards(a, b):\n    return 1.0 if b > a else -1.0\n")
            cfg = os.path.join(d, "tiny.cfg")
            with open(cfg, "w", encoding="utf-8") as fh:
                fh.write("[Locations]\nname = Tiny\npython_file = ./tiny.py\n\n[Bot Parameters]\naggression = 0.75\n")
            cwd = os.getcwd()
            try:
                cls, _ = v4run.load_bot(cfg)
                self.assertEqual(cls.__name__, "Tiny")
                os.environ.setdefault("RLBOT_AGENT_ID", "boosthub/test")
                bridge = v4run.bridge_class(cls, cfg)()
                bridge.name, bridge.team, bridge.index, bridge.player_id = "Tiny", 0, 0, 77
                bridge.field_info = flat.FieldInfo(boost_pads=[flat.BoostPad(location=v(0, 0, 70), is_full_boost=True)])
                bridge.ball_prediction = prediction()
                bridge.initialize()
                self.assertTrue(bridge.agent.started)
                self.assertEqual(bridge.agent.field.num_boosts, 1)
                self.assertAlmostEqual(bridge.agent.aggression, 0.75)  # the .cfg over the default
                out = bridge.get_output(packet())
                self.assertIsInstance(out, flat.ControllerState)
                self.assertEqual(out.throttle, 1.0)  # 3 clamped
                self.assertTrue(out.boost and out.jump)
                self.assertAlmostEqual(out.steer, 0.75)
                bridge.retire()
            finally:
                os.chdir(cwd)

    def test_a_standalone_bot_with_match_config(self):
        code = (
            "from queue import Empty\n"
            "from rlbot.agents.base_agent import SimpleControllerState\n"
            "from rlbot.agents.standalone.standalone_bot import StandaloneBot, run_bot\n"
            "class Kam(StandaloneBot):\n"
            "    def init_match_config(self, mc):\n"
            "        self.rate = 991.67 * float(mc.mutators.boost_strength[:-1])\n"
            "        self.unlimited = mc.mutators.boost_amount == 'Unlimited'\n"
            "        self.mode = mc.game_mode\n"
            "    def get_output(self, packet):\n"
            "        try:\n"
            "            self.matchcomms.incoming_broadcast.get_nowait()\n"
            "        except Empty:\n"
            "            pass\n"
            "        self.matchcomms.outgoing_broadcast.put_nowait({'x': 1})\n"
            "        return SimpleControllerState(throttle=1.0)\n"
            "if __name__ == '__main__':\n"
            "    run_bot(Kam)\n"
        )
        with tempfile.TemporaryDirectory() as d:
            with open(os.path.join(d, "kam.py"), "w", encoding="utf-8") as fh:
                fh.write(code)
            cfg = os.path.join(d, "kam.cfg")
            with open(cfg, "w", encoding="utf-8") as fh:
                fh.write("[Locations]\npython_file = ./kam.py\n")
            cwd = os.getcwd()
            try:
                cls, _ = v4run.load_bot(cfg)
                os.environ.setdefault("RLBOT_AGENT_ID", "boosthub/test")
                bridge = v4run.bridge_class(cls, cfg)()
                bridge.name, bridge.team, bridge.index, bridge.player_id = "Kam", 1, 1, 5
                bridge.match_config = flat.MatchConfiguration(
                    game_mode=flat.GameMode.Soccar,
                    mutators=flat.MutatorSettings(boost_strength=flat.BoostStrengthMutator.Two),
                )
                bridge.field_info = flat.FieldInfo()
                bridge.ball_prediction = prediction()
                bridge.initialize()
                self.assertEqual(bridge.agent.mode, "Soccer")
                self.assertAlmostEqual(bridge.agent.rate, 991.67 * 2)
                self.assertFalse(bridge.agent.unlimited)
                p = packet()
                out = bridge.get_output(flat.GamePacket(players=list(p.players), balls=list(p.balls), match_info=p.match_info, teams=list(p.teams)))
                self.assertEqual(out.throttle, 1.0)
            finally:
                os.chdir(cwd)

    def test_controls_of_any_shape(self):
        c = v4run.to_v5(None)
        self.assertEqual(c.throttle, 0.0)

        class Odd:
            throttle = "x"
            steer = -5
            jump = 1

        c = v4run.to_v5(Odd())
        self.assertEqual((c.throttle, c.steer, c.jump), (0.0, -1.0, True))


if __name__ == "__main__":
    unittest.main()
