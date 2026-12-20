# Commentator

Two casters for the hub's matches and an RLCS-style interview after a career match.

- `engine.js`: the director (moments → lines, priorities, pace, anti-repeat memo), the stakes, the recap, the
  interview questions and their effects. Pure, tested in `test/commentator.test.js`.
- `lines.js`: every caster line, question, answer and Y reaction, German and English (parallel lists).
- `main.js`: the wiring (event bus, `ctx.career`, services), the actions `view`, `answer` and `skip`, the service
  `commentator` (`lines()`, `pending(state)`).
- `ui.js`: the side panel "Commentary" and the interview overlay.

## Where the hub learns about a match

| Source | What | Today |
| --- | --- | --- |
| `game:match-starting` (adapter) | the fixture: teams, event, stage, series, lineups | yes |
| `bm:stream-score` (car-presets) | the score on every change: start, goals, overtime, the end | only while the Twitch overlay is on (the DLL sends it then) |
| `bm:match-event` (car-presets) | every moment with its player | yes, with the plugin from v0.2.0-beta.70 (caster_game.cpp) |
| `bm:match-report` (car-presets) | at full time: goals with team and game second, every player's numbers | yes, every offline match |
| `game:match-finished` (adapter) | the series is in the save | yes |

With today's DLL the casters call the goals, overtime and the end live while the user streams, and give their
recap of the goals after every match played in Rocket League (and a per-game recap of a series the hub plays
itself). The lines show in the hub's side panel. Saves, demos, scorers, the clock and the lines in Rocket League
itself need the two DLL additions below.

## The BakkesMod plugin's part (RLCareerCore.dll, `caster.h`, `caster_game.cpp`)

Built as specified below. The core switches the moment feed on with `caster { on: true, lines: [] }` as soon as the plugin says `caster: true` (once per Rocket League process, `syncFeed` in `main.js`), and off when the setting is turned off. Goals come from the score (an own goal too), the scorer and the assist from the game's stats within 3 s; the captions sit as a lower third at the bottom centre (play-by-play gold, the analyst blue).


No existing command fits: `training-toast` only draws in free play, `bot-chat` needs a player of that name in the
match (the line would read as that player's), `stream` always draws the LIVE badge, `notices` only sets a position.

### Command `caster` (core → plugin)

```json
{ "v": 1, "kind": "rlcareercore-command", "cmd": "caster", "at": 0, "on": true, "lang": "de",
  "lines": [{ "id": 12, "who": "pbp", "name": "Kommentar", "text": "Führung für Team Nova!" }] }
```

- `on: true` with `lines`: show each line as a broadcast caption (a lower third) for about 4 s plus 40 ms per
  character, at most two at once (the newest below), `who: "pbp"` in white, `"color"` in a softer tone, `name`
  small above the text. Position: the same eight spots as `notices` (reuse the notice position; default
  `bottom-center`). Plain text (the core sends no emoji). Only in the hub's offline matches, never online, never in
  the menu.
- `on: true` also switches on the `match-event` feed below for the current offline match (and the next one, for
  5 minutes); `on: false` stops both and hides the captions.
- `status.json` says `"caster": true` once the plugin knows the command. The core sends nothing before that, so
  an older DLL never logs "unknown command".

### Event `match-event` (plugin → core)

```json
{ "v": 1, "kind": "rlcareercore-event", "event": "match-event", "at": 0,
  "type": "goal", "my": true, "player": "ikwy", "assister": "Mate", "left": 74, "ot": false, "score": [2, 1] }
```

The moment's kind is `type` (the envelope's `kind` stays `rlcareercore-event`). Fields:

| type | fields | when |
| --- | --- | --- |
| `kickoff` | – | the first kickoff of the match (later kickoffs not needed) |
| `goal` | `my` (true: the user's team, as `stream-score`), `player`, `assister` (or absent), `left` (seconds on the clock), `ot`, `score: [my, their]` | each goal (`EventGoalScored` / the PRI's goal stat) |
| `save` / `epic-save` | `my` (whose save), `player` | the stat feed's save and epic save |
| `demo` | `my` (the attacker's team), `player` (attacker), `victim` | the stat feed's demolition |
| `clock` | `left` | once when the clock passes 60 and 30 seconds (not in overtime) |
| `overtime` | – | overtime starts |
| `end` | `ot`, `score: [my, their]` | the match has ended |

Only in the hub's offline matches, only while `caster` is on. The car-presets plugin passes it on as
`bm:match-event` (`bm.js`, one line); `engine.eventOf` checks every field.

## The interview

After `game:match-finished` for a fixture of the user's team (not ranked, showmatches or trials): always after a
final, playoffs, a tournament, a major, Worlds or an LCQ; after an everyday match four times in ten. In a player
career the user is asked only as the team's best or a key player (second best within 85 % of the best's points, or
the top scorer). In a manager career the coach is asked. The interview waits until the next day.

Each answer is humble, confident or cocky (`engine.TONE`). The sums go through `ctx.career`:

| | player career | manager career |
| --- | --- | --- |
| fans | `relate("fans", user)` | `relate("fans", "coach:<team>")` |
| team | the team-mates' view of the user and their morale | the squad's view of the coach and their morale |
| coach | `relate("coach:<team>", user)` | the board: `relate("club:<team>", "coach:<team>")` |
| rival | the rival in the match (or the famous opponent, half, only when negative) | the opposing coach |
| Y | a fan account quotes the loudest answer (when it has buzz, or after a big match) | the same |

Then `ctx.career.remember({ type: "interview", ... })` and the event `commentator:interview`
(`{ fixtureId, who, tones, tone, won, effects, quote }`) for other plugins.
