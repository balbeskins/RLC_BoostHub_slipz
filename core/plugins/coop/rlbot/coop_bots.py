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
import re
import subprocess
import sys
import tempfile
import time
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

    # RLBot's server first, reading what it says: it has to know the lobby's map before the bots are sent
    server_path = Path(spec["serverPath"])
    port, seen_map = start_server_watching(sm, server_path)
    # the lobby's own map (the career game's arena): RLBot keeps a match only when the map is the one running,
    # a different one it loads anew, over the lobby (champ's lobby was replaced: the script always said Stadium_P)
    lobby_map = seen_map or str(spec.get("map") or "Stadium_P")
    print(f"[co-op] the lobby's map for RLBot: {lobby_map}", flush=True)

    config = flat.MatchConfiguration(
        launcher=flat.Launcher.NoLaunch,
        auto_start_agents=True,
        # no pause of RLBot's while the bots load: the hub waits for them itself (the relays' "bot-ready") before
        # its kickoff, and RLBot's pause came after that kickoff and held the clock (seen live: paused 4 s after the start)
        wait_for_agents=False,
        game_map_upk=lobby_map,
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
    start_in_running_lobby(sm, server_path, port, config)
    print("[co-op] the bots are in", flush=True)
    return 0


MAP_INFO = re.compile(r"Got map info for (\S+)")


def start_server_watching(sm, server_path, wait_s=20.0):
    """RLBot's server, with its output read here: (port, the map it found the game on, or None).

    A server that runs already (from an earlier match) is used as it is: it knows the game. One started here is
    watched until it says it found the game's map ("Got map info for <map>"): sent before that, ContinueAndSpawn
    takes the game for one without a match and loads a new map over the lobby. Beta.61 waited for a game packet
    instead, but RLBot sends none to a connection before it started a match itself: the wait never ended and no
    bot came (frankie's log: "phase none" after 30 s).
    """
    from rlbot.utils.gateway import find_open_server_port, find_server_process
    from rlbot.utils.os_detector import RLBOT_SERVER_NAME

    existing, existing_port = find_server_process(RLBOT_SERVER_NAME)
    if existing is not None:
        for _ in range(8):
            if sm.server_listening(existing_port):
                print(f"[co-op] reusing RLBotServer on port {existing_port}", flush=True)
                return existing_port, None
            time.sleep(0.25)
        print("[co-op] ignoring an RLBotServer without a listening port", flush=True)

    port = find_open_server_port()
    # its output into a file read from here: a pipe would break when this script ends (the server and the bots go
    # on for the whole match), a file it can write into as long as it runs
    log_dir = Path(tempfile.gettempdir()) / "boosthub-coop"
    log_dir.mkdir(parents=True, exist_ok=True)
    log_path = log_dir / f"rlbotserver-{port}.log"
    print(f"[co-op] starting RLBotServer on port {port} (its output: {log_path})", flush=True)
    out = open(log_path, "w", encoding="utf-8", errors="replace")
    process = subprocess.Popen(
        [str(server_path), str(port)],
        cwd=str(server_path.parent),
        shell=False,
        stdout=out,
        stderr=subprocess.STDOUT,
        stdin=subprocess.DEVNULL,
    )
    out.close()  # the server has its own handle
    for _ in range(40):
        if process.poll() is not None:
            raise RuntimeError(f"RLBotServer exited before opening port {port} (code {process.returncode})")
        if sm.server_listening(port):
            break
        time.sleep(0.25)
    else:
        raise RuntimeError(f"RLBotServer did not open port {port}")
    # what it says, until it found the game's map (each line on to our output, the hub's log)
    end = time.monotonic() + wait_s
    shown = 0
    found = None
    while found is None:
        try:
            lines = log_path.read_text(encoding="utf-8", errors="replace").splitlines()
        except OSError:
            lines = []
        for line in lines[shown:]:
            if line.strip():
                print(line.rstrip(), flush=True)
            m = MAP_INFO.search(line)
            if m and found is None:
                found = m.group(1)
        shown = len(lines)
        if found is not None:
            break
        if process.poll() is not None:
            raise RuntimeError(f"RLBotServer ended (code {process.returncode}) before it found the game")
        if time.monotonic() > end:
            raise RuntimeError(f"RLBot did not find the game's map in {wait_s:.0f}s (is Rocket League open with RLBot's link?)")
        time.sleep(0.2)
    # a moment more: its state of the game comes with the map
    time.sleep(1.5)
    return port, found


def start_in_running_lobby(sm, server_path, port, config):
    """The bots into the lobby that runs now (ContinueAndSpawn on the lobby's own map, RLBot knowing the game)."""
    from rlbot.managers import MatchManager

    mm = MatchManager(server_path)
    mm.rlbot_server_port = port
    try:
        mm.connect(wants_match_communications=False, wants_ball_predictions=False, close_between_matches=False)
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
