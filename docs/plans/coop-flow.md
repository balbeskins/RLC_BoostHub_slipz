# Co-op ranked: one flow for everyone (2026-12-19)

The owner played ranked co-op with two friends and found it "freestyle": only the host saw the search and the
opponents, the game stayed behind the hub, every match restarted after about a minute, only the host had the end
menu, searching again from the game did nothing, and a friend always showed "in a match". Wanted, premium and strict:

1. Invite, party up.
2. Search: **everyone** sees the search and then the opponents (the same match screen, the friends as guests).
3. A short look at the opponents, then **everyone** is put into the game: Rocket League comes to the front on every PC.
4. The 5 minutes are played, no restart.
5. At the end **everyone** gets our end menu in Rocket League.
6. The host can search again from the game: every hub comes to the front with the search and the opponents, then the
   game comes back to the front.

## What was wrong (found 2026-12-19)

| # | Symptom | Cause | Fix |
|---|---|---|---|
| 1 | The match restarted after ~1 minute | The bots' relays wrote their own process as `pid`; the plugin's inbox reads `pid` as the game a command is for and skipped every bot-start / bot-ready (168 lay unread). The start never saw its bots loaded, waited the full 60 s while everyone played in the lobby, then reset it | `relay` field (done, a2f84bb) |
| 2 | Searching again from the game did nothing | Ranked never offered the next match in the game for co-op ("a hold without an offer: ignored") | Offer it to the host; the friends' end menu waits for the host |
| 3 | Searching again from the hub was refused | A friend on the end screen of the match counts as "still in a game" (coopGame) | The plugin says "the match is over"; that counts as ready |
| 4 | A friend always "in a match" | A late stage message after the result made a new match on the friend's side that nobody cleared | Finished matches are remembered; their stages are ignored |
| 5 | Only the host saw search and opponents | The friends got the phase as a word only | The host sends the match (opponents, chances, stakes, times); the friends' ranked screen shows it as a guest |
| 6 | The game stayed behind the hub | Only the host's own launch brought it forward | Kickoff: Rocket League to the front on every PC (keep-rl-open's focus) |
| 7 | End menu only for the host | The friend's plugin never got the menu's settings | The friend's hub sends them when it joins |
| 8 | Searching from the game: the hub stays behind | The solo way keeps the hub behind the game | Co-op: every hub comes to the front for the search, the game again at kickoff |
| 9 | A friend on the end screen could not join the next lobby | The join waits for the menu or free play | A match that is over may be left for the next lobby (as the host already does) |

## The flow, step by step

| Step | Host | Friends |
|---|---|---|
| Search | Match screen "searching" (clock) | Hub to the front, the same screen as a guest, the host's clock |
| Found | Opponents, chance, stakes, countdown | The same, "the host starts it" |
| Start | Steps: lobby, joining, bots, kickoff | The same steps |
| Kickoff | Rocket League to the front | Rocket League to the front |
| End | Our end menu, "hold to search again" | Our end menu, "waiting for the host" |
| Search again | Hold in the game: hub to the front, search | Hub to the front, guest search |
