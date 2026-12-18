"""RLBot v4's game state classes. A bot may build them; setting the game's state is not passed on (a match of the
hub is no training ground), so they only hold what was put in."""


class Vector3:
    def __init__(self, x=None, y=None, z=None):
        self.x, self.y, self.z = x, y, z


class Rotator:
    def __init__(self, pitch=None, yaw=None, roll=None):
        self.pitch, self.yaw, self.roll = pitch, yaw, roll


class Physics:
    def __init__(self, location=None, rotation=None, velocity=None, angular_velocity=None):
        self.location, self.rotation, self.velocity, self.angular_velocity = location, rotation, velocity, angular_velocity


class BallState:
    def __init__(self, physics=None):
        self.physics = physics


class CarState:
    def __init__(self, physics=None, boost_amount=None, jumped=None, double_jumped=None):
        self.physics, self.boost_amount, self.jumped, self.double_jumped = physics, boost_amount, jumped, double_jumped


class BoostState:
    def __init__(self, respawn_time=None):
        self.respawn_time = respawn_time


class GameInfoState:
    def __init__(self, world_gravity_z=None, game_speed=None, paused=None, end_match=None):
        self.world_gravity_z, self.game_speed, self.paused, self.end_match = world_gravity_z, game_speed, paused, end_match


class GameState:
    def __init__(self, ball=None, cars=None, boosts=None, game_info=None, console_commands=None):
        self.ball, self.cars, self.boosts, self.game_info, self.console_commands = ball, cars, boosts, game_info, console_commands
