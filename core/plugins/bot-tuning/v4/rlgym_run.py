"""BoostHub: an RLGym bot made for RLBot v5 (Necto), on the hub's Python.

    python rlgym_run.py <the bot's bot.py>

The game installed torch, numpy and rlgym_compat for its own Nexto and Ripple (RLCAREER_TORCH, RLCAREER_DEPS in the
environment RLBotServer passes on); they are put on the path, then the bot's file runs as its own __main__, from its
folder, as `python bot.py` would. Our own code (MIT); the bot keeps its own licence and credits.
"""

import os
import runpy
import sys


def main(argv):
    if len(argv) < 2:
        print("usage: rlgym_run.py <bot.py>", file=sys.stderr)
        return 2
    entry = os.path.abspath(argv[1])
    root = os.path.dirname(entry)
    extra = [root]
    deps = root + ".deps"  # packages installed for this bot alone come first
    if os.path.isdir(deps):
        extra.append(deps)
    for var in ("RLCAREER_DEPS", "RLCAREER_TORCH"):
        d = os.environ.get(var)
        if d and os.path.isdir(d):
            extra.append(d)
    for d in reversed(extra):
        if d not in sys.path:
            sys.path.insert(0, d)
    os.chdir(root)
    sys.argv = [entry] + argv[2:]
    runpy.run_path(entry, run_name="__main__")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
