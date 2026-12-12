# Design rules

BoostHub should feel like one product, whoever built a page. The UI kit gets you most of the way; these rules
cover the rest.

## The look

- **Dark graphite, gold as the only accent.** Gold marks what matters most on a page: the one main button, a
  record, a count that needs attention. If everything is gold, nothing is.
- **Green / red only for meaning** (`ok` / `bad`: won, lost, up, down), never for decoration.
- **Cards on the page background**, with the core's spacing between them. No boxes inside boxes inside boxes.
- **Numbers** in the number font (`class: "num"`; `kit.stat` does it), money and counts in the game's style
  (`ctx.ui.money`, `ctx.ui.number`).
- **Icons** from the core's set (`ctx.icon(name)`), the same line style everywhere. No emoji as icons.
- **Pictures**: your own or freely licensed, credited in your README. No Rocket League, Psyonix, Epic or RL Career
  Hub pictures, logos or screenshots.

### Tokens

Use the CSS variables instead of your own values, so your page follows the theme:

| Variable | For |
| --- | --- |
| `--rlc-bg`, `--rlc-bg-2` | page backgrounds |
| `--rlc-surface`, `--rlc-surface-2`, `--rlc-surface-3`, `--rlc-surface-solid` | cards, raised parts, solid panels |
| `--rlc-line`, `--rlc-line-2` | borders and dividers |
| `--rlc-text`, `--rlc-text-dim`, `--rlc-text-faint` | text: main, secondary, hints |
| `--rlc-gold`, `--rlc-gold-2`, `--rlc-gold-soft`, `--rlc-gold-ink` | the accent, its hover, a soft background, text on gold |
| `--rlc-light`, `--rlc-light-ink` | the light ("primary") button and its text |
| `--rlc-ok`, `--rlc-warn`, `--rlc-bad` | meaning |
| `--rlc-focus` | the controller focus ring |
| `--rlc-radius`, `--rlc-radius-sm`, `--rlc-gap`, `--rlc-pad-x` | corners and spacing |
| `--rlc-font`, `--rlc-font-num` | text and numbers |
| `--rlc-speed` | animation time |

### Your own CSS

- `ctx.ui.addStyle(css)` for BoostHub's menu and its overlays (they live in a shadow root: page CSS does not reach
  them). `"styles"` in `plugin.json` for the game's own screens.
- **Prefix every class** with a short prefix of your own (`mp-`), never `rlc-` or `cu-` (the core and career-ui).
- Do not restyle core classes or other plugins' elements.
- **Performance mode**: players with slow PCs turn on *Performance mode*; then the menu's host element has the class
  `lite` (and the page `<html>` has `rlc-lite`). Blur, shadows, filters and animations are switched off for core
  classes; do the same for yours:

  ```css
  .mp-glow { box-shadow: 0 0 24px var(--rlc-gold-soft); transition: transform var(--rlc-speed); }
  :host(.lite) .mp-glow { box-shadow: none; transition: none; }
  ```

## Controller

Players use a controller as often as a mouse. Everything must work with both, without extra code from you, if you
follow three rules:

1. **Use real controls.** Anything clickable is a `button` (or has `role="button"` and `tabindex="0"`); kit rows,
   cards with `onClick`, buttons, pills and inputs already are. A `div` with a click handler cannot be reached.
2. **Give controls a stable `data-focus-key`** (`key` in the kit). When the page is drawn again, the focus stays on
   the element with the same key instead of jumping to the top.
3. **Back is ○ / Esc / B.** Never take it for something else. Sub-pages (`kit.subpages`) and overlays already handle
   it; for your own layers use `ctx.ui.onBack`.

Buttons in the frame: L1 / R1 switch sections, L2 / R2 switch tabs, holding L2 (keyboard: 1) opens quick navigation,
Start / F10 opens and closes the menu. Extra actions for what is on screen go into the bottom bar with
`ctx.ui.setContextHints` (□/X and △/Y).

## Texts

- **Both languages** for everything players read: `{ de: "...", en: "..." }` or keys with `ctx.i18n.add`.
  Language packs translate English texts into further languages.
- **German is written with "ss", never "ß"** (`Grüsse`, `schliessen`). The plugin check reports it.
- **Short and plain.** Say what happens, not how clever it is. Buttons are verbs ("Sign", "Sell"); titles are nouns.
- **Never `alert`, `confirm` or `prompt`**: `ctx.ui.toast`, `ctx.ui.kit.confirm`, `ctx.ui.overlay`.
- Texts written into the save (mail, news, posts) are plain strings: write them in the game's language
  (`ctx.game.language()`).

## Layout of a page

1. The page title comes from your tab (and the banner picture, if any); do not draw a second one.
2. What matters most first: a few stats or the one card that answers "how am I doing?".
3. Then the details, in cards, in a grid where it helps.
4. One gold button at most, for the main action of the page.
5. An empty state (`kit.empty`) instead of an empty page, saying what fills it.
