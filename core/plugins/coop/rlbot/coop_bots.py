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
    start_in_running_lobby(sm, Path(spec["serverPath"]), config)
    print("[co-op] the bots are in", flush=True)
    return 0


def start_in_running_lobby(sm, server_path, config, wait_s=30.0):
    """The bots into the lobby that runs now, never a new match over it.

    RLBot's ContinueAndSpawn loads a new map when it sees no running match: champ's lobby (4 s old, the match not
    under way yet) was replaced and the friend in it was thrown out ("Connection to the game lost", Error 42). So
    first wait until RLBot sees the lobby as a running match (its phase not Inactive or Ended); if it never does,
    stop with that reason instead of starting one.
    """
    import time

    import rlbot.flat as flat
    from rlbot.interface import MsgHandlingResult
    from rlbot.managers import MatchManager

    port = sm.start_server_ourselves(server_path)
    mm = MatchManager(server_path)
    mm.rlbot_server_port = port
    idle = {flat.MatchPhase.Inactive, flat.MatchPhase.Ended}
    try:
        mm.connect(wants_match_communications=False, wants_ball_predictions=False, close_between_matches=False)
        relay = mm.rlbot_interface
        end = time.monotonic() + wait_s
        seen = None
        while mm.packet is None or mm.packet.match_info.match_phase in idle:
            if mm.packet is not None and seen is None:
                seen = str(mm.packet.match_info.match_phase).removeprefix("MatchPhase.")
                print(f"[co-op] the lobby is not under way yet ({seen}): waiting for it", flush=True)
            if time.monotonic() > end:
                phase = "none" if mm.packet is None else str(mm.packet.match_info.match_phase).removeprefix("MatchPhase.")
                raise RuntimeError(f"the lobby is no running match for RLBot after {wait_s:.0f}s (phase {phase}); not starting one over it")
            if relay.handle_incoming_messages(blocking=False) == MsgHandlingResult.TERMINATED:
                raise ConnectionError("RLBot disconnected before it saw the lobby")
            time.sleep(0.02)
        if seen is not None:
            print("[co-op] the lobby runs now", flush=True)
        mm.start_match(config, wait_for_start=False, ensure_server_started=False)
        sm.wait_for_match(mm)
        print("[career] match started", flush=True)
    finally:
        try:
            mm.disconnect()
        except OSError:
            pass
        finally:
            if mm.rlbot_interface.socket is not None:
                mm.rlbot_interface.socket.close()


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as exc:  # noqa: BLE001
        print(f"[co-op] bots failed: {exc!r}", file=sys.stderr, flush=True)
        sys.exit(1)
