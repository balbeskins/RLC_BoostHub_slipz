"use strict";

/**
 * Squad voice: the judgement (core/plugins/squad-voice/logic.js) alone, then the plugin in a kernel with a small
 * stand-in game (a vm league with the engine functions it uses): a lineup wish the coach accepts and judges after
 * the series, one he turns down, and a signing the org answers days later.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const V = require("../core/plugins/squad-voice/logic");
const texts = require("../core/plugins/squad-voice/texts");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { GameAdapter } = require("../core/game/adapter");

const PLUGIN_DIR = path.join(__dirname, "..", "core", "plugins", "squad-voice");

// ------------------------------------------------------------------ the judgement

const lineup = (over) => ({ kind: "start", trust: 50, role: "starter", ratingIn: 75, ratingOut: 75, chemIn: 0, chemOut: 0, moraleIn: 60, moraleOut: 60, teamMood: 60, ...over });

test("squad voice: a strong case with a trusted player gets a yes", () => {
  const j = V.judgeLineup(lineup({ trust: 90, role: "key", ratingIn: 79, ratingOut: 74, chemIn: 60, chemOut: 0 }), 0.5);
  assert.equal(j.outcome, "yes");
  assert.ok(j.pYes > 0.8, `pYes ${j.pYes}`);
  assert.ok(["rating", "chemistry", "trust", "role"].includes(j.reason), j.reason);
});

test("squad voice: the coach's favourite stays in, and the reason says so", () => {
  const j = V.judgeLineup(lineup({ trust: 40, outIsFav: true }), 0.5);
  assert.equal(j.outcome, "no");
  assert.equal(j.reason, "favourite");
});

test("squad voice: a close call can end in a trial, nagging makes it harder", () => {
  const f = lineup({ trust: 55 });
  const j = V.judgeLineup(f, 0.5);
  const pYes = j.pYes;
  // just above the yes band, but inside the trial band
  assert.equal(V.judgeLineup(f, Math.min(0.99, pYes + 0.05)).outcome, "trial");
  assert.ok(V.judgeLineup({ ...f, recent: 3 }, 0.5).score < j.score, "asking again and again costs");
  assert.ok(V.judgeLineup({ ...f, openness: "open" }, 0.5).score > j.score, "an open coach listens more");
  assert.ok(V.judgeLineup({ ...f, kind: "bench" }, 0.5).score < j.score, "benching a mate is a harder ask");
});

test("squad voice: the org never signs what it cannot pay or releases the last men", () => {
  const sign = { kind: "sign", trust: 100, role: "key", rating: 90, weakestStarter: 70, chem: 80, value: 300000, budget: 200000, squadSize: 4 };
  assert.deepEqual([V.judgeOrg(sign, 0).outcome, V.judgeOrg(sign, 0).reason], ["no", "budget"]);
  assert.equal(V.judgeOrg({ ...sign, value: 50000 }, 0.5).outcome, "yes");
  const rel = { kind: "release", trust: 100, role: "key", rating: 60, avgStarter: 80, squadSize: 3, rosterMin: 3 };
  assert.deepEqual([V.judgeOrg(rel, 0).outcome, V.judgeOrg(rel, 0).reason], ["no", "squadThin"]);
  const starter = V.judgeOrg({ ...rel, squadSize: 5, rating: 79, isStarter: true, trust: 30, role: "sub" }, 0.5);
  assert.equal(starter.outcome, "no");
  assert.equal(starter.reason, "starter");
});

test("squad voice: reviews, refusal costs, recent asks, the coach's pick", () => {
  assert.deepEqual(V.review({ wins: 2, losses: 0 }), { trust: 4, verdict: "right" });
  assert.deepEqual(V.review({ wins: 0, losses: 2 }), { trust: -4, verdict: "wrong" });
  assert.deepEqual(V.review({ wins: 1, losses: 1 }), { trust: 0, verdict: "even" });
  assert.equal(V.refusalCost(-2), -3);
  assert.equal(V.refusalCost(-0.2), -1);
  assert.equal(V.recentAsks([{ date: "2026-01-08" }, { date: "2026-01-01" }, { date: "2026-01-10" }], "2026-01-10"), 2);
  assert.deepEqual(V.applyChanges([1, 2, 3], [{ in: 4, out: 3 }]), [1, 2, 4]);
  const score = (id) => ({ 1: 80, 2: 70, 5: 75 })[id] || 0;
  assert.deepEqual(V.applyChanges([1, 2, 5], [{ in: 4, out: 3 }], { user: 1, score }), [1, 4, 5], "the one he replaced is out anyway: the weakest of the rest goes, never the user");
  assert.deepEqual(V.applyChanges([1, 2, 3], [{ in: 4, out: 3 }], { available: () => false }), [1, 2, 3], "an injured player does not come in");
  assert.equal(V.addDays("2026-02-27", 3), "2026-03-02");
});

test("squad voice: every text exists in both languages, German without ß", () => {
  for (const [key, t] of Object.entries(texts.T)) {
    assert.ok(t.de && t.de.length && t.en && t.en.length, key);
    for (const s of t.de) assert.ok(!/ß/.test(s), `${key}: ${s}`);
  }
  assert.equal(texts.say("de", "then.yes", { in: "A", out: "B", n: 2 }), "A spielt die nächsten 2 Serien für B.");
});

// ------------------------------------------------------------------ in a kernel with a stand-in game

function fakeGame(state) {
  const sandbox = vm.createContext({});
  vm.runInContext(
    `
    var state = null;
    var ROLL = 0.5;
    function isPlayerCareer(s) { return s.mode === "player"; }
    function effRating(p) { return p.rating + (p.form || 0); }
    function playerById(s, id) { return s.players.find(function (p) { return p.id === id; }) || null; }
    function teamById(s, id) { return s.teams.find(function (t) { return t.id === id; }) || null; }
    function isAvailable(s, p) { return !!p && !p.retired && !p.absence; }
    function clubManager(s, t) { return t ? t.manager || null : null; }
    function managerFavs(s, t) { return (t.manager && t.manager.favs) || []; }
    function pickScorer(s) { return function (id) { var p = playerById(s, id); return p ? effRating(p) : -Infinity; }; }
    function managerPick(s) {
      var t = teamById(s, s.userTeamId), sc = pickScorer(s);
      return t.playerIds.filter(function (id) { return isAvailable(s, playerById(s, id)); }).sort(function (a, b) { return sc(b) - sc(a); }).slice(0, 3);
    }
    function squadStatusKey(s) { return "starter"; }
    function careerChat(s) {
      if (!s.careerChat) s.careerChat = { threads: { manager: { messages: [], unread: 0, pending: null }, agent: { messages: [], unread: 0, pending: null } } };
      return s.careerChat;
    }
    function chatSay(s, thread, from, text, o) {
      o = o || {};
      var c = careerChat(s).threads[thread];
      c.messages.push({ from: from, text: text, name: o.name || null, date: s.currentDate });
      if (o.unread) c.unread++;
    }
    function addTrust(o, d) { var b = Number(o.trust) || 0; o.trust = Math.max(0, Math.min(100, Math.round((b + d) * 10) / 10)); return o.trust - b; }
    function managerMutedUntil(s) { return null; }
    function transferWindow(s) { return { open: s.windowOpen !== false }; }
    function rosterMin(s) { return 3; }
    function playerValue(s, p) { return p.rating * 1000; }
    function roundFee(s, v) { return Math.round(v / 1000) * 1000; }
    function completeTransfer(s, p, from, to, fee) {
      if (from) { from.playerIds = from.playerIds.filter(function (x) { return x !== p.id; }); from.budget = (from.budget || 0) + fee; }
      if (to) { to.playerIds.push(p.id); to.budget -= fee; p.teamId = to.id; } else p.teamId = -1;
    }
    function pushInbox(s, m) { s.inbox.push(m); }
    function pushNews(s, r, n) { s.news.push(n); }
    function adjustMorale(p, d) { p.morale = Math.max(0, Math.min(100, p.morale + d)); }
    function nameSeed(k) { return k.length; }
    function makeRand(seed) { return function () { return ROLL; }; }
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
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-squad-voice-"));
  const builtin = path.join(base, "builtin");
  fs.mkdirSync(path.join(builtin, "squad-voice"), { recursive: true });
  for (const f of fs.readdirSync(PLUGIN_DIR)) fs.copyFileSync(path.join(PLUGIN_DIR, f), path.join(builtin, "squad-voice", f));
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger, pluginDirs: [{ path: builtin, source: "builtin" }] });
  new GameAdapter({ kernel, scopes: { main: game.run, league: game.run }, engine: {}, logger: logger.child("game") }).attach();
  kernel.start();
  const p = kernel.plugins.get("squad-voice");
  assert.equal(p.status, "active", p.problems.join("; "));
  kernel.events.emit("game:career-loaded", { state: game.state(), type: "player" });
  return kernel;
}

/** a player career: the user (1), two starters (2, 3), two on the bench (4, 5); another club (20) with a star */
function playerCareer() {
  return {
    mode: "player",
    season: 1,
    currentDate: "2026-01-10",
    nextId: 100,
    userTeamId: 10,
    userPlayerId: 1,
    trust: 80,
    inbox: [],
    news: [],
    teams: [
      { id: 10, name: "GHT", playerIds: [1, 2, 3, 4, 5], budget: 200000, manager: { name: "ZiezZ.", style: "balanced", favs: [] } },
      { id: 20, name: "Other", playerIds: [9, 11, 12], budget: 100000 },
    ],
    players: [
      { id: 1, name: "Me", teamId: 10, rating: 80, morale: 60, isUser: true, age: 22 },
      { id: 2, name: "Gramma", teamId: 10, rating: 78, morale: 60, age: 19 },
      { id: 3, name: "Hyderr", teamId: 10, rating: 75, morale: 60, age: 22 },
      { id: 4, name: "tms", teamId: 10, rating: 74, morale: 40, age: 18 },
      { id: 5, name: "Jyzz", teamId: 10, rating: 60, morale: 60, age: 23 },
      { id: 9, name: "Star", teamId: 20, rating: 79, morale: 60, age: 21, contractSeasons: 2 },
      { id: 11, name: "B", teamId: 20, rating: 85, morale: 60 },
      { id: 12, name: "C", teamId: 20, rating: 84, morale: 60 },
    ],
    fixtures: [],
  };
}

