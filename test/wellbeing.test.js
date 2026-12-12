"use strict";

/**
 * Player condition: the rules (core/plugins/wellbeing/model.js) alone, then the plugin in a kernel with a small
 * stand-in game (a vm league with the engine functions it uses, so the core's modifiers hook real functions):
 * load from series, catching up days once, burnout, chemistry, effects, help, a manager career, and a copy of the
 * real player save.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const M = require("../core/plugins/wellbeing/model");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { GameAdapter } = require("../core/game/adapter");

const PLUGIN_DIR = path.join(__dirname, "..", "core", "plugins", "wellbeing");
const SAVE = path.join(os.homedir(), "Documents", "RL Career Core", "data", "saves", "team-vitality.json");

// ------------------------------------------------------------------ the rules

test("wellbeing model: recovery, fitness, the head drifts home", () => {
  const c = { fitness: 90, mind: 40, fatigue: 50 };
  const p = { high: 0, burnout: null };
  M.dayStep(c, p, { date: "2026-01-01", loaded: false });
  assert.equal(c.fatigue, 44, "a free day takes 6 off");
  assert.ok(c.fitness > 90, "fitness recovers while the load is fine");
  assert.ok(c.mind > 40 && c.mind < 65, "the head drifts toward 65");
  const d = { fitness: 90, mind: 65, fatigue: 50 };
  M.dayStep(d, { high: 0 }, { date: "2026-01-01", loaded: true });
  assert.equal(d.fatigue, 48, "a day with load takes only 2 off");
  assert.equal(d.mind, 65, "home is home");
  const rest = { fitness: 90, mind: 65, fatigue: 50 };
  M.dayStep(rest, { high: 0 }, { date: "2026-01-01", rest: "holiday" });
  assert.equal(rest.fatigue, 35, "a holiday recovers 2.5 times as fast");
  const worn = { fitness: 50, mind: 65, fatigue: 95 };
  M.dayStep(worn, { high: 0 }, { date: "2026-01-01", loaded: true });
  assert.ok(worn.fitness < 50, "fitness drops while the load stays very high");
});

test("wellbeing model: a week at the limit is a burnout, it ends when the load is low", () => {
  const c = { fitness: 80, mind: 60, fatigue: 100 };
  const p = { high: 0, burnout: null };
  const events = [];
  for (let i = 0; i < 7; i++) {
    c.fatigue = Math.min(100, c.fatigue + 5); // games every day
    events.push(M.dayStep(c, p, { date: `2026-01-0${i + 1}`, loaded: true }));
  }
  assert.deepEqual(events.filter(Boolean), ["burnout"]);
  assert.equal(events[6], "burnout", "on the seventh day");
  assert.equal(p.burnout, "2026-01-07");
  let end = null;
  for (let i = 0; i < 20 && !end; i++) end = M.dayStep(c, p, { date: "2026-02-01", loaded: false });
  assert.equal(end, "recovered");
  assert.ok(c.fatigue < M.RULES.burnoutEnd);
  assert.equal(p.burnout, null);
  // a dip below the line resets the count
  const q = { high: 5, burnout: null };
  M.dayStep({ fitness: 80, mind: 60, fatigue: 60 }, q, { date: "2026-01-01" });
  assert.equal(q.high, 0);
});

test("wellbeing model: results, streaks, chemistry steps", () => {
  assert.equal(M.resultMind(true, 0, "group", false), 2);
  assert.equal(M.resultMind(true, 3, "final", false), 6, "a win in a run, in a final");
  assert.equal(M.resultMind(false, -3, "group", false), -5, "losses in a row hurt more");
  assert.equal(M.resultMind(false, -9, "final", false), -8, "capped");
  assert.equal(M.resultMind(true, 0, "group", true), 1, "a mate gets half");
  assert.equal(M.nextStreak(2, true), 3);
  assert.equal(M.nextStreak(2, false), -1);
  assert.equal(M.nextStreak(-2, false), -3);

  assert.deepEqual(M.chemSteps({ won: true, userBig: false, mateBig: false }, [0, 0]), [1.5, 1.5]);
  assert.deepEqual(M.chemSteps({ won: true, userBig: true, mateBig: false }, [0, 0]), [1.5, 2.3], "the mate likes a big game of the user");
  assert.deepEqual(M.chemSteps({ won: false, userBig: false, mateBig: false }, [40, 5]), [-0.5, -1], "a good relation loses only a little");
  assert.deepEqual(M.chemSteps({ won: true, userBig: false, mateBig: false }, [59.5, 60]), [0.5, 0], "matches alone stop at 60");
  assert.deepEqual(M.chemSteps({ won: false, userBig: false, mateBig: false }, [-35, -34.5]), [0, -0.5], "and never make enemies");
  assert.equal(M.chemistry(30, 10), 20);
  assert.equal(M.chemBand(-60), 0);
  assert.equal(M.chemBand(0), 2);
  assert.equal(M.chemBand(55), 4);
});

test("wellbeing model: effects stay small", () => {
  assert.deepEqual(M.ratingParts({ fitness: 100, mind: 70, fatigue: 0 }), { fatigue: 0, fitness: 0, mind: 0 });
  assert.deepEqual(M.ratingParts({ fitness: 20, mind: 10, fatigue: 95 }), { fatigue: -3, fitness: -3, mind: -3 });
  assert.deepEqual(M.ratingParts({ fitness: 50, mind: 90, fatigue: 75 }), { fatigue: -1, fitness: -1, mind: 1 });
  assert.equal(M.teamPull(30, true), -1);
  assert.equal(M.teamPull(85, true), 1);
  assert.equal(M.teamPull(85, false), 0, "only one of the best lifts the team");
  assert.equal(M.chemRating(65), 2);
  assert.equal(M.chemRating(-30), -1);
  assert.equal(M.trainingFactor({ fatigue: 20 }, false), 1);
  assert.equal(M.trainingFactor({ fatigue: 90 }, false), 0.6);
  assert.equal(M.trainingFactor({ fatigue: 10 }, true), 0.3);
  assert.equal(M.moraleFactor(-10, 20), 1.3, "a low head makes losses hurt more");
  assert.equal(M.moraleFactor(-10, 80), 0.85);
  assert.equal(M.moraleFactor(5, 20), 0.85);
  assert.equal(M.helpCost("rest", 1000), 0);
  assert.equal(M.helpCost("physio", 1000), 500);
  assert.equal(M.helpCost("holiday", 100), 1500, "at least the minimum");
  assert.equal(M.level("fatigue", 90), "max");
  assert.equal(M.level("mind", 70), "good");
  assert.equal(M.focus({ fitness: 90, mind: 70, fatigue: 82 }, {}), "tired");
  assert.equal(M.focus({ fitness: 90, mind: 70, fatigue: 82 }, { burnout: "x" }), "burnout");
  assert.equal(M.addDays("2026-02-27", 3), "2026-03-02");
  assert.equal(M.daysBetween("2025-12-30", "2026-01-02"), 3);
});

// ------------------------------------------------------------------ in a kernel with a stand-in game

function fakeGame(state) {
  const sandbox = vm.createContext({});
  vm.runInContext(
    `
    var state = null;
    var ABSENCE_REASONS = [{ t: "a chest infection", lo: 5, hi: 12, cat: "illness" }, { t: "being signed off sick by the team doctor", lo: 4, hi: 10, cat: "illness" }];
    var MANAGER_MAIL = new Set(["board"]);
    var ROLL = 0.99;
    function isPlayerCareer(s) { return s.mode === "player"; }
    function pushInbox(s, m) { if (isPlayerCareer(s) && MANAGER_MAIL.has(m.type)) return; s.inbox.push({ id: s.nextId++, ...m }); }
    function pushLedger(s, kind, amount, note) { (s.ledger = s.ledger || []).push({ kind, amount, note }); }
    function fmtMoney(n) { return "$" + n; }
    function nameSeed(k) { return k.length; }
    function makeRand(seed) { return function () { return ROLL; }; }
    function effRating(p) { return p.rating; }
    function moraleMod(p) { return 0; }
    function matchRating(p) { return Math.max(40, Math.min(99, effRating(p) + moraleMod(p))); }
    function adjustMorale(p, d) { p.morale = Math.max(0, Math.min(100, p.morale + d)); }
    function nudgeRating(p, d) { p.gained = (p.gained || 0) + d; }
    function runTraining(s) { (s.training && s.training.slots || []).forEach(function (x) { var p = s.players.find(function (q) { return q.id === x.pid; }); if (p) nudgeRating(p, 1); }); return { ok: true }; }
    function startAbsence(s, rand, p, reason, days) { p.absence = { reason: reason.t, cat: reason.cat, since: s.currentDate, until: "2099-01-01", days: days }; }
  `,
    sandbox
  );
  const run = (code, v) => {
    sandbox.__v = v;
    return vm.runInContext(code, sandbox);
  };
  run("state = JSON.parse(__v)", JSON.stringify(state));
  return { sandbox, run, state: () => sandbox.state };
}

function boot(game) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-wellbeing-"));
  const builtin = path.join(base, "builtin");
  fs.mkdirSync(path.join(builtin, "wellbeing"), { recursive: true });
  for (const f of fs.readdirSync(PLUGIN_DIR)) fs.copyFileSync(path.join(PLUGIN_DIR, f), path.join(builtin, "wellbeing", f));
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger, pluginDirs: [{ path: builtin, source: "builtin" }] });
  new GameAdapter({ kernel, scopes: { main: game.run, league: game.run }, engine: {}, logger: logger.child("game") }).attach();
  kernel.start();
  const p = kernel.plugins.get("wellbeing");
  assert.equal(p.status, "active", p.problems.join("; "));
  const pushed = [];
  kernel.events.on("ui:push", (m) => pushed.push(m));
  return { kernel, pushed };
}

/** a small player career: the user (1) and three mates at club 10, one player of another club (9) */
function playerCareer() {
  return {
    mode: "player",
    season: 1,
    currentDate: "2026-01-10",
    nextId: 100,
    userTeamId: 10,
    userPlayerId: 1,
    wallet: { balance: 2000 },
    inbox: [],
    news: [],
    events: [],
    drillLog: [{ key: "2026-01-05", kind: "rings", date: "2026-01-06" }],
    careerRole: { clubId: 10, role: "starter", season: 1 },
    teams: [
      { id: 10, name: "Club", playerIds: [1, 2, 3, 4] },
      { id: 20, name: "Other", playerIds: [9] },
    ],
    players: [
      { id: 1, name: "Me", teamId: 10, rating: 80, morale: 60, isUser: true, wage: 1000, benchedRun: 0, absence: null },
      { id: 2, name: "Ana", teamId: 10, rating: 78, morale: 60, benchedRun: 0, absence: null },
      { id: 3, name: "Bo", teamId: 10, rating: 75, morale: 60, benchedRun: 0, absence: null },
      { id: 4, name: "Cy", teamId: 10, rating: 70, morale: 60, benchedRun: 3, absence: null },
      { id: 9, name: "Zed", teamId: 20, rating: 79, morale: 60, benchedRun: 0, absence: null },
    ],
    fixtures: [],
  };
}

