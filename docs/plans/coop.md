# Co-op: playing one career together

Goal: up to 20 friends play in the host's career. One setup, once, forever. The host's career is the one truth: only
the host changes the world (editor, settings, saves); the friends play their own player in it. This plan covers
**step 1: ranked together**. Step 2 (calendar, playing each other in brackets) comes after.

Decisions (user, 16 Dec 2026):

- **No server of our own.** The hubs find each other through **public Nostr relays** (free, many, run by others):
  each hub posts where it can be reached, **encrypted** with the pairing's secret, so the relays carry only ciphertext.
  The game traffic itself goes directly from PC to PC (as in RL Duo).
- **The friend is a real player of the host's career**, on the host's team (name, picture, rating, ranked MMR, stats
  kept by the host).
- **Rebuilt inside BoostHub**: the networking in Node in the hub, the game commands in our own BakkesMod plugin
  (RLCareerCore.dll). RL Duo (`Developer\RL Duo`) stays the reference it was built from.

## What players do

**Host, once:** Social panel (△) → at the very top **Co-op** → "Mitspieler einladen" → a card with a code
(`BH-…`, copied). Send it to the friend (Discord, WhatsApp …). Up to 20 friends, one code each.

**Friend, once:** Social panel → Co-op → "Code eingeben" → paste → done. From then on the host shows at the top of
the friend's Social panel: name, career, **online / offline**.

**Every time after:** the host opens their hub → online. The friend sees it at once and can join the host's party.

**Ranked together (step 1):**

1. The host (or the friend) opens Ranked → Play. "Mit Freunden queuen" shows the co-op friends who are online.
2. Invite → the friend gets the invite (Social panel and a notice) → **Bereit**.
3. Both ready → the host presses **Matchmaking starten** → the opponents are drawn as always (MMR of the party).
4. The host's hub starts Rocket League as a LAN host with the match; the friend's hub starts Rocket League and joins
   it through the tunnel; **the host's PC runs all bots**.
5. After the match the host's ranked counts it (MMR for both, kept by the host); the friend's hub shows the result.

## The pieces

| Piece | Where | What |
|---|---|---|
| Keys and code | `core/plugins/coop/crypto.js`, `code.js` | each hub: one Nostr key (secp256k1, BIP-340 signatures). A pairing: a random 32-byte secret; the code = host's public key + pairing id + secret (base32, `BH-` groups). Everything between the two is AES-256-GCM with keys derived from the secret (HKDF). |
| Relays | `relay.js` | a small WebSocket client (TLS, RFC 6455; Node 20 has none built in) for 4–6 public relays at once; publishes and subscribes Nostr events (kind 30078, app data, replaceable per pairing). Content: encrypted JSON. |
| Presence | `presence.js` | the host posts "online" with its reachable addresses (and a heartbeat every 60 s); the friend posts its addresses; both see each other within seconds. Offline after 3 missed heartbeats. |
| Direct link | `net.js`, `link.js` | UDP: STUN (learn the public address), UPnP (ask the router for a port), IPv6, LAN; both send to all of the other's addresses at once (hole punching, no answer code needed: the relay already exchanged both sides). Then one encrypted control channel per friend (JSON messages, acks, resend). |
| Game tunnel | `tunnel.js` | as RL Duo: the friend's Rocket League joins `127.0.0.1:7777`, the packets go through the link to the host's Rocket League. |
| Game commands | `bakkesmod/src/coop_game.cpp` | host: open the LAN match (`open Stadium_P?…?Lan?Listen`), keep the humans on their team, start the round once all are in; friend: `start 127.0.0.1:7777/?Lan`; status (where, humans, bots, score). |
| Bots | host's hub, through RLBot | ContinueAndSpawn into the LAN match. **Open bug from the RL Duo test: the bots did not move.** Likely causes, in order: the match never left its warm-up state (a LAN "Playtest" lobby has no kickoff; our plugin already starts kickoffs for ranked), `GameTags=BotsNone`, the bots spawned before the round. Fix by starting the round from the plugin after the bots are in, checked live. |
| Career | `coop` main | pairing list, friends as players of the host's career (created on pairing: on the host's team), their ranked MMR in the ranked world, the party; only the host writes. |
| UI | `coop` ui, Social panel, Ranked | the Co-op entry at the top of the Social panel (invite, enter a code, the list with online dots), the party bar on Ranked → Play with remote members and **Bereit**, notices. Same look as DESIGN.md. |

## Security

- The code is the only key: whoever has it can join that career, so it is shown once and can be **revoked** by the
  host (the friend's pairing ends; a new code makes a new pairing).
- Relays see public keys, timestamps and ciphertext; no names, no addresses.
- Only packets from a paired, authenticated peer reach the game port. The friend's hub never accepts world changes;
  the host never takes the friend's word for results (the host's game counts the match).

## Status (16 Dec 2026)

Built: 1–4 below. The start of a match, as built (`core/plugins/coop/match.js`, `game.js`, `rlbot/coop_bots.py`,
`bakkesmod/src/coop*.{h,cpp}`, `core/plugins/ranked/coop.js`):

1. Both hubs open Rocket League themselves when it is closed (the game's own `anticheatClear` and `openGameInMenu`, as
   the training plugin): without anti-cheat, BakkesMod and our plugin answering, RLBot's link on. A game started by hand
   (with anti-cheat) is never closed by us: the window says to close it.
2. The friend's game is "ready" when our plugin answers in the menu or free play; the host's matchmaking waits for it.
3. Host: plugin `coop host` (`open Stadium_P?Playtest?...?GameTags=PlayerCount4?...?Lan?Listen`, **no BotsNone**,
   `bFillWithAI` off as soon as the lobby is there) -> "listening".
4. The friends get `match:join`; their hub opens the tunnel's game port and the plugin runs `start 127.0.0.1:7777/?Lan`
   -> "joined" (the friend's name in Rocket League goes back for the scoreboard). The host's plugin keeps humans on blue.
5. RLBot brings the bots into the lobby (`ContinueAndSpawn`, the game's own `botCarFor` entries: each bot at its
   ranked strength, in its car); the host waits for the plugin's bot count.
6. Plugin `coop start`: `SetScoreAndTime(0, 0, 300 s, restart round)`: everyone at kickoff, 0:0, the full clock; the
   numbers from before (the host drove alone while the others came) are taken off the result.
7. The match end (`EventMatchEnded`): `coop-result` with every player's line -> ranked counts it for everyone.

**The bots that stood still (RL Duo)**: most likely `GameTags=BotsNone` (it sets the game's bot skill to none). The
lobby has no such tag now; the explicit kickoff (6) also rules out a lobby stuck before its first round. To check in
the first live test; `coop start` takes `how: "round" | "countdown"` as fallbacks without a new DLL.

Left: 5 (live tests with the user and a friend).

## Order of work

1. **Offline-testable core**: crypto (BIP-340 with test vectors, AES-GCM), code, relay client against a local fake
   relay, presence, UDP link and tunnel on 127.0.0.1 (as RL Duo's tests), the protocol. All with `node --test`.
2. **UI**: Co-op entry and cards in the Social panel, pairing on both sides, online status.
3. **Career**: the friend as a player of the host's team, ranked MMR, party with remote members, ready, search.
4. **Game**: commands in the BakkesMod plugin (build the DLL), host and join, bots and the round start.
5. **Live tests with the user and a friend** (asked before every match; Bo1): pairing, online, party, one ranked match.

## Not in step 1

The calendar together, matches against each other in the bracket, the friend's own social life in the host's world,
more than one human team.
