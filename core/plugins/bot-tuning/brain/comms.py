"""BoostHub Brain: claims between Brain team-mates as RLBot match messages (pure Python).

A Brain bot sends its claim to its team only (MatchComm, team_only, no display text: nothing shows in the game):

    b"BHB1" + JSON {"i": index, "a": action, "c": continuity, "e": arrival (game seconds), "t": game seconds}

Other bots ignore content they do not know; our relay passes match messages on untouched.
"""

import json

PREFIX = b"BHB1"
RESEND = 0.2            # seconds between messages while nothing changes


def encode(index, action, c, eta, now):
    body = {"i": int(index), "a": str(action), "c": round(float(c), 3), "e": round(float(eta), 3),
            "t": round(float(now), 3)}
    return PREFIX + json.dumps(body, separators=(",", ":")).encode("ascii")


def decode(content):
    """(index, action, c, eta, time) or None for anything that is not one of ours."""
    if not isinstance(content, (bytes, bytearray)) or not content.startswith(PREFIX):
        return None
    try:
        d = json.loads(bytes(content[len(PREFIX):]).decode("ascii"))
        return int(d["i"]), str(d["a"]), float(d["c"]), float(d["e"]), float(d["t"])
    except (ValueError, KeyError, TypeError):
        return None


class Sender:
    """Sends a claim when it changes, else every RESEND seconds."""

    def __init__(self):
        self.last = None
        self.at = -1e9

    def due(self, action, c, now):
        key = (action, c > 0.5)
        if key != self.last or now - self.at >= RESEND:
            self.last, self.at = key, now
            return True
        return False
