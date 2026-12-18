"""Tests for rate.py (run with the hub's Python: python -m unittest test_rate)."""

import unittest

import rate as RT


class RateTest(unittest.TestCase):
    def feed(self, r, seconds, packets_per_s=120, ticks_per_s=120, inputs_per_s=120, speed=1.0, t0=0.0, f0=0, g0=0.0):
        lines = []
        steps = int(seconds * 10)
        for i in range(1, steps + 1):
            for _ in range(packets_per_s // 10):
                r.packet()
            for _ in range(inputs_per_s // 10):
                r.inputs()
            now = t0 + i / 10.0
            line = r.frame(f0 + int(ticks_per_s * i / 10.0), g0 + speed * i / 10.0, now)
            if line:
                lines.append(line)
        return lines

    def test_first_line_after_twenty_seconds_then_every_minute(self):
        r = RT.Rate()
        r.frame(0, 0.0, 0.0)
        lines = self.feed(r, 85)
        self.assertEqual(len(lines), 2)
        self.assertIn("120 game states/s", lines[0])
        self.assertIn("1.00x real time", lines[0])
        self.assertNotIn("low", lines[0])

    def test_a_slow_game_and_a_slow_bot_are_named(self):
        r = RT.Rate()
        r.frame(0, 0.0, 0.0)
        lines = self.feed(r, 21, packets_per_s=40, ticks_per_s=40, inputs_per_s=10, speed=0.33)
        self.assertEqual(len(lines), 1)
        self.assertIn("few game states", lines[0])
        self.assertIn("the game runs slow", lines[0])
        self.assertIn("the bot answers slowly", lines[0])

    def test_at_most_ten_lines_and_a_new_match_starts_over(self):
        r = RT.Rate(first=1.0, every=1.0)
        r.frame(0, 0.0, 0.0)
        self.assertEqual(len(self.feed(r, 30)), 10)
        r2 = RT.Rate(first=1.0, every=1.0)
        r2.frame(5000, 40.0, 0.0)
        self.assertIsNone(r2.frame(10, 0.1, 0.5))   # the frame went back: a new match, the window starts again
        self.assertEqual(r2.f0, 10)


if __name__ == "__main__":
    unittest.main()
