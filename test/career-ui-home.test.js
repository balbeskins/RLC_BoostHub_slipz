// @ts-check
"use strict";
// The career home (career-ui) must fit the window: one window high, the hero gives up room before anything
// scrolls, and shorter windows get tighter sizes. These check the rules in the plugin's window CSS.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const src = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "career-ui", "ui.js"), "utf8");
const css = (src.match(/const CSS = `([\s\S]*?)`;/) || [])[1] || "";

/** the declarations of the first rule with exactly this selector (outside or inside a media block) */
function rule(sel, from = css) {
  const esc = sel.replace(/[.*+?^${}()|[\]\\>]/g, "\\$&");
  const m = from.match(new RegExp(`(?:^|[}\\n])\\s*${esc}\\s*\\{([^}]*)\\}`));
  return m ? m[1] : null;
}
/** the body of the @media block for this condition */
function media(cond) {
  const i = css.indexOf(`@media (${cond})`);
  if (i < 0) return null;
  let depth = 0;
  for (let j = css.indexOf("{", i); j < css.length; j++) {
    if (css[j] === "{") depth++;
    else if (css[j] === "}" && --depth === 0) return css.slice(css.indexOf("{", i) + 1, j);
  }
  return null;
}

test("career home: one window high, laid out as a column", () => {
  assert.ok(css, "career-ui has its window CSS");
  const home = rule(".cu-home");
  assert.ok(home, ".cu-home rule");
  assert.match(home, /height:\s*100vh/);
  assert.doesNotMatch(home, /min-height/, "a min-height would let the home grow past the window again");
  assert.match(home, /display:\s*flex/);
  assert.match(home, /flex-direction:\s*column/);
});

test("career home: the hero shrinks (no fixed height), but never below its text", () => {
  const hero = rule(".cu-hero");
  assert.ok(hero, ".cu-hero rule");
  assert.doesNotMatch(hero, /(^|;)\s*height:/, "a fixed hero height adds up past the window");
  assert.match(hero, /min-height:\s*min-content/);
  assert.match(rule(".cu-home > .cu-hero") || "", /flex:\s*0 1 /);
  assert.match(rule(".cu-home > *") || "", /flex:\s*none/, "cards and tiles keep their height");
  assert.doesNotMatch(rule(".cu-hero-car") || "", /(^|;)\s*height:\s*\d/, "the car picture follows the hero's height");
});

test("career home: the quick icons' row only takes clicks on its icons", () => {
  assert.match(rule(".cu-qrow") || "", /pointer-events:\s*none/);
  assert.match(rule(".cu-quick") || "", /pointer-events:\s*auto/);
});

test("career home: tighter sizes for 1600x900 and 1366x768", () => {
  const mid = media("max-height: 1040px");
  const small = media("max-height: 860px");
  assert.ok(mid, "a block for windows up to 1040 px high");
  assert.ok(small, "a block for windows up to 860 px high");
  for (const block of [mid, small]) {
    assert.ok(rule(".cu-home > .cu-hero", block), "the hero is smaller");
    assert.ok(rule(".cu-tile", block), "the tiles are lower");
    assert.ok(rule(".cu-home", block), "less room under the tiles");
  }
  assert.match(rule(".cu-hero-text p", small) || "", /display:\s*none/);
});

test("career home: the training tile has its countdown as a pill, the game's status line sits above the button hints", () => {
  assert.match(rule(".cu-tile-pill") || "", /position:\s*absolute/);
  assert.match(rule(".cu-tile-pill") || "", /white-space:\s*nowrap/);
  assert.match(src, /function trainingWhen\(\)/);
  const skin = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "career-ui", "skin.css"), "utf8");
  const bar = rule("html.rlc-hints-on #statusbar:not(.hidden)", skin) || "";
  assert.match(bar, /bottom:\s*calc\(var\(--rlc-ui-bottom/, "above the hint bar, not under it");
  assert.match(bar, /text-transform:\s*none/);
  assert.match(rule("html.rlc-hints-on #statusbar.hidden", skin) || "", /display:\s*none/, "an empty status shows no card");
});
