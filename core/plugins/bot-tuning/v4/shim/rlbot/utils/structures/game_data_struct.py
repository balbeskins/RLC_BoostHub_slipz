"""RLBot v4's game data (GameTickPacket, FieldInfoPacket) as plain objects, filled from RLBot v5's messages.

A v4 bot reads the same names it always did (packet.game_cars[i].physics.location.x, packet.game_info.is_round_active,
field_info.boost_pads[i].is_full_boost, ...). Only reading is supported: v4's ctypes arrays were written by the
framework, never by a bot. Arrays are plain lists of v4's fixed lengths, so slicing and indexing behave the same.

v5 -> v4, where they differ:
  air_state OnGround            -> has_wheel_contact
  has_double_jumped/has_dodged  -> double_jumped (v4 set it for both)
  demolished_timeout > 0        -> is_demolished
  player_id                     -> spawn_id
  match_phase Kickoff, Active   -> is_round_active; Countdown, Kickoff -> is_kickoff_pause; Ended -> is_match_ended
  each car's latest_touch       -> the ball's latest_touch (the newest of them)
"""

MAX_PLAYERS = 64
MAX_TEAMS = 2
MAX_BOOSTS = 50
MAX_GOALS = 200
MAX_NAME_LENGTH = 32
MAX_TILES = 200


class Vector3:
    __slots__ = ("x", "y", "z")

    def __init__(self, x=0.0, y=0.0, z=0.0):
        self.x, self.y, self.z = float(x), float(y), float(z)


class Rotator:
    __slots__ = ("pitch", "yaw", "roll")

    def __init__(self, pitch=0.0, yaw=0.0, roll=0.0):
        self.pitch, self.yaw, self.roll = float(pitch), float(yaw), float(roll)


class Physics:
    __slots__ = ("location", "rotation", "velocity", "angular_velocity")

    def __init__(self, location=None, rotation=None, velocity=None, angular_velocity=None):
        self.location = location or Vector3()
        self.rotation = rotation or Rotator()
        self.velocity = velocity or Vector3()
        self.angular_velocity = angular_velocity or Vector3()


class ScoreInfo:
    __slots__ = ("score", "goals", "own_goals", "assists", "saves", "shots", "demolitions")

    def __init__(self):
        self.score = self.goals = self.own_goals = self.assists = self.saves = self.shots = self.demolitions = 0


class BoxShape:
    __slots__ = ("length", "width", "height")

    def __init__(self, length=118.0, width=84.2, height=36.2):
        self.length, self.width, self.height = float(length), float(width), float(height)


class SphereShape:
    __slots__ = ("diameter",)

    def __init__(self, diameter=182.5):
        self.diameter = float(diameter)


class CylinderShape:
    __slots__ = ("diameter", "height")

    def __init__(self, diameter=0.0, height=0.0):
        self.diameter, self.height = float(diameter), float(height)


class CollisionShape:
    __slots__ = ("type", "box", "sphere", "cylinder")
    BOX, SPHERE, CYLINDER = 0, 1, 2

    def __init__(self):
        self.type = 1
        self.box = BoxShape()
        self.sphere = SphereShape()
        self.cylinder = CylinderShape()


class Touch:
    __slots__ = ("player_name", "time_seconds", "hit_location", "hit_normal", "team", "player_index")

    def __init__(self):
        self.player_name = ""
        self.time_seconds = 0.0
        self.hit_location = Vector3()
        self.hit_normal = Vector3()
        self.team = 0
        self.player_index = 0


class DropShotInfo:
    __slots__ = ("absorbed_force", "damage_index", "force_accum_recent")

    def __init__(self):
        self.absorbed_force = 0.0
        self.damage_index = 0
        self.force_accum_recent = 0.0


