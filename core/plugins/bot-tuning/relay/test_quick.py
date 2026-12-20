import random
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import rules as R
from quick import Quick


class QuickTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.file = Path(tmp.name) / "match.qc"
        self.quick = Quick(self.file)
        self.brain = SimpleNamespace(own={1, 2}, kickoff=False, quick_tilt=False,
                                     chat_rng=random.Random(23), chat_lang="en", pending_chats=[])
        self.now = 100000

    def tick(self, line="", touch=-1, saves=0, goals=0):
        self.now += 100
        if line:
            with self.file.open("a") as f:
                print(self.now, line, file=f)
        world = R.World(cars=[R.Car(0, 0, human=True, touch=touch), R.Car(1, 0, x=-1300, saves=saves),
                              R.Car(2, 1, x=2000, goals=goals)])
        overrides = {}
        with patch("quick.time.time", return_value=self.now / 1000):
            self.quick.update(self.brain, world, R.ball_path(world.ball), overrides)
        return overrides

    def test_orders(self):
        for phrase in (1, 2, 3):
            ov = self.tick(str(phrase) + " 1 0")
            self.assertEqual(list(ov), [1])
            self.assertTrue(ov[1].set["boost"])
        self.assertFalse(self.tick("0 1 0")[1].set["boost"])
        self.assertFalse(self.tick(touch=1))
        self.assertFalse(self.tick("1 0 1"))
        self.brain.kickoff = True
        self.assertIn(1, self.tick("1 1 0"))
        self.brain.kickoff = False
        self.now += 4100
        self.assertFalse(self.tick())

    def test_save_or_sarcasm(self):
        self.tick()
        self.tick("7 0 0", saves=1)
        delay, idx, *_ = self.brain.pending_chats[0]
        self.assertTrue(.6 <= delay <= 1.5)
        self.assertEqual(idx, 1)
        self.now += 5100
        self.tick("7 0 0", saves=1, goals=1)
        self.assertEqual(len(self.brain.pending_chats), 1)
        self.assertIn(" 7 -1 0", Path(str(self.file) + ".results").read_text())

