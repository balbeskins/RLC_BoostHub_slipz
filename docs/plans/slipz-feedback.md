# slipz's feedback (2026-12-18): the plan

slipz played the hub for an hour and sent two lists and screenshots. The owner answered the first list. Order the
owner set: **first every fix, then a release; then the new things, another release.** Each item: what slipz said,
the owner's answer, what we do. Status: `todo`, `doing`, `done`, `skip` (with the reason).

## Part 1: fixes (release A)

| # | From slipz | Owner | What we do | Status |
|---|---|---|---|---|
| F1 | Ranked history does not show the MMR you played at (list 1, #3) | "Insane point! Must have" | Each game in Recent games shows your MMR after it (and the change), like a tracker | done |
| F2 | Peak MMR as a rank too (list 2, #1): "peak X MMR" with "GC1 Div 2" under it | - | Peak shown with its rank label and division, every mode | done |
| F3 | Ranked season ends 1 Jan 2027; Rocket League's real one is 14 Dec 2026 (list 1, #6) | "Good point" | Season end on 14 Dec (existing careers too, without breaking a season already past that date) | done |
| F4 | German left in English settings (list 1, #8; screenshot: "ALS PROFI SPIELEN", "ARCHIV") | "Fixed" | Check it is fixed in the current build; fix what is left (section and plugin names) | done |
| F5 | No "Load" in the editor (list 1, #9) | "Good point" | Our editor saves every change at once (nothing to load); the game's own World editor is meant? Asked the owner | question |
| F6 | General settings need sections (list 1, #10) | "Search bar already added; suggestions?" | Group the general settings into sections with headers (like the plugin settings) | done |
| F7 | Editor → Ranked: the rank label squeezes into a narrow column ("Grand Champion I · Div II" on four lines) | - | Layout: label on its own line or a wider column | done |
| F8 | "Major" under a player's photo in the RLCS news card for an Open (list 1, #12) | "Hmmm..." | The game's own card (slipz saw it in his mod too; the teams carry "major": true in the game's data). Patch it from our side? Asked the owner | question |
| F9 | Buggy logos: top-left player card, "Next match", the match's scoreboard (list 1, #13) | "Good point" | In Rocket League: SVG logos (95 teams) drawn into PNGs by the hub, logos drawn in their own proportions (built, in-game check open). In the hub: the game's own cards, still to look at | doing |
| F10 | Y emojis broken (list 1, #14): use the Twemoji Mozilla font | "Good point" | No broken emoji in our texts; Windows draws newer emoji wrong or flat. Twemoji Mozilla (Apache 2.0 / CC-BY 4.0) as Y's emoji font: download needs the owner's yes | question |
| F11 | On the bench, yet told "GGs, you were the better side" (list 1, #15) | "Good point" | Match mentions only for players who played that match | done |
| F12 | Y display name: "RL Ranked Watch" ✓ in the post, plain "rlrankedwatch" in the replies (list 2, #10) | - | Replies use the account's display name and checkmark | done |
| F13 | Quick chat: the other team's bot (ARCTIC, orange) not in orange (list 2, #5) | - | The fix is in beta.64 (slipz likely had an older test ZIP); check in a match with orange bots | check |

Not in part 1 (the owner's answers): #2 the cost of "Help" (work in progress), #4 messages and the Chats button
(another branch), #7 the live preset preview in free play (Mythos), #11 the circles round the held buttons (they
show the hold, kept), #16 RLCS UI in the match (the owner works on it).

## Part 2: new things (release B)

| # | Idea | What we build | Status |
|---|---|---|---|
| N1 | Card design looks "sloppy" (list 1, #1; owner: "good point") | A calmer player card (fewer effects, clear numbers) | todo |
| N2 | House and car with a use (list 1, #5; owner: "some good ideas") | Invite team-mates home: morale and chemistry up (once a week or so) | todo |
| N3 | Own clan tag for your team (list 2, #2) | A setting on your team: a tag of your own ("AG", "ALGG"), used by your team-mates too | todo |
| N4 | Bots' quick chat a little later (list 2, #3) | A short human delay for reactions ("Nice one!" half a second after the goal), none for calls ("I got it", "Take the shot") | done in v0.2.0-beta.66 (slipz, PR #1) |
| N5 | "Sim the rest" (list 2, #4) | While watching a series: sim the remaining games | todo |
| N6 | Answer the bots' quick chat (list 2, #6) | "Nice shot!" → "Thanks!" chains; now and then a bot spams "What a save!" | done in v0.2.0-beta.66 (slipz, PR #1) |
| N7 | Faster placements (list 2, #7) | Editor → Ranked: "faster placements" (5 games, double MMR steps) | todo |
| N8 | Platforms and avatars in ranked (list 2, #8) | Each player a platform; most Steam players with a picture (our own generated pictures, nothing taken from the internet) | todo |
| N9 | Video thumbnails (list 2, #9) | A Fennec with an empty nameplate filled with the player's name, the title beside it; three for a match recap | todo |
| N10 | Your career name and picture in Rocket League (the owner's file: name override and scoreboard portrait) | In offline matches your name instead of the Epic name, your picture over the scoreboard avatar | done in v0.2.0-beta.66 (slipz, PR #1) |
## Notes

- Nothing breaks another system: each change is checked against ranked, co-op, Y and the editor (`systems as one`).
- Every new behaviour is a setting where someone might not want it.
- UI text in German and English (German with "ss"), repo text in English.
