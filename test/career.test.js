"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { GameAdapter } = require("../core/game/adapter");

/** a tiny league scope with the engine functions the career API uses */
function fakeLeague(mode = "player") {
  const sandbox = vm.createContext({});
  vm.runInContext(
    `
    var state = { mode: ${JSON.stringify(mode)}, currentDate: "2026-01-10", nextId: 1, userTeamId: 10, userPlayerId: 1, pendingMatch: null,
      wallet: { balance: 100 }, inbox: [], news: [], ledger: [],
      teams: [{ id: 10, name: "GHT", budget: 1000 }],
      players: [{ id: 1, teamId: 10, rating: 70, morale: 60 }, { id: 2, teamId: 10, rating: 80, morale: 60 }] };
    var MANAGER_MAIL = new Set(["board"]);
    function isPlayerCareer(s) { return s.mode === "player"; }
    function pushInbox(s, m) { if (isPlayerCareer(s) && MANAGER_MAIL.has(m.type)) return; s.inbox.push({ id: s.nextId++, ...m }); }
    function pushLedger(s, kind, amount, note) { s.ledger.push({ kind, amount, note }); }
    function effRating(p) { return p.rating; }
    function matchRating(p) { return Math.max(40, Math.min(99, effRating(p))); }
    function teamStrength(s, lineup) { return lineup.reduce((a, id) => a + matchRating(s.players.find((p) => p.id === id)), 0) / lineup.length; }
    function adjustMorale(p, d) { p.morale = Math.max(0, Math.min(100, p.morale + d)); }
    function nudgeRating(p, d) { p.ratingExact = (p.ratingExact == null ? p.rating : p.ratingExact) + d; }
    function runTraining(s) { for (const p of s.players) nudgeRating(p, 0.5); return { ok: true }; }
    function grantXp(s, xp) { const p = s.players.find((x) => x.id === s.userPlayerId); p.xp = (p.xp || 0) + xp; return 0; }
    function applyDrillSession(s) { grantXp(s, 100); return { ok: true }; }
  `,
    sandbox
  );
  const run = (c, v) => {
    sandbox.__v = v;
    return vm.runInContext(c, sandbox);
  };
  return { sandbox, run };
}

function boot(league, plugins = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-career-"));
  const dir = path.join(base, "builtin");
  for (const [id, { careers, code }] of Object.entries(plugins)) {
    fs.mkdirSync(path.join(dir, id), { recursive: true });
    fs.writeFileSync(path.join(dir, id, "plugin.json"), JSON.stringify({ id, name: id, version: "1.0.0", main: "main.js", careers }));
    fs.writeFileSync(path.join(dir, id, "main.js"), `module.exports = { activate(ctx) { (${code})(ctx); } };`);
  }
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger, pluginDirs: [{ path: dir, source: "builtin" }] });
  new GameAdapter({ kernel, scopes: { main: league.run, league: league.run }, engine: {}, logger: logger.child("game") }).attach();
  kernel.start();
  return kernel;
}

test("career: rating modifiers of several plugins add up, and leave with their plugin", () => {
  const league = fakeLeague();
  const kernel = boot(league, {
    tired: { careers: ["player", "manager"], code: "(ctx) => ctx.career.modify('rating', (p) => (p.id === 1 ? -3 : 0), 'tired')" },
    hype: { careers: ["player", "manager"], code: "(ctx) => ctx.career.modify('rating', () => 2, 'hype')" },
  });
  assert.equal(league.run("matchRating(state.players[0])"), 69); // 70 - 3 + 2
  assert.equal(league.run("teamStrength(state, [1, 2])"), (69 + 82) / 2, "the engine's own inner calls see it too");
  assert.deepEqual(
    kernel.career.explainRating(league.sandbox.state.players[0]).map((x) => [x.label, x.delta]).sort(),
    [["hype", 2], ["tired", -3]]
  );
  kernel.disposeOwner("hype"); // what stopping the plugin does
  assert.equal(league.run("matchRating(state.players[0])"), 67);
  kernel.disposeOwner("tired");
  assert.equal(league.run("matchRating(state.players[0])"), 70, "no modifier left: the game's own value");
  kernel.stop();
});

