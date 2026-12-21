"""BoostHub Brain, tests only: a toy model of a car, to check the controllers on synthetic states.

Not Rocket League: ground driving along the heading with RL's throttle curve, boost and turn radius; jumps and
gravity; in the air each axis (pitch, yaw, roll) turns on its own with RL's torque and damping per axis. Good enough
to see that a controller steers the right way, settles without swinging and gets to a point about on time.
"""

import math

from vec import BOOST_ACCEL, GRAVITY, JUMP_SPEED, MAX_SPEED, Vec, throttle_accel, turn_radius, wrap
from world import Car

TORQUE = (12.46, 9.11, 38.34)      # pitch, yaw, roll (rad/s^2 at full input)
DRAG = (2.80, 1.89, 4.47)
AIR_BOOST = 1058.0


class ToyCar:
    def __init__(self, x=0.0, y=0.0, z=17.0, yaw=0.0, speed=0.0, boost=100.0, pitch=0.0, roll=0.0, index=0, team=0):
        self.pos = Vec(x, y, z)
        self.vel = Vec(math.cos(yaw) * speed, math.sin(yaw) * speed, 0.0)
        self.rot = [pitch, yaw, roll]
        self.w = [0.0, 0.0, 0.0]
        self.boost = boost
        self.on_ground = z < 20.0
        self.index, self.team = index, team
        self.jump_held = 0.0
        self.jumped = False
        self.t = 0.0

    def car(self):
        return Car(self.index, self.team, pos=self.pos.copy(), vel=self.vel.copy(), rot=tuple(self.rot),
                   boost=self.boost, on_ground=self.on_ground, jumped=self.jumped)

    def step(self, c, dt=1.0 / 120.0):
        self.t += dt
        boosting = c.boost and self.boost > 0.0
        if boosting:
            self.boost = max(0.0, self.boost - 33.3 * dt)
        if self.on_ground:
            yaw = self.rot[1]
            fwd = Vec(math.cos(yaw), math.sin(yaw), 0.0)
            v = self.vel.dot(fwd)
            if c.throttle > 0.0:
                a = throttle_accel(v) * c.throttle if v >= 0.0 else 3500.0
            elif c.throttle < 0.0:
                a = -3500.0 if v > 0.0 else throttle_accel(-v) * c.throttle
            else:
                a = -525.0 * (1 if v > 0 else -1 if v < 0 else 0)
            if boosting:
                a += BOOST_ACCEL
            v = max(-MAX_SPEED, min(MAX_SPEED, v + a * dt))
            if abs(v) > 1e-6:
                rate = c.steer * abs(v) / turn_radius(v) * (1.0 if v > 0 else -1.0)
                if c.handbrake:
                    rate *= 1.6
                self.rot[1] = wrap(self.rot[1] + rate * dt)
            yaw = self.rot[1]
            self.vel = Vec(math.cos(yaw) * v, math.sin(yaw) * v, 0.0)
            if c.jump and not self.jumped:
                self.vel = self.vel + Vec(0.0, 0.0, JUMP_SPEED)
                self.on_ground = False
                self.jumped = True
                self.jump_held = 0.0
        else:
            if c.jump and self.jump_held < 0.2 and self.vel.z > 0:
                self.vel = self.vel + Vec(0.0, 0.0, 1458.3 * dt)
                self.jump_held += dt
            inputs = (c.pitch, c.yaw, c.roll)
            for i in range(3):
                self.w[i] += (TORQUE[i] * inputs[i] - DRAG[i] * self.w[i]) * dt
                self.rot[i] = wrap(self.rot[i] + self.w[i] * dt)
            if boosting:
                p, y = self.rot[0], self.rot[1]
                fwd = Vec(math.cos(p) * math.cos(y), math.cos(p) * math.sin(y), math.sin(p))
                self.vel = self.vel + fwd * (AIR_BOOST * dt)
            self.vel = self.vel + Vec(0.0, 0.0, -GRAVITY * dt)
        self.pos = self.pos + self.vel * dt
        if not self.on_ground and self.pos.z <= 17.0 and self.vel.z <= 0.0:
            self.pos = Vec(self.pos.x, self.pos.y, 17.0)
            self.vel = Vec(self.vel.x, self.vel.y, 0.0)
            self.on_ground = True
            self.jumped = False
            self.rot[0] = self.rot[2] = 0.0
            self.w = [0.0, 0.0, 0.0]
