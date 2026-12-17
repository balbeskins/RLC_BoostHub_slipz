# One look for the whole menu (December 2026)

The user's brief: every page and sub-page should look and work like the **Ranked** page (clean, modern, minimal, all
the information on one screen), the whole menu should feel like one game, and nothing should be in seven places when
it belongs in one. [DESIGN.md](../../DESIGN.md) is the rule book; this file is the work list of the pass that brings
every page to it.

## What the core now gives every page

The core draws the head of every page the way Ranked draws its own (`core/renderer/shell.js`, `theme.js`):

```
CAREER                         [ switch ]                [ secondary button ]
Condition
One line under it
```

- The **kicker** is the section's name (CAREER, WEALTH, TEAM, GARAGE, COMPETITIONS, STATS, SETTINGS); a tab can set
  its own (`kicker` in `addTab`) or none (`kicker: false`).
- The **title** is the tab's `pageTitle` or `title`; the **line under it** is the tab's `subtitle`.
- A page fills the rest with **`api.head({ sub, center, action, title, kicker })`** (api = the second argument of
  `render(el, api)`): `sub` a text (the page's one-line state, e.g. "You are flying, and the team goes with you."),
  `center` an element (a switch: `kit.pills`), `action` one element or a list (the page's one secondary button).
  Pages that draw again later (their own `draw()` on data changes) keep `api` and call `head()` on every draw.
- `kit.subpages`: a sub-page puts its name into the head and **Back** on the right; no second, smaller title.

The kit looks like Ranked now:

| Kit part | Look |
|---|---|
| `kit.card` / `.rlc-card` | the Ranked card: radius 22, dark gradient, soft shadow |
| `kit.button(…, { kind: "gold" })` | **the one main action of a page** (gold gradient). `className: "big"` for a hero button |
| `kind: "secondary"` (or the old `"primary"`) | the History pill: dark, gold border, gold icon. `className: "big"` = 52px, the head's button |
| no kind | a quiet pill (card actions, Buy, Rent, Edit) |
| `kind: "ghost"` | the quietest pill |
| `kit.pills` | the Ranked switch (segmented, small): sub-tabs and filters |
| `kit.kv` | label / value rows with thin lines, values in Bahnschrift |
| `kit.stats` | big numbers with a small label, no boxes |
| `kit.empty` | one quiet line (title + sentence), no dashed box |

## Rules for every page (the checklist)

1. **No own title.** The core head is the title. Delete the page's own `<h1>`/`<h2>` page title and its own
   copy of Ranked's head; put the page's state line into `api.head({ sub })`.
2. **One secondary button top right**, through `api.head({ action })`, made with
   `kit.button(label, { kind: "secondary", className: "big", icon })` (History, Challenge someone, Host a tournament,
   Chat, Open the plugin folder …). Not gold, not floating in the body.
3. **At most one gold button** on a page, and only for the action the page is for (Start matchmaking, Advance). Buy,
   Rent, Edit, Activate, Keep editing, New preset … are quiet pills. A list of offers never has a gold button per card.
4. **No card inside a card.** Inside a card use rows (`kit.kv`, `kit.row`, lines between rows), not boxes. No dashed
   empty boxes inside cards: an empty part is one faint line.
5. **No money twice.** The wallet is in the top bar on every page. Pages do not repeat it ("Wallet $94,625",
   "YOUR MONEY $95K", "$95K" over a card); only Wealth shows money as its subject. Prices of things stay.
6. **Gold is the only accent.** Green / red only for results (win / loss, up / down, +/−). No blue, purple, teal or
   other colour for decoration. Brand logos (Y, YouTube, Twitch) may keep their own colour as a small icon.
   Use tokens (`var(--rlc-gold)`, `var(--rlc-text-dim)` …), not new hex values.
7. **One screen.** At 1920×1080 the page does not scroll; long lists scroll inside their card. Columns are only as
   tall as their content (`align-items: start`), never long empty boxes.
8. **Empty states are one line**: what will appear and when. No big empty cards, no half-empty layouts (when one
   side is empty, the other takes the width or the empty side shrinks to its one line).
9. **Rows instead of boxes**: details are label/value rows; small stat boxes become `kit.stats` or rows.
10. **Sub-tabs and filters** are `kit.pills` (or exactly the `.rlc-pills` / `.rlc-pill` classes), not an own pill style.
11. Texts German and English through `L(de, en)`; German with "ss". Plain words.
12. Controller: every button keeps a `data-focus-key`; hover and `.gp-focus` look the same.

## Nothing twice (the menu)

| Thing | The one place | Elsewhere only |
|---|---|---|
| Money | the top bar (and Wealth) | nowhere else as a balance |
| Advance / To the next event | Home's hero | not again in Home's Today card |
| Mail | △ Inbox (and the game's inbox in Agency) | Home links to it |
| Chats | △ Messages | Staff's Chat button opens it |
| Section shortcuts | the top bar | no round icons on Home that repeat it |
| History / logs | a dialog behind one History button | not as a wall on the page |
