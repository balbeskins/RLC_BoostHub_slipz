# Getting started

## What a plugin is

A plugin is a folder with a `plugin.json` and up to two code parts:

| Part | File (you choose the name) | Runs in | Does |
| --- | --- | --- | --- |
| **main** | `main.js` (`"main"`) | the game's main process (Node.js, next to RL Career Hub's engine) | game logic, career data, files, hooks on the engine |
| **window** | `ui.js` (`"renderer"`, a list) | the game window (Chromium, inside BoostHub's menu) | sections, tabs, cards, dialogs, styles |

Both are optional: a plugin can be only game logic, only screens, only CSS, or only a language pack.
The two parts talk through **actions** (window asks, main answers), **pushes** (main tells the window) and the
**snapshot** (main gives a small copy of its data that arrives with every redraw of the game).

```
my-plugin/
  plugin.json      id, name, version, texts, which files, settings
  main.js          module.exports = function activate(ctx) { ... }
  ui.js            module.exports = function activate(ctx) { ... }
  style.css        optional, "styles": ["style.css"]
  img/banner.jpg   optional pictures (your own or freely licensed), ctx.asset("img/banner.jpg")
  README.md        what it does, how to install, licence
```

## Where plugins live

- Players: `Documents\RL Career Core\plugins\<id>\` (the BoostHub menu → Plugins → *Open plugin folder*).
- Built-in plugins: `core/plugins/<id>/` in this repository. Same API, same rules.

Folders whose name starts with `_` or `.` are skipped, which is handy to park a plugin.

## Lifecycle

1. **Game start.** The core reads every `plugin.json`, checks it, its core version, dependencies, conflicts and
   capabilities, and starts the plugins that may run, dependencies first. Starting means: your `main` file is
   `require`d and its exported function is called with `ctx`. Throwing there marks your plugin as failed (the
   Plugins page shows why); the others go on.
2. **Window load.** Every time the game window loads, the core builds one script from its own window code and
   the window files of every active plugin and runs it. Your window files run in the order of `"renderer"`;
   each exports `function activate(ctx)`. A file that does not even compile is left out (and logged), so one
   broken plugin never takes down the menu.
3. **Playing.** Your listeners, hooks, tabs and actions do their work. Careers are loaded and closed
   (`game:career-loaded`, `game:career-closed`); your code must cope with "no career" at any time.
4. **Game end.** If your main module (or the value `activate` returned) has `deactivate()` or `dispose()`, it is
   called. Then the core removes everything you registered: listeners, hooks, services, actions, career modifiers.

Turning a plugin on or off takes effect after a restart of the game. Nothing is ever half-loaded.

## Your first plugin, step by step

1. Scaffold it (or copy [templates/basic-plugin](../templates/basic-plugin) by hand):

   ```
   node scripts/new-plugin.js match-counter --name "Match Counter" --author you
   ```

2. Open `match-counter/plugin.json`: write the description and features in German and English, check `core`
   (the BoostHub version you test with; the **System** page of the menu shows it).

3. `main.js` keeps a counter in the career save and gives the window a copy:

   ```js
   module.exports = function activate(ctx) {
     const store = ctx.store.define({ version: 1, defaults: () => ({ matches: 0 }) });
     ctx.events.on("game:match-finished", ({ state, ok }) => { if (ok && state) store.get(state).matches++; });
     ctx.ui.snapshot((state) => ({ matches: store.get(state).matches }));
   };
   ```

4. `ui.js` shows it on a tab in the Career section:

   ```js
   module.exports = function activate(ctx) {
     const kit = ctx.ui.kit;
     ctx.ui.addTab({
       id: "match-counter.main",
       section: "career",
       title: { de: "Matchzähler", en: "Match counter" },
       visible: () => !!ctx.snapshot(),
       render(el) {
         el.append(kit.stats([{ label: { de: "Matches", en: "Matches" }, value: ctx.snapshot().matches, tone: "gold" }]));
       },
     });
   };
   ```

5. Check it, then try it:

   ```
   node scripts/check-plugin.js match-counter
   ```

   Copy the folder into `Documents\RL Career Core\plugins`, start the game with the BoostHub shortcut, load a
   career, open the menu (`F10` or Start on a controller) and go to **Career → Match counter**.

6. Look at `Documents\RL Career Core\logs\core.log` when something does not show up: every plugin problem is
   written there, with your plugin id as prefix. The **Plugins** page lists problems too.

7. Write a test with the fake contexts ([testing.md](testing.md)) and share it ([publishing.md](publishing.md)).

## Developing faster

- Changes apply after a restart of the game (*Restart the game* in the BoostHub settings). The window script is rebuilt
  on every load of the game window, the main part when the game starts.
- Turn on **Detailed log** (BoostHub settings, advanced) to see `ctx.log.debug` lines.
- Not sure a game function exists? The **System** page shows which game parts the core found, and
  `ctx.hooks.has("league:someName")` tells you at run time.
- Add `// @ts-check` and a JSDoc type to get autocompletion from [types/boosthub.d.ts](../types/boosthub.d.ts):

  ```js
  // @ts-check
  /** @param {import("./types/boosthub").MainContext} ctx */
  module.exports = function activate(ctx) { /* ... */ };
  ```

Next: [manifest.md](manifest.md) for every `plugin.json` field, or [ui-patterns.md](ui-patterns.md) for the
screens.
