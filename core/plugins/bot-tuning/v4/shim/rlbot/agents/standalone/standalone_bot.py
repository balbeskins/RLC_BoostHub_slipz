"""RLBot v4's StandaloneBot: a BaseAgent that started itself (run_bot). On v5 the bridge starts every bot, so it is a
BaseAgent like any other and run_bot does nothing (the bridge loads the module by name, never as __main__)."""

from rlbot.agents.base_agent import BaseAgent


class StandaloneBot(BaseAgent):
    pass


def run_bot(agent_class):
    pass
