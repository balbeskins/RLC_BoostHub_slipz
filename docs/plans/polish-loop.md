# Polish loop (2026-12-18)

The owner's list from 2026-12-18, worked through in order. Each item lands as its own commit with tests. Live checks
run in Rocket League on the owner's PC (allowed while they are away). Nothing is released without their yes.

Goal: a hub that feels like one product with Rocket League. Search ranked, win, search again without switching
windows; no restarts between matches; nothing else breaks (training, career matches, ranked, tournaments, Kick Off,
co-op).

## Order

1. **Party bar** (done, 9dfc56e): a friend in a co-op party sees it in Ranked's "Queue with friends" bar, the host
   of a career co-op party too.
2. **Invites fast and clear**: party messages over the direct link when it is up (relays only as fallback); one clear
   "in a party with ..." everywhere.
3. **Rocket League with the hub** (setting, on by default): RL opens when the hub starts, the way the career needs it
   (RLBot's link, Epic sign-in, no anti-cheat, BakkesMod), and stays open. No restart between matches (team-size
   restart, close after a series). Short load times, the window switches clean both ways. Map every launch and close
   path first (analysis running), then change one path at a time, each checked live.
4. **After the match**: a result screen with the stats of every player and a heatmap of where you drove (the plugin
   samples car positions during the match).
5. **Titles**: animated title styles where Rocket League allows it (in the hub: pulse, glitch, shine; in the game:
   what our plugin can draw), titles in co-op matches the same for everyone.
6. **Co-op career**: the rest (orgs, both careers).
7. **Training**: drill difficulty against match difficulty (the drills were harder than the matches), the free play
   HUD (ball touches and timer), the Training Center layout (cards, weekly objectives).
8. **SUITRIC's list**: EWC and Club Championship seasons, small creator cups; 3 players + 1 sub per team; two logos
   for custom teams; editing the premade teams and players; home blue / away orange or a team colour preference;
   bot presets (pro cars, our presets with team decals); no trades before the first split's window in a new career;
   player search by team, free agent, country; the menu's spinning car as our preset selector.
9. **Car library** (modifyapp.com designs, if allowed) and **workshop training maps** (research running).
10. **Research only**: custom car models and decals; other training maps.

## Status (end of the loop, 2026-12-18)

Done (commits on the branch, CHANGELOG.md under "not released"):
1. Party bar. 2. Party messages over the direct link. 3. Rocket League with the hub, team-size change through the menu
(no restart). 4. Match report with heatmap and every player's numbers. 5. Effects for own titles in the hub; titles in
co-op for everybody. 7. Drill times of the mates by their match strength; the free play HUD redrawn; Training Center
polish. 8. Creator cups in the circuit; three players and a sub; roster lock in a career's first season. 9. Car
designs by code and a link to Modify (no scraping: their terms); workshop maps researched. 10. Research written
(docs/research/car-designs-and-maps.md). New on top: search again from inside Rocket League after a ranked match.

Waits for an in-game test (BakkesMod 231 does not know Rocket League's 2026-12-18 build yet): the free play HUD,
Rocket League with the hub and the team-size change, the match report's sampling, the next-match notice and its key,
the drill pace in a real drill, titles in co-op (whether the game's plugin reads the file mid-match).

Left for a decision of the owner: home blue / away orange (every part that knows the user's side would change: the
forfeit, the board, the kickoff hold, the report, co-op's host team); two logos for custom teams; the menu's car as a
preset selector; EWC and Club Championship seasons as their own events; the co-op career's orgs. Already in the game:
player search by club, free agent, nation and region (Scouting → Search players); editing teams and players (World
Editor).
