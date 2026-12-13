# BoostHub: Changelog

All changes to BoostHub. At the top is the work currently in progress and what's planned, below that the versions.
The full feature overview is in [FEATURES.md](FEATURES.md).

---

## 🛠️ In Progress

Currently being built as built-in plugins. Each one can be switched off on its own in the settings.

**New name: BoostHub** *(done)*
- RL Career Core is now called **BoostHub**, with its own GitHub repository: https://github.com/imikwy/RLC_BoostHub (bugs and ideas as issues).
- Menu, installer and shortcut show the new name, the BakkesMod plugin from its next build on. The install folder `Documents\RL Career Core`, saves and settings stay as they are; the installer replaces old shortcuts.

**Plug and play install** *(built, one full install ran on the dev PC; a fresh PC, a modded hub and a PC without BakkesMod not tested yet)*
- One double-click on `Install.bat`, no questions: it finds RL Career Hub by itself (registry, shortcuts, the usual folders, every drive), waits until the hub is closed, uses a clean backup if another mod changed the hub, takes over your saves, turns every plugin on (new installs only), sets up the BakkesMod plugin (only while Rocket League is closed; without BakkesMod the install still works), starts BoostHub and closes after a countdown. Messages in German or English; the window stays open only on errors.
- Started from inside the ZIP, it says to unpack first. Shortcut, launchers and release ZIP are named **RLC BoostHub** (`RLC-BoostHub-v<version>.zip`).
- Fixed: repair and in-game update of a release install deleted the core; the game did not start after an update.

**Automatic updates** *(built and tested in code, the download tried against GitHub; the first real update comes with the next beta)*
- BoostHub updates itself from the GitHub releases: a little after the start it looks for a newer version, downloads **only the parts that changed** (a single plugin, the pictures, the system), checks every file (SHA-256) and puts them in at the next start, before anything is loaded. If anything goes wrong, everything is put back and BoostHub starts as before.
- Bottom left shows what is going on: looking for updates, downloading with progress, "ready: restart", and after the restart "BoostHub x is installed". Settings → Updates has the same with a controller, plus **Check now**.
- Your choice: **Automatic updates** and **Beta versions too** in the setup (new step "Updates") and under Settings → Updates. Off, BoostHub never asks GitHub by itself. The setup holds the first check until you have decided. Saves and settings are never touched; a developer install never updates itself.

**Career settings and a settings search** *(built, tests pass; not seen in the hub yet)*
- New plugin **Karriere-Einstellungen / Career settings**: change your career's **difficulty**, **series length**, **bot system** and **match length** at any time under Settings, no new career and no editing the save. It uses RL Career Hub's own code for the change (future series get their new length, a series under way stays). Kick Off keeps its own choices.
- **Match length 1, 2, 3, 4, 5, 10 or 20 minutes**, also mid season for the next matches, and if you like separately for **ranked** and for **tournaments** (hosted, EWC). Rocket League's bot matches know only 5, 10 and 20 minutes: shorter ones start as 5 minutes and our BakkesMod plugin sets the clock at kickoff.
- **Search** at the top of the settings page: finds a setting by its name, description, plugin or choices, in German or English, umlauts and case ignored.

**New scoreboard in the match** *(built, self test and tests pass; not seen in a match yet)*
- Three designs for the board at the top of the match: **Esports Pro**, **Minimal Broadcast** and **Cyber Tournament**, with team names, logos and colours from your career, the clock, the series (game 3 of a Bo5, games won) and the competition.
- Car presets settings, section Rocket League → **Scoreboard in the match**: Automatic (Majors and Worlds Pro, opens and cups Cyber, the rest Minimal), one of the three, or the game's own. Needs the BakkesMod plugin; applies from the next match.
- Rocket League's own scorebug cannot be switched off, so the new board is drawn over it.
- Ranked shows Blue against Orange and "RANKED 2V2" (no clubs: it is solo queue); Kick Off shows your two clubs.

