"""RLBot v4's ball prediction (BallPrediction, Slice), filled from RLBot v5's.

v4 gave 6 seconds at 60 slices a second (360); v5 gives 6 seconds at 120. A v4 bot may count on the 1/60 s step
(slice i is i/60 s ahead), so every second v5 slice is kept: the same 6 seconds, v4's spacing.
"""

from rlbot.utils.structures.game_data_struct import Physics, _phys

MAX_SLICES = 360


class Slice:
    __slots__ = ("physics", "game_seconds")

    def __init__(self, physics=None, game_seconds=0.0):
        self.physics = physics or Physics()
        self.game_seconds = float(game_seconds)


class BallPrediction:
    __slots__ = ("slices", "num_slices")

    def __init__(self):
        self.slices = []
        self.num_slices = 0


def prediction_from_v5(bp):
    out = BallPrediction()
    src = list(bp.slices)
    step = 2 if len(src) > MAX_SLICES else 1
    for s in src[::step][:MAX_SLICES]:
        out.slices.append(Slice(_phys(s.physics), s.game_seconds))
    out.num_slices = len(out.slices)
    # v4's array always had MAX_SLICES entries; the rest stay empty
    while len(out.slices) < MAX_SLICES:
        out.slices.append(Slice())
    return out
