"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const plugin = require("../core/plugins/career-settings/main");
const manifest = require("../core/plugins/career-settings/plugin.json");
const { filterGroups, settingText, fold } = require("../core/renderer/page-settings");

/** the hub's league.js editCareerSettings, as it behaves: checks the value, nothing asked = only what is set */
function hubEdit(state, ask = {}) {
  const ok = {
    difficulty: ["beginner", "amateur", "semipro", "professional", "worldclass", "legendary", "ultimate"],
    seriesLength: ["quick", "shortened", "authentic"],
    botSystem: ["classic", "players", "switching"],
  };
  for (const [k, v] of Object.entries(ask)) if (v !== undefined && !ok[k].includes(v)) return { ok: false, error: `Invalid ${k}.` };
  for (const [k, v] of Object.entries(ask)) if (v !== undefined) state[k] = v;
  return { ok: true, difficulty: state.difficulty || "professional", seriesLength: state.seriesLength || "shortened", botSystem: state.botSystem || "switching" };
}

/** a plugin context with what this plugin uses */
function fakeCtx(state) {
  const values = new Map();
  const handlers = {};
  const changed = [];
  const logs = [];
  let saves = 0;
  const sent = [];
  const after = {};
  const ctx = {
    hooks: { has: () => true, after: (id, fn) => (after[id] = fn) },
    services: { has: (n) => n === "bm-plugin", get: () => ({ send: (cmd, p) => sent.push({ cmd, ...p }) && true }) },
    log: { info: (m) => logs.push(m), warn: (m) => logs.push("WARN " + m) },
    game: {
      state: () => state,
      get: (scope, name) => (scope === "league" && name === "editCareerSettings" ? hubEdit : undefined),
      save: () => saves++,
    },
    events: { on: (name, fn) => ((handlers[name] = handlers[name] || []).push(fn)) },
    settings: {
      get: (k) => (values.has(k) ? values.get(k) : manifest.settings.find((s) => s.key === k).default),
      set: (k, v) => {
        const before = ctx.settings.get(k);
        values.set(k, v);
        for (const fn of changed) fn({ key: k, value: v, before });
      },
      onChange: (fn) => changed.push(fn),
    },
  };
  return { ctx, emit: (name, e) => (handlers[name] || []).forEach((fn) => fn(e)), values, logs, saves: () => saves, sent, locker: (m) => after["main:exportLocker"](undefined, [m]) };
}

const career = () => ({
  difficulty: "worldclass",
  seriesLength: "authentic",
  fixtures: [
    { id: 5, homeId: 1, awayId: 2 },
    { id: 6, kickoff: true, matchLength: "TenMinutes" },
    { id: 7, rlcRanked: true, kickoff: true, teamSize: 2 },
    { id: 8, rlcEvent: { owner: "tournaments" } },
    { id: 9, rlcEvent: { owner: "ewc" } },
  ],
});

test("career settings: the settings show what the loaded career has", () => {
  const state = career();
  const f = fakeCtx(state);
  plugin(f.ctx);
  assert.equal(f.values.get("difficulty"), "worldclass");
  assert.equal(f.values.get("seriesLength"), "authentic");
  assert.equal(f.values.has("botSystem"), false, "the default already says V3");
  assert.equal(f.saves(), 0, "reading changes nothing");
  // another career is loaded
  const other = { difficulty: "beginner", fixtures: [] };
  f.emit("game:career-loaded", { state: other });
  assert.equal(f.values.get("difficulty"), "beginner");
});

test("career settings: a change goes into the career through the hub's own editor, and is saved", () => {
  const state = career();
  const f = fakeCtx(state);
  plugin(f.ctx);
  f.ctx.settings.set("difficulty", "legendary");
  assert.equal(state.difficulty, "legendary");
  assert.equal(f.saves(), 1);
  f.ctx.settings.set("botSystem", "classic");
  assert.equal(state.botSystem, "classic");
  // refused by the hub: the setting goes back to what the career has
  f.ctx.settings.set("seriesLength", "weird");
  assert.equal(state.seriesLength, "authentic");
  assert.equal(f.values.get("seriesLength"), "authentic");
  assert.ok(f.logs.some((l) => /WARN career seriesLength not changed/.test(l)));
});

test("career settings: nothing is written in Kick Off or without a career", () => {
  const ko = { kickoff: { kits: {} }, difficulty: "professional", fixtures: [] };
  const f = fakeCtx(ko);
  plugin(f.ctx);
  f.ctx.settings.set("difficulty", "ultimate");
  assert.equal(ko.difficulty, "professional");
  assert.equal(f.saves(), 0);
  assert.equal(plugin.isCareer(null), false);
});