/** a played Bo3 of club 10 against club 20: two games, the given result for club 10 */
function series(id, date, won, opts = {}) {
  const line = (pid, goals = 0) => ({ id: pid, goals, points: 300 });
  const mine = (opts.lineup || [1, 2, 3]).map((pid) => line(pid, pid === 1 ? opts.userGoals || 0 : 0));
  const games = [0, 1].map(() => ({ homeLines: mine.map((l) => ({ ...l })), awayLines: [line(9)] }));
  return { id, date, played: true, stage: opts.stage || "group", homeId: 10, awayId: 20, homeWins: won ? 2 : 0, awayWins: won ? 0 : 2, mvpId: opts.mvp == null ? 9 : opts.mvp, games };
}

const world = (game) => game.state().rlcCore.world;
const cond = (game, id) => ({ ...world(game).condition[id] });

test("wellbeing: started silently, a series counts once, days are caught up once", async () => {
  const game = fakeGame(playerCareer());
  const { kernel, pushed } = boot(game);
  kernel.events.emit("game:career-loaded", { state: game.state(), type: "player" });
  const d = game.state().rlcCore.plugins.wellbeing.data;
  assert.equal(d.lastDay, "2026-01-10");
  assert.equal(d.drillKey, "2026-01-05", "the drills before the start are old news");

  game.run("state.fixtures.push(JSON.parse(__v))", JSON.stringify(series(1, "2026-01-10", true, { mvp: 1, userGoals: 3 })));
  kernel.events.emit("game:match-finished", { state: game.state(), ok: true });
  const me = cond(game, 1);
  assert.equal(me.fatigue, M.seriesLoad(2), "two games and the series");
  assert.equal(me.mind, 70 + 2 + 1.5, "a win and a big game");
  assert.equal(cond(game, 2).mind, 71, "a mate gets half");
  assert.equal(world(game).condition[9], undefined, "other clubs stay untouched");
  assert.equal(kernel.career.relation(1, 2).score, 1.5);
  assert.equal(kernel.career.relation(2, 1).score, 2.3, "the mate saw the user's big game");
  assert.equal(world(game).condition[4], undefined, "a mate who did not play has no load yet");

  kernel.events.emit("game:match-finished", { state: game.state(), ok: true });
  assert.deepEqual(cond(game, 1), me, "the same series is not counted twice");

  game.run("state.currentDate = '2026-01-13'");
  kernel.events.emit("game:day-advanced", { state: game.state() });
  const after = cond(game, 1);
  assert.equal(after.fatigue, 0, "5.4 - 2 (match day) - 6 - 6, not below 0");
  assert.ok(after.mind < me.mind, "the head drifts back toward 65");
  assert.equal(d.lastDay, "2026-01-13");
  assert.deepEqual(d.hist.map((s) => s.d), ["2026-01-10", "2026-01-11", "2026-01-12", "2026-01-13"]);
  kernel.events.emit("game:day-advanced", { state: game.state() });
  assert.deepEqual(cond(game, 1), after, "the same day again changes nothing");
  assert.ok(d.log.some((e) => e.why === "series won"), "the user's log keeps the reasons");
  assert.equal(pushed.filter((m) => m.name === "wellbeing:alert").length, 0);
  kernel.stop();
});

