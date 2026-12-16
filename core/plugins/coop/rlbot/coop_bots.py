"""BoostHub co-op: the host's bots into the LAN match that is running now (RLBot's ContinueAndSpawn).

    python.exe coop_bots.py <spec.json>

Run by core/plugins/coop/game.js with RL Career Hub's own Python, beside its RLBot (resources/rlbot): the server
start and the waiting are the hub's own (start_match.py), the cars are the game's own bot entries (botCarFor in the
game: the bot of each player at its strength, with its car), dressed like the game dresses them (pro_liveries.py).

Only the bots go in; the humans are already there (the host's game is the LAN server, the friend joined it through
the hub's tunnel). The host is listed as the human on blue, so RLBot leaves the host in play. The game is opened by the hub, never by this script (launcher NoLaunch), and it never closes
Rocket League or kills a process.

Spec (written by game.js):
  rlbotDir    the hub's rlbot folder (start_match.py, core/RLBotServer.exe)
  serverPath  RLBotServer.exe
  cars        [{ "type": "rlbot", "team": 0|1, "name", "botToml", "livery"? }, ...]
Exit code 0 once the bots are in, 1 on any trouble (the reason on stderr).
"""

import json
import sys
from pathlib import Path


def main():
    spec = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    rlbot_dir = str(Path(spec["rlbotDir"]).resolve())
    if rlbot_dir not in sys.path:
        sys.path.insert(0, rlbot_dir)
    import start_match as sm  # the hub's: server start, waiting for the match, liveries
    import rlbot.flat as flat
    from rlbot.config import get_human, load_player_config, load_psyonix_config

    # the pros in their own cars, as the game's own matches have them; never a reason to stop
    try:
        import pro_liveries
        spec = pro_liveries.dress(spec)
    except Exception as exc:  # noqa: BLE001
        print(f"[co-op] pro liveries skipped: {exc!r}", flush=True)

    # the host is a player of the match (blue): without a human in the list RLBot puts the local player to spectate
    players = [get_human(0)]
    for car in spec.get("cars", []):
        team = int(car.get("team", 1))
        if str(car.get("type", "rlbot")).lower() == "psyonix":
            skill = sm.enum_by_name(flat.PsyonixSkill, car.get("skill"), flat.PsyonixSkill.AllStar)
            players.append(load_psyonix_config(team, skill, car.get("name") or None))
            continue
        cfg = load_player_config(car["botToml"], team, car.get("name") or None)
        sm.apply_livery(cfg, car.get("livery"))
        players.append(cfg)
    if len(players) == 1:
        print("[co-op] no bots to bring", flush=True)
        return 0

    config = flat.MatchConfiguration(
        launcher=flat.Launcher.NoLaunch,
        auto_start_agents=True,
        wait_for_agents=True,
        game_map_upk="Stadium_P",
        player_configurations=players,
        game_mode=flat.GameMode.Soccar,
        mutators=flat.MutatorSettings(),
        existing_match_behavior=flat.ExistingMatchBehavior.ContinueAndSpawn,
        enable_state_setting=True,
        skip_replays=False,
        instant_start=False,
        freeplay=False,
        performance_monitor=flat.PerformanceMonitor.NeverShow,
        enable_rendering=flat.DebugRendering.OffByDefault,
    )
    names = ", ".join(f"{c.get('name')} ({'blue' if int(c.get('team', 1)) == 0 else 'orange'})" for c in spec.get("cars", []))
    print(f"[co-op] bringing {len(players) - 1} bot(s): {names}", flush=True)
    sm.start_managed_match(Path(spec["serverPath"]), config)
    print("[co-op] the bots are in", flush=True)
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"[co-op] bots failed: {exc!r}", file=sys.stderr, flush=True)
        sys.exit(1)
