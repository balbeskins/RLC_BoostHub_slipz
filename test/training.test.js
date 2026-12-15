"use strict";

/**
 * Training (core/plugins/training): the rules alone, then the plugin in a kernel with a small stand-in game and a
 * stand-in for our BakkesMod plugin's link: free play blocks into XP within the day's limit, Heatseeker results,
 * the record book and unlocks for the game's weekly drill, cheaper drills, the week's goals.
 * Nothing here starts Rocket League, RLBot or Python.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const M = require("../core/plugins/training/model");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { GameAdapter } = require("../core/game/adapter");
const { validateManifest } = require("../core/kernel/manifest");

const PLUGIN_DIR = path.join(__dirname, "..", "core", "plugins", "training");
const plain = (v) => JSON.parse(JSON.stringify(v));

// ------------------------------------------------------------------ the rules

test("training manifest: valid, player career only, Swiss spelling everywhere", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "plugin.json"), "utf8"));
  const { errors, warnings, manifest } = validateManifest(raw);
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  assert.deepEqual(manifest.careers, ["player"]);
  for (const s of raw.settings) assert.ok(s.label.de && s.label.en && s.section, `${s.key}: labels and a section`);
  const all = ["plugin.json", "main.js", "ui.js", "model.js", path.join("heatseeker", "heatseeker.py")].map((f) => fs.readFileSync(path.join(PLUGIN_DIR, f), "utf8")).join("\n");
  assert.ok(!all.includes("ß"), "no ß anywhere");
});

test("training model: free play blocks from the plugin's running totals, a restart of the plugin starts the block again", () => {
  const min = 60000;
  let r = M.freeplayStep(null, { touches: 0, activeMs: 0 });
  assert.equal(r.blocks.length, 0);
  r = M.freeplayStep(r.fp, { touches: 20, activeMs: 4 * min });
  assert.equal(r.blocks.length, 0, "4 minutes: not yet");
  r = M.freeplayStep(r.fp, { touches: 40, activeMs: 11 * min });
  assert.equal(r.blocks.length, 2, "11 minutes: two blocks at once");
  assert.equal(r.blocks[0].touches, 40);
  assert.equal(r.blocks[1].touches, 0, "the touches stay in the block they were made in");
  assert.equal(r.blocks[1].ok, false);
  assert.equal(r.fp.base.activeMs, 10 * min, "the minute over carries on");
  r = M.freeplayStep(r.fp, { touches: 3, activeMs: 1000 });
  assert.deepEqual(r.fp.base, { touches: 3, activeMs: 1000 }, "smaller totals: the plugin started again");
  assert.equal(M.blockXp({ touches: 30, ok: true, minutes: 5 }), 30);
  assert.equal(M.blockXp({ touches: 70, ok: true, minutes: 5 }), 36, "busy: +20 %");
  assert.equal(M.blockXp({ touches: 5, ok: false, minutes: 5 }), 0, "standing in a corner gives nothing");
  assert.equal(M.blockXp({ touches: 30, ok: true, minutes: 5 }, 1.5), 45);
});

test("training model: the day's limit, the streak, Heatseeker grades and levels", () => {
  const day = M.dayOf(null, "2026-03-02");
  assert.equal(M.room(day), 180);
  day.xp = 170;
  assert.equal(M.room(day), 10);
  assert.equal(M.room(M.dayOf(day, "2026-03-03")), 180, "a new day, a new limit");
  let s = M.trainedOn(null, "2026-03-02");
  s = M.trainedOn(s, "2026-03-03");
  s = M.trainedOn(s, "2026-03-03");
  assert.equal(s.days, 2);
  assert.equal(M.streak(s, "2026-03-04"), 2, "still alive the next day");
  assert.equal(M.streak(s, "2026-03-06"), 0, "a gap ends it");
  assert.equal(M.trainedOn(s, "2026-03-07").days, 1);
  assert.equal(M.streakBonus(1), 0);
  assert.ok(Math.abs(M.streakBonus(3) - 0.1) < 1e-9);
  assert.equal(M.streakBonus(30), 0.2, "at most +20 %");
  assert.deepEqual([M.heatGrade(5, 1), M.heatGrade(3, 2), M.heatGrade(2, 2), M.heatGrade(1, 3), M.heatGrade(0, 5)], ["A", "B", "C", "D", "F"]);
  assert.equal(M.heatXp("A", "hard"), 135);
  assert.equal(M.heatXp("F", "easy"), 20);
  assert.deepEqual(M.heatOpen({}), { easy: true, medium: false, hard: false });
  let rec = M.heatRecord(null, 2, 3, "2026-03-02");
  assert.equal(rec.record.losses, 1);
  assert.equal(rec.pb, false, "the first match is no personal best");
  rec = M.heatRecord(rec.record, 4, 1, "2026-03-03");
  assert.equal(rec.pb, true);
  assert.deepEqual(M.heatOpen({ easy: rec.record }), { easy: true, medium: true, hard: false });
});

test("training model: the record book keeps bests (time lower, score higher), unlocks by points", () => {
  const e = (seconds, grade, map = "rings-13", extra = {}) => M.drillEntry({ kind: "rings", best: { seconds, grade, completed: true, ...extra } }, { map, grade }, "2026-03-02");
  let book = {};
  assert.deepEqual(M.drillVerdict(book, e(20, "B")), { first: true, pb: false, old: null });
  book = M.recordDrill(book, e(20, "B"));
  assert.equal(M.drillVerdict(book, e(19, "A")).pb, true);
  assert.equal(M.drillVerdict(book, e(21, "B")).pb, false);
  book = M.recordDrill(book, e(21, "C"));
  assert.equal(book["rings-13"].best.seconds, 20);
  assert.equal(book["rings-13"].runs, 2);
  assert.equal(book["rings-13"].last[0].seconds, 21);
  const shots = (score) => M.drillEntry({ kind: "shooting", best: { score, total: 10, seconds: 90, grade: "B" } }, { map: "shooting-ground" }, "2026-03-02");
  book = M.recordDrill(book, shots(7));
  assert.equal(M.drillVerdict(book, shots(8)).pb, true, "more goals is better");
  assert.equal(M.drillVerdict(book, shots(6)).pb, false);
  assert.ok(Math.abs(M.drillBonus({ pb: true, first: false }) - 1.2) < 1e-9);
  assert.ok(Math.abs(M.drillBonus({ pb: false, first: true }) - 1.1) < 1e-9);
  const order = ["rings", "saving", "shooting"];
  assert.deepEqual(M.unlockStep(0, "A", order, ["rings"]), { points: 0, open: "saving", next: "saving" });
  assert.deepEqual(M.unlockStep(0, "B", order, ["rings"]), { points: 2, open: null, next: "saving" });
  assert.deepEqual(M.unlockStep(2, "C", order, ["rings"]), { points: 0, open: "saving", next: "saving" });
  assert.deepEqual(M.unlockStep(2, "D", order, ["rings"]), { points: 2, open: null, next: "saving" });
  assert.equal(M.unlockStep(0, "A", order, order).open, null, "nothing left to open");
});

test("training model: three goals a week, the same for the same week", () => {
  const a = M.weekGoals("2026-03-02", 1);
  assert.deepEqual(a, M.weekGoals("2026-03-02", 1));
  assert.deepEqual(a.map((g) => g.id), ["freeplay", "heat", "drill"]);
  assert.equal(M.weekKey("2026-03-05"), "2026-03-02", "Thursday belongs to Monday's week");
  assert.equal(M.weekKey("2026-03-08"), "2026-03-02", "and Sunday too");
  assert.equal(M.goalProgress({ id: "freeplay", target: 30 }, { freeplayMin: 35 }).done, true);
  assert.equal(M.goalProgress({ id: "heat", target: 2 }, { heatWins: 1 }).done, false);
  assert.equal(M.goalProgress({ id: "drill", target: "B" }, { drillGrade: "A" }).done, true);
  assert.equal(M.goalProgress({ id: "drill", target: "A" }, { drillGrade: "B" }).done, false);
});

// ------------------------------------------------------------------ the plugin in a stand-in game

function fakeGame(state) {
  const sandbox = vm.createContext({});
  vm.runInContext(
    `
    var state = null;
    var DRILL_ORDER = ["rings", "saving", "shooting", "dribbling", "parkour"];
    var DRILL_NAMES = { rings: "Aerial rings", saving: "Saving", shooting: "Shooting", dribbling: "Dribbling", parkour: "Parkour" };
    var MAPS = [{ id: "rings-13", kind: "rings", name: "Flight School", difficulty: "Easy" }, { id: "saving-long", kind: "saving", name: "Long Range", difficulty: "Easy" }];
    function isPlayerCareer(s) { return s.mode === "player"; }
    function pushInbox(s, m) { s.inbox.push(m); }
    function pushNews(s, rand, n) { s.news.unshift(n); }
    function saveState() { return true; }
    function adjustMorale(p, d) { p.morale = (p.morale || 60) + d; return p.morale; }
    function grantXp(s, xp) { s.xp = (s.xp || 0) + xp; }
    function drillOpen(k) { return true; }
    function drillsOwned(s) { return DRILL_ORDER.filter((k) => k === "rings" || (s.drillsOwned || []).includes(k)); }
    function drillMap(id) { return MAPS.find((m) => m.id === id) || null; }
    function drillMapOf(s, kind) { return MAPS.find((m) => m.kind === kind) || null; }
    function drillPrice(s, kind) { return { rings: 0, saving: 5000, shooting: 15000 }[kind] || 0; }
    var DRILL_PAY = { A: 200, B: 140, C: 90, D: 50, F: 20 };
    function applyDrillSession(s, session) {
      const g = session.best ? session.best.grade : "F";
      grantXp(s, DRILL_PAY[g]);
      return { grade: g, xp: DRILL_PAY[g], map: drillMapOf(s, session.kind).id };
    }
  `,
    sandbox
  );
  const run = (code, v) => {
    sandbox.__v = v;
    return vm.runInContext(code, sandbox);
  };
  run("state = JSON.parse(__v)", JSON.stringify(state));
  return { run, state: () => sandbox.state };
}

/** a stand-in for car-presets' "bm-plugin" service: the link folder and the commands sent */
const BM_STUB = `(ctx) => {
  const sent = [];
  let dir = null;
  ctx.services.provide("bm-plugin", { linkDir: () => dir, send: (cmd, payload) => { sent.push({ cmd, payload }); return true; }, _set: (d) => { dir = d; }, _sent: sent });
}`;

