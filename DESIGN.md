# BoostHub Design

One look for every page of BoostHub. The model is the **Ranked** plugin: the Play page, the leaderboards, the
History dialog and the Queue with friends bar (`core/plugins/ranked/ui.js`). Every new page, and every page that is
redrawn, follows this file. If a page needs something this file does not cover, build it from the parts below and
add it here.

The shell's tokens live in `core/renderer/theme.js` (`--rlc-*`), the dialog in `core/renderer/overlay.js`. Use the
tokens, not hex values, wherever a token exists.

**Checked against the real page** (17 Dec 2026, 1920×1080, computed styles of the running Ranked page): the sizes,
colours, corners and spacings below are the ones the Ranked page draws. Where Ranked has a part this file did not
name yet (the Rewards button in a card head, the big ghost button, the head of the Leaderboards), it is added below.
When the Ranked page changes, measure it again and change this file with it.

---

## 1. The idea: modern, clean, minimal

The Ranked page looks calm because it shows **little, large, and in a clear order**. That is the rule for every page.

- **One screen, one job.** A page answers one question ("What is my rank and how do I play?"). Everything else goes
  to a second view (a tab in the head) or a dialog (History).
- **Few cards.** A page has **at most 3–4 cards**. Ranked Play has exactly three parts: Stats left, the rank in the
  middle (no card at all), Season right, plus one bar at the bottom. Never a wall of small cards.
- **One main action.** Every page has **one gold button** at most ("Matchmaking starten"). Everything else is quiet:
  a ghost button, a link, a click on a row.
- **The hero carries no frame.** The most important thing (the rank emblem, a big number) stands free on the
  background, large, with a soft gold glow. Cards are for the details around it.
- **Rows instead of boxes.** Details are label/value rows with thin lines between them (`.rk-kv`), not boxes in boxes.
- **Numbers big, words small.** The value is bold and large; its label is dim and small.
- **Only real data.** If there is nothing to show, say so in one plain line ("Die erste Saison läuft. …"). No
  placeholders, no fake numbers, no empty frames.
- **Fits the screen.** At 1920×1080 a page does not scroll. Long lists (the leaderboard) scroll inside their card;
  the page stays still.
- **Gold is the only accent.** Green and red are only for results (win/loss, up/down). No blue, purple or other
  colour for decoration. (Blue/orange are reserved for the two teams on match screens.)

**Not like this:** 10 cards with 3 buttons each, two gold buttons side by side, a card inside a card, a heading over
every row, icons on every line, a banner per hint, coloured text for emphasis.

---

## 2. Colours

### Base (tokens from `theme.js`)

| Token | Value | Use |
|---|---|---|
| `--rlc-bg` | `#0b0d11` | the page background (behind the stadium picture) |
| `--rlc-bg-2` | `#101318` | a second background layer |
| `--rlc-surface-solid` | `#15181e` | solid surfaces, select options |
| `--rlc-surface-2` | `#1c2027` | raised elements |
| `--rlc-surface-3` | `#252a32` | the highest level (rare) |
| `--rlc-line` | `rgba(255,255,255,.07)` | lines between rows, card borders |
| `--rlc-line-2` | `rgba(255,255,255,.13)` | borders of controls (buttons, inputs, dialog) |
| `--rlc-text` | `#f3f3f5` | text and values |
| `--rlc-text-dim` | `#a3a6ad` | labels, subtitles, secondary text |
| `--rlc-text-faint` | `#6d7179` | hints, table heads, tags, "Bestwert 1,533" |

### Accent

| Token | Value | Use |
|---|---|---|
| `--rlc-gold` | `#e5b453` | kicker, icons in buttons, active borders, progress |
| `--rlc-gold-2` | `#f2cf83` | the light end of gold gradients, a win verdict |
| `--rlc-gold-ink` | `#1c1406` | text on gold (Ranked uses `#17130a`; same role) |
| `--rlc-gold-soft` | `rgba(229,180,83,.14)` | hover of rows and options, gold pills (`+4 BONUS`) |
| gold gradient (button) | `linear-gradient(180deg, #f3cd72, #d9a943)` | the one main button, the active switch |
| gold gradient (bar) | `linear-gradient(90deg, #d9a943, #f3cf6b)` | progress bars |
| gold glow | `rgba(240,199,104,.16)` radial / `.55` line | the arc and halo behind the hero |

