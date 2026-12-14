# The main part: `ctx` in main.js

```js
// @ts-check
/** @param {import("./types/boosthub").MainContext} ctx */
module.exports = function activate(ctx) {
  // register everything here; return an object with deactivate() if you hold timers or files
};
```

Everything registered through `ctx` belongs to your plugin and is removed by the core when it stops. Errors in
your listeners, hooks and modifiers are caught and logged with your id; they never stop the game or other plugins.

| `ctx.…` | |
| --- | --- |
| `id`, `version`, `manifest`, `dir` | your id, version, the checked `plugin.json`, your folder |
| `core.version`, `core.gameVersion` | BoostHub's and RL Career Hub's versions |
| `log.debug/info/warn/error(...)` | into `Documents\RL Career Core\logs\core.log`, prefixed with your id (`debug` only with *Detailed log*) |
| `events` | game and core events, your own events |
| `hooks` | change what a game function does |
| `settings` | your declared settings |
| `store` | your data inside the career save |
| `data` | your data across all careers (a JSON file) |
| `services` | share an API with other plugins |
| `actions` | functions the window calls |
| `ui.push`, `ui.snapshot` | send to your window part |
| `game` | the loaded career and the game files |
| `career` | the career as one shared system, see [career.md](career.md) |

## Events

```js
const off = ctx.events.on("game:day-advanced", ({ state }) => { /* ... */ });
ctx.events.once("game:career-loaded", ({ type }) => ctx.log.info("first career:", type));
ctx.events.emit("my-plugin:goal", { goal: 10 });   // your own: prefix with your id
```

| Event | Payload | When |
| --- | --- | --- |
| `game:career-loaded` | `{ state, type }` (`"player"` / `"manager"`) | a career was loaded (or replaced by another) |
| `game:career-closed` | `{}` | back to the game's main menu |
| `game:day-advanced` | `{ state }` | the calendar moved on (also several times in a row when skipping) |
| `game:match-starting` | `{ state, args }` | a match is about to be played in Rocket League |
| `game:match-finished` | `{ state, ok, result }` / `{ state, ok: false, error }` | the match is over |
| `game:snapshot` | `{ state, snapshot, core }` | the game sends its state to the window (prefer `ctx.ui.snapshot`) |
| `career:condition` | `{ playerId, before, after, why, by }` | a player's condition changed (`ctx.career.nudge`) |
| `career:relation` | `{ from, to, before, after, why, by }` | an opinion changed (`ctx.career.relate`) |
| `career:remember` | the timeline entry | something was written into the career memory |
| `settings:changed:<plugin-id>` | `{ key, value, before }` | a setting changed (`ctx.settings.onChange` is the short way) |
| `core:started`, `core:stopping` | | the core started all plugins / is going down |

Other plugins emit their own events (for example `bm:forfeit` from car-presets). Listening to them is fine;
depend on the plugin (`dependsOn`) if you need them.

## Hooks

A hook changes a function of the game while your plugin runs, and is undone when it stops. Several plugins can
hook the same function: handlers run by `priority` (higher first, default 0), a crashing handler is skipped.

```js
// after: see or replace the result. fn(result, args)
ctx.hooks.after("main:snapshot", (snap) => { snap.myThing = 1; });

// before: runs first with the arguments
ctx.hooks.before("engine:advance", (state) => { /* ... */ });

// around: full control. Call next(...args) to run the game's function (and the hooks below yours)
ctx.hooks.around("league:teamStrength", (next, ...args) => next(...args) + 1, { priority: 10 });
```

Ids are `<place>:<function>`:

