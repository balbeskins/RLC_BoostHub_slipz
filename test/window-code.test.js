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

test("window code check: no plain require in a plugin's window files (the game window has none; share through ctx)", () => {
  const root = path.join(__dirname, "..", "core", "plugins");
  const bad = [];
  for (const id of fs.readdirSync(root)) {
    const pj = path.join(root, id, "plugin.json");
    if (!fs.existsSync(pj)) continue;
    const m = JSON.parse(fs.readFileSync(pj, "utf8"));
    for (const f of m.renderer || []) {
      const code = fs.readFileSync(path.join(root, id, f), "utf8");
      code.split("\n").forEach((line, i) => {
        if (/^\s*(\/\/|\*)/.test(line)) return;
        // allowed: guarded for Node (tests), e.g. `typeof require === "function" ? require("./x") : null`
        if (/\brequire\(/.test(line) && !/typeof require/.test(line) && !/typeof require/.test(code.split("\n").slice(Math.max(0, i - 2), i).join("\n"))) bad.push(`${id}/${f}:${i + 1}: ${line.trim()}`);
      });
    }
  }
  assert.deepStrictEqual(bad, []);
});