### States

| Token | Value | Use |
|---|---|---|
| `--rlc-ok` | `#4fc883` | win, up, "+12", "S" |
| `--rlc-bad` | `#e8665f` | loss, down, "−16", "N", errors |
| `--rlc-warn` | `#e5b453` | warnings (it is gold on purpose: no extra colour) |

Ranked still uses `#59c27a` as a fallback for green and `#e6a23c` for a warning in two places. New code uses the
tokens only.

### Teams (match and result screens only)

Blue `#2f74d8` → `#6aa4ff`, orange `#f0a160` → `#e07b2c`. Nowhere else.

### Places 1–3 (leaderboards)

| Place | Background | Text |
|---|---|---|
| 1 | `linear-gradient(180deg, #f3cd72, #c9962f)` + a crown | `#3a2a07` |
| 2 | `linear-gradient(180deg, #d6dbe2, #8e98a5)` | `#1c2026` |
| 3 | `linear-gradient(180deg, #d9a273, #9a6238)` | `#2a1709` |

---

## 3. Type

| Token | Font |
|---|---|
| `--rlc-font` | Segoe UI Variable Display / Text, Segoe UI |
| `--rlc-font-num` | **Bahnschrift**: every number (MMR, places, counts, scores, money) |

Numbers that change or stand in columns also get `font-variant-numeric: tabular-nums`.

| Role | Size | Weight | Example |
|---|---|---|---|
| Kicker (over the title) | 12–13px, `letter-spacing: .12em–.28em`, UPPERCASE, gold | 650–750 | COMPETITIVE, RANKED |
| Page title | `clamp(40px, 5.4vh, 58px)`, `letter-spacing: -.02em`, `line-height: 1.05` | 800 | Ranked |
| Page title, second view | `clamp(36px, 4.6vh, 50px)` | 800 | Leaderboards |
| Subtitle | 15px, dim | 400 | Tritt in kompetitiven Matches an … |
| Dialog title | 26px | 800 | Verlauf |
| Card title | 18–19px | 700 | 1v1 · Statistik |
| Section head inside a card or dialog | 12.5px, UPPERCASE, `letter-spacing: .06em`, dim | 650 | LETZTE SPIELE, SAISONS |
| Table head | 12–13px, UPPERCASE, `letter-spacing: .06em–.08em`, faint | 600 | PLATZ, SPIELER |
| Row label / value | 16px dim / 18px bold | 400 / 700 | Bilanz … 11 – 3 |
| Hero number | 42–56px, Bahnschrift | 800 | 1,533 |
| Hero name | `clamp(28px, 3.6vh, 38px)` | 800 | Champion II |
| Hint | 13–13.5px, faint | 400 | Bestwert 1,533 |

Text on the stadium picture gets a soft shadow: titles `0 2px 18px rgba(0,0,0,.6)`, subtitles
`0 1px 10px rgba(0,0,0,.7)`.

Texts: German and English through `L(de, en)`; German with "ss", never "ß". Plain words, no made-up names.

---

## 4. Space, corners, shadows

| | Value |
|---|---|
| Page | full width, left aligned; `padding: clamp(4px, 1.2vh, 16px) 0 8px`; gap between blocks `clamp(14px, 2.6vh, 30px)` (18–22px on denser pages) |
| Card padding | `22px 30px 16px` (side cards), `14px 36px` (a banner), `8px 22px 10px` (a table card) |
| Gap between cards | 22–28px |
| Row | `padding: 11px 0`, a line `1px solid rgba(255,255,255,.07)` under it, none under the last |
| Corners | cards **20–24px**; dialog 18px; options 14px; main button 16px; inputs 10px; **pills and switches 999px**; small badges 6–7px |
| Card shadow | `0 18px 40px rgba(0,0,0,.25)` |
| Floating controls | `0 8px 24px rgba(0,0,0,.35)` + `backdrop-filter: blur(6px)` |
| Main button glow | `0 10px 34px rgba(229,180,83,.3)`, `inset 0 1px 0 rgba(255,255,255,.4)` |
| Motion | `--rlc-speed` 160ms for hover and colour; lift on hover `translateY(-1px)`; respect `prefers-reduced-motion` and the lite mode |

---

## 5. Page layout

Every page has the same three layers, top to bottom:

```
KICKER                                     [switch]                [one secondary button]
Title
Subtitle (one line)

[ card ]            [ hero, no frame ]            [ card ]

[ one bar across the width (optional) ]
```

- **Head**: a three-column grid `minmax(0,1fr) auto minmax(0,1fr)`: kicker, title and subtitle on the left, the view
  or mode switch in the middle, at most one secondary button on the right (History). **The core draws it for every
  page** (`.rlc-page-head`): the kicker is the section's name, the title the tab's, the line under it the tab's
  `subtitle`; a page fills the rest with `api.head({ sub, center, action })`. Ranked draws its own (`.rk-head`) and
  hides the core's (`.rk-own-head`). The game's own screens (Objectives, Agency, Squad, Season, Game) get the same
  head from career-ui (`.cu-ghead`), and a heading of theirs that would say the same again moves into its line.
- **Stage** (`.rk-stage`): three columns `minmax(0,1fr) minmax(360px,1.15fr) minmax(0,1fr)`. The middle holds the
  hero; the sides hold at most one card each (`max-width: 430px`). A page without a hero uses one or two columns.
- **Bar** (`.rk-friends`): one optional full-width strip for a social or secondary action.
- **Lists** (leaderboard, a second view): the kicker (12.5px, `.12em`) and a smaller title
  (`clamp(36px, 4.6vh, 50px)`) **in one row with the controls** (mode switch, a thin divider, region switch, the
  dropdown on the right), an optional "your position" banner, then **one** table card whose rows scroll inside it.
- Measured on Play at 1920×1080: the head ends at 293px, the stage starts at 399px (the gold arc sits in between),
  the cards are 430px wide, the main button 420×66, the bar 92px high.
- Under 1300px the side cards go two by two and the hero moves to the top; under 1100px everything stacks.

---

## 6. Parts

Class names are from Ranked (`rk-`). The core kit (`ctx.ui.kit`) now draws the same parts under `rlc-` names: a card
(`kit.card`), the buttons (`kit.button` with `kind: "gold"` for the main action, `"secondary"` for the head button,
none for a quiet pill, `"ghost"`), the switch (`kit.pills`), rows (`kit.kv`), big numbers (`kit.stats`) and the empty
line (`kit.empty`). Use the kit first; a plugin's own CSS uses its own prefix with the same values.

### Card (`.rk-side`)

```css
padding: 22px 30px 16px; border-radius: 22px;
background: linear-gradient(180deg, rgba(22,25,33,.86), rgba(14,16,22,.86));
border: 1px solid rgba(255,255,255,.08);
box-shadow: 0 18px 40px rgba(0,0,0,.25);
```

- Head (`.rk-side-h`): an 18px icon, the title in 19px bold, an optional faint note pushed to the right.
- Body: label/value rows (`.rk-kv`): the label left in 16px dim, the value right in 18px bold Bahnschrift. A value may
  be `.up` (green), `.down` (red), `.gold` or `.faint`.
- A small gold tag in the head (`.rk-side-tag`): `padding: 3px 9px; border-radius: 999px;
  background: rgba(240,199,104,.12); color: gold; 11.5px; 650`.
- An active card (a running party) gets a gold border `rgba(240,199,104,.35)`. Nothing else changes.

### Hero (`.rk-center`)

No frame. The emblem or picture large (`clamp(130px, 17vh, 190px)`), a drop shadow `0 14px 30px rgba(0,0,0,.5)`, a
gold arc above (`border-top: 2px solid rgba(240,199,104,.75)`, masked to fade at both ends) and a radial gold halo
behind it. Under it: the name (800), the number (Bahnschrift), progress pips, then the main button and a quiet link.

### Buttons

