# The UI kit: `ctx.ui.kit`

The building blocks of BoostHub's pages, for your plugin. Each function returns an element drawn with the core's
own classes, so your page looks like the rest of the menu without CSS of your own, follows the performance mode
and works with the controller.

```js
const kit = ctx.ui.kit;
el.append(kit.card({ title: "Season", body: kit.stats([{ label: "Wins", value: 12, tone: "ok" }]) }));
```

Common rules:

- **Texts** are plain strings, your keys (`ctx.i18n.add`) or `{ de, en }` objects; the kit translates them.
- **`key`** on anything the player can select: its `data-focus-key`. When your page is drawn again, the controller
  focus stays on the element with the same key. Make keys stable and unique: `my-plugin/team/42`.
- **`body`, `right`, `actions`** take an element, a text, an array of them, or nothing (`null` / `false`).

## Blocks

| Function | Draws |
| --- | --- |
| `card({ title, kicker, icon, chip, chipKind, body, actions, key, onClick, className })` | the main block of a page. With `onClick` the whole card is a button. |
| `grid(children, { min })` | cards side by side, as many as fit (each at least `min` px, default 260) |
| `list(rows, { title })` | rows inside one card |
| `row({ title, text, icon, right, onClick, key, disabled })` | one line: title, a short line below, something on the right. With `onClick`: a button with a chevron. |
| `stats([{ label, value, sub, tone }])` / `stat(def)` | numbers with labels; `tone`: `"ok"`, `"bad"`, `"gold"` |
| `kv([[label, value], ...])` | label / value pairs (a value can be an element) |
| `title(text)` | a small uppercase heading between blocks |
| `chip(text, kind)` | a small label; `kind`: `"ok"`, `"warn"`, `"bad"`, `"gold"` |
| `badge(n \| "dot")` | the gold count of tabs and pills |
| `progress(0..1)` | a bar |
| `banner(text, { icon, actions })` | a gold note across the page: something to know or do now |
| `empty({ icon, title, text, actions, size })` | the one empty state; `size`: `"small"`, `"inline"` |

## Controls

| Function | Draws |
| --- | --- |
| `button(label, { kind, small, icon, onClick, key, disabled, title, className })` | `kind`: `""` (a quiet pill), `"ghost"` (quieter), `"secondary"` (the gold-bordered pill of a page head; `"primary"` looks the same), `"gold"` (the one main action of a page), `"danger"`; `className: "big"` for the head button or a hero button |
| `toggle({ value, onChange(on), key, label, disabled })` | an on/off switch |
| `select({ value, options: [{ value, label }], onChange(value), key })` | a drop-down; ✕ on a controller opens the core's list |
| `input({ value, placeholder, type, maxLength, onChange(v), onInput(v), key })` | a text field (`onChange` when it is left or on Enter) |
| `slider({ value, min, max, step, format(v), onChange(v), key })` | a slider with its value; left/right on a controller move it |
| `field({ label, text, control })` | a labelled control, like a row of the settings page |
| `confirm({ kicker, title, text, yes, no, danger })` | asks yes or no in the menu's own dialog; resolves `true` / `false` |

```js
el.append(
  kit.list([
    kit.field({ label: { de: "Aktiv", en: "Active" }, control: kit.toggle({ value: on, key: "mp/on", onChange: (v) => save({ on: v }) }) }),
    kit.field({ label: { de: "Tempo", en: "Pace" }, control: kit.slider({ value: 50, min: 0, max: 100, step: 5, key: "mp/pace", onChange: (v) => save({ pace: v }) }) }),
  ])
);
```

For values the player sets once, declare a setting in `plugin.json` instead: the core draws it on the settings
page for you.

## Sub-tabs: `pills` and `views`

`pills({ items: [{ id, title, badge }], value, onSelect(id), key })` draws a row of pills, the small tabs inside a
page. Usually you want `views`, which also swaps the content below:

```js
render(el) {
  const v = kit.views(el, {
    id: "my-plugin.stats",                 // remembers the open view under this id while the game runs
    views: [
      { id: "season", title: { de: "Saison", en: "Season" }, render: (body) => body.append(seasonTable()) },
      { id: "career", title: { de: "Karriere", en: "Career" }, badge: () => newCount(), render: (body) => body.append(careerTable()) },
      { id: "secret", title: "Secret", visible: () => unlocked(), render: (body) => { /* ... */ return () => cleanup(); } },
    ],
  });
  return v.dispose;                        // runs the open view's cleanup when the page goes away
}
```

The returned control: `current` (the open view's id), `select(id)`, `refresh()` (draw again, keeping the focus),
`dispose()`. A view's `render(body, ctl)` may return a cleanup function. Pill keys are `<id>/<view id>`.

## Sub-pages: `subpages`

A tab with a home view and deeper pages (a team, a player, a tournament), each with a back button. ○ / Esc / B goes
back one page before it leaves the tab; leaving the tab starts at the home view next time (unless `keep: true`).

```js
const nav = kit.subpages({
  tab: "my-plugin.teams",                                  // the tab this navigator draws
  home(body, nav, api) {
    body.append(kit.list(teams.map((t) => kit.row({ title: t.name, key: `my-plugin/team/${t.id}`, onClick: () => nav.open("team", { id: t.id }) }))));
  },
  pages: {
    team: {
      title: (p) => teamName(p.id),                        // a text or a function of the params
      actions: (p, nav) => [kit.button("Compare", { small: true, onClick: () => nav.open("compare", { a: p.id }) })],
      render(body, p, nav, api) { /* draw the team; may return a cleanup */ },
    },
    compare: { title: "Compare", render(body, p) { /* ... */ } },
  },
});
ctx.ui.addTab({ id: "my-plugin.teams", section: "my-plugin", title: "Teams", render: nav.render });
```

The navigator: `open(page, params)` (also from elsewhere, e.g. a notification: it switches to the tab),
`back()` (false on the home view), `home()`, `current()` (`{ page, params }` or `null`), `depth`. Params should
be plain data (ids, not objects): a sub-page is drawn again from them whenever the page refreshes. The back
button's key is `<tab>/sub/back`.

## Things that are not in the kit

- **Dialogs and notifications** are `ctx.ui.overlay`, `ctx.ui.choice`, `ctx.ui.notify`, `ctx.ui.toast`
  ([window-api.md](window-api.md#dialogs-choices-notifications-toasts)).
- **Your own elements**: `ctx.dom.h(tag, props, ...children)` builds anything else. Props: `class` (a string or
  an array, falsy entries skipped), `style` (an object), `on<event>` handlers, `data-*`, any attribute. Children are
  elements, texts (always inserted as text, never as HTML) or arrays.

```js
const { h } = ctx.dom;
el.append(h("div", { class: ["mp-badge", won && "won"], "data-focus-key": "mp/b", onclick: open }, ctx.icon("trophy", 18), "Champion"));
```

Prefer kit blocks and core classes (`rlc-card`, `rlc-row`, `rlc-chip`, `rlc-btn`, `rlc-grid`, `rlc-section-title`,
`num` for numbers) over your own CSS; see [design.md](design.md).
