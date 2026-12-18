"""RLBot v4's BaseAgent and SimpleControllerState for v4 bots on RLBot v5 (BoostHub bridge, v4/v4run.py).

A v4 bot subclasses BaseAgent and is used as it was: built with (name, team, index), initialize_agent() once, then
get_output(packet) every frame with a v4 GameTickPacket; get_field_info() and get_ball_prediction_struct() give v4's
structures. The bridge (v4run.py) fills them from RLBot v5's messages and sends the returned controls on.

Not passed on: rendering (drawn nowhere), quick chat (our relay has its own), game state setting (a hub match is no
training ground), get_match_settings() (None; init_match_config gets v4's game mode and boost mutators).
"""

import queue

from rlbot.utils.logging_utils import get_logger
from rlbot.utils.rendering.rendering_manager import RenderingManager

BOT_CONFIG_LOADOUT_HEADER = "Bot Loadout"
BOT_CONFIG_LOADOUT_ORANGE_HEADER = "Bot Loadout Orange"
BOT_CONFIG_LOADOUT_PAINT_BLUE_HEADER = "Bot Paint Blue"
BOT_CONFIG_LOADOUT_PAINT_ORANGE_HEADER = "Bot Paint Orange"
BOT_CONFIG_MODULE_HEADER = "Locations"
BOT_CONFIG_AGENT_HEADER = "Bot Parameters"
BOT_CONFIG_DETAILS_HEADER = "Details"
PYTHON_FILE_KEY = "python_file"
LOGO_FILE_KEY = "logo_file"
LOADOUT_GENERATOR_FILE_KEY = "loadout_generator"
SUPPORTS_EARLY_START_KEY = "supports_early_start"
MAXIMUM_TICK_RATE_PREFERENCE_KEY = "maximum_tick_rate_preference"
BOT_NAME_KEY = "name"
SUPPORTS_STANDALONE = "supports_standalone"
USE_VIRTUAL_ENVIRONMENT_KEY = "use_virtual_environment"
REQUIREMENTS_FILE_KEY = "requirements_file"


class SimpleControllerState:
    """v4's controls: throttle, steer, pitch, yaw, roll in -1..1; jump, boost, handbrake, use_item on or off"""

    def __init__(self, steer=0.0, throttle=0.0, pitch=0.0, yaw=0.0, roll=0.0, jump=False, boost=False, handbrake=False, use_item=False):
        self.steer = steer
        self.throttle = throttle
        self.pitch = pitch
        self.yaw = yaw
        self.roll = roll
        self.jump = jump
        self.boost = boost
        self.handbrake = handbrake
        self.use_item = use_item


class MatchComms:
    """v4's match comms: two queues. What a bot puts out goes nowhere, nothing comes in (team talk of v4 bots is not
    passed between processes here)."""

    def __init__(self):
        self.incoming_broadcast = queue.Queue()
        self.outgoing_broadcast = queue.Queue()


class _Mutators:
    def __init__(self, boost_amount="Default", boost_strength="1x"):
        self.boost_amount = boost_amount
        self.boost_strength = boost_strength


class MatchConfig:
    """the part of v4's MatchConfig bots read: game_mode and the boost mutators, in v4's words"""

    def __init__(self, game_mode="Soccer", boost_amount="Default", boost_strength="1x"):
        self.game_mode = game_mode
        self.mutators = _Mutators(boost_amount, boost_strength)


class BaseAgent:
    def __init__(self, name, team, index):
        self.name = name
        self.team = team
        self.index = index
        self.logger = get_logger(name)
        self.renderer = RenderingManager()
        self.spawn_id = 0
        self.matchcomms_root = None
        self.matchcomms = MatchComms()
        self._bridge = None  # set by v4run.py: field info, ball prediction

    # what the bot overrides
    def initialize_agent(self):
        pass

    def get_output(self, game_tick_packet):
        return SimpleControllerState()

    def retire(self):
        pass

    def load_config(self, config_object_header):
        pass

    @staticmethod
    def create_agent_configurations(config):
        pass

    def handle_quick_chat(self, index, team, quick_chat):
        pass

    def handle_match_comm(self, msg):
        pass

    # what the framework gave the bot
    def get_field_info(self):
        return self._bridge.v4_field_info() if self._bridge else None

    def get_ball_prediction_struct(self):
        return self._bridge.v4_ball_prediction() if self._bridge else None

    def get_ball_prediction(self):
        return self.get_ball_prediction_struct()

    def get_match_settings(self):
        return None

    def send_quick_chat(self, team_only, quick_chat):
        pass

    def set_game_state(self, game_state):
        pass

    def is_hot_reload_enabled(self):
        return False

    def get_extra_pids(self):
        return []

    def get_helper_process_request(self):
        return None

    def get_rigid_body_tick(self):
        return None

    def get_game_tick_packet(self):
        return self._bridge.v4_packet() if self._bridge else None
