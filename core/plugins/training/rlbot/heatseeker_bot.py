"""BoostHub's Heatseeker bot: an RLBot v5 bot that plays Rocket League's Heatseeker mode on purpose.

    python.exe heatseeker_bot.py --level easy|medium|hard

Heatseeker's rule makes the game: every touch sends the ball, homing, at the other team's goal, faster each time.
So defending is attacking: whoever touches the ball last before it reaches a goal wins the duel. The bot

  - reads where the ball is going (its velocity; the last toucher's team while it is slow), where it will cross the
    goal line (the ball homes in on the middle of the goal) and how high;
  - keeps goal: stands on that spot in front of its line and jumps (or double jumps) so that it meets the ball at
    the right height at the right moment; any touch is a clear and a shot at once;
  - challenges: a low ball coming at it that it can reach well before its goal is met head on, further out;
  - goes home to the middle of its goal while the ball is on its way to the other goal, picking up a big boost
    on the way when it is low;
  - takes kickoffs with a front flip into the ball.

The three levels differ only in how a player differs: reaction time, how exact the jumps are, how far it comes
out, how much boost it uses. No game state is changed; it only gives controller input.
Only the standard library and the rlbot package (the hub's Python has both).
"""

import math
import random
import sys
from collections import deque

from rlbot import flat
from rlbot.managers import Bot

GOAL_Y = 5120.0
GOAL_HALF_W = 893.0
BALL_R = 92.75
FIELD_X = 4096.0
FIELD_Y = 5120.0

LEVELS = {
    #          reaction  jump error  keeper error  challenge  boost  kickoff flip  double jump
    "easy": dict(delay=0.30, jump_err=0.14, pos_err=170.0, challenge=0, boost=0.35, flip=False, double=False),
    "medium": dict(delay=0.14, jump_err=0.07, pos_err=70.0, challenge=1, boost=0.7, flip=True, double=True),
    "hard": dict(delay=0.04, jump_err=0.025, pos_err=15.0, challenge=2, boost=1.0, flip=True, double=True),
}

# how long a held jump takes to bring the car's roof to a ball centre this high (uu over the ground -> s)
JUMP_TABLE = [(150.0, 0.12), (220.0, 0.2), (300.0, 0.3), (360.0, 0.42), (430.0, 0.55), (500.0, 0.7), (570.0, 0.9)]
SINGLE_MAX = 330.0  # above this a double jump


def clamp(v, lo, hi):
    return lo if v < lo else hi if v > hi else v


def norm_angle(a):
    while a > math.pi:
        a -= 2 * math.pi
    while a < -math.pi:
        a += 2 * math.pi
    return a