test("wellbeing: drills, bench, losses in a row, titles, the role", () => {
  const game = fakeGame(playerCareer());
  const { kernel } = boot(game);
  kernel.events.emit("game:career-loaded", { state: game.state(), type: "player" });
  game.run("state.drillLog.push({ key: '2026-01-12', kind: 'rings', date: '2026-01-12' })");
  game.run("state.players[3].benchedRun = 5");
  game.run("state.careerRole.role = 'sub'");
  game.run("state.currentDate = '2026-01-12'");
  for (const [i, won] of [[11, false], [12, false], [13, false]]) game.run("state.fixtures.push(JSON.parse(__v))", JSON.stringify(series(i, "2026-01-11", won)));
  kernel.events.emit("game:day-advanced", { state: game.state() });
  const log = game.state().rlcCore.plugins.wellbeing.data.log.map((e) => e.why);
  assert.ok(log.includes("drill") && log.includes("series lost") && log.includes("dropped from the starting line-up"), log.join(", "));
  assert.equal(game.state().rlcCore.plugins.wellbeing.data.streak, -3);
  const mates = cond(game, 4);
  assert.ok(mates.mind < 70, "a mate pushed further down the bench feels it");

  const before = cond(game, 1).mind;
  game.run("state.events.push({ id: 1000, stage: 'done', championId: 10 })");
  game.run("state.currentDate = '2026-01-13'");
  kernel.events.emit("game:day-advanced", { state: game.state() });
  assert.ok(cond(game, 1).mind > before + 8, "a title lifts the head");
  kernel.events.emit("game:day-advanced", { state: game.state() });
  kernel.stop();
});

