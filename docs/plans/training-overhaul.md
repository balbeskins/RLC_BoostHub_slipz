# Training overhaul: plan

Status: **plan only, nothing built.** Written 2026-12-15 against main at v0.2.0-beta.29.
For the user to read and pick parts from; each part below can be built on its own.

Labels used throughout:

- **Sure**: read in the code (the hub's game code or ours); we know it works this way.
- **Assumption**: likely, from the RLBot/BakkesMod APIs, but not tried yet.
- **Live test**: only a run in Rocket League can show it (always asked first, Bo1-style short, never while the
  user plays).

---

## 1. How training works today

### 1.1 The hub's drills (player career)

Read from the hub's `app.asar` (`drills.js`, `engine/league.js`, `engine/drill-maps.js`, `setup/drill-hud.js`)
and the drill scripts in `resources/rlbot/drills/*.py` (plain Python). **Sure** for all of it.

- **One drill a week.** `drillWeek(state)` keys the week by its Monday; once `drillWeek.done` is set, every drill
  is refused until the next Monday ("You have done this week's drill").
- **Five kinds, bought.** `DRILL_ORDER = rings, saving, shooting, dribbling, parkour`. Rings is free, the others
  cost 150k / 300k / 500k / 800k (`DRILL_PRICES`). Each kind has 3 maps/sets (rings has 14 courses): Easy,
  Medium, Hard.
- **How a drill runs.** `drills.js` starts `start_drill.py <kind> --course N --live … --out …` with the hub's
  bundled Python. That starts a free-play match through RLBot (`RLBotServer.exe`) on our own maps (rings,
  dribbling, parkour) or Stadium_P (shooting, saving), and runs the drill as an **RLBot script**: it reads the
  game packet every tick and sets ball and car state.
- **A session.** Up to 3 attempts, the best counts; hold Jump to go again, Boost to keep (`drill_base.Choice`).
  Every result has `completed, seconds, grade (A–F), at`, scoring drills also `score, total`. A live JSON file
  drives the hub's overlay windows (card, squad times, choice ring) and a HUD drawn as pictures by the hub's
  own BakkesMod plugin.
- **The squad.** Team-mates' times are simulated from their ratings (`squadTimes`) and shown racing beside you.
- **What a result gives** (`applyDrillSession`):
  - XP: `DRILL_PAY[grade].xp` (A 200, B 140, C 90, D 50, F 20) × kind (rings 1 … parkour 2) × difficulty
    (1 / 1.25 / 1.5) × the hub's own coach (`coachXp`), into `grantXp` → rating progress
    (`XP_PER_POINT = 1000`, scaled by `gainScale(rating)`). A hard parkour A is ~600 XP, about 0.6 rating
    points before scaling.
  - Form: A +2, B/C +1 (form is −5…+5).
  - Trust: from how many squad-mates you beat (about −8 … +n×2).
  - A mail ("Training: Parkour, High Voltage - grade A … 2nd of 4 in the squad").
  - `drillLog` keeps the last 80: week, kind, map, grade, rank. **Times and scores are not kept.**
- **Simulate instead.** `simulateDrill` rolls a grade from the rating, half the XP, half the form.
- **Manager career** is separate: training slots, `runTraining` every 7 days, `nudgeRating` per player.

### 1.2 What BoostHub already does to it (sure)

- **`training` modifier** (`core/kernel/career.js`, `installTraining`): every positive gain inside
  `runTraining` / `applyDrillSession` / `simulateDrill` goes through all registered training modifiers.
  Outside those three, `grantXp` is untouched.
- **wellbeing**: each new `drillLog` entry costs the user fatigue 6 (`perDrill`), a manager session 4 per player;
  its training modifier scales gains by fatigue and burnout; a rest day blocks training.
- **player-staff**: the personal coach is a training modifier (+6 / +12 / +20 %), with a few coach lines
  ("This week aerial control and wall reads") and a clash with the club coach.
- **staff** (manager): assistant coach shortens the break, strengthens gains, can auto-train.
- **keep-rl-open**: Rocket League stays open after a drill; the game comes to the front when the drill is ready.
  The drill's loading screen is styled in the BoostHub look.
- **career-ui / To next event**: stops when the weekly drill is due.

### 1.3 Why it feels boring

1. **It is a weekly chore.** One button a week, then a lock until Monday. Nothing to do between.
2. **The result vanishes.** A grade and an inbox mail; no times, no personal bests, no history per map, no
   "you got 3 s faster". `drillLog` does not even keep the time.
3. **Five drills, no variety.** No juggling, no Heatseeker, no kickoffs, no wall reads, nothing with a bot.
4. **Effects are invisible and flat.** XP disappears into a bar; form +1/+2 is the same whether you set a
   personal best or not. Simulating gives half of everything, so playing barely matters.
5. **No plan, no goal.** No coach focus, no challenge, no reason to pick one drill over another.
6. **Paid gates.** The best drills are bought with money, which runs against "your own performance counts most".

---

## 2. What is technically possible

### 2.1 RLBot scripts: the proven way (sure)

The hub's drills already show everything we need, and RLBot v5 (bundled: `rlbot_flatbuffers`) gives:

| need | how | status |
|---|---|---|
| ball/car position, velocity, height | `GamePacket.balls[0].physics`, `players[i].physics` | sure (used by every drill) |
| ball touches | `players[i].latest_touch` (game time, point, normal, ball index) | sure (API), counting juggles is an assumption to tune |
| kinds of hits | `players[i].accolades`: `JuggleHit`, `AerialHit`, `BicycleHit`, `Shot`, `Goal`, `Save`, `EpicSave`, … (cleared each tick) | assumption: listed in the API docstring, not used by the hub yet; live test |
| boost | `players[i].boost`, `is_full_boost`; boost can be set by state setting | sure |
| goals, score | `teams[i].score`, ball crossing the goal line (`shooting.py` already judges this) | sure |
| time | `match_info.seconds_elapsed`, game speed by state setting (`game_speed`) | sure |
| set ball/car | `set_game_state` (used everywhere: shots, resets, pins) | sure |
| text in the game | RLBot rendering (`drill_base` draws its HUD when `RLCAREER_DRILL_HUD=1`) | sure |
| real Heatseeker | `flat.GameMode.Heatseeker` exists in RLBot v5's `MatchConfiguration` | assumption: never started by us; live test |
| a bot opponent | the hub starts RLBot bots for career matches (Nexto etc., our bot-tuning presets) | sure for matches; in a drill: assumption |

RLBot starts Rocket League itself, without EAC (offline/LAN only, like every hub drill and career match). That
is fine for training: it is never online.

### 2.2 Our BakkesMod plugin (sure for what it does today)

`bakkesmod/src`: knows where the user is (`menu|freeplay|training|offline-match|online|…`), sets ball and car
(showroom, forfeit), hooks game events (`EventMatchEnded`, countdown, key presses), draws ImGui and plain text
notices, and talks to the core through `to-game` / `to-core` JSON files (protocol v1). It only loads when Rocket
League runs **without EAC** (see the EAC note). It knows nothing about training yet.

What it could add **(assumption, all need a live test)**:

- **Real custom training packs**: hook the training editor's round/goal events
  (`GameEvent_TrainingEditor_TA`) and report "pack code, shots, goals" back. This is what FEATURES calls
  "Training packs count".
- **Free play counting**: time in free play, touches, goals, as a light "free training" entry.
- Both work in RL's own modes, without RLBot, but only in a game started without EAC. A user who starts RL
  normally (with EAC) simply gets no counting; nothing breaks.

### 2.3 The way back into the career (sure)

- A result is a JSON file (`--out`); the core reads it and applies it in the hub (renderer side, where the
  plugins live).
- XP goes through the game's `grantXp`. Today our training modifiers only apply inside the game's three training
  functions, so **a new core call is needed**: `ctx.career.train(player, xp, why)` that runs `grantXp` inside
  the same "training depth", so coach, wellbeing, burnout and any later modifier count for our drills too, and
  "Why is my rating like this?" can list it.
- Condition through `ctx.career.nudge`, memory through `ctx.career.remember`, mails/news the usual way.

### 2.4 How to run our own drills

Two options; I recommend **A**.

- **A. Our own runner, the hub's tools.** A BoostHub plugin starts its own drill script with the hub's bundled
  Python and RLBot, like `start_drill.py` does (it may import `drill_base` for the session, choice, report and
  live file, so our drills look and behave like the hub's). Our scripts live in the plugin
  (`core/plugins/training/drills/*.py`). Results come back as the same JSON shape.
  - Sure: the pieces exist and are plain Python.
  - Assumption: importing the hub's `drill_base`/`start_drill` from our folder stays stable across hub
    updates; we check the hub version and fall back to our own copy of the few helpers we need.
  - Live test: start, reset (Backspace), restart in an open game (keep-rl-open), closing.
  - The hub's overlay windows belong to `drills.js`; for our drills the in-game HUD is RLBot's text (or our
    BakkesMod notices) and the hub shows our own loading and result screens.
- **B. New kinds inside the hub's `drills.js`.** Patch `DRILL_ORDER`, prices, names, the launch arguments.
  Everything there is obfuscated and `const`; it breaks on every hub update. Not recommended.

---

## 3. The plan, by effort and effect

Effort: S (a day or two), M (a few days), L (a week or more). Effect: what the user feels.

### Part 1: Make the existing drills matter (S–M, big effect, all sure)

No Rocket League needed to build or test (unit tests only, never while the user plays).

1. **Record book.** Hook `league:applyDrillSession` and keep the whole result: time or score, attempts, grade,
   map, date. Per map: personal best, last 5, trend. Stored in the core box, so it survives with the save.
2. **Result screen instead of just a mail.** After the drill: grade, time/score, **PB and the change**
   ("−3.2 s, new best"), place in the squad, XP bar filling, form and trust change, load cost, one coach line,
   and what to try next. The mail stays, shorter.
3. **Effects tied to improvement, not to clicking.** Through the training modifier (already there):
   - a new personal best: +20 % on that drill's XP; a clear improvement over the last 3: +10 %;
   - the same map again without getting better: −15 % (you have learned what it can teach);
   - simulated drills: keep the game's half XP, but they never count for bests, challenges or the plan.
   Small numbers on purpose; everything shows up in "Why is my rating like this?".
4. **Drills unlock by playing, money only speeds it up.** A drill opens when you reach a grade on the one
   before it (e.g. a B on Saving Medium opens Shooting). Buying stays possible as the shortcut. Done with the
   game's own `drillsOwned` list. *Needs your OK*: it changes how the game itself gates drills.
5. **Coach feedback.** The club coach (and, if hired, the personal coach from player-staff) comments on the
   result and on the trend, and picks a **focus of the week** from your real matches and drills (many goals
   conceded → Saving, few shots → Shooting, …). The focus drill gives +10 % (personal coach: +15–25 % by tier,
   replacing today's flat +6/12/20 % for that drill).

### Part 2: New drills (M each, big effect; built on RLBot, needs live tests)

All with a clear goal, a score, a best, three difficulties and an A–F grade like the hub's drills.

| drill | what you do | score | real-RL basis | status |
|---|---|---|---|---|
| **Keep it up** (juggling) | keep the ball off the floor with touches; three levels: on the hood (dribble), in the air close to the ground, air dribble touches | touches in a row, best of 3 tries; Hard: 60 s, ball must stay above a line | the classic freeplay juggle; `JuggleHit` exists in RL | touches sure (`latest_touch`), what counts as a drop needs tuning (live test) |
| **Heatseeker** | 1v1 (or solo) Heatseeker: the ball flies at a goal after every touch | goals for / against in 3 min, or first to 5 | a real RL extra mode | real mode via `GameMode.Heatseeker`: assumption, live test. Fallback that is sure: our script steers the ball to the target goal after each touch (state setting) |
| **Shot streak** | shots from varied spots like `shooting`, but it ends at the first miss | streak length; Hard: shot speed must be over a limit | freeplay/pack grinding | sure (shooting judge exists); ball speed in km/h after the touch: sure |
| **Wall reads** | ball rolled up the side wall / back wall, you read and hit it | goals / on target out of 10 | training packs "wall shots", "redirects" | sure (state setting like `shots.py`), feel needs tuning (live test) |
| **Kickoffs** | 10 kickoffs: first to the ball, or against a bot | average time to the ball, kickoffs won | kickoff practice; FEATURES "kickoff duels" | time to first touch: sure; with a bot: assumption |
| **Recoveries** | the car is thrown into the air; land on wheels and reach a boost pad fast | average recovery time | freeplay recovery drills | sure (car state, `has_wheel_contact`) |

Suggested order: Keep it up → Heatseeker → Shot streak (the user's own ideas first, then the cheapest).
Wall reads, kickoffs, recoveries later.

### Part 3: Own training around the club drill (M, big effect)

Real pros have the team's practice and their own grind. So:

- **Club training** = the game's weekly drill, unchanged in rhythm (once a week, squad comparison, trust).
- **Own training** = our drills (Part 2) and later the real-RL counting (Part 5), on any day **without** a match:
  - each session costs load (wellbeing: e.g. 2–4 fatigue, Heatseeker more), so the limit is your body, not a lock;
  - XP is capped per week (e.g. own training together ≤ half of a club drill's A), with the effects of Part 1 3.;
  - on a **matchday**, a short drill counts as **warm-up**: no XP, but +1 form for that day's match (once a day;
    FEATURES "Warm-up before the match"); the coach notices if you warm up or not (small trust).
- Done through `ctx.career.train`, so coach, wellbeing, burnout and the mental coach all apply.

### Part 4: Week plan, challenges, links (M)

- **Week plan.** A strip on the training page with the week: matchdays, the club drill, rest days (wellbeing),
  ranked days, and your own sessions. Planned and done sessions count for trust/plan adherence. This is the
  training part of the FEATURES "Weekly plan" idea; streaming/content/family can join it later.
- **Weekly challenges** (like RL's own weekly challenges): 3 a week, from your drills
  ("Keep it up: 15 touches", "Saving Medium: 8/10", "Heatseeker: win by 2"). Reward: a little XP, a line in the
  career memory, sometimes a Y post. No money, no items.
- **Training records in the squad.** Your bests next to your team-mates' (simulated from their ratings, the way
  the hub's squad times are). Beating a mate's record can move the relation a little (friendly rivalry).
- **Staff**: personal coach (focus, feedback, more from the focus drill), physio (less load per session),
  mental coach (a failed PB costs no mood), analyst (focus from the last opponent).
- **Wellbeing**: load per session; tired → less XP (already the case); burnout → own training blocked by the
  physio's advice (or allowed with a warning).
- **Ranked**: no MMR from training (that would not be RL). Ranked days and training share the same load. A
  warm-up before your first ranked game of the day is noted (coach), nothing more.

### Part 5: Real Rocket League counts (L, BakkesMod, all assumption + live test)

- **Training packs count**: our plugin reports pack code, shots and goals from RL's custom training; the core
  turns hit rate into a small own-training session (same caps). The user picks packs they like.
- **Free play counts**: time and touches in free play, as a light session, only if it is in the week plan.
- Only in a game without EAC (BakkesMod). Needs a new protocol event (`training-round`), C++ work, a build, and a
  live test in custom training.

### Part 6: Presentation (S–M, runs alongside the parts above)

- **Loading screen**: the drill, the map picture, your best, the goal for today (PB, challenge, coach focus).
- **In the game**: a small HUD: counter (touches/goals/time), your best, a PB marker; a short "New best" notice.
  RLBot text for our drills (sure); the hub's own HUD stays for the hub's drills.
- **Result screen**: as in Part 1 2., the same for our drills.
- **Training page**: week strip, focus of the week, challenges, record book per drill with a small trend line.
- All texts de/en, plain labels (Training, Record, Focus, Challenge, Warm-up).

---

## 4. Summary table

| part | effort | effect | sure / assumption | needs RL |
|---|---|---|---|---|
| 1 Record book, result screen, PB effects, unlocks, coach focus | S–M | high | sure | no (unit tests) |
| 2 New drills: Keep it up, Heatseeker, Shot streak (+ later wall reads, kickoffs, recoveries) | M each | high | mostly sure; Heatseeker mode and touch tuning are assumptions | yes, live tests |
| 3 Own training beside the club drill, warm-up, weekly cap | M | high | sure (core API new) | only with Part 2 |
| 4 Week plan, challenges, squad records, staff/wellbeing/ranked links | M | medium–high | sure | no |
| 5 Training packs and free play count (BakkesMod) | L | medium | assumption | yes |
| 6 Presentation | S–M | high | sure | for the in-game HUD |

## 5. Open questions for the user

1. Which parts first? My suggestion: Part 1 now (no game needed), then Keep it up and Heatseeker (Part 2) with
   Part 3, then Part 4.
2. Unlock drills by playing instead of buying (Part 1 4.)? It changes the hub's own rule.
3. Heatseeker: against a bot (1v1, closer to real RL) or solo (score as many as you can)?
4. Warm-up: is +1 form for the day's match too much, or just right?
5. Should our new drills also exist in a manager career (players in slots), or stay player career only?

## 6. Live tests to plan (each asked first, short, never while the user plays)

- RLBot `GameMode.Heatseeker` with one human (and with one bot).
- Juggle counting: what `latest_touch` and `JuggleHit` report for hood touches vs air touches; the drop line.
- Our runner in an already open Rocket League (keep-rl-open) and after Backspace resets.
- In-game HUD text size and place next to the hub's own drill HUD.
- (Part 5) Custom training events with BakkesMod in a game started without EAC.