test("career settings: 10 and 20 minutes go on the fixture, a length the hub set stays", () => {
  const state = career();
  const f = fakeCtx(state);
  plugin(f.ctx);
  f.ctx.settings.set("matchLength", 20);
  f.emit("game:match-starting", { state, args: [5] });
  assert.equal(state.fixtures[0].matchLength, "TwentyMinutes");
  assert.deepEqual(f.sent.at(-1), { cmd: "match-length", seconds: 0, match: 5 });
  // back to 5 minutes: the length we set goes again (the hub's default)
  f.ctx.settings.set("matchLength", 5);
  f.emit("game:match-starting", { state, args: [5] });
  assert.equal(state.fixtures[0].matchLength, undefined);
  assert.equal(state.fixtures[0].rlcMatchLength, undefined);
  const own = { fixtures: [{ id: 9, matchLength: "TenMinutes" }] };
  assert.equal(plugin.applyLength(own, 9, "FiveMinutes").matchLength, "TenMinutes");
  assert.equal(plugin.applyLength(own, 9, "nonsense").matchLength, "TenMinutes");
});

test("career settings: 1 to 4 minutes are 5-minute matches with the plugin's clock, for every game", () => {
  const state = career();
  const f = fakeCtx(state);
  plugin(f.ctx);
  f.ctx.settings.set("matchLength", 2);
  f.emit("game:match-starting", { state, args: [5] });
  assert.equal(state.fixtures[0].matchLength, undefined, "played as 5 minutes");
  assert.deepEqual(f.sent.at(-1), { cmd: "match-length", seconds: 120, match: 5 });
  f.locker({ id: 5 }); // game 2 of the series
  assert.equal(f.sent.length, 2, "again before each game");
});

test("career settings: ranked and tournaments can have their own length", () => {
  const state = career();
  const f = fakeCtx(state);
  plugin(f.ctx);
  f.ctx.settings.set("matchLength", 10);
  const len = (id) => plugin.minutesFor(state.fixtures.find((x) => x.id === id), (k) => f.ctx.settings.get(k));
  assert.deepEqual([len(5), len(7), len(8), len(9)], [10, 10, 10, 10], "as career matches by default");
  f.ctx.settings.set("matchLengthRanked", 3);
  f.ctx.settings.set("matchLengthTournaments", 20);
  assert.deepEqual([len(5), len(7), len(8), len(9)], [10, 3, 20, 20]);
  f.emit("game:match-starting", { state, args: [7] });
  assert.equal(state.fixtures[2].matchLength, undefined);
  assert.deepEqual(f.sent.at(-1), { cmd: "match-length", seconds: 180, match: 7 });
  assert.equal(plugin.kindOf({ rlcEvent: { owner: "other" } }), "career");
  // Kick Off (its own state): the game's own clock
  f.emit("game:match-starting", { state: { kickoff: {}, fixtures: [] }, args: [1] });
  assert.equal(f.sent.at(-1).seconds, 0);
});

test("career settings: the manifest's choices are the hub's", () => {
  const opts = (k) => manifest.settings.find((s) => s.key === k).options.map((o) => o.value);
  assert.deepEqual(opts("difficulty"), ["beginner", "amateur", "semipro", "professional", "worldclass", "legendary", "ultimate"]);
  assert.deepEqual(opts("seriesLength"), ["quick", "shortened", "authentic"]);
  assert.deepEqual(opts("botSystem"), ["classic", "players", "switching"]);
  assert.deepEqual(opts("matchLength"), plugin.MINUTES);
  assert.deepEqual(opts("matchLengthRanked"), [0, ...plugin.MINUTES]);
  assert.deepEqual(opts("matchLengthTournaments"), [0, ...plugin.MINUTES]);
  for (const s of manifest.settings) assert.equal(s.scope, "save", `${s.key} belongs to the career`);
});

test("settings search: every word, any language, umlauts and case ignored", () => {
  const groups = [
    { owner: "core", info: { name: "BoostHub" }, settings: [{ key: "autoUpdate", section: "updates", label: { de: "Automatische Updates", en: "Automatic updates" } }] },
    { owner: "career-settings", info: { name: "Karriere-Einstellungen" }, settings: manifest.settings },
    {
      owner: "car-presets",
      info: { name: "Auto-Presets" },
      settings: [
        { key: "noticePosition", section: "car-presets.rl", label: { de: "Hinweise im Spiel", en: "Notices in the match" }, options: [{ value: "top-left", label: { de: "Oben links", en: "Top left" } }] },
        { key: "scoreboard", label: { de: "Anzeigetafel im Spiel", en: "Scoreboard in the match" } },
      ],
    },
  ];
  const text = (g, s) => settingText(null, g, s);
  const keys = (q) => filterGroups(groups, q, text).flatMap((g) => g.settings.map((s) => s.key));
  assert.deepEqual(keys("schwierigkeit"), ["difficulty"]);
  assert.deepEqual(keys("Difficulty"), ["difficulty"]);
  assert.deepEqual(keys("anzeigetafel"), ["scoreboard"]);
  assert.deepEqual(keys("oben links"), ["noticePosition"], "an option's text finds its setting");
  assert.deepEqual(keys("legendar"), ["difficulty"], "Legendär without the umlaut");
  assert.deepEqual(keys("spiel tafel"), ["scoreboard"], "words in any order");
  assert.deepEqual(keys("update"), ["autoUpdate"]);
  assert.deepEqual(keys("xyz"), []);
  assert.equal(filterGroups(groups, "  ", text), groups, "an empty search shows everything");
  assert.equal(fold("Größe Ä"), "grosse a");
});