class PlayerInfo:
    __slots__ = ("physics", "score_info", "is_demolished", "has_wheel_contact", "is_super_sonic", "is_bot", "jumped", "double_jumped",
                 "name", "team", "boost", "hitbox", "hitbox_offset", "spawn_id")

    def __init__(self):
        self.physics = Physics()
        self.score_info = ScoreInfo()
        self.is_demolished = False
        self.has_wheel_contact = True
        self.is_super_sonic = False
        self.is_bot = True
        self.jumped = False
        self.double_jumped = False
        self.name = ""
        self.team = 0
        self.boost = 0
        self.hitbox = BoxShape()
        self.hitbox_offset = Vector3()
        self.spawn_id = 0


class BallInfo:
    __slots__ = ("physics", "latest_touch", "drop_shot_info", "collision_shape")

    def __init__(self):
        self.physics = Physics()
        self.latest_touch = Touch()
        self.drop_shot_info = DropShotInfo()
        self.collision_shape = CollisionShape()


class BoostPadState:
    __slots__ = ("is_active", "timer")

    def __init__(self, is_active=True, timer=0.0):
        self.is_active, self.timer = bool(is_active), float(timer)


class TileInfo:
    __slots__ = ("tile_state",)

    def __init__(self):
        self.tile_state = 0


class TeamInfo:
    __slots__ = ("team_index", "score")

    def __init__(self, team_index=0, score=0):
        self.team_index, self.score = int(team_index), int(score)


class GameInfo:
    __slots__ = ("seconds_elapsed", "game_time_remaining", "is_overtime", "is_unlimited_time", "is_round_active", "is_kickoff_pause",
                 "is_match_ended", "world_gravity_z", "game_speed", "frame_num")

    def __init__(self):
        self.seconds_elapsed = 0.0
        self.game_time_remaining = 0.0
        self.is_overtime = False
        self.is_unlimited_time = False
        self.is_round_active = False
        self.is_kickoff_pause = False
        self.is_match_ended = False
        self.world_gravity_z = -650.0
        self.game_speed = 1.0
        self.frame_num = 0


class GameTickPacket:
    __slots__ = ("game_cars", "num_cars", "game_boosts", "num_boost", "game_ball", "game_info", "dropshot_tiles", "num_tiles", "teams", "num_teams")

    def __init__(self):
        self.game_cars = [PlayerInfo() for _ in range(MAX_PLAYERS)]
        self.num_cars = 0
        self.game_boosts = [BoostPadState() for _ in range(MAX_BOOSTS)]
        self.num_boost = 0
        self.game_ball = BallInfo()
        self.game_info = GameInfo()
        self.dropshot_tiles = [TileInfo() for _ in range(MAX_TILES)]
        self.num_tiles = 0
        self.teams = [TeamInfo(0), TeamInfo(1)]
        self.num_teams = 2


class BoostPad:
    __slots__ = ("location", "is_full_boost")

    def __init__(self, location=None, is_full_boost=False):
        self.location = location or Vector3()
        self.is_full_boost = bool(is_full_boost)


class GoalInfo:
    __slots__ = ("team_num", "location", "direction", "width", "height")

    def __init__(self, team_num=0, location=None, direction=None, width=892.755, height=642.775):
        self.team_num = int(team_num)
        self.location = location or Vector3()
        self.direction = direction or Vector3()
        self.width, self.height = float(width), float(height)


class FieldInfoPacket:
    __slots__ = ("boost_pads", "num_boosts", "goals", "num_goals")

    def __init__(self):
        self.boost_pads = [BoostPad() for _ in range(MAX_BOOSTS)]
        self.num_boosts = 0
        self.goals = [GoalInfo() for _ in range(MAX_GOALS)]
        self.num_goals = 0


# ------------------------------------------------------------------ v5 -> v4


def _v(v):
    return Vector3(v.x, v.y, v.z)


def _phys(p):
    r = p.rotation
    return Physics(_v(p.location), Rotator(r.pitch, r.yaw, r.roll), _v(p.velocity), _v(p.angular_velocity))


def _phase_names(phase):
    # the enum's name without its class ("MatchPhase.Kickoff" -> "Kickoff"), whatever the flatbuffers' repr is
    return str(phase).split(".")[-1]


