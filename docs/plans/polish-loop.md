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

## Status

Kept in the commits and CHANGELOG.md; this list is the order.