test("career: a manager-only plugin's modifier does nothing in a player career", () => {
  const league = fakeLeague("player");
  const kernel = boot(league, { boss: { careers: ["manager"], code: "(ctx) => ctx.career.modify('rating', () => 5)" } });
  assert.equal(league.run("matchRating(state.players[0])"), 70);
  league.run("state.mode = 'manager'");
  assert.equal(league.run("matchRating(state.players[0])"), 75);
  kernel.stop();
});

test("career: morale and training modifiers chain", () => {
  const league = fakeLeague();
  const kernel = boot(league, {
    coach: { careers: ["player", "manager"], code: "(ctx) => { ctx.career.modify('morale', (p, d) => (d < 0 ? d / 2 : d)); ctx.career.modify('training', (p, g) => g * 2); }" },
  });
  const p = league.sandbox.state.players[0];
  kernel.career.morale(p, -10);
  assert.equal(p.morale, 55);
  league.run("runTraining(state)");
  assert.equal(league.sandbox.state.players[1].ratingExact, 81, "manager training: 0.5 doubled");
  league.run("nudgeRating(state.players[1], 0.5)");
  assert.equal(league.sandbox.state.players[1].ratingExact, 81.5, "outside training: untouched");
  league.run("applyDrillSession(state)");
  league.run("grantXp(state, 10)");
  assert.equal(league.sandbox.state.players[0].xp, 210, "drill XP doubled, other XP not");
  kernel.stop();
});

test("career: train() gives XP through every training modifier, in a player career only", () => {
  const league = fakeLeague();
  const kernel = boot(league, {
    coach: { careers: ["player"], code: "(ctx) => { ctx.career.modify('training', (p, g) => g * 1.5); globalThis.__trainApi = ctx.career; }" },
  });
  const api = globalThis.__trainApi;
  assert.equal(api.train(100, "free play"), 150);
  assert.equal(league.sandbox.state.players[0].xp, 150, "the game's grantXp got the changed amount");
  league.run("grantXp(state, 10)");
  assert.equal(league.sandbox.state.players[0].xp, 160, "the game's own XP outside training: untouched");
  assert.equal(api.train(0, "nothing"), 0);
  assert.equal(api.train(-5, "nothing"), 0);
  league.run("state.mode = 'manager'");
  assert.equal(kernel.career.train(100, "free play"), 0, "a manager career has no XP bar");
  delete globalThis.__trainApi;
  kernel.stop();
});

test("career: mail follows the career type, money goes to the wallet or the club", () => {
  const league = fakeLeague("player");
  const kernel = boot(league);
  const s = league.sandbox.state;
  assert.equal(kernel.career.mail({ title: "Hi" }), true);
  assert.equal(s.inbox[0].type, "news", "a player career hides board mail, so the core picks a visible type");
  assert.equal(kernel.career.money(-150, "bill"), false, "cannot pay more than the wallet");
  assert.equal(kernel.career.money(50, "gift"), true);
  assert.equal(s.wallet.balance, 150);
  league.run("state.mode = 'manager'");
  kernel.career.money(-200, "staff");
  assert.equal(s.teams[0].budget, 800);
  assert.deepEqual({ ...s.ledger[0] }, { kind: "expense", amount: -200, note: "staff" });
  kernel.stop();
});