const series = (id, date, won) => ({ id, date, played: true, homeId: 10, awayId: 20, homeWins: won ? 3 : 1, awayWins: won ? 1 : 3 });

test("squad voice: the coach takes a wish, plays him for two series and judges it", async () => {
  const game = fakeGame(playerCareer());
  const kernel = boot(game);
  const s = game.state();
  kernel.career.relate(1, 4, 70, "test");
  kernel.career.relate(4, 1, 60, "test");
  game.run("ROLL = 0.1");

  let v = await kernel.invoke("squad-voice", "view", {});
  assert.equal(v.on, true);
  assert.deepEqual(Array.from(v.starters), [1, 2, 3]);
  assert.equal(v.why.start, null);

  const r = await kernel.invoke("squad-voice", "ask", { kind: "start", in: 4, out: 3 });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.outcome, "yes");
  assert.deepEqual(Array.from(game.run("managerPick(state)")), [1, 2, 4], "the coach's pick has him now");
  const msgs = s.careerChat.threads.manager.messages;
  assert.deepEqual(Array.from(msgs, (m) => m.from), ["me", "them"]);
  assert.match(msgs[1].text, /tms/);
  assert.equal(s.players[3].morale, 45, "the one coming in is happier");
  assert.equal(s.players[2].morale, 55, "the one going out is not");
  assert.ok(kernel.career.score(4, 1) > 60, "he thanks you");

  v = await kernel.invoke("squad-voice", "view", {});
  assert.ok(v.why.start, "one change at a time");
  assert.equal(v.changes.length, 1);

  s.fixtures.push(series(500, "2026-01-11", true), series(501, "2026-01-12", true));
  s.currentDate = "2026-01-12";
  kernel.events.emit("game:day-advanced", { state: s });
  assert.deepEqual(Array.from(game.run("managerPick(state)")), [1, 2, 3], "after the two series he picks again");
  assert.equal(s.trust, 84, "two wins: you were right");
  assert.equal(s.careerChat.threads.manager.unread, 1);
  assert.ok(kernel.career.memory({ type: "squad-voice.lineup" }).length >= 1, "on the timeline");
  kernel.stop();
});

