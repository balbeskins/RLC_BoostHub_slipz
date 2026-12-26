"use strict";

// The windows of a manager career in our look (career-ui/office.css): only in the hub's own window, never in the menu
// inside Rocket League, which draws pages of its own.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const DIR = path.join(__dirname, "..", "core", "plugins", "career-ui");
const css = fs.readFileSync(path.join(DIR, "office.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

test("office windows: the styles are loaded after the skin they build on", () => {
  const styles = JSON.parse(fs.readFileSync(path.join(DIR, "plugin.json"), "utf8")).styles;
  assert.ok(styles.indexOf("office.css") > styles.indexOf("skin.css"));
});

test("office windows: no rule reaches the menu inside Rocket League", () => {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => m[1].trim());
  assert.ok(rules.length > 80, "the file was read");
  // the boxes and crests ui.js marks, and the scrollbars of the game's windows (that menu shows none of them)
  const own = /^(#app (\.cu-office|\.office-low \.cu-office|:is\(\.office-page)|img\.cu-crest-dark|#office-root (::-webkit-scrollbar|\.evtabs))/;
  const loose = rules.filter((sel) => !own.test(sel) && !/^html[^ ]*:not\(\.rlc-ingame\)/.test(sel));
  assert.deepEqual(loose, []);
  assert.equal((css.match(/\{/g) || []).length, (css.match(/\}/g) || []).length);
});

test("office windows: the drop-downs of a contract are light on dark (they were white on white)", () => {
  const rule = /#office-root \.dl :is\(input, select\) \{([^}]*)\}/.exec(css);
  assert.ok(rule);
  assert.match(rule[1], /background-color: #1f232b !important/);
  assert.match(rule[1], /color: #f3f3f5 !important/);
});

test("office windows: Honours works without a player (a manager career has none)", () => {
  const ui = fs.readFileSync(path.join(DIR, "ui.js"), "utf8").replace(/\r\n/g, "\n");
  const from = ui.indexOf('ctx.hooks.around("hub:honoursViewHtml", ') + 'ctx.hooks.around("hub:honoursViewHtml", '.length;
  const body = ui.slice(from, ui.indexOf("\n    });", from) + "\n    }".length);
  const run = (/** @type {any} */ c) => new Function("career", "ctx", "return " + body)(() => c, { game: { has: () => false } })(() => "the game's page");
  const html = run({ mode: "manager", userPlayerId: null, honours: ["Season 1: A", "Season 2: <B>"] });
  assert.ok(html.indexOf("Season 2: &#60;B&#62;") > 0 && html.indexOf("Season 2") < html.indexOf("Season 1"), "newest first, escaped");
  assert.match(run({ mode: "manager", userPlayerId: null }), /No completed seasons yet/);
  assert.equal(run({ mode: "player", userPlayerId: 3 }), "the game's page");
});

test("office windows: the cross of a window is never what Enter presses", () => {
  const focus = fs.readFileSync(path.join(__dirname, "..", "core", "renderer", "focus.js"), "utf8");
  assert.match(focus, /closest\("\.rlc-no-focus, #office-root \.ow-close"\)/);
});
