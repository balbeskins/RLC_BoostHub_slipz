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
const T = require("../core/plugins/career-ui/trust-mail");

const PLUGIN_DIR = path.join(__dirname, "..", "core", "plugins", "career-ui");

/**
 * A league scope whose drills do what the game's do (engine/league.js): add a whole trust gain, clamp to 0..100,
 * report `after - before` in the result and in a "training" mail. Trust itself is stored with one decimal.
 */
function fakeLeague(trust) {
  const sandbox = vm.createContext({});
  vm.runInContext(
    `
    var state = { mode: "player", currentDate: "2026-02-23", nextId: 50, userTeamId: 10, userPlayerId: 1, trust: ${trust},
      inbox: [], players: [{ id: 1, teamId: 10, rating: 70, form: 0 }], teams: [{ id: 10, name: "Vitality" }] };
    function isPlayerCareer(s) { return s.mode === "player"; }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function pushInbox(s, m) { s.inbox.push({ id: s.nextId++, date: s.currentDate, unread: true, ...m }); }
    var sign = (n) => (n >= 0 ? "+" : "") + n;
    function applyDrillSession(s, session) {
      var gain = session.gain;
      var before = Number(s.trust) || 0;
      s.trust = clamp(before + gain, 0, 100);
      gain = s.trust - before;
      var result = { grade: "A", trust: gain, form: 2, rank: 1, of: 4 };
      s.drillWeek = { key: "2026-02-23", done: true, result: result };
      pushInbox(s, { type: "training", title: "Rings: A", body: "1st of 5 in the squad. " + (gain > 0
        ? "The manager liked what he saw (trust " + sign(gain) + ", form +2)."
        : "The manager was not impressed (trust " + sign(gain) + ", form +2).") });
      return result;
    }
    function simulateDrill(s, kind, map) {
      var gain = 3;
      var before = Number(s.trust) || 0;
      s.trust = clamp(before + gain, 0, 100);
      gain = s.trust - before;
      var result = { grade: "A", trust: gain, form: 0, simulated: true };
      s.drillWeek = { key: "2026-02-23", done: true, simulated: true, result: result };
      pushInbox(s, { type: "training", title: "Rings (simulated): A", body: "Simulated rather than played, so it counts for half: XP +132, form +0, trust " + sign(gain) + "." });
      return { ok: true, result: result };
    }
  `,
    sandbox
  );
  const run = (c, v) => {
    sandbox.__v = v;
    return vm.runInContext(c, sandbox);
  };
  return { sandbox, run, state: () => sandbox.state };
}

function boot(league) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-career-ui-trust-"));
  const builtin = path.join(base, "builtin");
  fs.cpSync(PLUGIN_DIR, path.join(builtin, "career-ui"), { recursive: true });
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger, pluginDirs: [{ path: builtin, source: "builtin" }] });
  new GameAdapter({ kernel, scopes: { main: league.run, league: league.run }, engine: {}, logger: logger.child("game") }).attach();
  kernel.start();
  const p = kernel.plugins.get("career-ui");
  assert.equal(p.status, "active", p.problems.join("; "));
  return kernel;
}

test("career-ui: the game's drill at the trust cap reports float noise (the bug this guards)", () => {
  const league = fakeLeague(93.6);
  const r = league.run("applyDrillSession(state, { gain: 7 })");
  assert.equal(r.trust, 6.400000000000006);
  assert.match(league.state().inbox[0].body, /trust \+6\.400000000000006/);
});

test("career-ui: a drill's training mail shows the whole-number trust change, as the game shows trust", () => {
  const league = fakeLeague(93.6);
  const kernel = boot(league);
  const r = league.run("applyDrillSession(state, { gain: 7 })");
  const s = league.state();
  assert.equal(s.trust, 100, "the stored trust stays the game's");
  assert.equal(r.trust, 6, "round(100) - round(93.6)");
  assert.equal(s.drillWeek.result.trust, 6);
  assert.equal(s.inbox[0].body, "1st of 5 in the squad. The manager liked what he saw (trust +6, form +2).");
  kernel.stop();
});

test("career-ui: the simulated drill and a clamp at 0 are tidied too; whole changes are left alone", () => {
  const league = fakeLeague(98.4);
  const kernel = boot(league);
  const r = league.run("simulateDrill(state, 'rings', 'm1')");
  assert.equal(r.result.trust, 2, "round(100) - round(98.4)");
  assert.match(league.state().inbox[0].body, /trust \+2\.$/);

  league.run("state.trust = 3.6");
  league.run("applyDrillSession(state, { gain: -8 })");
  assert.equal(league.state().drillWeek.result.trust, -4, "round(0) - round(3.6)");
  assert.match(league.state().inbox[1].body, /\(trust -4, form \+2\)/);

  league.run("state.trust = 80.5");
  league.run("applyDrillSession(state, { gain: 7 })");
  assert.equal(league.state().trust, 87.5);
  assert.equal(league.state().drillWeek.result.trust, 7, "no clamp: the game's own whole number");
  assert.match(league.state().inbox[2].body, /\(trust \+7, form \+2\)/);
  kernel.stop();
});

test("career-ui: training mails already saved with float noise are rounded when the career loads", () => {
  const league = fakeLeague(100);
  league.run(`state.inbox.push(
    { id: 1, type: "training", body: "1st of 5 in the squad. The manager liked what he saw (trust +6.400000000000006, form +2)." },
    { id: 2, type: "training", body: "Simulated rather than played, so it counts for half: XP +132, form +0, trust -3.5999999999999996." },
    { id: 3, type: "training", body: "1st of 4 in the squad. The manager liked what he saw (trust +7, form +2)." },
    { id: 4, type: "news", body: "Odds 1.000000000004" })`);
  const kernel = boot(league);
  kernel.events.emit("game:career-loaded", { state: league.state(), type: "player" });
  const inbox = league.state().inbox;
  assert.equal(inbox[0].body, "1st of 5 in the squad. The manager liked what he saw (trust +6, form +2).");
  assert.equal(inbox[1].body, "Simulated rather than played, so it counts for half: XP +132, form +0, trust -4.");
  assert.equal(inbox[2].body, "1st of 4 in the squad. The manager liked what he saw (trust +7, form +2).");
  assert.equal(inbox[3].body, "Odds 1.000000000004", "only training mails");
  kernel.stop();
});

test("career-ui: shownDelta and signed follow the game's display", () => {
  assert.equal(T.shownDelta(93.6, 100), 6);
  assert.equal(T.shownDelta(90.4, 97.4), 7);
  assert.equal(T.signed(0), "+0");
  assert.equal(T.signed(-3), "-3");
});
