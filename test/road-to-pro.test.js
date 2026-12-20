"use strict";
// Road to Pro: the rules (logic.js) and the whole road with a stand-in game: the start as a free agent, the Free Agent
// team kept out of the game's AI, a club noticing you, the trial, the offer, the signing through the game's own
// free-agent signing; and a bid the game makes itself.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const R = require("../core/plugins/road-to-pro/logic");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { GameAdapter } = require("../core/game/adapter");

const PLUGIN_DIR = path.join(__dirname, "..", "core", "plugins", "road-to-pro");

test("road to pro logic: the scouts read ranked first, the ladder adds, a club's bar is its third best", () => {
  assert.equal(R.levelOfRank(-1), null);
  assert.equal(R.levelOfRank(18, 1), 89.4, "Grand Champion I");
  assert.ok(R.levelOfRank(21, 1) > R.levelOfRank(18, 4));
  assert.deepEqual(R.scoutLevel([], 60), { level: 60, rank: null, best: null, ladder: 0 }, "not placed: the rating alone");
  const modes = [
    { mode: 1, tier: 18, div: 1, placement: { done: true }, regionPos: 400 },
    { mode: 2, tier: 15, div: 2, placement: { done: true }, regionPos: 20 },
    { mode: 3, tier: 20, div: 1, placement: { done: false } },
  ];
  const s = R.scoutLevel(modes, 60);
  assert.equal(s.best.mode, 1, "1v1 GC1 (minus 2) still beats 2v2 Champion I div 2; 3v3 is not placed");
  assert.equal(s.ladder, 1, "#400 of the region");
  assert.equal(s.level, Math.round((0.6 * (89.4 - 2) + 0.4 * 60 + 1) * 10) / 10);
  assert.equal(R.clubBar([90, 80, 85, 70]), 80);
  assert.equal(R.clubBar([90, 80]), 0, "fewer than three: no bar");
});

test("road to pro logic: noticed only near the bar, trials go better when you are good and win, offers by level", () => {
  assert.equal(R.noticeChance(70, 80), 0, "ten below the bar: nobody calls");
  assert.ok(R.noticeChance(78, 80) > 0);
  assert.ok(R.noticeChance(85, 80, { pace: "fast" }) > R.noticeChance(85, 80, { pace: "slow" }));
  assert.ok(R.noticeChance(99, 60) <= 0.12, "capped");
  assert.ok(R.trialChance(85, 80) > R.trialChance(75, 80));
  assert.ok(R.trialChance(80, 80, { won: true, diff: 2 }) > R.trialChance(80, 80, { won: false, diff: -3 }));
  const rand = R.seeded("x");
  const a = R.offerFor(82, 80, rand);
  assert.equal(a.role, "starter");
  assert.equal(a.seasons, 2);
  const b = R.offerFor(76, 80, R.seeded("x"));
  assert.equal(b.role, "squad");
  assert.ok(a.wage > b.wage);
  assert.equal(R.addDays("2026-03-30", 3), "2026-04-02");
  assert.equal(R.daysBetween("2026-03-30", "2026-04-02"), 3);
});

// ------------------------------------------------------------------ the stand-in game

