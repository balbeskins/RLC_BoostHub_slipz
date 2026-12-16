# UI patterns

Ready recipes. Each one is complete: paste it into your `ui.js`, replace `my-plugin`, and it works. The
[section template](../templates/section-plugin/ui.js) puts most of them together.

## A section of your own with two tabs

```js
module.exports = function activate(ctx) {
  const kit = ctx.ui.kit;
  const inCareer = () => !!ctx.snapshot();

  ctx.ui.addSection({ id: "my-plugin", title: { de: "Werkstatt", en: "Garage" }, icon: "car", order: 60, visible: inCareer });

  ctx.ui.addTab({
    id: "my-plugin.cars", section: "my-plugin", order: 1, title: { de: "Autos", en: "Cars" }, visible: inCareer,
    render(el) {
      const d = ctx.snapshot();
      el.append(kit.grid(d.cars.map((c) => kit.card({ title: c.name, chip: c.rating, key: `my-plugin/car/${c.id}` }))));
    },
  });

  ctx.ui.addTab({
    id: "my-plugin.shop", section: "my-plugin", order: 2, title: { de: "Shop", en: "Shop" }, visible: inCareer,
    render(el) { el.append(kit.empty({ icon: "coin", title: { de: "Bald", en: "Soon" } })); },
  });
};
```

The section shows when at least one of its tabs is visible. L1/R1 reach it, L2/R2 switch its tabs.

## A tab in someone else's section

```js
ctx.ui.addTab({ id: "my-plugin.history", section: "stats", order: 50, title: { de: "Verlauf", en: "History" }, render(el) { /* ... */ } });
```

Core sections with a career loaded: `home`, `career`, `team`, `garage` (the car and the title, like Rocket
League's Garage), `competitions`, `stats` (drawn by the built-in career-ui plugin), always: `settings` (not in the
bar: the avatar menu opens it). A section of your own can stay out of the bar with `nav: false`. Pick an `order` that puts your tab after the built-in ones.

## A list with a page per item

```js
const nav = ctx.ui.kit.subpages({
  tab: "my-plugin.players",
  home(body, nav) {
    const d = ctx.snapshot();
    body.append(ctx.ui.kit.list(d.players.map((p) => ctx.ui.kit.row({
      title: p.name, text: p.team, right: ctx.ui.kit.chip(String(p.rating)),
      key: `my-plugin/p/${p.id}`, onClick: () => nav.open("player", { id: p.id }),
    }))));
  },
  pages: {
    player: {
      title: (p) => ctx.snapshot().players.find((x) => x.id === p.id)?.name || "",
      render(body, p) {
        let alive = true;
        body.append(ctx.ui.kit.empty({ size: "inline", text: { de: "Lädt …", en: "Loading …" } }));
        ctx.invoke("player", { id: p.id }).then((detail) => {
          if (!alive) return;                       // the page was left in the meantime
          body.textContent = "";
          body.append(ctx.ui.kit.card({ title: "Career", body: ctx.ui.kit.kv(detail.lines) }));
        });
        return () => { alive = false; };
      },
    },
  },
});
ctx.ui.addTab({ id: "my-plugin.players", section: "my-plugin", title: { de: "Spieler", en: "Players" }, render: nav.render });
```

Open a sub-page from anywhere (a notification, a home card): `nav.open("player", { id })` switches to the tab.

## Sub-tabs inside a page

```js
render(el) {
  return ctx.ui.kit.views(el, {
    id: "my-plugin.table",
    views: [
      { id: "league", title: { de: "Liga", en: "League" }, render: (b) => b.append(table("league")) },
      { id: "cup", title: { de: "Pokal", en: "Cup" }, render: (b) => b.append(table("cup")) },
    ],
  }).dispose;
}
```

## A card on the career home

```js
ctx.ui.addHomeCard({
  id: "my-plugin.today", title: { de: "Heute", en: "Today" }, icon: "calendar", order: 60,
  visible: () => !!ctx.snapshot(),
  badge: () => ctx.snapshot()?.todo || 0,
  hint: () => `${ctx.snapshot()?.todo || 0} open`,
  render(el, o) {
    el.append(
      ctx.ui.kit.stats([{ label: "Open", value: ctx.snapshot().todo, tone: "gold" }]),
      ctx.ui.kit.button({ de: "Alle ansehen", en: "See all" }, { kind: "gold", key: "home/my-plugin", onClick: () => ctx.ui.select("my-plugin.cars") })
    );
  },
});
```

Home cards are small round buttons above the home table; keep the popup short (one or two blocks and one main
button). A button that opens a page also closes the popup; mark a button `data-keep-open` to keep it open.
Home cards are drawn by the career-ui plugin.

## A dialog with a form

```js
function rename(team) {
  let name = team.name;
  ctx.ui.overlay({
    kicker: "My plugin",
    title: { de: "Team umbenennen", en: "Rename team" },
    render(body) {
      body.append(ctx.ui.kit.input({ value: name, maxLength: 24, key: "mp/rename", onInput: (v) => (name = v) }));
    },
    buttons: [
      { label: { de: "Abbrechen", en: "Cancel" } },
      {
        label: { de: "Speichern", en: "Save" }, kind: "gold",
        onClick: async () => {
          if (!name.trim()) { ctx.ui.toast({ de: "Bitte einen Namen eingeben", en: "Please enter a name" }, "error"); return false; }
          await ctx.invoke("rename", { id: team.id, name });
          await ctx.game.refresh();
          ctx.ui.refresh();
        },
      },
    ],
  });
}
```

A button's `onClick` returning `false` keeps the dialog open. ○ / Esc closes it.

## Ask before something you cannot undo

```js
if (!(await ctx.ui.kit.confirm({ title: { de: "Spieler entlassen?", en: "Release the player?" }, yes: { de: "Entlassen", en: "Release" }, danger: true }))) return;
```

## Tell the player something happened

```js
// main.js
ctx.ui.push("goal", { n: 10 });
// ui.js
ctx.on("goal", ({ n }) => ctx.ui.notify({
  kicker: "My plugin", title: { de: "Ziel erreicht", en: "Goal reached" }, text: `${n}`,
  action: { label: { de: "Ansehen", en: "View" }, run: () => ctx.ui.select("my-plugin.overview") },
}));
```

`notify` for things worth an action, `toast` for a short confirmation, a game mail (`ctx.career.mail`) for things
the player should still find later.

## Your own picture behind the page title

```js
ctx.ui.addTab({ id: "my-plugin.garage", section: "my-plugin", title: "Garage", banner: ctx.asset("img/banner.jpg"), render(el) { /* ... */ } });
```

A wide strip (about 2400 × 400), the subject on the right, dark on the left where the title sits. Only pictures you
made yourself or that are freely licensed (say so in your README).

## A screen that updates while it is open

Data from the snapshot is fresh whenever the page is drawn. To redraw when your main part tells you something
changed, call `ctx.ui.refresh()`: it draws the open page again and keeps the scroll position and the focus.

```js
ctx.on("changed", () => { if (ctx.ui.page && ctx.ui.page.startsWith("my-plugin.")) ctx.ui.refresh(); });
```

Never redraw on a timer faster than once a second, and stop timers in your page's cleanup.
