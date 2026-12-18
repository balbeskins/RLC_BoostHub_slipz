"""BoostHub: an RLBot v4 Python bot on RLBot v5.

    python v4run.py <the bot's .cfg>

RLBot v5 starts this as the bot's run_command (in a bot.toml the plugin writes, behind our relay like every bot).
It reads the v4 bot's .cfg ([Locations] python_file, [Bot Parameters]), loads its BaseAgent class and drives it
with v4's data, made from v5's: a GameTickPacket each frame, the field info, the ball prediction (shim/rlbot: v4's
module names, added to the v5 rlbot package at start). The bot's controls go back as v5's.

Our own code (MIT, like the rest of BoostHub). The bots it runs keep their own licences and credits.
"""

import configparser
import importlib.util
import inspect
import os
import sys
import traceback

HERE = os.path.dirname(os.path.abspath(__file__))


def install_shim():
    """v4's module names inside the v5 rlbot package: rlbot.agents, rlbot.utils.structures, rlbot.messages, ..."""
    import rlbot
    import rlbot.utils

    shim = os.path.join(HERE, "shim", "rlbot")
    if shim not in rlbot.__path__:
        rlbot.__path__.append(shim)
    utils = os.path.join(shim, "utils")
    if utils not in rlbot.utils.__path__:
        rlbot.utils.__path__.append(utils)


def read_cfg(path):
    cp = configparser.RawConfigParser()
    cp.optionxform = str
    cp.read(path, encoding="utf-8")
    return cp


def agent_class(module, wanted=None):
    """the bot's class: the one named, else the BaseAgent subclass the module defines (not one it imported)"""
    from rlbot.agents.base_agent import BaseAgent

    if wanted:
        return getattr(module, wanted)
    found = [c for _, c in inspect.getmembers(module, inspect.isclass) if issubclass(c, BaseAgent) and c is not BaseAgent]
    own = [c for c in found if c.__module__ == module.__name__]
    pick = own or found
    if not pick:
        raise RuntimeError(f"no BaseAgent subclass in {module.__file__}")
    return pick[0]


def load_bot(cfg_path, wanted=None):
    cfg_path = os.path.abspath(cfg_path)
    root = os.path.dirname(cfg_path)
    cp = read_cfg(cfg_path)
    py = cp.get("Locations", "python_file", fallback=None)
    if not py:
        raise RuntimeError(f"{cfg_path}: no [Locations] python_file")
    file = os.path.normpath(os.path.join(root, py))
    # the bot imports its own modules by their names, from its folder
    for p in (os.path.dirname(file), root):
        if p not in sys.path:
            sys.path.insert(0, p)
    os.chdir(os.path.dirname(file))
    spec = importlib.util.spec_from_file_location(os.path.splitext(os.path.basename(file))[0], file)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    return agent_class(module, wanted), cp


def to_v5(ctrl):
    """v4's controls as v5's (v5's objects are read-only: built at once)"""
    import rlbot.flat as flat

    if ctrl is None:
        return flat.ControllerState()

    def num(name):
        try:
            return max(-1.0, min(1.0, float(getattr(ctrl, name, 0.0))))
        except (TypeError, ValueError):
            return 0.0

    def on(name):
        return bool(getattr(ctrl, name, False))

    return flat.ControllerState(
        throttle=num("throttle"), steer=num("steer"), pitch=num("pitch"), yaw=num("yaw"), roll=num("roll"),
        jump=on("jump"), boost=on("boost"), handbrake=on("handbrake"), use_item=on("use_item"),
    )


def bridge_class(cls, cfg_path):
    """the v5 Bot that drives the v4 bot `cls` (its settings from cfg_path)"""
    from rlbot.managers import Bot
    from rlbot.parsing.custom_config import ConfigObject
    from rlbot.agents.base_agent import BOT_CONFIG_AGENT_HEADER
    from rlbot.utils.structures import game_data_struct as G
    from rlbot.utils.structures import ball_prediction_struct as B

    class Bridge(Bot):
        agent = None
        _field = None
        _field_src = None
        _pred = None
        _pred_frame = -1
        _packet = None
        _frame = 0

        def initialize(self):
            agent = cls(self.name, self.team, self.index)
            agent._bridge = self
            agent.spawn_id = self.player_id
            # the bot's own settings: its defaults, then its .cfg
            conf = ConfigObject()
            try:
                cls.create_agent_configurations(conf)
            except TypeError:
                pass
            conf.read_cfg(cfg_path)
            try:
                agent.load_config(conf.get_header(BOT_CONFIG_AGENT_HEADER))
            except Exception:  # noqa: BLE001 - a bot whose config fails still plays with its defaults
                traceback.print_exc()
            agent.initialize_agent()
            self.agent = agent

        def v4_field_info(self):
            if self._field is None or self._field_src is not self.field_info:
                self._field_src = self.field_info
                self._field = G.field_info_from_v5(self.field_info)
            return self._field

        def v4_ball_prediction(self):
            if self._pred is None or self._pred_frame != self._frame:
                self._pred = B.prediction_from_v5(self.ball_prediction)
                self._pred_frame = self._frame
            return self._pred

        def v4_packet(self):
            return self._packet

        def get_output(self, packet):
            self._frame += 1
            self._packet = G.packet_from_v5(packet)
            return to_v5(self.agent.get_output(self._packet))

        def retire(self):
            if self.agent is not None:
                try:
                    self.agent.retire()
                except Exception:  # noqa: BLE001
                    pass


    return Bridge


def main(argv):
    if len(argv) < 2:
        print("usage: v4run.py <bot .cfg> [class]", file=sys.stderr)
        return 2
    install_shim()
    cfg_path = argv[1]
    cls, _ = load_bot(cfg_path, argv[2] if len(argv) > 2 else None)
    bridge_class(cls, cfg_path)(f"boosthub/v4/{os.path.basename(os.path.dirname(os.path.abspath(cfg_path)))}").run()
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