def packet_from_v5(p):
    """A v4 GameTickPacket from a v5 GamePacket."""
    out = GameTickPacket()
    players = list(p.players)
    out.num_cars = min(len(players), MAX_PLAYERS)
    newest = None
    for i, pl in enumerate(players[:MAX_PLAYERS]):
        c = out.game_cars[i]
        c.physics = _phys(pl.physics)
        s = pl.score_info
        c.score_info.score, c.score_info.goals, c.score_info.own_goals = s.score, s.goals, s.own_goals
        c.score_info.assists, c.score_info.saves, c.score_info.shots, c.score_info.demolitions = s.assists, s.saves, s.shots, s.demolitions
        c.is_demolished = float(pl.demolished_timeout) > 0.0
        c.has_wheel_contact = _phase_names(pl.air_state) == "OnGround"
        c.is_super_sonic = bool(pl.is_supersonic)
        c.is_bot = bool(pl.is_bot)
        c.jumped = bool(pl.has_jumped)
        c.double_jumped = bool(pl.has_double_jumped or pl.has_dodged)
        c.name = str(pl.name)
        c.team = int(pl.team)
        c.boost = int(round(float(pl.boost)))
        h = pl.hitbox
        c.hitbox = BoxShape(h.length, h.width, h.height)
        c.hitbox_offset = _v(pl.hitbox_offset)
        c.spawn_id = int(pl.player_id)
        t = pl.latest_touch
        if t is not None and (newest is None or t.game_seconds > newest[0].game_seconds):
            newest = (t, i, pl)
    balls = list(p.balls)
    if balls:
        out.game_ball.physics = _phys(balls[0].physics)
        shape = balls[0].shape
        d = getattr(shape, "diameter", None) or getattr(getattr(shape, "item", None), "diameter", None)
        if d:
            out.game_ball.collision_shape.sphere = SphereShape(d)
    if newest is not None:
        t, i, pl = newest
        lt = out.game_ball.latest_touch
        lt.player_name = str(pl.name)
        lt.time_seconds = float(t.game_seconds)
        lt.hit_location = _v(t.location)
        lt.hit_normal = _v(t.normal)
        lt.team = int(pl.team)
        lt.player_index = i
    pads = list(p.boost_pads)
    out.num_boost = min(len(pads), MAX_BOOSTS)
    for i, b in enumerate(pads[:MAX_BOOSTS]):
        out.game_boosts[i] = BoostPadState(b.is_active, b.timer)
    mi = p.match_info
    g = out.game_info
    g.seconds_elapsed = float(mi.seconds_elapsed)
    g.game_time_remaining = float(mi.game_time_remaining)
    g.is_overtime = bool(mi.is_overtime)
    g.is_unlimited_time = bool(mi.is_unlimited_time)
    phase = _phase_names(mi.match_phase)
    g.is_round_active = phase in ("Kickoff", "Active")
    g.is_kickoff_pause = phase in ("Countdown", "Kickoff")
    g.is_match_ended = phase == "Ended"
    g.world_gravity_z = float(mi.world_gravity_z)
    g.game_speed = float(mi.game_speed)
    g.frame_num = int(mi.frame_num)
    teams = list(p.teams)
    for t in teams[:MAX_TEAMS]:
        if 0 <= int(t.team_index) < MAX_TEAMS:
            out.teams[int(t.team_index)] = TeamInfo(t.team_index, t.score)
    return out


def field_info_from_v5(f):
    """A v4 FieldInfoPacket from a v5 FieldInfo."""
    out = FieldInfoPacket()
    pads = list(f.boost_pads)
    out.num_boosts = min(len(pads), MAX_BOOSTS)
    for i, b in enumerate(pads[:MAX_BOOSTS]):
        out.boost_pads[i] = BoostPad(_v(b.location), b.is_full_boost)
    goals = list(f.goals)
    out.num_goals = min(len(goals), MAX_GOALS)
    for i, gl in enumerate(goals[:MAX_GOALS]):
        out.goals[i] = GoalInfo(gl.team_num, _v(gl.location), _v(gl.direction), gl.width, gl.height)
    return out