def interp(table, x):
    if x <= table[0][0]:
        return table[0][1]
    for (x0, y0), (x1, y1) in zip(table, table[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return table[-1][1]


def jump_time(height):
    """seconds from pressing jump until the car meets a ball centre at `height`"""
    return interp(JUMP_TABLE, height)


def ball_heading(own_dir, vel_y, speed, last_team, team):
    """+1: the ball is on its way to our goal, -1: to theirs, 0: neither (slow, nobody touched it)"""
    if abs(vel_y) > 250.0:
        return 1 if vel_y * own_dir > 0 else -1
    if speed < 120.0 or last_team is None:
        return 0
    return 1 if last_team != team else -1


def entry_point(own_dir, bx, by, bz, vx, vy, vz):
    """where (x, height) and in how many seconds the ball crosses our goal line, homing to the goal's middle"""
    goal_y = own_dir * GOAL_Y
    vy_toward = vy * own_dir
    if vy_toward <= 1.0:
        return 0.0, clamp(bz, BALL_R, 600.0), 99.0
    t = (goal_y - by) * own_dir / vy_toward
    t = max(0.0, t)
    x_line = bx + vx * t
    # Heatseeker's ball homes in on the goal: the further it has to go, the more it ends up in the middle
    pull = clamp(t / 1.5, 0.0, 0.85)
    ex = clamp(x_line * (1.0 - pull), -GOAL_HALF_W + 120.0, GOAL_HALF_W - 120.0)
    z_line = bz + vz * t
    ez = clamp(z_line * (1.0 - pull) + 320.0 * pull, BALL_R, 600.0)
    return ex, ez, t


class HeatseekerBot(Bot):
    def __init__(self, level):
        super().__init__("boosthub/heatseeker")
        self.level = LEVELS.get(level, LEVELS["medium"])
        self.rng = random.Random()
        self.seen = deque()  # (time, ball physics) for the reaction time
        self.jump = None  # the jump under way: {start, hold, double, pressed2}
        self.kick = None  # the kickoff flip under way: {start}
        self.keeper_err = 0.0
        self.err_at = -99.0

    # ---------------------------------------------------------------- helpers

    def ball_seen(self, now, ball):
        """the ball as the bot "sees" it: `delay` seconds ago, as a player reacts"""
        p = ball.physics
        self.seen.append((now, (p.location.x, p.location.y, p.location.z, p.velocity.x, p.velocity.y, p.velocity.z)))
        while len(self.seen) > 2 and self.seen[1][0] <= now - self.level["delay"]:
            self.seen.popleft()
        return self.seen[0][1]

    def drive_to(self, car, tx, ty, arrive=False, boost_ok=True, speed_cap=2300.0):
        c = flat.ControllerState()
        p = car.physics
        yaw = p.rotation.yaw
        dx, dy = tx - p.location.x, ty - p.location.y
        dist = math.hypot(dx, dy)
        angle = norm_angle(math.atan2(dy, dx) - yaw)
        fx, fy = math.cos(yaw), math.sin(yaw)
        fwd = p.velocity.x * fx + p.velocity.y * fy
        # close and behind us: back up to it instead of turning round
        if arrive and dist < 900.0 and abs(angle) > 2.3:
            back = norm_angle(angle - math.pi)
            c.throttle = -1.0 if dist > 60.0 else clamp(fwd / 400.0, -1.0, 1.0)
            c.steer = clamp(-back * 3.0, -1.0, 1.0)
            return c
        c.steer = clamp(angle * 3.0, -1.0, 1.0)
        c.handbrake = abs(angle) > 1.7 and fwd > 600.0
        want = speed_cap
        if arrive:
            want = min(speed_cap, dist * 1.8)
        if dist < 40.0 and arrive:
            c.throttle = clamp(-fwd / 300.0, -1.0, 1.0)
            return c
        if fwd > want + 150.0:
            c.throttle = -1.0
        else:
            c.throttle = 1.0
            if boost_ok and want > 1600.0 and abs(angle) < 0.3 and fwd < 2200.0 and car.boost > 0:
                c.boost = True
        return c

    def keep_level(self, car, c):
        """in the air: wheels down"""
        r = car.physics.rotation
        c.pitch = clamp(-r.pitch * 2.0, -1.0, 1.0)
        c.roll = clamp(-r.roll * 2.0, -1.0, 1.0)
        return c

    def nearest_big_pad(self, packet, car, own_dir):
        info = getattr(self, "field_info", None)
        if not info or not getattr(info, "boost_pads", None):
            return None
        best, best_d = None, 1e9
        for i, pad in enumerate(info.boost_pads):
            if not pad.is_full_boost or pad.location.y * own_dir < 0:
                continue
            if i < len(packet.boost_pads) and not packet.boost_pads[i].is_active:
                continue
            d = math.hypot(pad.location.x - car.physics.location.x, pad.location.y - car.physics.location.y)
            if d < best_d:
                best, best_d = pad, d
        return best if best_d < 2600.0 else None

    # ---------------------------------------------------------------- the jump

    def start_jump(self, now, height):
        double = height > SINGLE_MAX and self.level["double"]
        hold = 0.2 if height > 200.0 else 0.08
        self.jump = {"start": now, "hold": hold, "double": double, "pressed2": False}

    def jumping(self, now, car):
        j = self.jump
        c = flat.ControllerState()
        t = now - j["start"]
        if t < j["hold"]:
            c.jump = True
        elif j["double"] and not j["pressed2"] and t >= j["hold"] + 0.05:
            c.jump = True  # stick neutral: a double jump, not a dodge
            j["pressed2"] = True
        self.keep_level(car, c)
        if t > 1.6 or (t > 0.3 and car.air_state == flat.AirState.OnGround):
            self.jump = None
        return c

    # ---------------------------------------------------------------- the kickoff

    def kickoff(self, now, car, bx, by):
        p = car.physics.location
        dist = math.hypot(bx - p.x, by - p.y)
        if self.kick:
            t = now - self.kick["start"]
            c = flat.ControllerState(throttle=1.0, boost=True)
            if t < 0.08:
                c.jump = True
            elif t < 0.14:
                c.jump = False
            elif t < 0.2:
                c.jump = True
                c.pitch = -1.0  # front flip into the ball
            else:
                c.pitch = -1.0
                if car.air_state == flat.AirState.OnGround and t > 0.5:
                    self.kick = None
            return c
        c = self.drive_to(car, bx, by, boost_ok=True)
        c.boost = car.boost > 0
        if self.level["flip"] and dist < 560.0 and car.air_state == flat.AirState.OnGround:
            self.kick = {"start": now}
        return c

    # ---------------------------------------------------------------- every tick

    def get_output(self, packet):
        if not packet.balls or self.index >= len(packet.players):
            return flat.ControllerState()
        now = packet.match_info.seconds_elapsed
        car = packet.players[self.index]
        team = car.team
        own_dir = 1.0 if team == 1 else -1.0  # orange defends +y
        bx, by, bz, vx, vy, vz = self.ball_seen(now, packet.balls[0])
        speed = math.sqrt(vx * vx + vy * vy + vz * vz)
        p = car.physics.location

        if self.jump:
            return self.jumping(now, car)

        phase = packet.match_info.match_phase
        if phase == flat.MatchPhase.Kickoff or (abs(bx) < 5 and abs(by) < 5 and speed < 5):
            return self.kickoff(now, car, bx, by)
        self.kick = None

        if car.air_state != flat.AirState.OnGround:
            return self.keep_level(car, flat.ControllerState(throttle=1.0))

        last_team, last_t = None, -1.0
        for pl in packet.players:
            if pl.latest_touch is not None and pl.latest_touch.game_seconds > last_t:
                last_t, last_team = pl.latest_touch.game_seconds, pl.team
        heading = ball_heading(own_dir, vy, speed, last_team, team)

        home_y = own_dir * (GOAL_Y - 260.0)
        boost_ok = self.rng.random() < self.level["boost"] or abs(p.y - home_y) > 3000.0

        if heading == 1:
            ex, ez, t_goal = entry_point(own_dir, bx, by, bz, vx, vy, vz)
            # a new, slightly wrong idea of the spot now and then (the weaker levels)
            if now - self.err_at > 0.6:
                self.err_at = now
                self.keeper_err = self.rng.uniform(-1.0, 1.0) * self.level["pos_err"]
            kx = clamp(ex + self.keeper_err, -GOAL_HALF_W + 60.0, GOAL_HALF_W - 60.0)

            # challenge: a low ball we can meet well before our goal, head on
            dist_ball = math.hypot(bx - p.x, by - p.y)
            between = (by - p.y) * own_dir < 0  # we are between the ball and our goal
            if self.level["challenge"] and between and bz < 200.0 and abs(vz) < 400.0:
                reach = 1400.0 + 900.0 * (self.level["challenge"] - 1)
                if dist_ball < reach and t_goal > 0.9:
                    c = self.drive_to(car, bx, by, boost_ok=boost_ok)
                    if dist_ball < 260.0 and bz > 130.0:
                        self.start_jump(now, bz)
                    return c

            # keep goal: on the spot, and up at the right moment
            c = self.drive_to(car, kx, home_y, arrive=True, boost_ok=boost_ok)
            height = ez
            t_ball = abs((by - p.y) / vy) if abs(vy) > 1.0 else 99.0
            need = jump_time(height) + self.rng.uniform(-1.0, 1.0) * self.level["jump_err"]
            near_spot = abs(p.x - kx) < 220.0 and abs(p.y - home_y) < 400.0
            if height > 150.0 and near_spot and t_ball <= need:
                self.start_jump(now, height)
                return self.jumping(now, car)
            return c

        if heading == 0:
            # a slow ball nobody owns: first to touch it wins the duel
            return self.drive_to(car, bx, by, boost_ok=boost_ok)

        # the ball is on its way to their goal: home, with a big boost on the way if we are low
        if car.boost < 40:
            pad = self.nearest_big_pad(packet, car, own_dir)
            if pad is not None and abs(p.y - home_y) > 600.0:
                return self.drive_to(car, pad.location.x, pad.location.y, boost_ok=False)
        return self.drive_to(car, 0.0, home_y, arrive=True, boost_ok=boost_ok)


def level_from_args(argv):
    for i, a in enumerate(argv):
        if a == "--level" and i + 1 < len(argv):
            return argv[i + 1]
    return "medium"


if __name__ == "__main__":
    HeatseekerBot(level_from_args(sys.argv[1:])).run(wants_match_communications=False, wants_ball_predictions=False)
