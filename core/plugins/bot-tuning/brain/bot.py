"""BoostHub Brain: an RLBot v5 bot that plays like a person of a chosen rank and style, without machine learning.

    python bot.py <profile.json>

Runs on the hub's bundled Python with the rlbot package it already has (no downloads, no torch, no GPU). The
plugin (main.js) writes the profile and a bot.toml that starts this file; our relay (relay/bots_relay.py) sits in
front of it like in front of every bot, for the team rules and quick chat.

The design (decision brain, execution, profiles) was proposed by Mr Figg [DUCK] of the BoostHub community; see
README.md. Our own code (BoostHub), nothing copied from other bots.
"""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

from pilot import Pilot  # noqa: E402
from profile import Profile  # noqa: E402
from world import pads_from_field  # noqa: E402


def main(argv):
    path = argv[1] if len(argv) > 1 else os.path.join(HERE, "profile.example.json")
    profile = Profile.load(path)

    from rlbot import flat
    from rlbot.managers import Bot

    class BrainBot(Bot):
        pilot = None

        def initialize(self):
            pads = pads_from_field(self.field_info) if self.field_info is not None else []
            self.pilot = Pilot(self.index, self.team, profile, pads, log=self.logger.warning)
            self.logger.info(f"BoostHub Brain: {profile.name}, {profile.tier}, T {profile.temperature:g}, "
                             f"reaction {profile.reaction_delay_ms:g} ms, aim {profile.aim_noise:g} rad, "
                             f"traits {profile.traits}")

        def handle_match_comm(self, index, team, content, display, team_only):
            if self.pilot is not None:
                self.pilot.message(index, team, content)

        def get_output(self, packet):
            c, msg = self.pilot.step(packet, self.ball_prediction)
            if msg is not None:
                try:
                    self.send_match_comm(msg, None, True)
                except Exception:  # noqa: BLE001 - a lost message is no reason to stop
                    pass
            return flat.ControllerState(throttle=c.throttle, steer=c.steer, pitch=c.pitch, yaw=c.yaw, roll=c.roll,
                                        jump=c.jump, boost=c.boost, handbrake=c.handbrake, use_item=False)

    BrainBot("boosthub/brain").run()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
