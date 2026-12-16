# plugin.json

Every plugin has one. The core checks it at start; a plugin with errors does not run, and the Plugins page shows
why. `node scripts/check-plugin.js <folder>` runs the same check (and more) before you share it.

```json
{
  "id": "my-plugin",
  "name": "My Plugin",
  "version": "1.0.0",
  "description": { "de": "Was es macht, in einem Satz.", "en": "What it does, in one sentence." },
  "features": [{ "de": "Eine Sache, die es kann", "en": "One thing it does" }],
  "author": "you",
  "license": "MIT",
  "homepage": "https://github.com/you/my-plugin",
  "core": ">=0.1.0",
  "game": ">=0.2.0-beta.38",
  "main": "main.js",
  "renderer": ["ui.js"],
  "styles": ["style.css"],
  "dependsOn": { "other-plugin": "^1.0.0" },
  "conflicts": ["some-old-plugin"],
  "provides": ["my-capability"],
  "careers": ["player", "manager"],
  "defaultEnabled": true,
  "settings": []
}
```

## Fields

| Field | Required | Meaning |
| --- | --- | --- |
| `id` | yes | 2-64 characters, `a-z 0-9 . -`, starting with a letter or digit. Also the folder name. **Never change it**: saves keep your data under it, settings are stored under it. |
| `name` | yes | The name players read (Plugins page, settings page). |
| `version` | yes | `1.0.0` or `1.0.0-beta.1`. Raise it with every release you share. |
| `description` | | One or two sentences. Text or `{ "de", "en" }`. |
| `features` | | Up to 24 short lines (text or `{ "de", "en" }`), shown on the Plugins page. Also accepted: `{ "de": [...], "en": [...] }`. |
| `author` | | Shown on the Plugins page next to *Community*. |
| `license` | | Your plugin's licence, e.g. `MIT`. Shown on the Plugins page. |
| `homepage` | | Where people find updates and report bugs. |
| `core` | | BoostHub versions it works with (default: any). **A wrong core version stops the plugin.** See [publishing.md](publishing.md#versions). |
| `game` | | RL Career Hub versions it was tested with. A mismatch is only a warning. |
| `main` | | The main-process file. |
| `renderer` | | Window files, run in this order (text or list). |
| `styles` | | CSS files for the game window (see [design.md](design.md#your-own-css)). |
| `drillStyles` | | CSS files for the game's training loading window (`drill-loading.html`, over the game while Rocket League starts). |
| `dependsOn` | | Plugins that must run first, with version ranges. If one is missing, off or broken, yours does not start. |
| `conflicts` | | Plugins that must not run together with yours. The one found later yields (built-in plugins win). |
| `provides` | | Capabilities you own. Only one plugin per capability can run; `ctx.services.provide(name)` only works for names listed here. |
| `careers` | | `["player"]`, `["manager"]` or both (default). Your game hooks, career modifiers and snapshot data only run in these careers. |
| `defaultEnabled` | | `false` = installed but off until the player turns it on. |
| `settings` | | Settings the core shows and stores for you, see below. |
| `languages` | | Language packs, see below. |

Files must be inside the plugin folder (no `..`, no absolute paths).

Version ranges: `*`, `1.2.3` (exact), `>=1.2.0`, `>1.2`, `<=2`, `<2`, `^1.2.0`, `~1.2.0`, several joined by spaces
(all must match) or by `||` (one must match). Pre-releases compare by their numbers (`0.2.0-beta.38`), and a
pre-release is lower than its release: `0.2.0-beta.1` does **not** satisfy `>=0.2.0`.

## Settings

Declare settings and the core draws them on its settings page (under your plugin's name), checks every value
and stores it. You never build a settings screen.

```json
"settings": [
  { "key": "difficulty", "type": "select", "default": "normal",
    "label": { "de": "Schwierigkeit", "en": "Difficulty" },
    "options": [ { "value": "easy", "label": { "de": "Leicht", "en": "Easy" } },
                 { "value": "normal", "label": { "de": "Normal", "en": "Normal" } } ] },
  { "key": "volume", "type": "number", "min": 0, "max": 100, "step": 5, "default": 80,
    "label": { "de": "Lautstärke", "en": "Volume" } },
  { "key": "showNews", "type": "boolean", "default": true, "scope": "save",
    "label": { "de": "News in dieser Karriere", "en": "News in this career" } },
  { "key": "apiKey", "type": "text", "secret": true, "section": { "de": "Erweitert", "en": "Advanced" },
    "label": { "de": "API-Schlüssel", "en": "API key" } }
]
```

| Key | Meaning |
| --- | --- |
| `key` | letters, digits, `_`, `-`, `.`; starts with a letter. Never rename it. |
| `type` | `boolean` (switch), `number` (slider with `min`/`max`/`step`), `select` (needs `options`), `text`, `color` (`#rrggbb`), `action` (a button, see below) |
| `default` | used until the player changes it (defaults per type: `false`, `min` or 0, the first option, `""`, `#ffffff`) |
| `label`, `description` | texts, both languages |
| `scope` | `"global"` (default): one value for the whole game. `"save"`: one value per career, stored in the save; it can only be changed with a career loaded. |
| `section` | groups rows of your plugin under a small heading (a text, `{ de, en }` or a key you added) |
| `requiresRestart` | the settings page tells the player to restart |
| `hidden` | stored and validated, but not shown (for values your own UI changes) |
| `secret` | a password field; the window only learns *whether* it is set. Read it in the main part only. |
| `lockedBy` | another plugin's setting overrides this one: `{ "plugin", "key", "is" (default `true`), "whenValue" (optional), "note" }`. While that plugin runs and its setting is `is` (and this one is `whenValue`), the row is dimmed and cannot be changed, with `note` beside it. The value itself stays. |

### Buttons: `"type": "action"`

A row with a button instead of a value, for things players do now and then ("Run setup again", "Clear the
cache"). The button calls one of your main part's actions; it stores nothing.

```json
{ "key": "rerun", "type": "action", "action": "open",
  "label": { "de": "Einrichtung erneut starten", "en": "Run setup again" },
  "button": { "de": "Starten", "en": "Start" } }
```

`action` is the name you register with `ctx.actions.register` (default: the key), `button` the button's label
(default "Run"). The action gets no payload; if it returns `{ toast: "..." }` (text or `{ de, en }`), the page
shows it. To open something in your window part, push to it: `ctx.ui.push("open")` → `ctx.on("open", fn)`.
A button needs a `main` file, is always `global` and has no value (`ctx.settings.set` refuses it).
For a button that changes something for good, add `"confirm": { "title": { de, en }, "text": { de, en }, "yes": { de, en } }`:
the page asks in the menu's own dialog first and calls the action only on "yes".

Read them with `ctx.settings.get(key, state?)` (main) or `ctx.settings.get(key)` (window). Settings are for
behaviour players could disagree about: give everything a good default.

## Language packs

A new language for the game and BoostHub is a plugin with `languages` and no code:

```json
{
  "id": "lang-pl",
  "name": "Polski (language)",
  "version": "0.1.0",
  "languages": [{ "code": "pl", "name": "Polski", "locale": "pl-PL", "file": "pl.json" }]
}
```

`pl.json` maps English to the translation: `{ "game": { "Settings": "Ustawienia" }, "core": { "Back": "Wstecz" } }`.
Missing lines stay English. The easiest start is **Settings → Language → Create language pack** in the menu: it
writes a folder with every text, ready to translate. `"rtl": true` for right-to-left languages.
Plugin texts written as `{ de, en }` are translated through the packs by their English text.
