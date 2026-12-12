# Quality: performance, errors, data, dos and don'ts

## Performance

The game runs a simulation and a renderer at the same time, often next to Rocket League. Your plugin must not be
the reason it stutters.

- **The snapshot is small** (`ctx.ui.snapshot`): it is built every time the game sends its state to the window.
  Counters, short lists (cap them: 20-50 items), ids and names. No full tables, no history, no pictures.
- **Bigger data on demand**: a detail page asks with `ctx.invoke` when it opens.
- **Hooks and modifiers are hot paths.** `league:matchRating` and rating modifiers run for every player in every
  simulated match. No loops over all players inside them, no file access, no logging per call. Cache per day.
- **No timers in the main part** unless you really need them; react to events. Window timers: once a second at
  most, stopped in your page's cleanup.
- **No synchronous file work while playing** (except your small `ctx.data` file). Never read or write big files on
  `game:day-advanced`.
- **Draw once.** Build a page in one go, then `append`. Do not redraw the whole page on every input; `kit.views`
  and `ctx.ui.refresh()` keep the focus when you do.
- **Performance mode** turns off effects: follow it in your CSS ([design.md](design.md#your-own-css)).

## Errors

The core keeps one plugin's mistake from taking down the game, but the player still notices a broken feature.

What the core does for you:

- **Start**: if `activate` throws, your plugin is marked failed (the Plugins page shows the message) and the others
  start normally.
- **Window code that does not compile** (a syntax error) is left out of the window bundle before it runs, and the
  reason is logged (`plugin "my-plugin": its window code does not compile, so it is left out of the window (...)`). The rest of the menu works. `check-plugin.js`
  finds this before you share.
- **A window file that throws while starting** is logged; your other files still run.
- **Listeners, hooks, modifiers, snapshot functions, kit callbacks** are wrapped: an error is logged with your
  plugin id and skipped (a hook that throws is passed over, the game's function still runs).
- **Actions** that throw answer the window with the error message (the promise rejects).

What you do:

- **Expect missing data.** No career loaded, a career type you do not support, a team without players, an older
  save without your store, a game update that renamed a field. Check and return early.
- **Fail small.** If a game function you hook is not there (`ctx.hooks.has`), turn that part off and log one
  warning, instead of throwing.
- **Catch your promises** in the window: `ctx.invoke(...).catch((e) => ctx.ui.toast(e.message, "error"))`.
  While a match is played actions are refused with `locked: ...`: tell the player to wait, do not show an error page.
- **Log with `ctx.log`**, short and useful: what failed, with which id. `debug` for details (shown with *Detailed
  log* on). Players attach `core.log` to bug reports; that is how you will see your errors.
- **Never swallow errors silently** in logic that changes the career: a half-applied change is worse than none.
  Change the career in one go at the end.

## Save data rules

- Your career data lives in `ctx.store` (`state.rlcCore.plugins[id]`), versioned, JSON only, small.
- Do not add fields to the game's own objects (`state.teams[i].myThing`). If you must mark a game object, keep a map
  by id in your store.
- Things you create in the game's data (a player, a news item, a mail) must be complete and valid for the game,
  so the save works with your plugin turned off.
- Never delete what you did not create. Never write the save file yourself: the game saves (`ctx.game.save()`).
- Global data (`ctx.data`) never holds anything from one career.
- Keys, tokens and passwords: a `secret` setting, read only in the main part, never logged, never in the snapshot.

## Dos and don'ts

Do:

- Build on `ctx.career` (money, mail, condition, relations, memory, modifiers) instead of copying it.
- Give every setting a good default; most players never open the settings.
- Prefix everything with your plugin id: tabs, keys, events, memory types, CSS classes (short prefix).
- Support both careers, or say which with `"careers"`.
- Test your logic with `node --test` and the [testing helpers](testing.md).
- Write a README: what it does, how to install, what it changes in the game, licence.

Don't:

- Don't call the network without asking. A plugin that sends or fetches anything needs a setting that is off by
  default, and its description says what goes where.
- Don't touch BakkesMod, its plugins or settings, RCON passwords, Rocket League files or other programs.
- Don't read or change other plugins' data or the core's files. Use their services and events.
- Don't patch game functions by assigning them (`ctx.game.set`): use hooks, which are undone.
- Don't block: no busy loops, no synchronous waits, no `child_process` while a match runs.
- Don't use `eval`, `new Function`, `alert`, `confirm`, `prompt`, `document.write`, or `innerHTML` with game data.
- Don't ship pictures, sounds or code you may not share.
- Don't present your plugin as official or as made by BoostHub; it shows as *Community* with your name.