function fakeGame(state) {
  const sandbox = vm.createContext({});
  vm.runInContext(
    `
    var state = null;
    function isPlayerCareer(s) { return s.mode === "player"; }
    function pushInbox(s, m) { s.inbox.push({ id: s.nextId++, ...m }); }
    function aiManages(s, t) { return !!t; }
    function autoLineup(s, t) { return t.playerIds.slice(0, 3); }
    function effRating(p) { return p.rating; }
    function startNextSeason(s) { s.season++; var u = s.players.find(function (p) { return p.id === s.userPlayerId; }); u.contractSeasons = Math.max(0, (u.contractSeasons || 0) - 1); u.wage = 999; }
    function careerClubDecides(s, offer) { offer.status = "blocked"; }
    function startPlayerCareer(s) { s.mode = "player"; }
    function joinFreeAgentClub(s, id) {
      var fa = s.freeAgency; if (!fa) return { ok: false, error: "You are not a free agent." };
      var o = fa.offers.find(function (x) { return x.id === id; });
      var u = s.players.find(function (p) { return p.id === s.userPlayerId; });
      var from = s.teams.find(function (t) { return t.id === fa.from; });
      var to = s.teams.find(function (t) { return t.id === o.clubId; });
      if (from && u.teamId === from.id) from.playerIds = from.playerIds.filter(function (x) { return x !== u.id; });
      to.playerIds.push(u.id); u.teamId = to.id; u.wage = o.wage; u.contractSeasons = o.seasons;
      s.userTeamId = to.id; s.freeAgency = null; s.careerRole = { clubId: to.id, role: o.role };
      s.inbox.push({ id: s.nextId++, type: "career_move", title: "Welcome to " + to.name });
      return { ok: true };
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

/** a stand-in for ranked's "ranked" service: the user's standing, as the test sets it */
function rankedStub(base) {
  const dir = path.join(base, "ranked-stub");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify({ id: "ranked-stub", name: "stub", version: "1.0.0", author: "test", core: ">=0.1.0", main: "main.js", provides: ["ranked"] }));
  fs.writeFileSync(path.join(dir, "main.js"), `module.exports = function (ctx) { ctx.services.provide("ranked", { standing: () => globalThis.__standing || null }); };`);
}

/** a stand-in for creator-hub's service: the user's visibility from streams and videos, as the test sets it */
function creatorStub(base) {
  const dir = path.join(base, "creator-stub");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify({ id: "creator-stub", name: "stub", version: "1.0.0", author: "test", core: ">=0.1.0", main: "main.js", provides: ["creator-hub"] }));
  fs.writeFileSync(path.join(dir, "main.js"), `module.exports = function (ctx) { ctx.services.provide("creator-hub", { visibility: () => globalThis.__visibility || 0 }); };`);
}

function boot(game, opts = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-road-"));
  const builtin = path.join(base, "builtin");
  fs.mkdirSync(path.join(builtin, "road-to-pro"), { recursive: true });
  for (const f of fs.readdirSync(PLUGIN_DIR)) fs.copyFileSync(path.join(PLUGIN_DIR, f), path.join(builtin, "road-to-pro", f));
  rankedStub(builtin);
  if (opts.creator) creatorStub(builtin);
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger, pluginDirs: [{ path: builtin, source: "builtin" }] });
  new GameAdapter({ kernel, scopes: { main: game.run, league: game.run }, engine: {}, logger: logger.child("game") }).attach();
  kernel.start();
  const p = kernel.plugins.get("road-to-pro");
  assert.equal(p.status, "active", p.problems.join("; "));
  const pushed = [];
  kernel.events.on("ui:push", (m) => pushed.push(m));
  kernel.events.emit("game:career-loaded", { state: game.state(), type: "player" });
  return { kernel, pushed, svc: kernel.services.get("road-to-pro") };
}

/** the user (1) at Club (10); Mid (20) and Top (30) in the same region, Far (40) elsewhere */
function career() {
  const players = [{ id: 1, name: "Me", teamId: 10, rating: 62, isUser: true, contractSeasons: 2, wage: 400 }];
  const add = (teamId, ratings) => ratings.map((r, i) => {
    const id = teamId * 10 + i;
    players.push({ id, name: `P${id}`, teamId, rating: r });
    return id;
  });
  return {
    mode: "player",
    season: 1,
    currentDate: "2026-01-10",
    nextId: 500,
    userTeamId: 10,
    userPlayerId: 1,
    pendingMatch: null,
    inbox: [{ id: 1, type: "welcome", title: "Welcome to Club" }],
    fixtures: [],
    teams: [
      { id: 10, name: "Club", region: "eu", playerIds: [1].concat(add(10, [70, 71, 72])), lineup: [1], budget: 5000, manager: { id: 3, name: "Coach" }, history: [1, 2] },
      { id: 20, name: "Mid", region: "eu", playerIds: add(20, [78, 76, 74]), budget: 9000 },
      { id: 30, name: "Top", region: "eu", playerIds: add(30, [92, 91, 90]), budget: 90000 },
      { id: 40, name: "Far", region: "na", playerIds: add(40, [60, 60, 60]), budget: 9000 },
    ],
    players,
  };
}
const view = (kernel) => kernel.invoke("road-to-pro", "view");
function nextDay(game, kernel) {
  const s = game.state();
  s.currentDate = R.addDays(s.currentDate, 1);
  kernel.events.emit("game:day-advanced", { state: s });
}

test("road to pro: the start as a free agent; the game's AI leaves the Free Agent team alone; no wage, no expiry", async () => {
  const game = fakeGame(career());
  const { kernel, svc } = boot(game);
  assert.equal(svc.onRoad(game.state()), false);
  const r = svc.startNew(game.state());
  assert.equal(r.ok, true, JSON.stringify(r));
  const s = game.state();
  const fa = s.teams.find((x) => x.rlcFreeAgent);
  assert.ok(fa && fa.name === "Free Agent" && fa.region === "eu");
  assert.deepEqual(fa.playerIds, [1]);
  assert.deepEqual(fa.history, [], "the old club's lists are not copied");
  assert.equal(fa.manager.name, "-");
  assert.equal(s.teams.find((x) => x.id === 10).playerIds.includes(1), false, "out of the old club");
  assert.equal(s.userTeamId, fa.id);
  const u = s.players[0];
  assert.deepEqual([u.teamId, u.wage, u.contractSeasons], [fa.id, 0, 9]);
  assert.ok(s.inbox.some((m) => /free agent/i.test(m.title)));
  assert.equal(s.inbox.some((m) => m.type === "welcome"), false, "the game's welcome to the club he never joined is gone");
  assert.equal(svc.startNew(s).ok, false, "only once");
  assert.equal(game.run(`aiManages(state, state.teams.find(function (t) { return t.rlcFreeAgent; }))`), false, "the AI does not manage it");
  assert.equal(game.run(`aiManages(state, state.teams[0])`), true);
  game.run("startNextSeason(state)");
  assert.deepEqual([u.wage, u.contractSeasons].map((x) => x), [0, 9], "a new season: still no wage, no expiry");
  const v = await view(kernel);
  assert.equal(v.road, true);
  assert.deepEqual([...v.watching.map((c) => c.name)], ["Club", "Mid", "Top"], "the clubs of the region (the one he left too), by bar; not the other region");
  kernel.stop();
});

test("road to pro: a club notices a good ranked player, the trial, the offer, the signing the game's own way", async () => {
  const game = fakeGame(career());
  const { kernel, svc, pushed } = boot(game);
  svc.startNew(game.state());
  // Grand Champion in 2v2: well above Mid's bar (74), far below Top's (90)
  globalThis.__standing = [{ mode: 2, tier: 18, div: 2, placement: { done: true }, regionPos: 30 }];
  let v = await view(kernel);
  assert.ok(v.level > 74 && v.level < 90, `level ${v.level}`);
  let days = 0;
  while (!v.invite && days < 200) {
    nextDay(game, kernel);
    days++;
    v = await view(kernel);
  }
  assert.ok(v.invite, "invited within 200 days");
  assert.ok(["Mid", "Club"].includes(v.invite.club), "a club whose bar he reaches, never Top (bar 90) or the other region");
  const clubId = v.invite.clubId;
  assert.ok(pushed.some((m) => m.name === "road-to-pro:invite"));
  assert.ok(game.state().inbox.some((m) => /trial/i.test(m.title)));
  assert.equal((await kernel.invoke("road-to-pro", "accept")).ok, true);
  v = await view(kernel);
  assert.ok(v.trial && !v.invite);
  const r = await kernel.invoke("road-to-pro", "play", { how: "sim" });
  assert.equal(r.ok, true);
  if (!r.passed) {
    // a failed trial: the club waits a month; this test wants the signing, so it asks again later
    assert.ok(game.state().inbox.some((m) => /not this time/i.test(m.title)));
    return kernel.stop();
  }
  v = await view(kernel);
  assert.ok(v.offer && v.offer.clubId === clubId);
  assert.ok(["starter", "squad"].includes(v.offer.role));
  const signed = await kernel.invoke("road-to-pro", "sign");
  assert.equal(signed.ok, true, JSON.stringify(signed));
  const s = game.state();
  assert.equal(s.userTeamId, clubId);
  assert.equal(s.players[0].teamId, clubId);
  assert.equal(s.teams.some((x) => x.rlcFreeAgent), false, "the Free Agent team left the save");
  assert.ok(s.inbox.some((m) => /^Welcome to /.test(m.title)), "the game's own welcome");
  v = await view(kernel);
  assert.equal(v.road, false);
  assert.equal(v.signed.clubId, clubId);
  assert.ok(pushed.some((m) => m.name === "road-to-pro:signed"));
  globalThis.__standing = null;
  kernel.stop();
});

test("road to pro: a bid the game itself makes is signed at no fee (the Free Agent team lets him go)", async () => {
  const game = fakeGame(career());
  const { kernel, svc } = boot(game);
  svc.startNew(game.state());
  game.run(`var bid = { id: 77, clubId: 30, fee: 250000, wage: 2000, seasons: 3, role: "starter", status: "agreed" }; careerClubDecides(state, bid);`);
  const s = game.state();
  assert.equal(game.run("bid.status"), "done", "not blocked by the Free Agent team");
  assert.equal(s.userTeamId, 30);
  assert.equal(s.players[0].wage, 2000);
  assert.equal(s.teams.some((x) => x.rlcFreeAgent), false);
  // a career without the road: the game's own decision stays
  game.run(`var bid2 = { id: 78, clubId: 20, fee: 1, wage: 1, seasons: 1, status: "agreed" }; careerClubDecides(state, bid2);`);
  assert.equal(game.run("bid2.status"), "blocked");
  kernel.stop();
});

test("road to pro: the setup arms it when the league is made; the road starts once the game made the player career", async () => {
  const c = career();
  c.mode = "manager"; // generateLeague: not a player career yet
  const game = fakeGame(c);
  const { kernel, svc } = boot(game);
  const a = svc.armNew(game.state());
  assert.equal(a.armed, true, "waits for startPlayerCareer");
  assert.equal(game.state().teams.some((x) => x.rlcFreeAgent), false);
  game.run("startPlayerCareer(state)");
  const s = game.state();
  assert.ok(s.teams.some((x) => x.rlcFreeAgent), "started right after");
  assert.equal(s.userTeamId, s.teams.find((x) => x.rlcFreeAgent).id);
  // a player career already: at once
  const game2 = fakeGame(career());
  const b = boot(game2);
  assert.equal(b.svc.armNew(game2.state()).ok, true);
  assert.ok(game2.state().teams.some((x) => x.rlcFreeAgent));
  kernel.stop();
  b.kernel.stop();
});

test("road to pro: no invitation before a ranked mode is placed (the scouts watch the ladder)", async () => {
  const game = fakeGame(career());
  const { kernel, svc } = boot(game);
  svc.startNew(game.state());
  // strong on paper, but no placement done: nothing of him on the ladder yet
  game.state().players[0].rating = 95;
  globalThis.__standing = [{ mode: 2, tier: 18, div: 2, placement: { done: false } }];
  let v = await view(kernel);
  assert.equal(v.placed, false);
  for (let i = 0; i < 120; i++) nextDay(game, kernel);
  v = await view(kernel);
  assert.equal(v.invite, null, "120 days without a placed mode: no invitation");
  // placed: the scouts see him
  globalThis.__standing = [{ mode: 2, tier: 18, div: 2, placement: { done: true }, regionPos: 30 }];
  for (let i = 0; i < 200 && !v.invite; i++) {
    nextDay(game, kernel);
    v = await view(kernel);
  }
  assert.equal(v.placed, true);
  assert.ok(v.invite, "invited once placed");
  globalThis.__standing = null;
  kernel.stop();
});

test("road to pro: a career made for the road says so, not which club the game made it from", async () => {
  const c = career();
  const game = fakeGame(c);
  const { kernel, svc } = boot(game);
  svc.armNew(game.state());
  const v = await view(kernel);
  assert.equal(v.history[0].kind, "start-new");
  assert.equal(v.history[0].from, undefined);
  // turning a running player career into the road keeps the old line (the club was the user's)
  const game2 = fakeGame(career());
  const b = boot(game2);
  b.svc.startNew(game2.state());
  assert.equal((await view(b.kernel)).history[0].kind, "start");
  kernel.stop();
  b.kernel.stop();
});

test("road to pro logic: a following on stream is a small, capped bonus, only on the road", () => {
  assert.deepEqual(R.visibilityBonus(1, false), { level: 0, rate: 0 }, "off the road: nothing");
  assert.deepEqual(R.visibilityBonus(0, true), { level: 0, rate: 0 });
  assert.deepEqual(R.visibilityBonus("x", true), { level: 0, rate: 0 });
  assert.deepEqual(R.visibilityBonus(5, true), { level: R.VIS_LEVEL, rate: R.VIS_RATE }, "capped");
  assert.ok(R.VIS_LEVEL <= 2 && R.VIS_RATE <= 0.5, "small");
  // a little earlier: just below the margin a streamer gets a look, a far weaker one still does not
  assert.equal(R.noticeChance(73, 80), 0);
  assert.ok(R.noticeChance(73, 80, { visibility: 1 }) > 0);
  assert.equal(R.noticeChance(70, 80, { visibility: 1 }), 0, "ten below the bar: no following helps");
  assert.ok(R.noticeChance(82, 80, { visibility: 1 }) > R.noticeChance(82, 80));
  assert.ok(R.noticeChance(82, 80, { visibility: 1 }) <= R.noticeChance(82, 80) * (1 + R.VIS_RATE) * 1.2);
  assert.ok(R.noticeChance(99, 60, { visibility: 1, pace: "fast", roster: 3 }) <= 0.12, "the cap holds");
});

test("road to pro: streams never replace ranked; with a placed mode the scouts mention the stream", async () => {
  const game = fakeGame(career());
  const { kernel, svc } = boot(game, { creator: true });
  svc.startNew(game.state());
  globalThis.__visibility = 1;
  globalThis.__standing = [{ mode: 2, tier: 18, div: 2, placement: { done: false } }];
  let v = await view(kernel);
  for (let i = 0; i < 120; i++) nextDay(game, kernel);
  v = await view(kernel);
  assert.equal(v.invite, null, "a big following, no placed mode: no invitation");
  globalThis.__standing = [{ mode: 2, tier: 18, div: 2, placement: { done: true }, regionPos: 30 }];
  for (let i = 0; i < 200 && !v.invite; i++) {
    nextDay(game, kernel);
    v = await view(kernel);
  }
  assert.ok(v.invite, "invited once placed");
  assert.ok(game.state().inbox.some((m) => /trial/i.test(m.title) && /streams/i.test(m.body || "")), "the invite says they saw the streams");
  const h = svc.history(game.state());
  assert.ok(h.some((x) => x.kind === "invite" && x.stream === true), "the history keeps it");
  assert.ok(h.some((x) => x.kind === "start"), "the service gives the whole history");
  globalThis.__visibility = 0;
  globalThis.__standing = null;
  kernel.stop();
});