test("wellbeing: burnout gives a mail, a timeline entry and a notification; it lowers training", () => {
  const game = fakeGame(playerCareer());
  const { kernel, pushed } = boot(game);
  kernel.events.emit("game:career-loaded", { state: game.state(), type: "player" });
  const d = game.state().rlcCore.plugins.wellbeing.data;
  const user = game.state().players[0];
  kernel.career.nudge(user, { fatigue: 100 }, "test");
  d.people[1].high = 6;
  game.run("state.fixtures.push(JSON.parse(__v))", JSON.stringify(series(21, "2026-01-10", true)));
  game.run("state.currentDate = '2026-01-11'");
  kernel.events.emit("game:day-advanced", { state: game.state() });
  assert.equal(d.people[1].burnout, "2026-01-10");
  assert.equal(game.state().inbox.length, 1);
  assert.match(game.state().inbox[0].title, /Burnout/);
  assert.equal(kernel.career.memory({ type: "condition:burnout" })[0].players[0], 1);
  assert.ok(pushed.some((m) => m.name === "wellbeing:alert" && m.data.kind === "burnout"));
  // the training modifier: a burnt out player learns a third
  game.run("state.training = { slots: [{ pid: 1 }, { pid: 2 }] }");
  game.run("runTraining(state)");
  const gained = (id) => game.run(`state.players.find((p) => p.id === ${id}).gained`);
  assert.equal(Math.round(gained(1) * 100) / 100, 0.3);
  assert.equal(gained(2), 1);
  kernel.stop();
});

