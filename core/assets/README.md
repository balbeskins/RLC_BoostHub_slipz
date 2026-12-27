# core/assets: our own pictures

Made for this project (prompts in `docs/image-prompts.md`), resized for the menu. Use them in window code with
`ctx.ui.asset("ranks/gold.png")` (or `RLC.ui.asset(...)`), which gives a file URL the game window may load.
No text in any picture: labels are set in the menu, in both languages.

| Folder | Files | Size | Use |
|---|---|---|---|
| `ranks/` | `unranked`, `bronze`, `silver`, `gold`, `platinum`, `diamond`, `champion`, `grand-champion`, `supersonic-legend` (.png) | 256², transparent | rank emblems; divisions I–III are drawn by the menu |
| `ranks/rl/` | `unranked`, `bronze-1` … `grand-champion-3` (every family with `-1`, `-2`, `-3`), `supersonic-legend` (.png) | 256², transparent | **not ours:** Rocket League's own rank emblems (© Psyonix / Epic Games, see THIRD_PARTY_NOTICES), the default; `ranks/` above is the "BoostHub (our own)" setting |
| `ranked/` | `mode-1v1`, `mode-2v2`, `mode-3v3`, `win-burst`, `loss-bg` (.jpg, 1280×853); `searching`, `rank-up`, `forfeit` (.png, 384², transparent) | | mode cards, search, result screen |
| `sections/` | `career`, `money`, `ranked`, `competitions`, `team`, `stats`, `rivals`, `titles`, `archive`, `awards`, `settings` (.jpg, 1504 wide, very wide strip) | | page header backgrounds: subject on the right, dark left for the title |
| `awards/` | `wheel`, `superwheel`, `squad`, `rookie`, `ascent`, `regional`, `savior`, `playmaker`, `striker` (.png) | 512², transparent | season award trophies |
| `lifestyle/` | homes `home-flat/house/villa`, rooms `room-setup/gym/sleep/studio/lounge`, cars `car-compact/coupe/hyper`, watches `watch-steel/gold/haute`, trips `trip-mountains/beach/world`, `donation`, investments `invest-savings/index/startup/estate`, `bets` (.png) | 384², transparent | Wealth pages |
| `wellbeing/` | `help-rest`, `help-physio`, `help-psych`, `help-holiday`, `burnout` (.png) | 384², transparent | Condition help cards |
| `misc/` | `empty`, `player-silhouette`, `fan-avatar`, `org-placeholder`, `trophy-regional`, `trophy-major`, `trophy-worlds`, `trophy-worldcup` (.png) | 384², transparent | empty states, missing photos/logos, tournament trophies |
| `tournaments/` | one mark per big competition (.svg) | 128² | written by `scripts/event-logos.js`; other events get an emblem from their name (`ctx.ui.eventLogo`) |
| `emotes/7tv/` | chat emotes (.svg) and `emotes.json` | 64² | written by `scripts/emotes.js`; own ones go into `data/emotes/` (`ctx.ui.emotes`) |
