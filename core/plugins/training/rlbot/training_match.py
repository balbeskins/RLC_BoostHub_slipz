"""BoostHub training: a Heatseeker match against one bot, or free play, started through RLBot.

    python.exe training_match.py <spec.json>

mode "heatseeker" (the default): a Heatseeker match, watched to the end. mode "freeplay": free play on its own
(the training plugin counts it through our BakkesMod plugin); this script ends once it has loaded.

Run with RL Career Hub's own Python, beside its RLBot (resources/rlbot): the server, the match start and the
waiting are the hub's own (start_match.py), only the match is ours - Rocket League's Heatseeker mode, you (blue)
against one bot (orange). It never closes Rocket League and never kills a process.

Spec (written by core/plugins/training/main.js):
  rlbotDir    the hub's rlbot folder (start_match.py, core/RLBotServer.exe)
  serverPath  RLBotServer.exe
  launcher    Steam | Epic
  map         the arena (Stadium_P)
  mode        heatseeker | freeplay
  bot         {"type": "psyonix", "skill": "Pro"} or {"type": "rlbot", "botToml": "...", "name": "..."}
  out         the result file: {"v": 1, "completed", "for", "against", "seconds", "overtime", "error"}
  live        the live file, renewed about twice a second: {"v": 1, "stage", "for", "against", "left"}

The result is written once, when the match has ended (completed true), or when the game or RLBot went away
before that (completed false).
"""

import json
import os
import sys
import time
from pathlib import Path


def write(path, value):
    if not path:
        return
    try:
        tmp = path + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(dict(value, v=1, at=time.time()), f)
        os.replace(tmp, path)
    except OSError:
        pass


def main():
    spec = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    out, live = spec.get("out"), spec.get("live")
    result = {"completed": False, "for": 0, "against": 0, "seconds": 0, "overtime": False, "error": None}
    write(live, {"stage": "starting", "for": 0, "against": 0, "left": None})
    try:
        rlbot_dir = str(Path(spec["rlbotDir"]).resolve())
        if rlbot_dir not in sys.path:
            sys.path.insert(0, rlbot_dir)
        import start_match as sm  # the hub's: server start, waiting for the match
        import rlbot.flat as flat
        from rlbot.config import get_human, load_player_config, load_psyonix_config
        from rlbot.interface import MsgHandlingResult
        from rlbot.managers import MatchManager

        freeplay = spec.get("mode") == "freeplay"
        bot = spec.get("bot") or {}
        players = [get_human(0)]
        if freeplay:
            pass
        elif str(bot.get("type", "psyonix")).lower() == "psyonix":
            skill = sm.enum_by_name(flat.PsyonixSkill, bot.get("skill"), flat.PsyonixSkill.Pro)
            players.append(load_psyonix_config(1, skill, bot.get("name") or None))
        else:
            players.append(load_player_config(bot["botToml"], 1, bot.get("name") or None))

        config = flat.MatchConfiguration(
            launcher=sm.enum_by_name(flat.Launcher, spec.get("launcher", "Steam"), flat.Launcher.Steam),
            auto_start_agents=True,
            wait_for_agents=True,
            game_map_upk=spec.get("map", "Stadium_P"),
            player_configurations=players,
            game_mode=flat.GameMode.Soccar if freeplay else flat.GameMode.Heatseeker,
            freeplay=freeplay,
            skip_replays=True,
            instant_start=False,
            mutators=flat.MutatorSettings(
                match_length=sm.enum_by_name(flat.MatchLengthMutator, spec.get("matchLength", "FiveMinutes"), flat.MatchLengthMutator(0)),
            ),
            existing_match_behavior=flat.ExistingMatchBehavior.Restart,
            enable_state_setting=False,
            performance_monitor=flat.PerformanceMonitor.NeverShow,
            enable_rendering=flat.DebugRendering.OffByDefault,
        )

        server = Path(spec["serverPath"])
        print(f"[training] starting via {server}", flush=True)
        port = sm.start_server_ourselves(server)
        mm = MatchManager(server)
        mm.rlbot_server_port = port
        mm.connect(wants_match_communications=False, wants_ball_predictions=False, close_between_matches=False)
        mm.start_match(config, wait_for_start=False, ensure_server_started=False)
        sm.wait_for_match(mm)
        print("[training] match started", flush=True)
        if freeplay:
            result["completed"] = True
            try:
                mm.disconnect()
            except OSError:
                pass
            write(out, result)
            print("[training] free play is up", flush=True)
            return

        relay = mm.rlbot_interface
        started = time.monotonic()
        last_live = 0.0
        seen_active = False
        while True:
            if relay.handle_incoming_messages(blocking=True) == MsgHandlingResult.TERMINATED:
                result["error"] = "RLBot or the game went away before the end"
                break
            p = mm.packet
            if p is None:
                continue
            phase = p.match_info.match_phase
            teams = list(p.teams)
            gf = int(teams[0].score) if len(teams) > 0 else 0
            ga = int(teams[1].score) if len(teams) > 1 else 0
            result.update({"for": gf, "against": ga, "seconds": round(time.monotonic() - started, 1),
                           "overtime": bool(getattr(p.match_info, "is_overtime", False))})
            if phase in (flat.MatchPhase.Active, flat.MatchPhase.Kickoff, flat.MatchPhase.GoalScored):
                seen_active = True
            if phase == flat.MatchPhase.Ended and seen_active:
                result["completed"] = True
                break
            if phase == flat.MatchPhase.Inactive and seen_active:
                result["error"] = "the match was left before the end"
                break
            now = time.monotonic()
            if now - last_live > 0.5:
                last_live = now
                left = getattr(p.match_info, "game_time_remaining", None)
                write(live, {"stage": "running", "for": gf, "against": ga, "left": None if left is None else round(float(left))})
        try:
            mm.disconnect()
        except OSError:
            pass
    except Exception as exc:  # the hub reads the result; the reason goes there and to the log
        result["error"] = f"{type(exc).__name__}: {exc}"
        print(f"[training] failed: {exc!r}", flush=True)
    write(live, {"stage": "over", "for": result["for"], "against": result["against"], "left": 0})
    write(out, result)
    print(f"[training] {result}", flush=True)


if __name__ == "__main__":
    main()