test("wellbeing: rating, team mood, chemistry and morale go through the core's modifiers", () => {
  const game = fakeGame(playerCareer());
  const { kernel } = boot(game);
  kernel.events.emit("game:career-loaded", { state: game.state(), type: "player" });
  const s = game.state();
  const [me, ana, bo] = s.players;
  assert.equal(game.run("matchRating(state.players[0])"), 80, "fresh: the game's own value");
  kernel.career.nudge(me, { fatigue: 92, mind: -45 }, "test"); // mind 25
  assert.equal(game.run("matchRating(state.players[0])"), 80 - 3 - 2);
  assert.deepEqual(kernel.career.explainRating(me).map((x) => [x.label, x.delta]).sort(), [["fatigue", -3], ["mind", -2]]);
  assert.equal(game.run("matchRating(state.players[1])"), 78 - 1, "the user's low head pulls his mates down");
  assert.equal(game.run("matchRating(state.players[4])"), 79, "other clubs are untouched");
  assert.equal(s.rlcCore.world.condition[9], undefined);
  assert.deepEqual(Object.keys(s.rlcCore.world.relations), [], "reading the chemistry writes nothing into the save");

  kernel.career.relate(2, 1, 70, "test");
  kernel.career.relate(1, 2, 60, "test");
  assert.deepEqual(kernel.career.explainRating(ana).map((x) => [x.label, x.delta]).sort(), [["chemistry", 2], ["team mood", -1]]);

  kernel.career.nudge(me, { mind: 70 }, "test"); // mind 95, the best of the team
  assert.equal(game.run("matchRating(state.players[2])"), 75 + 1, "a flying user lifts the team");

  kernel.career.nudge(me, { mind: -80 }, "test"); // mind 15
  kernel.career.morale(me, -10);
  assert.equal(me.morale, 60 - 13.5, "a low head makes a loss hurt more");
  kernel.career.morale(bo, -10);
  assert.equal(bo.morale, 50, "only the user's morale");

  kernel.settings.set("wellbeing", "effects", false, s);
  assert.equal(game.run("matchRating(state.players[0])"), 80, "effects off: the game's own value");
  kernel.settings.set("wellbeing", "effects", true, s);
  kernel.settings.set("wellbeing", "strength", "low", s);
  assert.equal(game.run("matchRating(state.players[0])"), Math.round(80 - 1.5 - 1.5), "low halves");
  kernel.stop();
});

test("wellbeing: help costs money, has a cooldown, a holiday before a match costs the coach's trust", async () => {
  const game = fakeGame(playerCareer());
  const { kernel } = boot(game);
  kernel.events.emit("game:career-loaded", { state: game.state(), type: "player" });
  const s = game.state();
  kernel.career.nudge(s.players[0], { fitness: -50, fatigue: 60 }, "test");

  let v = await kernel.invoke("wellbeing", "view", {});
  assert.equal(v.player, true);
  assert.deepEqual(v.help.map((x) => [x.key, x.cost]), [["rest", 0], ["physio", 500], ["psych", 1000], ["holiday", 2500]]);
  assert.equal(v.me.c.f, 50);
  assert.equal(v.team.length, 3);
  assert.ok(v.me.explain.mods.some((m) => m.label === "fitness" && m.mine));

  let r = await kernel.invoke("wellbeing", "help", { key: "physio" });
  assert.equal(r.ok, true);
  assert.equal(s.wallet.balance, 1500);
  assert.equal(cond(game, 1).fitness, 60);
  r = await kernel.invoke("wellbeing", "help", { key: "physio" });
  assert.deepEqual([r.ok, r.error, r.left], [false, "cooldown", 7]);

  r = await kernel.invoke("wellbeing", "help", { key: "holiday" });
  assert.deepEqual([r.ok, r.error], [false, "money"], "a holiday costs 2500");
  assert.equal(s.wallet.balance, 1500, "nothing paid");

  game.run("state.fixtures.push({ id: 50, date: '2026-01-12', played: false, homeId: 20, awayId: 10 })");
  r = await kernel.invoke("wellbeing", "help", { key: "rest" });
  assert.equal(r.ok, true, "no match today");
  kernel.settings.set("wellbeing", "helpCosts", false, s);
  r = await kernel.invoke("wellbeing", "help", { key: "holiday" });
  assert.equal(r.ok, true);
  assert.equal(r.coach, true);
  assert.equal(kernel.career.relation("coach:10", 1).score, -8);
  assert.equal(kernel.career.memory({ type: "condition:holiday" }).length, 1);

  // the holiday days recover faster
  const before = cond(game, 1).fatigue;
  game.run("state.currentDate = '2026-01-11'");
  kernel.events.emit("game:day-advanced", { state: game.state() });
  assert.equal(cond(game, 1).fatigue, before - 6 * 2.5);
  v = await kernel.invoke("wellbeing", "view", {});
  assert.equal(v.me.rest, "holiday");
  kernel.stop();
});