test("squad voice: a no costs a little trust and morale", async () => {
  const game = fakeGame(playerCareer());
  const kernel = boot(game);
  const s = game.state();
  game.run("ROLL = 0.99");
  const r = await kernel.invoke("squad-voice", "ask", { kind: "bench", out: 2 });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.outcome, "no");
  assert.ok(s.trust < 80, `trust ${s.trust}`);
  assert.equal(s.players[0].morale, 58);
  assert.deepEqual(Array.from(game.run("managerPick(state)")), [1, 2, 3], "nothing changes");
  const bad = await kernel.invoke("squad-voice", "ask", { kind: "bench", out: 1 });
  assert.equal(bad.ok, false, "you cannot bench yourself");
  kernel.stop();
});

test("squad voice: the org answers a signing days later, with a real transfer", async () => {
  const game = fakeGame(playerCareer());
  const kernel = boot(game);
  const s = game.state();
  game.run("ROLL = 0.05");
  const list = await kernel.invoke("squad-voice", "candidates", {});
  assert.ok(list.some((c) => c.id === 9), "the star is a candidate");
  const r = await kernel.invoke("squad-voice", "ask", { kind: "sign", in: 9 });
  assert.equal(r.outcome, "pending");
  assert.equal(s.teams[0].playerIds.includes(9), false, "not before the org answers");
  const again = await kernel.invoke("squad-voice", "ask", { kind: "sign", in: 9 });
  assert.equal(again.ok, false, "one proposal per kind at a time");

  s.currentDate = "2026-01-20";
  kernel.events.emit("game:day-advanced", { state: s });
  assert.equal(s.teams[0].playerIds.includes(9), true, "he joined");
  assert.equal(s.players.find((p) => p.id === 9).teamId, 10);
  assert.equal(s.teams[0].budget, 200000 - 83000, "the fee is paid (value 79000 plus 5 %, rounded)");
  assert.equal(s.news.length, 1);
  assert.equal(s.inbox.length, 1, "the org's answer as a mail too");
  kernel.stop();
});

test("squad voice: a shut window blocks org proposals, a manager career has none of it", async () => {
  const c = playerCareer();
  c.windowOpen = false;
  const game = fakeGame(c);
  const kernel = boot(game);
  const v = await kernel.invoke("squad-voice", "view", {});
  assert.ok(v.why.sign && v.why.release);
  assert.equal(v.why.start, null);
  game.state().mode = "manager";
  assert.equal(await kernel.invoke("squad-voice", "view", {}), null);
  kernel.stop();
});