function boot(game) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-training-"));
  const builtin = path.join(base, "builtin");
  const copy = (from, to) => {
    fs.mkdirSync(to, { recursive: true });
    for (const f of fs.readdirSync(from, { withFileTypes: true })) {
      if (f.isDirectory()) copy(path.join(from, f.name), path.join(to, f.name));
      else fs.copyFileSync(path.join(from, f.name), path.join(to, f.name));
    }
  };
  copy(PLUGIN_DIR, path.join(builtin, "training"));
  fs.mkdirSync(path.join(builtin, "bm-stub"), { recursive: true });
  fs.writeFileSync(path.join(builtin, "bm-stub", "plugin.json"), JSON.stringify({ id: "bm-stub", name: "bm-stub", version: "1.0.0", main: "main.js", careers: ["player", "manager"], provides: ["bm-plugin"] }));
  fs.writeFileSync(path.join(builtin, "bm-stub", "main.js"), `module.exports = { activate(ctx) { (${BM_STUB})(ctx); } };`);
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger, pluginDirs: [{ path: builtin, source: "builtin" }] });
  new GameAdapter({ kernel, scopes: { main: game.run, league: game.run }, engine: {}, logger: logger.child("game") }).attach();
  kernel.start();
  const p = kernel.plugins.get("training");
  assert.equal(p.status, "active", p.problems.join("; "));
  return { kernel, link: path.join(base, "link") };
}

