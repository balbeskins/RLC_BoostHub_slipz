"""RLBot v4's get_logger."""

import logging


def get_logger(name):
    log = logging.getLogger(str(name))
    if not log.handlers:
        h = logging.StreamHandler()
        h.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s: %(message)s"))
        log.addHandler(h)
        log.setLevel(logging.INFO)
    return log
