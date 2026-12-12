// @ts-check
"use strict";
// One plugin's broken window code must not take the whole core UI down: it is left out of the window script.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const { windowCodeError } = require("../core/boot/window.js");

test("window code check: a redeclared name or a syntax error is caught, good code passes", () => {
  assert.equal(windowCodeError([{ name: "ok.js", code: "const a = 1; ctx.log.info(a);" }]), "");
  assert.match(windowCodeError([{ name: "dup.js", code: "const a = 1;\nconst a = 2;" }]), /^dup\.js: .*already been declared/);
  assert.match(windowCodeError([{ name: "ok.js", code: "1" }, { name: "bad.js", code: "function (" }]), /^bad\.js: /);
});

test("window code check: every built-in plugin's window code compiles", () => {
  const dir = path.join(__dirname, "..", "core", "plugins");
  for (const id of fs.readdirSync(dir)) {
    const pj = path.join(dir, id, "plugin.json");
    if (!fs.existsSync(pj)) continue;
    const m = JSON.parse(fs.readFileSync(pj, "utf8"));
    const files = (m.renderer || []).map((/** @type {string} */ f) => ({ name: `${id}/${f}`, code: fs.readFileSync(path.join(dir, id, f), "utf8") }));
    assert.equal(windowCodeError(files), "", `plugin ${id}`);
  }
});
