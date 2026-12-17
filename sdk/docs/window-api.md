# The window part: `ctx` in ui.js

```js
// @ts-check
/** @param {import("./types/boosthub").WindowContext} ctx */
module.exports = function activate(ctx) {
  // add sections, tabs, home cards; listen to your main part
};
```

Window files run inside the game window, once every time it loads, in the order of `"renderer"`. They are bundled
into one script with the core: **you cannot `require` Node modules or other files here**; put shared code in the
same file or in an earlier window file and pass it on through a global of your own (`window.__myPlugin`), or
better, keep logic in `main.js` and ask for results with actions. A file that throws while starting is logged and
skipped; the other files and plugins go on.

| `ctx.…` | |
| --- | --- |
| `id`, `info` | your id; `{ name, version, careers, ... }` from your manifest |
| `log.debug/info/warn/error` | into `core.log` (and the window console) |
| `t(text, vars?)` | a text in the current language: a key, `{ de, en }` or a plain string; `{name}` placeholders |
| `i18n.add({ de: {...}, en: {...} })`, `i18n.language()`, `i18n.onChange(fn)` | your text keys, the language, language changes |
| `dom.h(tag, props, ...children)`, `dom.clear(el)`, `dom.keepFocus(el, draw)` | build elements (texts are always inserted as text, never HTML) |
| `icon(name, size?)` | one of the core's line icons as `<svg>` (names below) |
| `ui` | sections, tabs, home cards, overlays, notifications, the UI kit, formatting |
| `ui.kit` | the building blocks of every page: [ui-kit.md](ui-kit.md) |
| `invoke(action, payload)` | call an action of your main part (a promise) |
| `on(name, fn)` | events your main part sends with `ctx.ui.push(name, data)` |
| `snapshot()` | your part of the game's snapshot (what main gives with `ctx.ui.snapshot`), or `null` |
| `asset(file)` | the URL of a file in your plugin folder, e.g. `ctx.asset("img/banner.jpg")` |
| `settings.get(key)`, `settings.set(key, value)` | your settings (`set` is a promise and validates) |
| `game` | the game window: `snapshot()`, `refresh()`, `render()`, `has(name)`, `get(name)`, `set(name, value)`, `names()`, `sendKey(key)` |
| `hooks` | change the game window's own functions (`hub:<name>`) |
| `events.on(name, fn)` | window events: `core:ui-ready`, `core:language`, `settings:changed`, the `game:*` events (without `state`) |
| `focus`, `input` | controller focus and input (see [design.md](design.md#controller)) |

## Sections and tabs

The top bar has **sections** (icons; L1/R1 or Q/E switch them), each section has **tabs** (pills below it;
L2/R2 or 1/3 switch them). Your plugin can add both, and tabs to the sections of other plugins.

```js
ctx.ui.addSection({ id: "my-plugin", title: { de: "Meins", en: "Mine" }, icon: "star", order: 60, visible: () => !!ctx.snapshot() });

ctx.ui.addTab({
  id: "my-plugin.overview",       // your id as prefix
  section: "my-plugin",
  title: { de: "Übersicht", en: "Overview" },
  order: 1,
  visible: () => !!ctx.snapshot(),
  badge: () => ctx.snapshot()?.unread || 0,    // a number or "dot" on the tab and its section
  banner: "stats",                // the picture behind the title, see below
  render(el, api) {
    el.append(ctx.ui.kit.card({ title: "Hello" }));
    return () => { /* cleanup: runs when the page is drawn again or left */ };
  },
});
```

A section only shows when it has at least one visible tab. Sections of the built-in career menu: `home`,
`career`, `team`, `competitions`, `stats` (all with a career loaded), plus `settings` (always). Built-in plugins
add more (`lifestyle`, `ranked`). Tabs in a section that does not exist (its plugin is off) are simply not shown:
depend on that plugin, or bring your own section.

| Tab field | |
| --- | --- |
| `id`, `section`, `title`, `order` | required: id and either `render` or `activate` |
| `pageTitle`, `subtitle` | the big title on the page (default: `title`) and a line below it |
| `visible()` | asked whenever the frame is drawn; keep it cheap |
| `badge()` | a number or `"dot"` |
| `banner` | a core picture key (`career`, `money`, `ranked`, `competitions`, `team`, `stats`, `rivals`, `titles`, `archive`, `awards`, `settings`), your own picture (`ctx.asset("banner.jpg")`, a very wide strip with the subject on the right), or `false` |
| `full: true` | edge to edge: no title, no padding (for pages that draw a big picture of their own) |
| `kicker` | the gold word over the title (default: the section's name; `false` for none) |
| `render(el, api)` | draw the page into `el`; `api`: `{ id, h, icon, t, refresh, toast, close, select, head }` |
| `activate()` / `isActive()` | instead of `render`: a tab that drives a screen of the game |
| `replaces` | a tab id (or a list) this tab stands in for while it is visible, e.g. `"hub.socials"`: that tab leaves the row, yours takes its place and its badge (when you have none) and counts as active while that game screen is on. `ctx.ui.select("hub.socials")` still opens the game's screen |

The page head is drawn by the core, the same on every page (DESIGN.md): the kicker, the title, the subtitle, a
place in the middle and one on the right. `api.head({ sub, center, action, title, kicker })` fills it from your page:
`sub` your page's one-line state, `center` a switch (`kit.pills`), `action` your page's one secondary button
(`kit.button(label, { kind: "secondary", className: "big", icon })`) or a list. Each key you pass replaces what was
there (`null` empties it). A page that draws itself again later keeps `api` and calls `head()` on every draw.

Navigation: `ctx.ui.select(tabId)`, `selectSection(id)`, `open(tabId)`, `close()`, `refresh()` (draw the open page
again, keeping the scroll and the focus), `update()` (redraw the frame: badges, visibility), `activeTab()`,
`page` (the open tab id), `isOpen`.

Inside a tab: sub-tabs with `ctx.ui.kit.views`, deeper pages with `ctx.ui.kit.subpages` (○ / Esc / B goes back).
See [ui-patterns.md](ui-patterns.md).

## Home cards

The career home shows a plugin's card as a small round button **while it has something new** (a badge); one press
opens the card as a popup. A card that is one of the things players use most can ask for a **tile** in Home's row
instead (next to Training and the inbox): `tile: { open() { ... }, art }` (`art`: a picture URL, e.g.
`ctx.ui.asset("sections/ranked.jpg")`); the tile shows the title and the `hint`, a press calls `open()`.

```js
ctx.ui.addHomeCard({
  id: "my-plugin.card",
  title: { de: "Mein Plugin", en: "My plugin" },
  icon: "star",                    // or glyph: "42"
  order: 60,
  visible: () => !!ctx.snapshot(),
  badge: () => ctx.snapshot()?.open || 0,
  hint: () => "3 of 10 done",      // the tip beside the icon
  render(el, o) {                  // the popup's content; o.close() closes it
    el.append(ctx.ui.kit.button({ de: "Öffnen", en: "Open" }, { kind: "gold", onClick: () => ctx.ui.select("my-plugin.overview") }));
  },
});
```

A button in the popup that opens a page closes the popup by itself.

## Dialogs, choices, notifications, toasts

Never use `alert`, `confirm` or `prompt`: they freeze the game window and ignore the controller.

```js
// a dialog above everything (the game's own dialogs included)
const o = ctx.ui.overlay({
  kind: "popup",                   // "popup" | "wide" | "full"
  kicker: "My plugin", title: { de: "Titel", en: "Title" }, text: "A line.",
  render(body, o) { body.append(ctx.ui.kit.input({ key: "mp/name" })); },
  buttons: [{ label: { de: "Speichern", en: "Save" }, kind: "gold", onClick: () => save() /* return false keeps it open */ }],
  onClose(value) {},
});

// one answer: resolves with the value, or null on ○ / Esc
const pick = await ctx.ui.choice({ title: "Which mode?", options: [{ label: "1v1", value: 1, hint: "alone" }, { label: "2v2", value: 2 }] });

// yes or no
if (await ctx.ui.kit.confirm({ title: "Sell the car?", yes: "Sell", danger: true })) { /* ... */ }

// a card at the top right; its action runs with △ / Y or V
ctx.ui.notify({ kicker: "My plugin", title: "Goal reached", text: "10 matches", action: { label: "View", run: () => ctx.ui.select("my-plugin.overview") } });

ctx.ui.toast("Saved");               // a short line at the bottom right
ctx.ui.toast("Not enough money", "error");
```

Overlays stack; ○ / Esc closes the newest one, every overlay has a round ✕ for the mouse and a click beside a
`popup` or `wide` one closes it (`dismiss: false` turns these off). The controller focus stays inside.
A dialog you build yourself (outside `overlay`) gets the focus with `const release = ctx.focus.pushModal(el)`.
Where a page starts for the controller: give its main button `data-focus-default` (the first one on screen
wins). For screens you do not draw yourself, `ctx.focus.preferStart(selector)` names the thing to start on
(the career skin makes the match preview start on "Play match" this way).

## Formatting and pictures

```js
ctx.ui.money(15357)                 // "$15K", the game's own style
ctx.ui.money(1300, { full: true })  // "$1,300"
ctx.ui.number(1437)                 // "1,437"
ctx.ui.empty({ icon: "info", title: "Nothing yet", text: "..." })   // the one empty state (also kit.empty)
ctx.asset("img/logo.png")           // a file of your plugin
ctx.ui.asset("ranks/gold.png")      // one of the core's pictures (core/assets)
ctx.ui.picture("ranks/gold.png", { stage: true })   // the same as <img>, or null when pictures are not reachable
```

Icons (`ctx.icon(name)`, `icon:` fields): `home trophy users medal chart gear calendar coin user car play forward
pause bracket chevron back check star news inbox menu plug pulse exit save trash target chat briefcase dumbbell
info globe`.

## The header, the menu and the button bar

```js
ctx.ui.addHeaderItem({ id: "my-plugin.clock", order: 50, render: () => ctx.dom.h("div", { class: "rlc-head-item" }, "12:00") });
// a badge on the avatar (the Social Hub shows "LIVE" there while you stream); call ctx.ui.update() when it changes
ctx.ui.addAvatarBadge({ id: "my-plugin.live", render: () => (live ? { text: "LIVE", tone: "live", title: "Streaming" } : null) });
ctx.ui.addMenuItem({ id: "my-plugin.help", title: "Help", icon: "info", run: () => openHelp() });   // the avatar menu (danger: true for red)
ctx.ui.setContextHints("my-plugin", [{ action: "aux", label: "Sort", key: "S", run: sort }]);   // "aux": □/X, "aux2": △/Y; [] removes them
ctx.ui.holdInput();   // you change the game's screen (load a save): input waits until it shows, so piled-up presses do not land on it
ctx.ui.onBack((source) => false);     // "back" before the core's own back: return true when you used it
```

Clear your context hints when your page goes away (return a cleanup from `render`).

## The side panel (hold △)

Holding △ (Y on Xbox, Tab on the keyboard) opens a panel on the right, the mirror of the quick navigation (hold L2,
left). Its tabs are icons, L1/R1 switch them; a short △ press keeps doing what △ always does. A plugin adds a tab:

```js
ctx.ui.addSideTab({
  id: "my-plugin.notes",
  icon: "news",                       // or glyph: "Y"
  title: { de: "Notizen", en: "Notes" },
  order: 60,
  badge: () => unread,                // adds up on the △ key in the header
  visible: () => !!ctx.snapshot(),
  render(el, api) {
    el.append(api.h("button", { class: "rlc-btn", "data-focus-default": "", onclick: () => api.refresh() }, "Refresh"));
    api.onBack(() => false);          // a sub-view? go back to its list here and return true
  },
});
ctx.ui.openSide("my-plugin.notes");   // open it on your tab
ctx.ui.closeSide();                   // close it before you open a window of the game
```

Styles from `ctx.ui.addStyle` reach the panel too. The built-in tabs (friends, messages, invites, Y, inbox) come
from the plugin `social`; another plugin opens a conversation there with `ctx.events.emit("social:open", { pid })`.

## A row in the quick navigation (hold L2)

Under the list of tabs, the quick navigation has a foot for small switches (the menu music's on/off is one):

```js
ctx.ui.addQuickFoot({
  id: "my-plugin.switch",
  order: 50,
  render(el, api) {
    el.append(api.h("button", { class: "rlc-quick-item", onclick: () => { toggle(); api.refresh(); } }, "On / off"));
  },
});
```

`api`: `{ h, icon, t, refresh, close }`. A row that draws nothing is left out.

Something live behind the quick navigation (music playing) can show on its chip in the top bar:
`ctx.ui.setNavNote({ kind: "music", title: "Track name" })` draws three small moving bars there (the title in its
tip); `ctx.ui.setNavNote(null)` takes them away.

## Data from the main part

| Need | Use |
| --- | --- |
| what a page or card shows right away | `ctx.snapshot()` (main: `ctx.ui.snapshot`) |
| bigger or rarer data (a detail page, a long list) | `await ctx.invoke("action", payload)` |
| main tells the window something happened | `ctx.on("name", fn)` (main: `ctx.ui.push`) |
| after your action changed the career | `await ctx.game.refresh()` (a fresh snapshot, the game redraws), then `ctx.ui.refresh()` |

Actions are refused while a match is played (the promise rejects with a message starting with `locked:`); show a
toast instead of an error page.

## Hooks

`ctx.hooks.before/after/around("hub:<name>", fn)` change functions of the game window (its screens and its
helpers), like the main part's hooks. Example from the built-in plugins: `hub:render` (the game drew its screen).
These are RL Career Hub's own functions and change with its updates: check `ctx.game.has(name)` first.

## Styles

`ctx.ui.addStyle(css)` adds CSS to BoostHub's menu (it lives in a shadow root, so page CSS does not reach it) and to
the overlays; it returns a remover. `"styles"` in `plugin.json` are for the game window itself (the game's own
screens). Prefix every class with your own short prefix. See [design.md](design.md#your-own-css).