function playerCareer() {
  const p = (id, teamId, rating, extra) => ({ id, name: "P" + id, teamId, rating, morale: 60, form: 0, ...extra });
  return {
    mode: "player",
    currentDate: "2026-03-02",
    userTeamId: 10,
    userPlayerId: 1,
    wallet: { balance: 1000 },
    inbox: [],
    news: [],
    drillsOwned: [],
    teams: [{ id: 10, name: "Mine", playerIds: [1, 2, 3] }],
    players: [p(1, 10, 75, { name: "ikwy" }), p(2, 10, 74), p(3, 10, 73)],
    fixtures: [],
  };
}
const inv = (kernel, name, payload) => kernel.invoke("training", name, payload).then(plain);

function writeStatus(dir, where, totals, extra = {}) {
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "status.json"), JSON.stringify({ v: 1, kind: "rlcareercore-status", at: Date.now(), loaded: true, where, editor: { open: false }, showroom: false, freeplay: totals, ...extra }));
}

test("training: free play blocks become XP through the career's training modifiers, up to the day's limit", async () => {
  const game = fakeGame(playerCareer());
  const { kernel, link } = boot(game);
  const bm = kernel.services.get("bm-plugin");
  const tr = kernel.services.get("training");
  // another plugin's training modifier counts for free play too (the coach, condition ...)
  kernel.career.modify("coach", "training", (p, g) => g * 2, "coach");
  const min = 60000;
  tr._freeplayTick();
  assert.equal(game.state().xp || 0, 0, "no plugin running: nothing");
  bm._set(link);
  writeStatus(link, "freeplay", { touches: 0, activeMs: 0 });
  tr._freeplayTick();
  writeStatus(link, "freeplay", { touches: 40, activeMs: 5 * min + 100 });
  tr._freeplayTick();
  assert.equal(game.state().xp, 60, "30 XP, doubled by the coach");
  assert.ok(bm._sent.some((c) => c.cmd === "training-toast" && /\+60 XP/.test(c.payload.title)), "the game shows +60 XP");
  assert.ok(bm._sent.some((c) => c.cmd === "training" && c.payload.on === true), "the line in the game is on");
  let v = await inv(kernel, "view");
  assert.equal(v.day.xp, 30, "the limit counts what was asked, before the modifiers");
  assert.equal(v.day.blocks, 1);
  assert.equal(v.week.freeplayMin, 5);
  // the menu: the time there does not count, the block keeps what it had
  writeStatus(link, "menu", { touches: 40, activeMs: 7 * min });
  tr._freeplayTick();
  v = await inv(kernel, "view");
  assert.equal(v.freeplay.counting, false);
  assert.equal(v.freeplay.why, "where");
  // an hour more: only up to the day's limit (180)
  for (let i = 1; i <= 12; i++) {
    writeStatus(link, "freeplay", { touches: 40 + 30 * i, activeMs: 7 * min + 5 * min * i });
    tr._freeplayTick();
  }
  v = await inv(kernel, "view");
  assert.equal(v.day.xp, 180, "capped at the day's limit");
  assert.ok(game.state().xp <= 2 * (180 + M.GOAL_XP), "the limit, doubled by the coach (and maybe the free play goal)");
  // the next day the limit is new
  game.run("state.currentDate = '2026-03-03'");
  writeStatus(link, "freeplay", { touches: 460, activeMs: 72 * min + 100 });
  tr._freeplayTick();
  v = await inv(kernel, "view");
  assert.ok(v.day.xp > 0 && v.day.xp < 180);
  assert.equal(v.streak.days, 2, "two days in a row");
  kernel.stop();
});

