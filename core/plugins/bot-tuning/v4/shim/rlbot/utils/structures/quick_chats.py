"""RLBot v4's quick chat names. Each name is a number, as v4 had them; what a bot says goes nowhere here (our relay
has its own chat)."""


class _Names(type):
    def __getattr__(cls, name):
        if name.startswith("__"):
            raise AttributeError(name)
        return abs(hash(name)) % 60


class QuickChats(metaclass=_Names):
    CHAT_NONE = -1
    CHAT_EVERYONE = False
    CHAT_TEAM_ONLY = True