**First-run setup** *(built and tested in code; not checked in the hub yet)*
- On the first start a full-screen guide opens over the main menu and explains, step by step and in plain words, what BoostHub needs and why: Rocket League, BakkesMod, RL Career Hub's and BoostHub's parts in BakkesMod, the bots, the plugins and your saves.
- It checks each one itself and repairs or installs with one click where it can (only while Rocket League is closed); "Turn all on" switches on every plugin. For BakkesMod itself it opens the download page.
- Help with **"BakkesMod did not connect to this game"**: BakkesMod not injected, plugins not loaded, RCON off, the RCON port held by another program, a DLL quarantined by the antivirus, BakkesMod out of date for this Rocket League build.
- Ends with what works, what is missing and what that means. Again any time: Settings → Setup → **Run setup again**. Controller: ○/B back, L1/R1 step by step.
- For plugin developers: new setting type `"action"`, a button that calls one of the plugin's actions.

**Your say in the team** 👤 *(built and tested in code; not checked in game yet)*
- **Propose roster changes as a player**, in the coach chat (new "Team" category) and in a teammate's or another club's player profile: start a bench player (instead of whom, or let the coach decide), bench a starter, sign a player, let a player go.
- **The coach decides** by his trust in you, your standing in the squad, the rating gap, your chemistry with both players, their mood, the dressing room and his own style and favourites. Asking too often counts against you. He answers in the chat with the reason that decided it.
- **A yes changes his pick** for two series (or one series as a trial). Afterwards he judges it by the results: you were right (trust up) or not (trust down).
- **The org answers signings and departures** after a few days in the chat and the inbox. A yes is a real transfer (fee from the club budget, or a release to free agency); a shut window, the budget or a thin squad say no.
- **Everyone feels it:** morale of the players in and out, what they think of you (and so your chemistry), their friends in the squad, news, the career timeline and Y posts from the players involved. How open the coach is: Strict / Normal / Open (Plugins → Your say in the team).