test("training: a Heatseeker result grades, opens the next bot, counts for the week and mails the user", async () => {
  const game = fakeGame(playerCareer());
  const { kernel } = boot(game);
  const tr = kernel.services.get("training");
  let v = await inv(kernel, "view");
  assert.deepEqual(Object.fromEntries(Object.entries(v.heat.levels).map(([k, l]) => [k, l.open])), { easy: true, medium: false, hard: false });
  const r = tr._applyHeat(game.state(), "easy", { completed: true, for: 4, against: 1 });
  assert.equal(r.grade, "A");
  assert.equal(r.opened, "medium");
  assert.equal(r.xp, 90);
  v = await inv(kernel, "view");
  assert.equal(v.heat.levels.medium.open, true);
  assert.equal(v.week.heatWins, 1);
  assert.match(game.state().inbox.at(-1).title, /Heatseeker/);
  const left = tr._applyHeat(game.state(), "medium", { completed: false, for: 0, against: 2 });
  assert.equal(left.left, true);
  v = await inv(kernel, "view");
  assert.equal(v.heat.levels.medium.played, 0, "a match left early does not count");
  const r2 = await inv(kernel, "heat-start", { level: "hard" });
  assert.equal(r2.ok, false, "hard is still locked");
  const r3 = await inv(kernel, "heat-start", { level: "easy" });
  assert.equal(r3.error, "test", "never started in a test run");
  kernel.stop();
});