test("career: a player's money goes into one wallet book, with the plugin that moved it", () => {
  const league = fakeLeague("player");
  const kernel = boot(league);
  const s = league.sandbox.state;
  s.currentDate = "2026-03-02";
  const a = kernel.career.forPlugin("player-staff", () => true);
  const b = kernel.career.forPlugin("creator-hub", () => true);
  assert.equal(a.money(-150, "Staff: Finn Kovac"), false, "not paid: not in the book");
  assert.equal(a.money(-40, "Staff: Finn Kovac"), true);
  assert.equal(b.money(500, "YouTube"), true);
  const book = kernel.career.walletBook();
  assert.deepEqual(book.map((e) => [e.d, e.a, e.note, e.by]), [["2026-03-02", 500, "YouTube", "creator-hub"], ["2026-03-02", -40, "Staff: Finn Kovac", "player-staff"]]);
  assert.deepEqual(a.walletBook({ not: "creator-hub" }).map((e) => e.by), ["player-staff"]);
  assert.deepEqual(a.walletBook({ by: "creator-hub", limit: 1 }).map((e) => e.a), [500]);
  // a manager career: the game's ledger, not the wallet book
  league.run("state.mode = 'manager'");
  a.money(-200, "staff");
  assert.equal(kernel.career.walletBook().length, 2);
  kernel.stop();
});

test("career: the shared condition is clamped and announced", () => {
  const league = fakeLeague();
  const kernel = boot(league);
  const p = league.sandbox.state.players[0];
  const seen = [];
  kernel.events.on("career:condition", (e) => seen.push(e));
  assert.deepEqual({ ...kernel.career.condition(p) }, { fitness: 100, mind: 70, fatigue: 0 });
  kernel.career.nudge(p, { mind: -80, fatigue: 15, nonsense: 5 }, "loss streak", "test");
  assert.deepEqual({ ...kernel.career.condition(p) }, { fitness: 100, mind: 0, fatigue: 15 });
  assert.equal(league.sandbox.state.rlcCore.world.condition[1].mind, 0, "kept in the core's part of the save");
  assert.equal(seen.length, 1);
  assert.equal(seen[0].why, "loss streak");
  kernel.stop();
});

test("career: a hook on league's function also changes the engine's exported copy (one hook point)", () => {
  const league = fakeLeague();
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-career-"));
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger, pluginDirs: [] });
  const engine = { matchRating: league.sandbox.matchRating, teamStrength: league.sandbox.teamStrength };
  new GameAdapter({ kernel, scopes: { main: league.run, league: league.run }, engine, logger: logger.child("game") }).attach();
  kernel.start();
  assert.equal(kernel.canonicalHook("engine:matchRating"), "league:matchRating");
  const off = kernel.career.modify("test", "rating", () => 4);
  const p = league.sandbox.state.players[0];
  assert.equal(league.run("matchRating(state.players[0])"), 74);
  assert.equal(engine.matchRating(p), 74, "other game files call the exported copy");
  off();
  assert.equal(engine.matchRating(p), 70);
  assert.equal(engine.matchRating, league.sandbox.matchRating, "back to the game's own function");
  kernel.stop();
});

test("career: relations and the shared timeline", () => {
  const league = fakeLeague();
  const kernel = boot(league);
  const seen = [];
  kernel.events.on("career:relation", (e) => seen.push(e));
  kernel.career.relate(2, 1, 12, "won the final together", "test");
  kernel.career.relate(2, 1, -4, "bad game", "test");
  assert.equal(kernel.career.relation(2, 1).score, 8);
  assert.equal(kernel.career.relation(1, 2).score, 0, "directed: what 1 thinks of 2 is its own thing");
  assert.deepEqual(kernel.career.relations({ to: 1 }).map((r) => [r.from, r.score]), [["2", 8]]);
  assert.equal(seen.length, 2);
  kernel.career.remember({ type: "rival:won", text: "beat Jyzz 3:1", players: [1, 2] }, "rivals");
  kernel.career.remember({ type: "record", text: "most goals", players: [1] }, "records");
  assert.deepEqual(kernel.career.memory({ player: 2 }).map((e) => e.type), ["rival:won"]);
  assert.deepEqual(kernel.career.memory({ limit: 1 }).map((e) => e.type), ["record"]);
  assert.equal(kernel.career.memory()[0].date, "2026-01-10");
  kernel.stop();
});