| Place | What it is |
| --- | --- |
| `engine:<name>` | functions the game engine exports (`engine/league.js`), e.g. `engine:advance` |
| `league:<name>` | top-level functions inside the engine file; also changes the engine's own inner calls |
| `main:<name>` | top-level functions of the game's `main.js` (the main process), e.g. `main:playMatch` |
| `titles:`, `events:`, `world:`, `season-history:` | top-level functions of those engine files |
| `hub:<name>` | functions of the game **window** (only in window code, see [window-api.md](window-api.md#hooks)) |

A function a game file also exports has one hook point: `engine:x` and `league:x` lead to the same point, and
`ctx.hooks.canonical(id)` tells you which. Hook it once.

Hooks only run in your plugin's `careers`. `{ anyCareer: true }` runs them anyway (e.g. while a new career is
being made and the old one is still loaded).

### Game functions

These belong to RL Career Hub, not to BoostHub: their names, arguments and results can change with a game
update. Check `ctx.hooks.has(id)` and fall back gracefully; prefer events and `ctx.career` where they exist.

What the core itself relies on (the **System** page shows whether each was found):

| Id | What the game function does |
| --- | --- |
| `engine:advance` | moves the calendar one step; first argument is the career `state` (the core emits `game:day-advanced` after it) |
| `main:snapshot` | builds the data the game window gets; the result is the snapshot (the core adds `snapshot.rlcCore`) |
| `main:playMatch` | starts a career match in Rocket League (the core emits `game:match-starting` / `-finished` around it) |
| `main:writeSave` | writes the career save to disk |
| `league:matchRating` | a player's rating for a match (use `ctx.career.modify("rating", ...)` instead of hooking it) |
| `league:adjustMorale` | a morale change (use `ctx.career.modify("morale", ...)` or `ctx.career.morale`) |
| `league:nudgeRating` | a rating change from training (use `ctx.career.modify("training", ...)`) |

Functions the built-in plugins hook, as places to read how it is done (their code is in `core/plugins/<id>/`):

| Id | Used by |
| --- | --- |
| `engine:boardDetail`, `league:drawDuelOpen`, `league:progressDuels` | duo-picks, ewc |
| `engine:botRating`, `main:botTomlFor`, `main:strengthForRating`, `main:rippleStrengthForRating` | bot-tuning |
| `engine:bestTitle`, `engine:matchTitleLines`, `titles:best`, `titles:choices`, `league:finishDuel` | titles |
| `engine:generateLeague`, `league:startPlayerCareer` | play-as-pro |
| `league:progressEvents`, `main:arenaPoolFor`, `main:replayCompetition` | ewc, tournaments |
| `league:teamStrength`, `league:teamSizeOf`, `league:lineupFor`, `league:sideLineup` | tournaments |
| `league:applySeriesResult`, `league:applyUserResult`, `league:nextUserSeries`, `league:adjustUserStrength`, `league:socialAfterMatch`, `league:openUserPostPrompt`, `league:withIntlStats` | ranked |
| `main:readMatchResult` | sim-rest |
| `main:closeGameAfterSeries` | keep-rl-open |
| `main:lockerBeforeLoad`, `main:exportLocker` | car-presets |

Is a top-level name there, and what type is it? In a running game the core's action `game.names` answers it;
from the repository:
`node scripts/cdp.js eval "return JSON.stringify(await RLC.bridge.invoke('core','game.names',{scope:'league',names:['teamStrength']}))"`.

`ctx.game.get(scope, name)` reads a top-level value of a game file; `ctx.game.set(scope, name, value)` replaces a
variable (prefer hooks for functions: a `set` is **not** undone when your plugin stops).

## Settings

```js
const level = ctx.settings.get("difficulty");          // global setting
const news = ctx.settings.get("showNews", state);       // "save" setting of that career (default: the loaded one)
ctx.settings.set("difficulty", "easy");                  // validated; throws on a bad value
ctx.settings.onChange(({ key, value }) => { /* ... */ });
const lite = ctx.settings.core("lite");                  // a core setting, read only (the menu's performance mode)
```

## Data

There are exactly two places for your data. Never invent a third (your own fields in the save, files next to the
game, the registry).

### In the career: `ctx.store`

```js
const store = ctx.store.define({
  version: 2,
  defaults: () => ({ wins: 0, streak: 0 }),
  migrations: { 2: (data) => ({ ...data, streak: 0 }) },
});
store.get(state).wins++;        // created on first use, migrated when an older save is loaded
store.has(state);               // does this career have data of yours yet?
store.set(state, data);         // replace it all
store.clear(state);             // forget it for this career
```

It lives at `state.rlcCore.plugins["<id>"] = { v, data }` and is saved and loaded with the career by the game
itself. Rules:

- **JSON only**: plain objects, arrays, numbers, strings, booleans, `null`. No class instances, `Map`, `Date`
  objects or functions.
- **Small**: saves are read and written often. Keep history short (cap lists, e.g. the last 50 entries), store
  ids instead of copies of players and teams.
- **Version it** from the start and write a migration for every change of shape.
- **The save must stay loadable by the normal game**, with your plugin off: never change the game's own fields
  in a way the game cannot read, never remove players, teams or fixtures you did not create.

### Across careers: `ctx.data`

```js
const d = ctx.data.load();     // the object (read once); same as ctx.data.get()
d.seen = (d.seen || 0) + 1;
ctx.data.save();               // written a moment later; ctx.data.saveNow() writes at once
```

Stored in `data\rlc-core\plugins\<id>.json`, written atomically with a backup.

## Actions: what the window may ask

```js
ctx.actions.register("team", ({ id }) => ({ name: ctx.career.team(undefined, id)?.name }));
```

The window calls `await ctx.invoke("team", { id: 4 })`. Payload and result are copied between processes: plain
data only. Throw an `Error` to answer with a failure (the window's promise rejects with its message).

While a match is being played the game locks the career; the core refuses actions then (the window gets an
error starting with `locked:`). An action that only reads and is needed during a match can opt in with
`{ duringMatch: true }`; it must not change the career.

## Talking to your window part

```js
ctx.ui.push("alert", { text: "..." });                    // window: ctx.on("alert", fn)
ctx.ui.snapshot((state) => ({ wins: store.get(state).wins }));   // window: ctx.snapshot()
```

`ctx.ui.snapshot(fn)` is the fast way to give the window what it draws: `fn(state)` runs every time the game sends
its state to the window (only in your careers) and its result arrives with the game's own data, so pages and home
cards draw at once without a round trip. Keep it **small and fast** (it runs often): counters, short lists, ids.
Bigger things (a full table, a detail page) go through an action.

## Services: an API for other plugins

```js
// plugin.json: "provides": ["ratings"]
ctx.services.provide("ratings", { of: (player) => compute(player) });

// another plugin
const ratings = ctx.services.get("ratings");   // null when nobody provides it
if (ratings) ratings.of(player);
```

Only names listed in your `provides` can be provided, and only one plugin per name can run. Use a service when
other plugins should use your feature; use `dependsOn` when yours cannot work without another one.

## The game: `ctx.game`

| | |
| --- | --- |
| `state()` | the loaded career, or `null` |
| `careerType(state?)` | `"player"`, `"manager"` or `null` |
| `runsFor(state)` | is this career one of your `careers`? |
| `save()` | ask the game to write the career to disk |
| `language()` | the game's language (`"de"`, `"en"`, a pack's code) |
| `matchRunning()` | is a match being played? |
| `get(scope, name)`, `set(scope, name, value)`, `scopes()` | top-level values of game files (see Hooks) |

The career `state` is RL Career Hub's own data. Read it defensively (`Array.isArray(state.teams) ? ... : []`):
its shape can change with game updates.