test("training: the club drill goes into the record book, a personal best gives more, good grades open drills", async () => {
  const game = fakeGame(playerCareer());
  const { kernel } = boot(game);
  const play = (grade, seconds) => game.run("applyDrillSession(state, __v)", { kind: "rings", best: { grade, seconds, completed: true } });
  play("B", 20);
  assert.equal(game.state().xp, Math.round(140 * 1.1), "first time on the map: +10 %");
  let v = await inv(kernel, "view");
  assert.equal(v.maps.length, 1);
  assert.equal(v.maps[0].best.seconds, 20);
  assert.equal(v.unlock.points, 2);
  assert.equal(v.last.first, true);
  const before = game.state().xp;
  play("C", 18);
  assert.equal(game.state().xp - before, Math.round(90 * 1.2), "a personal best: +20 %");
  v = await inv(kernel, "view");
  assert.equal(v.maps[0].best.seconds, 18);
  assert.equal(v.last.pb, true);
  assert.equal(v.last.oldSeconds, 20);
  assert.ok(game.state().drillsOwned.includes("saving"), "B + C = 3 points: Saving is open, without buying it");
  assert.match(game.state().inbox.at(-1).title, /Saving/);
  const b2 = game.state().xp;
  play("D", 25);
  assert.equal(game.state().xp - b2, 50, "no best, no extra");
  assert.equal(game.run("drillPrice(state, 'shooting')"), 4000, "buying costs a quarter (rounded to 500)");
  assert.equal(game.run("drillPrice(state, 'rings')"), 0);
  await kernel.settings.set("training", "prices", "game");
  assert.equal(game.run("drillPrice(state, 'shooting')"), 15000);
  kernel.stop();
});

test("training: the week's goals pay once, a new week brings new ones", async () => {
  const game = fakeGame(playerCareer());
  const { kernel } = boot(game);
  const tr = kernel.services.get("training");
  let v = await inv(kernel, "view");
  const heatGoal = v.goals.find((g) => g.id === "heat");
  for (let i = 0; i < heatGoal.target; i++) tr._applyHeat(game.state(), "easy", { completed: true, for: 3, against: 2 });
  v = await inv(kernel, "view");
  assert.equal(v.goals.find((g) => g.id === "heat").claimed, true);
  tr._applyHeat(game.state(), "easy", { completed: true, for: 3, against: 2 });
  v = await inv(kernel, "view");
  assert.equal(v.log.filter((e) => e.kind === "goal" && e.goal === "heat").length, 1, "the goal pays once");
  game.run("state.currentDate = '2026-03-09'");
  v = await inv(kernel, "view");
  assert.equal(v.week.key, "2026-03-09");
  assert.equal(v.goals.every((g) => !g.claimed), true);
  kernel.stop();
});