| Kind | Look | Use |
|---|---|---|
| **Main** (`.rk-go`) | gold gradient, `#17130a` text, 21px 750, height 66px, `min-width: 420px`, radius 16px, gold glow; lifts 1px on hover | **one per page** |
| **Secondary** (`.rk-hist-b`) | pill, height 52px, `padding: 0 26px`, `background: rgba(12,14,20,.88)`, border `rgba(240,199,104,.55)`, gold icon, 17px 650 | one per page, top right |
| **Ghost** (`.rk-ghost`) | pill, `padding: 9px 16px`, border `rgba(255,255,255,.14)`, `background: rgba(12,14,20,.55)`, 14px | small actions (Leave) |
| **Ghost, big** (`.rk-ghost.big`) | the same, `padding: 14px 30px`, 16px, with an 17px icon | the bar's action (Create a group) |
| **Card-head button** (`.rk-rw-btn`) | a gold pill in the card head, right: `padding: 7px 14px`, border `rgba(240,199,104,.45)`, background `rgba(240,199,104,.12)`, gold 13.5px 700, a 16px icon | opens a card's detail (Rewards) |
| **Link** (`.rk-sim`) | no border, faint 13.5px, a soft background on hover | an alternative under the main button (Simulate) |
| **Round** (`.rk-round`) | 54px circle, thin border, a `+` 26px light | add something (invite) |
| **Close** (`.rlc-ov-x`) | 34px circle, `--rlc-line-2` border, gold border on hover | dialogs |

Disabled: `opacity: .45`, no glow, no pointer. Focus with a controller looks like hover (`:focus-visible`,
`.gp-focus`).

One exception Ranked makes on purpose: in a dialog whose only job is to pick someone (Who do you invite?), every row
has its small gold **Invite**. On a page, a list of offers never has a gold button per row.

### Switch (`.rk-switch`)

The control for views and modes (1v1 / 2v2 / 3v3, regions):

```css
.rk-switch      { padding: 5px; gap: 4px; border-radius: 999px; background: rgba(12,14,20,.72);
                  border: 1px solid rgba(255,255,255,.08); backdrop-filter: blur(6px); }
.rk-switch-b    { min-width: 124px; height: 52px; border-radius: 999px; font-size: 20px; font-weight: 650; }
.rk-switch-b.on { background: linear-gradient(180deg, #f0c768, #d9a943); color: #17130a;
                  box-shadow: 0 6px 22px rgba(229,180,83,.28); }
```

Small (`.small`): height 42px, `min-width: 84px`, 16px. Many options (regions): `padding: 0 16px`, 15px. A switch
holds **2–8** short options. More belongs in a dropdown.

### Dropdown (`.rk-dd`)

A pill like the switch, height 50px, `min-width: 190px`, a chevron on the right, options on `#12151c`. For filters
with more than a handful of choices.

### Toggle (on/off, settings)

The core `.rlc-toggle`: 46×26px, track `#2b3038`, knob `#cfd1d6`; on: gold track, white knob.

### Progress

- Bar (`.rk-prog`): 6–10px, radius 6px, track `rgba(255,255,255,.08)`, fill the gold bar gradient.
- Pips (`.rk-pips`): 10–12px dots, `rgba(255,255,255,.1)`, gold when reached (placement, series).
- A countdown: a 42px Bahnschrift number, a dim unit, a faint date on the right, then a 6px bar.

### Pills and badges

- Gold pill (`+4 BONUS`, `PRO`): `border-radius: 999px; padding: 3px 10px;` gold border or `--rlc-gold-soft`
  background, gold text 11–12px 700, UPPERCASE with letter spacing.
- Neutral tag (`.rk-pb-tags i`): `border: 1px solid var(--rlc-line); border-radius: 999px; padding: 2px 10px;` dim
  12.5px.
- Place badge (`.rk-place`): `min-width: 32px; height: 22px; border-radius: 7px;` 13px 800 Bahnschrift, the colours
  of places 1–3.

### Avatar (`.rk-av`)

54px circle, `linear-gradient(160deg, #2b3242, #171b24)`, a 2px border `rgba(255,255,255,.12)`, initials 16px 750.
In the party: a green border. A request waiting: a dashed gold border that pulses slowly.

### Table (leaderboard, `.rk-lb-table`)

- One card, radius 20px, `padding: 8px 22px 10px`.
- Head row: 13px UPPERCASE `letter-spacing: .08em`, faint, a line under it.
- Rows: a grid with fixed columns, `padding: 7px 8px`, a line `rgba(255,255,255,.05)` between them, 16px. Numbers
  centred in Bahnschrift, the name left and bold, extra info faint.
- Hover and focus: `--rlc-gold-soft`. **Your own row**: `background: rgba(229,180,83,.12)` and a 3px gold line on
  the left (`box-shadow: inset 3px 0 0 var(--rlc-gold)`).
- Only the rows scroll (`max-height: calc(100vh - 620px)`, thin scrollbar).
- Trend: `▲ 2` green, `▼ 1` red, `–` faint.

