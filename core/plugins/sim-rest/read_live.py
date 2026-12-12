"""BoostHub - Sim the rest: read the career game that is running in Rocket League, once.

Run by the plugin with the game's own Python, which has RLBot's library. Read-only:

  1. finds the port of the hub's RLBotServer (the server the hub started the match with),
  2. connects as an observer - no agent id, so it is no player and controls no car - and says it is ready,
     the handshake RLBotServer needs before it sends game updates,
  3. reads updates until one shows a running match (at most a few seconds),
  4. disconnects, and prints one line of JSON: phase, clock, overtime, both scores and the scoreboard.

It sends no inputs, no game state, no match settings and no commands to the match.
"""
import json
import sys
import time

READ_SECONDS = 5.0
PHASES = ("Inactive", "Countdown", "Kickoff", "Active", "GoalScored", "Replay", "Paused", "Ended")


def emit(data):
    sys.stdout.write(json.dumps(data) + "\n")
    sys.stdout.flush()


def server_port(default):
    try:
        from rlbot.utils.gateway import find_server_process
        from rlbot.utils.os_detector import RLBOT_SERVER_NAME
        proc, port = find_server_process(RLBOT_SERVER_NAME)
        if proc is not None and port:
            return int(port)
    except Exception:  # noqa: BLE001 - fall back on the default port
        pass
    return default


def phase_name(flat, phase):
    for name in PHASES:
        if getattr(flat.MatchPhase, name, None) == phase:
            return name
    return str(phase)


def describe(flat, packet):
    info = packet.match_info
    goals = {int(team.team_index): int(team.score) for team in packet.teams}
    board = []
    for car in packet.players:
        s = car.score_info
        board.append({
            "name": car.name, "team": int(car.team), "bot": bool(car.is_bot),
            "goals": int(s.goals), "assists": int(s.assists), "saves": int(s.saves),
            "shots": int(s.shots), "score": int(s.score), "demos": int(s.demolitions),
        })
    return {
        "ok": True,
        "phase": phase_name(flat, info.match_phase),
        "secondsLeft": float(info.game_time_remaining),
        "overtime": bool(info.is_overtime),
        "unlimited": bool(info.is_unlimited_time),
        "blue": goals.get(0, 0),
        "orange": goals.get(1, 0),
        "players": board,
    }


def main():
    try:
        from rlbot import flat
        from rlbot.interface import RLBOT_SERVER_PORT, SocketRelay
    except Exception as e:  # noqa: BLE001
        return emit({"ok": False, "why": "rlbot", "error": str(e)})

    port = server_port(RLBOT_SERVER_PORT)
    relay = SocketRelay("", connection_timeout=3)
    try:
        relay.connect(wants_match_communications=False, wants_ball_predictions=False,
                      close_between_matches=True, rlbot_server_port=port)
        relay.send_msg(flat.InitComplete())
    except Exception as e:  # noqa: BLE001
        return emit({"ok": False, "why": "connect", "error": str(e), "port": port})

    found = None
    error = None
    try:
        relay.socket.settimeout(2.0)
        deadline = time.time() + READ_SECONDS
        while found is None and time.time() < deadline:
            message = flat.CorePacket.unpack(relay.read_message()).message
            if isinstance(message, flat.GamePacket) and message.teams \
                    and message.match_info.match_phase != flat.MatchPhase.Inactive:
                found = message
    except Exception as e:  # noqa: BLE001
        error = str(e)
    finally:
        try:
            relay.disconnect()
        except Exception:  # noqa: BLE001
            try:
                relay.socket.close()
            except Exception:  # noqa: BLE001
                pass

    if found is None:
        return emit({"ok": False, "why": "read" if error else "nopacket", "error": error})
    emit(describe(flat, found))


if __name__ == "__main__":
    main()
