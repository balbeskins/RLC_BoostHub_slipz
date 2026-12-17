# Co-op, step 2: a career together

Goal (user, 17 Dec 2026): a host shares a career, a few friends play it with them. Every friend has their own path in
it (their own player, rating, stats, contract, titles). First all in the host's org; later in different orgs.
Simple to use, built on what co-op already has (pairing code, online status, the ranked party, the match start).

## What is already there (step 1)

- The pairing: the host makes a code in a career (Social → Co-op → "Invite a player"), the friend enters it once.
  From then on both hubs find each other (Nostr relays, sealed) and link directly (UDP).
- The friend is a real player of the host's career, on the host's club (made once with the game's own makePlayer,
  `rlcCoop` on the player). The host's career is the one truth; only the host's hub writes it.
- The party (ranked): invite, answer, the party's state on every change, the friend's Rocket League state.
- A match together (ranked): the host's Rocket League is the LAN server, the friends join through the tunnel, the
  host's PC runs the bots, our BakkesMod plugin reports the scoreboard (`match.js`, `game.js`, `coop_game.cpp`).

## Step 2a: built (17 Dec 2026)

- **The friend's own path** (`career.js`, message `career:you`): the host's hub sends each friend their part of the
  career when they come online, after every day and when the career is loaded: their player (rating, potential,
  age, form, morale, wage, contract, season and career stats, titles, awards), the club with its mates (the humans
  marked), the next match and the last five results. The friend's hub keeps it with the pairing and shows it in the
  Co-op tab as "Your path", also while the host is offline ("as of …"); a new result is a notice.
- **A career party** (`party:invite` / `party:state` carry `kind`: ranked or career): the host invites a friend from
  the Co-op tab (a "Party" button on the friend's row). The party is one: the same members play ranked and the
  career's matches. At most the host and two friends, like a team in Rocket League. Joining a career party does not
  open Rocket League (a ranked party does: it plays at once).
- **The party beside the friends**: the Co-op tab (first tab of the Social panel) shows "Your party" on top: you
  (host) and every friend in it, with their Rocket League state and an "Out" button; the friend sees the host's
  party card with all mates.
- **A name without a career**: a friend with no career of their own picks the name their player gets in the host's
  career (`setName`); a career's player name is used otherwise.

Checked with two hubs on one PC (setting "This PC only (tests)"): code, online and linked, the friend's player made
on the host's club, career invite, the party on both sides, "Your path" with team and results.

## Step 2b: the career's matches together (next)

When the host plays a career match and friends of the party stand in the club's line-up, the match is played in
Rocket League together, exactly like a ranked match together:

1. Hook `main:playMatch` (around): a fixture of the user's club, a career party with friends online and ready, the
   friends' players in the line-up (`sideLineup`). Otherwise the game's own start, untouched.
2. The cars: the club's other mates and the opponents as bots, each in its car at its strength (the game's own
   `botCarFor`, as ranked does); the humans: the host and the friends.
3. The start: `M.hostMatch` (game -> lobby -> joining -> bots -> kickoff), the friends get `match:join`.
4. The result: our plugin's `coop-result` (every player's line, the score) -> a result file in the game's format
   (as sim-rest's `resultFile`) -> the game's own result path (`tryApplyResultFile`, `readMatchResult` answered once).
   The game then plays on the series as after any game (the next game starts the same way).
5. The friends get `match:result` and, after the day, their new path.
6. A friend who drops out: the start goes on with a bot in their place (they count as not played).

Needs a live test with a real second PC (two Rocket Leagues on one PC share BakkesMod's data folder).

## Later

Different orgs (each friend their own club, matches between the humans), the friend's own inbox and offers in the
host's world, more than three humans in a club (rotation).