### List in a dialog (History, `.rk-log-r`)

Compact rows, 13.5px, `padding: 5px 0`, a `--rlc-line` above each: result letter (S green / N red, bold, centred),
mode, score, opponent (dim, cut with an ellipsis), the change (green/red, Bahnschrift), a faint source tag (RL, Sim,
FF). No icons, no backgrounds.

### Banner ("your position", `.rk-lb-me`)

One strip, radius 20px, `padding: 14px 36px`, card background: the emblem, a big number (30px 800), a thin vertical
divider (`1px × 44px`, `rgba(255,255,255,.12)`), then name and details. At most one per page.

### Bar (Queue with friends, `.rk-friends`)

`padding: 18px 30px; border-radius: 24px;` card background. Icon, title (18px) with a dim one-line description (cut
with an ellipsis), then on the right: round buttons and avatars, a thin divider, at most one ghost button.

### Dialog (`ctx.ui.overlay`)

- The backdrop: dark `rgba(6,7,10,.72)` with a soft gold glow at the top and a `blur(6px)`.
- The box: `linear-gradient(180deg, #171a20, #111318)`, border `--rlc-line-2`, radius 18px, `--rlc-shadow`, a
  small pop on opening. 620px wide, `kind: "wide"` 980px.
- Head: a gold kicker (12px UPPERCASE), the title (26px 800), the round close button top right.
- Body: one status line on top (dim, 13.5px: "Heute: 0 von 8 Spielen · 5 Simulationen übrig · Müdigkeit 61"), then
  rows, then at most two columns (`3fr 2fr`) with UPPERCASE section heads.
- Values joined in a line use ` · ` as separator.

---

## 7. Icons and pictures

- Icons from the core set (`ctx.icon(name, size)`), 18px in heads and buttons, gold in secondary buttons, the text
  colour elsewhere. An icon only where it says something: a card head, a button. Not on every row.
- Pictures: the game's own pictures and the stadium background. The only Psyonix pictures we add are the rank
  emblems (`ranks/rl/...`). No made-up art in the game's style.
- Emblems and big pictures get a drop shadow, never a frame.

---

## 8. Words

- Kicker: the area in one word (COMPETITIVE, CAREER, TRAINING). The title: the page (Ranked, Leaderboards).
- One-line subtitles. Buttons are verbs ("Matchmaking starten", "Gruppe erstellen").
- Empty states are one plain sentence about what will appear and when.
- No exclamation marks, no marketing. Numbers with thousands separators (`1,533`), signed changes (`+12`, `−16` with
  a real minus).

---

## 9. Checklist for a new or redrawn page

1. Kicker, title and one subtitle, like Ranked's head.
2. One question per page. Everything else goes to a tab or a dialog.
3. At most 3–4 cards, no card inside a card.
4. One gold main button at most, one secondary button at most.
5. Details as label/value rows, numbers in Bahnschrift.
6. Gold is the only accent; green and red only for results.
7. Tokens instead of hex values; corners and spacing from section 4.
8. Fits 1920×1080 without scrolling; lists scroll inside their card.
9. Hover and controller focus look the same; disabled is `opacity .45`.
10. Real data only; an empty state in one sentence.
11. German with "ss", English through `L(de, en)`.
12. Checked in a preview at 1920×1080 next to the Ranked page.
13. **Reachable**: the page has a tab (a place in the bar and in the quick navigation), not only a tile or a button
    somewhere else. See section 10.

---

## 10. Finding things

Players complained that they could not find things. The menu follows these rules so that everything is easy to reach:

- **Every section names itself** in the top bar: its icon with its name under it (11.5px), like Rocket League's own
  top bar. The section you are in is gold with the bar under it.
- **Every page is a tab.** A screen that the game only opens from a tile (its Training) gets a tab too (Team →
  Training). A tile or a card on Home is a shortcut, never the only way.
- **The quick navigation (hold L2 / 1) lists every page**, Settings included, so a controller reaches anything in
  two presses.
- **The most played things are one press from Home**: Advance (the hero), Ranked and Training (tiles), the inbox.
  A plugin asks for a Home tile with `ctx.ui.addHomeCard({ ..., tile: { open, art } })`.
- **One place per thing** (see the table in `docs/plans/ui-unify.md`): a shortcut opens the real page, it never
  copies it.
