"""Ranked match events from one RLBot observer. Only write on a stat change."""
import json
import math
import os


class Timeline:
    def __init__(self, path):
        self.path = path
        self.events = []
        self.previous = {}
        self.ot = False
        self.speed = None
        self.assists = {}
        self.elapsed = 0

    def observe(self, packet, active):
        info = packet.match_info
        remaining = abs(info.game_time_remaining)
        ot = info.is_overtime
        # Before the first kickoff some packets still carry a zero clock.
        if ot or remaining or self.elapsed or active:
            self.elapsed = max(self.elapsed, 300 + remaining if ot else 300 - remaining)
        before = len(self.events)
        if ot and not self.ot:
            self.events.append(dict(kind="OT", at=300))
            self.ot = True
        changed = []
        slots = [0, 0]
        for i, player in enumerate(packet.players):
            team = int(player.team)
            if team not in (0, 1):
                continue
            who = dict(team=team, slot=slots[team], me=not player.is_bot, name=player.name)
            slots[team] += 1
            for stat in ("goals", "saves", "assists"):
                n = getattr(player.score_info, stat)
                key = (i, stat)
                if n > self.previous.get(key, 0):
                    changed.append((stat, who))
                self.previous[key] = n
        for stat, who in changed:
            if stat == "assists":
                self.assists[who["team"]] = (info.seconds_elapsed, who)
        dirty = False
        for stat, who in changed:
            if stat != "assists":
                goal = stat == "goals"
                self.events.append(dict(kind="Goal" if goal else "Save", at=round(self.elapsed, 2),
                                        speed=self.speed if goal else None, **who))
        for team, (stamp, who) in list(self.assists.items()):
            if info.seconds_elapsed - stamp > 2:
                del self.assists[team]
                continue
            goal = next((e for e in reversed(self.events) if e["kind"] == "Goal" and e["team"] == team), None)
            if goal and not goal.get("assist") and abs(goal["at"] - self.elapsed) < 2:
                goal["assist"] = who
                del self.assists[team]
                dirty = True
        if active and packet.balls:
            v = packet.balls[0].physics.velocity
            self.speed = round(math.hypot(v.x, v.y, v.z) * 0.036)
        if dirty or len(self.events) != before:
            tmp = self.path + "." + str(os.getpid())
            with open(tmp, "w", encoding="utf8") as out:
                json.dump(self.events, out)
            os.replace(tmp, self.path)
