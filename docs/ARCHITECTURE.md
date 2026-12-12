# Architecture

```
Documents\RL Career Core\
  game\resources\app.asar   copy of the game + 2 lines  ──┐
  core\boot\main.js         started by those lines   <────┘
  core\kernel\              the platform (no game knowledge)
  core\game\adapter.js      the only part that knows the game's internals
  core\renderer\            the core inside the game window
  plugins\                  user plugins
  data\                     saves (--user-data-dir), data\rlc-core\ = core data
```

## Start

1. The game's `main.js` ends with one added line that calls `core/boot/main.js` → `boot({ scope })`.
   `scope` is a function created inside `main.js`, so the core can reach that file's own functions and variables.
   `engine/league.js` gets the same kind of line.
2. `boot` creates the **Kernel**, the **GameAdapter** and the **WindowLink**, then starts the plugins.
   Any failure is logged and the game starts normally.
3. When the game window loads, `WindowLink` builds one script (core window code + plugin `renderer` files)
   and runs it in the window. The window talks to the main process through `window.RLCBridge` (a preload).

## Kernel (`core/kernel`)

| Part | Job |
| --- | --- |
| `events.js` | event bus; listener errors are isolated |
| `hooks.js` | one wrapper per game function, handlers in priority order, crashing handlers skipped, original restored when unused |
| `services.js` | capabilities: one provider per name |
| `settings.js` | declared settings, validation, global and per-career values, change events |
| `storage.js` | atomic JSON files with backup; per-career data in `state.rlcCore` with versions and migrations |
| `manifest.js` | checks `plugin.json` |
| `plugins.js` | finds plugins, checks versions, dependencies, conflicts and capabilities, orders and starts them |
| `kernel.js` | ties it together and builds each plugin's `ctx` |
| `bundle.js` | builds the window script |

The kernel knows nothing about RL Career Hub. All game knowledge is in `core/game/adapter.js`:
it names the functions it needs (probes), registers the hook places (`engine:`, `main:`, `league:`)
and turns game calls into events. When the game changes, this is the one file to adapt;
the **System** page of the core menu shows which probes were found.

## Window (`core/renderer`)

| Part | Job |
| --- | --- |
| `main.js` | starts everything, builds `window.RLC` and each plugin's window `ctx` |
| `shell.js` | the core menu: shadow DOM overlay, navigation, pages, toasts |
| `theme.js` | design tokens (CSS variables) and the core's look |
| `kit.js` | the UI kit (`ctx.ui.kit`): cards, rows, stats, pills, sub-tabs, sub-pages, form controls; public API for plugins ([sdk/docs/ui-kit.md](../sdk/docs/ui-kit.md)) |
| `input.js` | keyboard + controller → actions (`up`, `confirm`, `back`, `menu` …), focus movement |
| `page-*.js` | built-in pages: settings, plugins, system |

The core menu lives in a shadow root, so it never breaks the game's CSS and the other way round.

## Data

| What | Where |
| --- | --- |
| global settings | `data\rlc-core\settings.json` |
| plugin on/off | `data\rlc-core\plugins.json` |
| plugin data across careers | `data\rlc-core\plugins\<id>.json` |
| per-career data and settings | inside the save: `state.rlcCore = { v, settings, plugins: { <id>: { v, data } } }` |

Saves stay loadable by the normal game: it keeps unknown fields and ignores them.

## Installer (`installer/`)

`install.js` copies the game, writes the patched archive from the untouched `app.asar.original`
(`patch.js`, `asar.js`), places `core\`, takes over saves once, and creates shortcuts.
It is idempotent and doubles as repair and game-update tool.