**Chat choices as a compact menu** *(built; not checked in game yet)*
- The coach and agent chats no longer show four or five big buttons: a row of categories (Playing time, Team, Goals, Contract & pay, Market, Future, Agent) and slim action rows below it. Left/right on the categories switches at once, down goes into the actions, A / Enter sends; mouse and keyboard work the same. Few choices (an answer he waits for, the reasons for playing time, a player's replies as a manager) are a flat list of the same slim rows.

**In-game notices** *(built, self test passed; not checked in game yet)*
- The forfeit notice, the forfeit offer in the pause and the kickoff hold are now plain, slightly bolder text with a soft shadow, without the dark box, centred right under the scoreboard by default.
- New setting **Notices in the match** (Plugins → Car presets): top left, top centre, top right, middle left, middle right, bottom left, bottom centre, bottom right. Applies at once, also during a match. (The bots' quick chat at the top left is Rocket League's own chat feed and cannot be moved.)

**Kick Off: mode and series right on the screen** *(built and tested in code; mode checked live with a 1v1, series not checked in game yet)*
- The hub plays Kick Off as 1v1 and 2v2 by itself (its "Team size" setting); until now the switch sat only behind "Change" in the match settings. Now **Mode ◀ 3v3 ▶** sits under the clubs above the difficulty, and the match preview has ◀ ▶ on its "Team size" row, with the hub's note that 1v1 and 2v2 need the community bots. Controller, keyboard and mouse.
- **Series length** the same way: **Series ◀ Best of 5 ▶** under the clubs and ◀ ▶ on the preview's "Series length" row: single game, Bo3, Bo5 or Bo7, for every mode. The hub keeps it on the match and plays, counts and shows the series by itself.
- The hub picks the starters: the best-rated players of each club, your own player stays among them. Who plays is changed in Team management as before. 1v1/2v2 run in Rocket League with the hub's community bots (RLBot), with its own result screen and stats.

**Career home fits the window again** *(built; not checked in game yet)*
- The home no longer scrolls: it is exactly one window high, the hero gives up room for the cards, and 1600x900 and 1366x768 get tighter sizes.
- Fixed: loading a career could open a screen by itself: the match simulation on a match day, the calendar. Clicks or Enter given while the save loaded (a double or triple click, Enter once more because the load takes long) piled up and landed on the career's first screen. The core now leaves out clicks, Enter / Space and the controller's ✕ □ △ while a save loads, for a short moment after the screen switches (start menu, career, Kick Off), and every press that began before the switch. Plugins can ask for the same with `ctx.ui.holdInput()`.

**Host a tournament, redesigned** *(built, checked in a browser mock-up at 1366x768 and 1920x1080; not checked in the hub yet)*
- **Templates as a carousel:** big cards side by side, the middle one full size. Each card shows the trophy, prestige stars, the prize pool, teams and team size, LAN with venue or Online, and the format at a glance. Left/right (controller, arrow keys, the round buttons or the dots) moves to the next template; A / Enter or a click on the middle card picks it.
- **The later steps in the same style:** a step rail, a title and one plain sentence per step, large choice tiles with a short hint, Bo1–Bo7 bars, a big prize pool, two columns where there is room, and a sidebar "Your picks" where each line jumps back to its step.
- Fixed: the bracket columns of hosted tournaments and the EWC now get their width (a style variable was never applied).

**Ranked** *(built, one 1v1 played in game; countdown, kickoff hold and forfeits in game not tested yet)*
- **Own ranked** 1v1, 2v2, 3v3 against bots at rank strength, measured against the top of the leaderboard and your difficulty level. Every bot has its **form of the day** per match.
- **Top 100–200 very hard:** a flat curve at the top and "thin air" (less MMR per win, bigger losses).
- **Match found** like the Kick Off screen, with a countdown: Rocket League starts by itself. **The first kickoff waits** until you press a button in game.
- **Own results screen** without team names; in Rocket League, player names are shown instead of clubs.
- **Opponents forfeit** (ranked only): depending on the deficit, time, strength and head; in 2v2/3v3 the team votes.
- **Rare, fitting ranked posts.**

**Creators of the scene** *(built and tested in code; not checked in game yet)*
- **One list of creators for every feature:** about 57 Rocket League creators and variety streamers in one file, `core/data/creators.json` (name, Y handle, Twitch / YouTube / TikTok, followers, style, rank, mainly RL or variety, region). Edit it freely; the core checks every field and skips what it cannot use. Plugins read it as `ctx.career.creators`.
- **Creators in ranked:** now and then a creator whose rank fits your MMR is on the other team, marked CREATOR with their platform and followers. Variety streamers and newcomers turn up in the lower ranks, the Rocket League creators near the top. How often: Off / Rarely / Now and then / Often (Plugins → Ranked).
- **They react on Y:** after a ranked game against them, when you reach Grand Champion or Supersonic Legend, the top 100 / top 10 / #1, win a title or an award. In their own style and platform ("this is going in the next video", "chat saw everything"), in English and German, only friendly banter about the game. At most one creator post a day.
- **Replies have a person behind them:** what a creator thinks of you is their own relationship, it moves with your answers and your games against them.
- **Elsewhere too:** beating a very big creator brings a news item and a few followers; creators who like you can host your tournaments.

**World stats** *(built and tested in code; not checked in game yet)*
- **One leaderboard for every region** (Stats → World stats): goals, assists, saves, shots, MVPs, games and wins; all regions or one; this season or the whole career; totals or per game (from a third of the most games played; wins per game is the share of series won). Retired players are marked, free agents count for their region (from their nationality, with the game's own table).
- **Player search** across the whole world by name, club or nation, also for players without games.
- **A profile per player:** photo (Liquipedia pack or your own picture), club, region, age, rating, every number with per game and the place in the world and the region, every season as a bar, titles grouped by kind with their years, and what the other features know: season awards, places in the record book, ranked MMR in 1v1/2v2/3v3.
- **Fair numbers for the other regions:** the game keeps goals, saves and MVPs only for your region and the international events; the other regions' series are results only (who won, 3-1). World stats estimates a line per player from that real result, the lineup of that season, the players' ratings and the average of the games the game did play. Always the same numbers, marked with ≈, nothing saved, can be turned off (Plugins → World stats). Other plugins read the numbers through the `region-stats` service.
- Controller, keyboard and mouse: every filter, pill and row is reachable; ○ / Esc goes back from a profile to the board.
- Inspired by the community addon *Cross Regional Stats* by Fibby; built from scratch in BoostHub's look.

**Menu** *(built, checked in the hub)*
- **Icon-only tab bar**, the active tab shows its name; a hint on hover.
- **Fast-forward on the home screen** with date and week strip; start and stop with the same button.

**Player Life & Team** *(built, loaded in game; daily routine in game not tested yet)*
- **Player condition.** Body, head and load for you and your teammates, a home screen card and its own page with history.
- **Burnout** from too much load, **get help** (rest day, sports psychologist, physio, short holiday).
- **Your condition affects the team** and **team chemistry** from games played together.

**Y (Twitter)** *(built, tested in game)*
- **Back in the game's X look**, with the real profile pictures. Every post opens its author's profile.
- **Posts without repetition**, put together from the situation, the author's character and their relationship to you (friend, rival, arch-rival).
- **More scene in the feed:** pros and teams post about other matches too. Posts about you depending on how controversial you are.
- **"Translate post"** works again, on our posts too. **"X follows you now"** from well-known pros is back.
- **Simple replies:** just the text, with small hints on the right about what it brings (+fans, +followers, −coach …). ✕ to close.
- **The "Post" window** stands out from the feed like on X; the right column is no longer cut off.
- **AI texts optional** through a local, free AI.
- **The scene is back:** other teams' results, transfers, birthdays, streams, clips, memes, about 1–3 posts a day. Posts about you leave "For you" after 7 days.
- **Replies fit the post** (around 27 situations) and texts fit the outcome (brief, clear, brush-off).

**New bots** *(built and on; a whole match ran in game without errors, the feel is yours to test)*
- **No more randomness:** the bots pick their best action instead of a random one, and there's no more random freezing. A bot gets weaker evenly, by reacting a little later.
- **One bot per player** instead of a different one at every kickoff, and first the bot that plays at the right level by itself.
- **Teammates like in a real team:** no bumping into you, leaving the ball when you're closer, boost discipline, centres and passes towards you when you're up front. Teammates are only bots trained for team play.
- **Quick chat** from teammates (Off / Little / Normal / Lots).
- **Everything adjustable** under Plugins → Bots: every rule on its own, teammate and opponent strength separately, or the old behaviour back.
- **Mates by team chemistry**, and the rival gives everything.

**Money & Life** *(built, loaded in game; weekly routine in game not tested yet)*
- **Own "Wealth" section** with an overview and a home screen card (net worth, week, next salary).
- **Home:** city apartment, house on the outskirts or villa by the lake, rent or buy, furnish rooms (gaming room, gym, bedroom, studio, lounge). Helps only a little and only when you're not doing well.
- **Investments:** savings account, world index fund, startup shares and rental apartments with rent income.
- **Betting** on other matches, with a weekly limit and a break. Never on your own team. Can be switched off.
- **Luxury:** cars, watches, trips and donations.

**New car presets** *(built, tested in game)*
- **New editor:** the car big and in 3D on the left, the parts in a menu on the right, preview as you move onto them.
- **2D pictures of the parts:** in the selection list, on the tiles on the right and as a card next to the car, read straight from your Rocket League's files. About every ninth part already has a picture (867 of 8187): Rocket League stores many parts under different names than in the shop, and some files are encrypted differently.
- **Club stickers right on the car** (84 esports designs), plus colours, paint finish and rim colour.
- **"Your car" on the home screen**, in the match preview and in Kick Off.

**Car editor in Rocket League** *(built; editor and pictures tested in game, live look on the car in freeplay not yet)*
- **Own BakkesMod plugin** "BoostHub", installs itself when Rocket League is closed (can be switched off).
- **Exact pictures of the parts:** the plugin reads the real list from the game (9383 parts) with each part's image name. That gives 4621 parts their real picture instead of 867. The remaining files are encrypted differently and still show the letters.
- **Editor in game:** "Edit in game" in the hub opens the editor in Rocket League, with search, pictures, blue and orange and saving as a preset.
- **Live on the real car:** in freeplay you see the preset in 3D on your car right away, in the showroom with an orbiting camera if you like. Before a career match, your own car comes back.

**Rivals** *(built, tested in game)*
- **Own "Rivals" tab:** rivalries (from −40 mutual, arch-rival from −70), open challenges and showmatches.
- **Challenge to a 1v1** via Y or the tab. Showmatches are simulated with the game's match model and never count for the table or season stats.

**Rocket League & menus** *(menus tested in game; posters and return to the menu can only be checked after a real series)*
- **No more restart for the next series:** the event posters stay up as long as Rocket League stays open. Only a different event poster still needs a restart.
- **Back to the career menu after the series:** as soon as the series card is over, the hub takes the foreground back (can be switched off).
- **Fixed: the game stayed behind the hub when Rocket League had to start first.** Rocket League now also comes to the front once the match is loaded, so the countdown no longer runs (and the bots no longer play) while you are still in the hub. *(tested in code; not checked in game yet)*
- **Fixed: after a series the hub flashed up and was gone again.** The hub's window was only put "on top" for a moment while Rocket League kept the focus; it now also takes the foreground itself, the way the game does at a match start. *(tested in code; not checked in game yet)*
- **Every window has a ✕** to close it with the mouse, and a click next to the window closes it too.
- **Inbox:** the chat list is as wide as the message list, previews show two lines instead of being cut off, and the open chat is marked gold instead of red. The trust display no longer sits under the ✕.
- **Agency:** the "Contract" tile now shows club, salary, length and the season's prize money instead of being empty.
- **Q/E keys** no longer land on a post's like and repost buttons.
- **Kick Off in the career look:** match preview, settings, jerseys, team management, windows and result in dark with gold, all texts readable. **Difficulty and bots** can be changed right in the match preview with ◀ ▶, the difficulty also in team selection; a "Back" at the top left for the mouse.

**New plugin page** *(done)*
- The list on the left, on the right everything the selected plugin brings: functions, where to find it, what it changes in the game, settings.

**Titles & Prestige**
- **Title selection.** Choose for each player which title is shown above the car, with a preview (Team → Titles). *(built, in-game test to follow)*
- **1v1 & 2v2 titles.** Real RL titles for the winners of the 1v1/2v2 events, retroactively too. *(built, in-game test to follow)*
- **Multiple world champions.** "2x RLCS World Champion" and more. *(built, in-game test to follow)*

**History & Stats**
- **Archive.** Every season, region and event with final standings, prize money and series; RLCS rankings; team pages (Stats → Archive). *(built, in-game test to follow)*
- **Records.** 20 records with a top 10 (match, season, career, team); popup and mail on a new record. *(built, in-game test to follow)*
- **Awards gala.** Ceremony at the end of the season with 9 categories (Squad of the Year, Rookie, Regional MVPs, Golden Striker …), gold titles, "Wheel d'Or", "Super Wheel d'Or" and an all-time ranking. *(built, in-game test to follow)*
- **My career.** Clubs, reasons for leaving, titles and ranking season by season, for players and managers. *(built, in-game test to follow)*

**Match & Rocket League**
- **Rocket League stays open.** No more restart after series and training; the next match starts in the already open game. *(built, in-game test to follow)*
- **Sim the rest.** On the match screen, simulate a running match to the end from the real score, with confirmation. *(built, in-game test to follow)*
- **Car presets.** Up to 8 looks of your own, starting from a pro's look, club colours if you like; in Kick Off as "My car". *(built, in-game test to follow)*
- **Play as a pro.** Start the player career as a real pro of your club, with his photo as the profile picture. *(built, in-game test to follow)*

**Manager career**
- **Esports World Cup.** 15 invitations, EWC LCQ, GSL groups, playoffs, $1'000'000 prize money, a board bonus goal; your matches are real match days. *(built, test in a manager career to follow)*
- **1v1 & 2v2 addition.** Staff enters players automatically if you haven't picked anyone; board goals for the Opens. *(built, test in a manager career to follow)*
- **Staff.** 8 roles with 3 tiers (scout, assistant coach, mental coach, physio, media coach, engineer, youth coach, loan manager), auto-training, HQ unlocks. *(built, test in a manager career to follow)*
- **Youth academy.** 5 levels, talent scouting with a focus, hidden potential, development, signing and loans. *(built, test in a manager career to follow)*
- **Club offers.** Poaching depending on reputation over several seasons, a fresh start after being fired. *(built, test in a manager career to follow)*
- **Club business.** Fan shop, stream studio, bootcamp rentals with requests by mail. *(built, test in a manager career to follow)*

---

## 📋 Planned

Everything builds on the shared career system (condition, relationships, memory), so the features interlock: a rival remembers ranked duels, your head affects the team, a reply on Y changes what the coach thinks of you.

**Player Life**
- **Health in detail.** Sleep, wrist and back, jet lag at LANs.
- **Mental health in detail.** Pressure, motivation and tilt.
- **Weekly plan.** Training, ranked, streaming, content, rest, bootcamp or family.

**Coach & Team**
- **Talk to the coach.** Bring in or kick out players, complain, ask for a break; depending on how much weight your word carries.
- **Talk to the team**: teammates remember what you say; **fights and making up** with decisions.

**Ranked & Training**
- **Warm-up before the match** and **freeplay as training**.
- **Friends & DMs.** A friends list from ranked; friends and teammates write about 2s, scrims and tournaments.
- **Rosters from ranked.** Invites to RLCS teams, recommendations to orgs, rosters with friends, free agents to found one.
- **Teammates remember** why you left; rivals after roster changes, reunions; AI players with their own duos and friendships; one bad game never ruins a good relationship.
- **Player profiles, more.** Former teams, match history, teammate chemistry, friends and rivals.
- **Rematches from ranked** as showmatches.

**Rivals & Challenges**
- **More challenges.** 2v2 challenges, money at stake, the opponent in their real car preset.
- **Creator showmatches** with money at stake.
- **Nemesis.** The rival bot adapts to your style.
- **Weekly challenges** and **sponsor goals**, judged on real match stats.
- **Clutch moments.** Pressure scenarios like "0:2, 90 seconds left".
- **Ironman mode.**

**Y, Media & Story**
- **Trends, memes, leaks and rumours** on Y; more creator accounts.
- **Sketchy offers.** Lots of money, but your account can get hacked; 1v1 against the hacker or pay an expert.
- **Event chains with decisions.**
- **Press conferences**, **streaming career**, **fan events & merch**, **transfer deadline day**.

**History & Stats**
- **Achievements with rewards** (Bronze, Silver, Gold), each with a small attribute bonus.
- **World MVP and records over all regions**, from the World stats numbers.
- **Season Wrapped**, **Hall of Fame** with a farewell ceremony, **heatmap & kickoff stats**, **goal of the month**.

**Competitions**
- **Season 2026/27 like the real one.** Club Kickoff instead of Majors, more matches.
- **Real teams, up to date.** Teams from the real Kickoff qualifiers, current logos, the RL logo as a fallback.
- **Invitationals** with hidden conditions, accept or decline, prize money.
- **Tournament builder**, **home advantage**, **meta patches per split**, **Road to Pro**, **historical mode**.

**Match & Rocket League**
- **Timeouts with tactics.** A one-minute countdown, switch the play style, the bots play differently afterwards.
- **Watch instead of play** with a selectable bot play style for your player.
- **Away on Orange** and **quick sim to a date**.
- **Match rating from real games**, **training packs count**, **replay coach**, **new drills**.

**Club & Staff**
- **Small start.** Small clubs start with just one staff member.
- **From player to coach to owner.**

**Menu & Platform**
- **Player cards & better ratings** in the squad and in the match preview.
- **Italian and Polish**, complete and translated by people.
- **Menu themes**, **couch transitions** (the hub comes to the front automatically after the series).
- **Plugin browser** in game, **save backups** with restore.

---

## [0.2.0-beta.4] – Hotfix: ranked start rank (2026-12-13)

Installs with automatic updates on (and **Beta versions too**) get it by themselves; otherwise Settings → Updates → **Check now**, or unpack the ZIP and run `Install.bat` once over your install (saves, settings and plugins stay).

- **Fixed: ranked start rank unreadable.** In a new career, the choice "Where do you start?" on the Ranked page (by my skill, Diamond, Champion, Grand Champion) showed as plain white boxes with unreadable text. It has the menu's own look again (ranked 0.1.2).

---

## [0.2.0-beta.3] – Rocket League stays open, showmatches in Rocket League, forfeits everywhere (2026-12-13)

Installs with automatic updates on (and **Beta versions too**) get it by themselves; otherwise Settings → Updates → **Check now**, or unpack the ZIP and run `Install.bat` once over your install (saves, settings and plugins stay).

- **Bots that stay the same bot.** RL Career Hub's bot system V3 changes which bot plays each player at every kickoff, so a match swings between strong and clueless and back. BoostHub keeps **one bot per player for the whole match** and makes weaker bots *steadily* weaker (they react later instead of whiffing at random). On by default (Bots plugin: "One bot per player", "Steady"); every part can be switched off.
- **Rocket League stays open for the next series**, also in another arena or at another event. RL Career Hub used to restart the game for the new event posters; now the next series starts in the open game (optional setting to restart for the new posters).
- **Showmatches against rivals and friends are played in Rocket League:** a 1v1 against the pro's bot at his own strength, with our scoreboard. Before it starts you pick **one game or best of 3, 5 or 7** and **1 to 10 minutes** a game. It counts for head, fans, followers and the relation, never for the season. **Simulate** is still there.
- **Forfeits in every match:** opponents give up in career series, tournaments, showmatches and Kick Off when they are hopelessly behind (weak and shaky players sooner, pros rarely, everybody at 10:0). You can give up yourself in the pause menu (hold Square, X or F). Two new settings under Career settings → **Forfeits**.
- **Scoreboard:** waits for the kickoff countdown instead of covering the hub's match card; the hub's old score line is hidden while ours shows; both survive a Rocket League restart. The orange side of **Esports Pro** fits again (it had a gap and cut the name short).
- **Menu:** the hub's status messages are a readable card above the button hints; the training tile shows when you can train next.
- **Fixed:** a showmatch decided in Rocket League but cut short (the hub stopped) is counted the next time the career loads instead of being lost.
- Beta: please report bugs as GitHub issues with `Documents\RL Career Core\logs\core.log`.

---

## [0.2.0-beta.2] – Auto updates, new scoreboard, career settings (2026-12-12)

Install it once over beta 1 (unpack, `Install.bat`): saves, settings and plugins stay. From this version on BoostHub updates itself.

- **Automatic updates:** BoostHub finds new versions on GitHub, downloads only the parts that changed and puts them in at the next start; bottom left shows what is going on. On or off in the setup and under Settings → Updates (**Check now** there too).
- **New scoreboard in the match:** three designs (**Esports Pro**, **Minimal Broadcast**, **Cyber Tournament**) with your career's team names, logos and colours, the clock, the series and the competition. "Automatic" picks by competition. Ranked shows Blue vs Orange, Kick Off your two clubs. Settings → Auto-Presets → Rocket League → "Scoreboard in the match". Needs the BakkesMod plugin.
- **Career settings (new plugin):** change **difficulty**, **series length**, **bot system** and **match length** at any time, no new career and no save editing. Match length **1, 2, 3, 4, 5, 10 or 20 minutes**, separately for career, ranked and tournaments if you like.
- **Search** at the top of the settings page.
- **Fixed:** after a series the hub flashed up and fell behind Rocket League again; in 1v1 Rocket League now comes to the front once the match is loaded.
- Beta: please report bugs as GitHub issues with `Documents\RL Career Core\logs\core.log`.

---

## [0.2.0-beta.1] – First public beta (2026-12-12)

The first build to download: everything under "In Progress" above that is marked built or done is in it.

- **Install:** unpack the ZIP and double-click `Install.bat`. No questions; it finds RL Career Hub, takes over your saves, turns every plugin on and starts **RLC BoostHub**.
- **First-run setup:** a guide explains each part in plain words, checks it and fixes what it can; help for "BakkesMod did not connect to this game".
- **Ranked:** play 1v1, 2v2 and 3v3 in Rocket League; you can forfeit when behind (pause, hold Square/X or F); opponents may forfeit.
- **Kick Off:** 1v1 / 2v2 / 3v3 and single game / Bo3 / Bo5 / Bo7.
- **Bots:** steady team-mates who don't bump you and leave you the ball, quick chat, strength sliders.
- **World stats, content creators, team voice, tournament hosting, a new chat menu** and many fixes.
- Beta: please report bugs as GitHub issues with `Documents\RL Career Core\logs\core.log`.

---

## [0.3.0] – One system for all features (not released yet)

### New
- **One career, one system.** All features share:
  - every player's condition (body, head, load);
  - relationships (what players, coach and club think of you, with reasons);
  - a career memory that records and awards already write into.
- Effects of different features on rating, morale and training add up in one place and can be broken down.
- Dialogs, decision prompts and notifications in the menu look; usable with a controller, stackable, ○ closes.
- Home screen cards for features.

### Improved
- Record notifications use the new notifications; △/Y or V opens the record.
- The awards gala gets controller focus through the core, even when a game window is open.
- While a match is running, the core blocks all actions except those built for it. "Sim the rest" no longer needs an exception for that.
- A change to a game function now applies to every call. Before, part of the game could still get the old version.
- "Play as a pro" also works when a manager career was loaded before.

### Fixed
- On the world map, ✕ on a region could cause an error.

### For plugin developers
- `plugin.json`: `features` (a list, also `{ de, en }`), `description` in German and English.
- Settings with `secret: true` (e.g. API keys): a password field, the window never sees the value.
- Home screen cards: `chip` may be a function.
- `ctx.career.score(a, b)` and `peekCondition(player)` read without creating anything.
- `modify("training")` now affects real training (manager training and drills).
- `ctx.career`: `mail`, `news`, `post`, `money`, `morale`, `condition`/`nudge`, `relation`/`relate`, `remember`/`memory`, `modify("rating"|"morale"|"training")`, `explainRating`.
- `ctx.ui.overlay`, `choice`, `notify`, `addHomeCard`, `onAction`; `ctx.focus.pushModal`.
- `ctx.actions.register(name, fn, { duringMatch: true })`; `ctx.game.language()`, `ctx.game.matchRunning()`.
- Window: `ctx.game.refresh()`, `ctx.i18n.language()`, `ctx.i18n.onChange()`.
- Hooks: `engine:x` and `league:x` are one hook point; `{ anyCareer: true }`; `ctx.hooks.canonical(id)`.
- Plugins can reach the names of `kickoff.js`, `season-history.js` and `car3d.js` in the game window.
- Settings sections may be translated (`{ de, en }`).

---

## [0.2.0] – New menu (not released yet)

### New
- New menu in the graphite-and-gold look:
  - player badge on the left;
  - date, money and profile picture on the right;
  - sections and tabs without bar backgrounds.
- Full control with controller, mouse and keyboard on every page; something is always selected.
- L1/R1 and L2/R2 in game windows too, with the buttons right next to the tabs.
- Quick navigation: hold L2.
- Right stick scrolls lists and windows.
- Our own selection list for dropdowns, usable with a controller.
- Lists show their content as soon as you move onto them: inbox, goals, regions, tables, kickoff strategies.
- New match preview: form panel, match details, pitch, gold "Play match" button.
- New Kick Off menu: cards, squad and world at the top, gold "Play" button.
- Inbox across the full width, with sender, date and subject.
- Agency: notifications across the full width and scrollable.
- Training with new cards; our bar at the top instead of the old one.
- The world map highlights the selected region directly.
- The calendar fills its whole tile.
- One background for all pages. Game windows sit directly on it instead of in large cards.

### Improved
- After closing a window, the selection stays where it was; the page no longer jumps.
- To the right of "Squad list", the selection no longer jumps into the bar at the top.
- After a player profile, you land on the same player again.
- Goals switch as you move through them; no second click needed.
- Selection frames in lists no longer cover their neighbours.
- No duplicate buttons in the button bar.

### Fixed
- You couldn't get out of the game settings in the main menu anymore. Now it works with ○ or the new Back button.
- ○ now closes the language menu.
- Kickoff strategies opened again after closing and reopening training.
- Cut-off content: calendar, tables, socials feed, notifications.

### For plugin developers
- Plugins can now also reach the title, event, world and season archive parts of the engine (`titles:`, `events:`, `world:`, `season-history:`).
- `ctx.game.get` / `set` / `scopes`.
- `game.names` checks in the running game which names exist.

---

## [0.1.0] – Base system (not released yet)

### New
- Install with a double-click (`Install.bat`).
  - Carries over the saves.
  - Changes the game only by two appended lines.
  - Also serves to repair and update.
- Plugin system:
  - `plugin.json` with dependencies, conflicts and capabilities (`provides`), so nothing runs twice;
  - settings global or per career;
  - own data in the save with versions and migrations;
  - hooks on game functions, services and actions.
- Broken plugins are skipped, the game keeps running.
- Core menu (F10) with settings, plugin list and system page (found game parts, log, folders).
- Language packs as a plugin, with "Create language pack".
- Core updates from inside the game.