test("wellbeing: a worn out mate may drop out through the game's absences; never the user", () => {
  const game = fakeGame(playerCareer());
  const { kernel } = boot(game);
  kernel.events.emit("game:career-loaded", { state: game.state(), type: "player" });
  const s = game.state();
  kernel.career.nudge(s.players[0], { fitness: -95 }, "test");
  kernel.career.nudge(s.players[1], { fitness: -95 }, "test");
  game.run("ROLL = 0");
  game.run("state.currentDate = '2026-01-11'");
  kernel.events.emit("game:day-advanced", { state: s });
  assert.equal(s.players[1].absence.reason, "being signed off sick by the team doctor");
  assert.equal(s.players[0].absence, null, "the game never takes the user out");
  assert.equal(kernel.career.memory({ type: "condition:absence" }).length, 1);
  kernel.stop();
});

test("wellbeing: a manager career tracks the squad, training sessions load the players", async () => {
  const state = playerCareer();
  state.mode = "manager";
  state.userPlayerId = null;
  state.training = { lastDate: null, slots: [{ pid: 2 }, { pid: 3 }] };
  const game = fakeGame(state);
  const { kernel } = boot(game);
  kernel.events.emit("game:career-loaded", { state: game.state(), type: "manager" });
  game.run("state.training.lastDate = '2026-01-10'; state.currentDate = '2026-01-11'");
  kernel.events.emit("game:day-advanced", { state: game.state() });
  assert.equal(cond(game, 2).fatigue, M.RULES.perSession - M.RULES.recoverLoaded);
  assert.equal(cond(game, 4).fatigue, 0);
  const v = await kernel.invoke("wellbeing", "view", {});
  assert.equal(v.player, false);
  assert.equal(v.me, null);
  assert.equal(v.team.length, 4);
  assert.deepEqual(v.help, []);
  const r = await kernel.invoke("wellbeing", "help", { key: "rest" });
  assert.equal(r.error, "player-only");
  kernel.stop();
});

test("wellbeing: the real player save (copy)", { skip: fs.existsSync(SAVE) ? false : "player save not found" }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-wellbeing-save-"));
  fs.copyFileSync(SAVE, path.join(dir, "save.json"));
  const state = JSON.parse(fs.readFileSync(path.join(dir, "save.json"), "utf8")).state;
  delete state.rlcCore;
  const game = fakeGame(state);
  const { kernel } = boot(game);
  const s = game.state();
  kernel.events.emit("game:career-loaded", { state: s, type: "player" });
  const d = s.rlcCore.plugins.wellbeing.data;
  assert.equal(d.lastDay, s.currentDate);
  const squad = s.players.filter((p) => p.teamId === s.userTeamId && !p.retired).map((p) => String(p.id));
  // a later day: the series of today count once, the days are caught up
  const next = M.addDays(s.currentDate, 2);
  game.run("state.currentDate = __v", next);
  kernel.events.emit("game:day-advanced", { state: s });
  kernel.events.emit("game:day-advanced", { state: s });
  assert.equal(d.lastDay, next);
  for (const id of Object.keys(s.rlcCore.world.condition)) assert.ok(squad.includes(id), `only the user's club has a condition (${id})`);
  const v = await kernel.invoke("wellbeing", "view", {});
  assert.equal(v.me.id, s.userPlayerId);
  assert.equal(v.team.length, squad.length - 1);
  assert.ok(JSON.stringify(d).length < 8000, "the store stays small");
  kernel.stop();
});
