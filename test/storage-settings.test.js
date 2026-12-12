"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { JsonFile, SaveStore } = require("../core/kernel/storage");
const { SettingsRegistry } = require("../core/kernel/settings");
const { EventBus } = require("../core/kernel/events");

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "rlc-test-"));

test("JsonFile: atomic save and backup fallback", () => {
  const dir = tmp();
  const f = new JsonFile(path.join(dir, "a.json"), { n: 0 });
  f.load().n = 1;
  f.save();
  f.load().n = 2;
  f.save();
  fs.writeFileSync(path.join(dir, "a.json"), "{ broken");
  const again = new JsonFile(path.join(dir, "a.json"), {});
  assert.equal(again.load().n, 1); // from the .bak
});

test("SaveStore: own box per plugin, defaults and migrations", () => {
  const state = {};
  const v1 = new SaveStore("p", { version: 1, defaults: () => ({ wins: 0 }) });
  v1.get(state).wins = 3;
  assert.deepEqual(state.rlcCore.plugins.p, { v: 1, data: { wins: 3 } });

  const v3 = new SaveStore("p", {
    version: 3,
    defaults: () => ({}),
    migrations: { 2: (d) => ({ ...d, streak: 0 }), 3: (d) => { d.best = d.wins; } },
  });
  assert.deepEqual(v3.get(state), { wins: 3, streak: 0, best: 3 });
  assert.equal(state.rlcCore.plugins.p.v, 3);
  assert.ok(!new SaveStore("other").has(state));
});

test("settings: defaults, validation, scopes and change events", () => {
  const dir = tmp();
  const events = new EventBus();
  let state = null;
  const reg = new SettingsRegistry({ file: new JsonFile(path.join(dir, "s.json"), { values: {} }), events, getState: () => state });
  reg.define("p", [
    { key: "vol", type: "number", min: 0, max: 100, default: 50 },
    { key: "mode", type: "select", options: [{ value: "a" }, { value: "b" }] },
    { key: "perCareer", type: "boolean", scope: "save", default: true },
  ]);
  assert.equal(reg.get("p", "vol"), 50);
  assert.equal(reg.get("p", "mode"), "a");
  const changes = [];
  events.on("settings:changed", (c) => changes.push(c.key));
  reg.set("p", "vol", 70);
  assert.equal(reg.get("p", "vol"), 70);
  assert.throws(() => reg.set("p", "vol", 200), /at most/);
  assert.throws(() => reg.set("p", "mode", "z"), /options/);
  assert.throws(() => reg.set("p", "perCareer", false), /load a career/);
  state = {};
  reg.set("p", "perCareer", false);
  assert.equal(state.rlcCore.settings.p.perCareer, false);
  assert.equal(reg.get("p", "perCareer", {}), true); // another career keeps the default
  assert.deepEqual(changes, ["vol", "perCareer"]);
  const d = reg.describe();
  assert.equal(d[0].settings.find((s) => s.key === "vol").value, 70);
});

test("settings: bad declarations are refused", () => {
  const reg = new SettingsRegistry({ file: new JsonFile(path.join(tmp(), "s.json")) });
  assert.throws(() => reg.define("p", [{ key: "x", type: "weird" }]), /unknown type/);
  assert.throws(() => reg.define("p", [{ key: "x", type: "select" }]), /options/);
  assert.throws(() => reg.define("p", [{ key: "", type: "text" }]), /key/);
});
