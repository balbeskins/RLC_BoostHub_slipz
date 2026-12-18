"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const plugin = require("../core/plugins/career-setup/main");
const { validateManifest } = require("../core/kernel/manifest");

test("career setup: manifest valid", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "career-setup", "plugin.json"), "utf8"));
  assert.deepEqual(validateManifest(raw).errors, []);
});

test("career setup: the choices are checked; unknown ones are left to the plugins' defaults", () => {
  assert.deepEqual(plugin.clean({ calendar: "advanced", money: "easy", startMoney: "100000", rosterLock: "true", matchLength: "4", humanBots: false }), {
    calendar: "advanced", money: "easy", startMoney: 100000, rosterLock: true, matchLength: 4, humanBots: false,
  });
  assert.deepEqual(plugin.clean({ calendar: "x", startMoney: 99, matchLength: 7 }), {});
  const team = plugin.teamInput({ name: " Nachtschicht ", tag: "ns", region: "EU", colors: ["#111111", "#222222", "#333333"], players: [{ name: "ikwy", rating: 120 }, { name: "" }, { name: "zen", rating: 10 }] });
  assert.equal(team.name, "Nachtschicht");
  assert.equal(team.region, "eu");
  assert.deepEqual(team.colors, ["#111111", "#222222"]);
  assert.deepEqual(team.roster.map((r) => [r.handle, r.rating]), [["ikwy", 99], ["zen", 40]]);
});

test("career setup: the choices go to their plugins once, when the game makes the new career", () => {
  const calls = [];
  const services = {
    tournaments: { configureNew: (s, o) => calls.push(["tournaments", o]) },
    "career-settings": { configureNew: (s, o) => calls.push(["career-settings", o]) },
    "bot-ranks": { setHumanBots: (on) => calls.push(["bots", on]), difficultyRanks: () => [], humanBots: () => true },
  };
  let around = null;
  const actions = {};
  const ctx = {
    log: { info() {}, warn() {} },
    services: { has: (n) => !!services[n], get: (n) => services[n] },
    hooks: { has: () => true, around: (id, fn) => (around = fn) },
    actions: { register: (n, fn) => (actions[n] = fn) },
  };
  plugin(ctx);
  const gen = () => around(() => ({ season: 1 }), {});
  gen();
  assert.equal(calls.length, 0, "a career made without the setup: nothing");
  actions.pending({ calendar: "advanced", rosterLock: "true", startMoney: "25000", humanBots: "false" });
  gen();
  assert.deepEqual(calls, [
    ["tournaments", { circuit: "advanced", money: undefined }],
    ["career-settings", { firstSplitLock: true, matchLength: undefined, startMoney: 25000 }],
    ["bots", false],
  ]);
  gen();
  assert.equal(calls.length, 3, "once");
});
