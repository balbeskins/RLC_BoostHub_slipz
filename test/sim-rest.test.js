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

const PLUGIN = path.join(__dirname, "..", "core", "plugins", "sim-rest");
const logic = require(path.join(PLUGIN, "logic.js"));
const ui = require(path.join(PLUGIN, "ui.js"));

/** a reading as read_live.py prints it: you on orange, 2-1 up with 2:30 left */
function packet(over = {}) {
  return {
    ok: true,
    phase: "Active",
    secondsLeft: 150.4,
    overtime: false,
    unlimited: false,
    blue: 1,
    orange: 2,
    players: [
      { name: "You", team: 1, bot: false, goals: 1, assists: 0, saves: 2, shots: 3, score: 250, demos: 0 },
      { name: "Mate A", team: 1, bot: true, goals: 1, assists: 1, saves: 0, shots: 2, score: 180, demos: 1 },
      { name: "Mate B", team: 1, bot: true, goals: 0, assists: 0, saves: 1, shots: 0, score: 60, demos: 0 },
      { name: "Opp A", team: 0, bot: true, goals: 1, assists: 0, saves: 1, shots: 2, score: 170, demos: 0 },
      { name: "Opp B", team: 0, bot: true, goals: 0, assists: 1, saves: 0, shots: 1, score: 90, demos: 0 },
      { name: "Opp C", team: 0, bot: true, goals: 0, assists: 0, saves: 2, shots: 0, score: 80, demos: 0 },
    ],
    ...over,
  };
}

const code = (fn) => {
  try {
    fn();
  } catch (e) {
    return e.message;
  }
  return null;
};

// ---------------------------------------------------------------- the pure part

test("sim-rest logic: a reading becomes your score, their score and the time left", () => {
  const live = logic.readingFrom(packet());
  assert.equal(live.myTeam, 1);
  assert.equal(live.us, 2);
  assert.equal(live.them, 1);
  assert.equal(live.secondsLeft, 151);
  assert.equal(live.overtime, false);
  assert.equal(live.players.filter((p) => p.me).length, 1);
  assert.equal(live.players.find((p) => p.me).name, "You");
});

test("sim-rest logic: readings that can't be simulated", () => {
  assert.equal(code(() => logic.readingFrom(null)), "simrest:read-failed");
  assert.equal(code(() => logic.readingFrom({ ok: false, why: "connect" })), "simrest:read-failed");
  assert.equal(code(() => logic.readingFrom({ ok: false, why: "python" })), "simrest:no-python");
  assert.equal(code(() => logic.readingFrom(packet({ phase: "Inactive" }))), "simrest:inactive");
  assert.equal(code(() => logic.readingFrom(packet({ phase: "Ended" }))), "simrest:ended");
  assert.equal(code(() => logic.readingFrom(packet({ unlimited: true }))), "simrest:unlimited");
  assert.equal(code(() => logic.readingFrom(packet({ players: packet().players.map((p) => ({ ...p, bot: true })) }))), "simrest:no-human");
  assert.equal(code(() => logic.readingFrom(packet({ players: packet().players.map((p) => ({ ...p, bot: false })) }))), "simrest:no-human");
  assert.equal(code(() => logic.readingFrom(packet({ overtime: true }))), "simrest:ot-decided");
  assert.equal(code(() => logic.readingFrom(packet({ secondsLeft: 0 }))), "simrest:ended");
  // level at 0:00 or in overtime: there is something left to play
  assert.equal(logic.readingFrom(packet({ secondsLeft: 0, blue: 2 })).secondsLeft, 0);
  assert.equal(logic.readingFrom(packet({ overtime: true, blue: 2 })).overtime, true);
});

test("sim-rest logic: the rest is the game's rate scaled to the time left; a draw goes to overtime", () => {
  const poisson = (lambda) => Math.round(lambda); // stands in for the game's draw
  const live = { us: 1, them: 0, secondsLeft: 150, overtime: false };
  const r = logic.playRest(live, { ours: 4, theirs: 2, otShare: 0.5 }, poisson, () => 0.9);
  assert.equal(r.teamGoals, 3);
  assert.equal(r.oppGoals, 1);
  assert.equal(r.overtime, false);
  assert.deepEqual(r.from, { us: 1, them: 0, secondsLeft: 150, overtime: false });

  const draw = logic.playRest({ us: 2, them: 2, secondsLeft: 60, overtime: false }, { ours: 0, theirs: 0, otShare: 0.7 }, poisson, () => 0.5);
  assert.deepEqual([draw.teamGoals, draw.oppGoals, draw.overtime], [3, 2, true]);
  const lost = logic.playRest({ us: 2, them: 2, secondsLeft: 60, overtime: false }, { ours: 0, theirs: 0, otShare: 0.3 }, poisson, () => 0.5);
  assert.deepEqual([lost.teamGoals, lost.oppGoals, lost.overtime], [2, 3, true]);

  // in overtime only the next goal is played
  let drawn = 0;
  const ot = logic.playRest({ us: 1, them: 1, secondsLeft: 0, overtime: true }, { ours: 9, theirs: 9, otShare: 0.6 }, () => {
    drawn++;
    return 5;
  }, () => 0.1);
  assert.equal(drawn, 0);
  assert.deepEqual([ot.teamGoals, ot.oppGoals, ot.overtime], [2, 1, true]);
});

test("sim-rest logic: the scoreboard keeps what was played and adds the simulated goals", () => {
  const live = logic.readingFrom(packet());
  let i = 0;
  const seq = [0.1, 0.2, 0.9, 0.5, 0.3, 0.7, 0.05];
  const rand = () => seq[i++ % seq.length];
  const rows = logic.scoreboardAfter(live.players, live.myTeam, { ours: 2, theirs: 1 }, rand, 0.6);
  const goals = (team) => rows.filter((p) => p.team === team).reduce((n, p) => n + p.goals, 0);
  assert.equal(goals(1), 2 + 2);
  assert.equal(goals(0), 1 + 1);
  for (const p of rows) {
    const was = live.players.find((x) => x.name === p.name);
    assert.ok(p.goals >= was.goals && p.assists >= was.assists && p.shots >= was.shots, "nothing played is lost");
    assert.equal(p.saves, was.saves);
  }
  assert.equal(live.players.find((p) => p.me).goals, 1, "the reading itself is not changed");
});

test("sim-rest logic: the result file has a fresh seq, the match id and your own line", () => {
  const live = logic.readingFrom(packet());
  const result = { teamGoals: 3, oppGoals: 1, overtime: false, from: {} };
  const f = logic.resultFile({ matchId: 42, seqFloor: 5_000_000_000, now: 1_000_000, result, players: live.players });
  assert.equal(f.seq, 5_000_000_001);
  assert.equal(f.matchId, "42");
  assert.equal(f.simulated, true);
  assert.equal(f.userGoals, 1);
  assert.equal(f.userSaves, 2);
  assert.equal(f.players.length, 6);
  assert.equal(logic.resultFile({ matchId: 1, seqFloor: 0, now: 9_000_000, result, players: null }).seq, 9000);
});

// ---------------------------------------------------------------- the plugin in a fake game

function fakeGame() {
  const make = (src, extra = {}) => {
    const sandbox = vm.createContext(extra);
    vm.runInContext(src, sandbox);
    const run = (c, value) => {
      sandbox.__v = value;
      return vm.runInContext(c, sandbox);
    };
    return { sandbox, run };
  };
  const league = make(`
    var fixtures = [{ id: 7, homeId: 10, awayId: 20, games: [{}], played: false, spectating: false }];
    var simModel = { rates: function () { return { home: 4, away: 2, share: 0.7 }; }, model: { stats: { assisted: 0.5 } } };
    function simCars(state, lineup) { return lineup.map(function (id) { return { id: id }; }); }
    function poisson(lambda) { return Math.round(lambda); }
    function userSideId() { return 10; }
    function sideLineup() { return [1, 2, 3]; }
    function lineupFor() { return [4, 5, 6]; }
    function teamById(s, id) { return { id: id }; }
    function fixtureById(s, id) { return fixtures.find(function (f) { return f.id === id; }) || null; }
  `);
  const main = make(`
    var state = { mode: "player", pendingMatch: 7, liveGame: true, lastResultSeq: 100, matchResultAfter: 0, userPlayerId: 1 };
    var matchStatus = { phase: "inmatch" };
    var MATCH_SAFE = new Set(["get-state"]);
    var sent = [];
    var applied = [];
    var acceptResults = true;
    var rconFails = false;
    function readMatchResult() { return null; }
    function tryApplyResultFile() {
      var r = readMatchResult();
      if (!r || !(r.seq > state.lastResultSeq) || String(r.matchId) !== String(state.pendingMatch) || r.teamGoals === r.oppGoals) return false;
      if (!acceptResults) return false;
      applied.push(r);
      state.lastResultSeq = r.seq;
      return true;
    }
    async function rconSend(lines) { if (rconFails) throw new Error("timeout"); sent.push(lines.join(" | ")); }
    function rand() { return 0.25; }
    function snapshot() { return { career: { pendingMatch: state.pendingMatch } }; }
  `);
  return { league, main };
}

function start(game, reading) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-sim-"));
  const builtin = path.join(base, "builtin");
  fs.cpSync(PLUGIN, path.join(builtin, "sim-rest"), { recursive: true });
  // the Rocket League reading: a fake in place of read_live.py
  const reader = require(path.join(builtin, "sim-rest", "reader.js"));
  const reads = [];
  reader.readLive = async (o) => {
    reads.push(o);
    return typeof reading === "function" ? reading() : reading;
  };
  const logger = new Logger({ console: false });
  const kernel = new Kernel({
    coreVersion: "0.1.0",
    gameVersion: "0.2.0-beta.38",
    dataDir: path.join(base, "data"),
    logger,
    pluginDirs: [{ path: builtin, source: "builtin" }],
  });
  new GameAdapter({ kernel, scopes: { main: game.main.run, league: game.league.run }, engine: {}, logger: logger.child("game") }).attach();
  kernel.start();
  return { kernel, reads };
}

test("sim-rest: peek shows the game as it stands", async () => {
  const game = fakeGame();
  const { kernel, reads } = start(game, packet());
  assert.equal(kernel.plugins.get("sim-rest").status, "active");
  const live = await kernel.invoke("sim-rest", "peek");
  assert.deepEqual(live, { us: 2, them: 1, secondsLeft: 151, overtime: false });
  assert.equal(reads.length, 1);
  assert.match(reads[0].script, /read_live\.py$/);
  kernel.stop();
});

test("sim-rest: finish leaves the match and hands the result to the game's own result path", async () => {
  const game = fakeGame();
  const { kernel } = start(game, packet());
  const r = await kernel.invoke("sim-rest", "finish");

  // 2-1 with 151 s left, rates 4 / 2 for us (home): +2 / +1 -> 4-2
  assert.deepEqual(r.final, [4, 2]);
  assert.equal(r.overtime, false);
  assert.equal(r.gameNo, 2);
  assert.deepEqual(r.from, { us: 2, them: 1, secondsLeft: 151, overtime: false });
  assert.equal(r.snapshot.career.pendingMatch, 7, "the window gets the game's fresh snapshot");

  const sent = [...game.main.sandbox.sent];
  assert.deepEqual(sent, ["rcon_refresh_allowed | rlcareer_disarm", 'rcon_refresh_allowed | unreal_command "disconnect"']);

  const applied = game.main.sandbox.applied;
  assert.equal(applied.length, 1);
  const file = applied[0];
  assert.equal(file.matchId, "7");
  assert.equal(file.teamGoals, 4);
  assert.equal(file.oppGoals, 2);
  assert.equal(file.simulated, true);
  assert.ok(file.seq > 100);
  assert.equal(file.players.filter((p) => p.team === 1).reduce((n, p) => n + p.goals, 0), 4);
  assert.equal(file.players.filter((p) => p.team === 0).reduce((n, p) => n + p.goals, 0), 2);
  assert.ok(file.userSaves >= 2, "realistic sim-rest keeps existing saves and may add saves for the remaining clock");

  // the game's reader answers normally again
  assert.equal(game.main.run("readMatchResult()"), null);

  // kept in the career, small
  const box = game.main.sandbox.state.rlcCore.plugins["sim-rest"];
  assert.equal(box.v, 1);
  assert.equal(box.data.count, 1);
  assert.deepEqual(box.data.last.final, [4, 2]);
  assert.deepEqual(await kernel.invoke("sim-rest", "last"), box.data.last);
  kernel.stop();
});

test("sim-rest: nothing is touched when the career plugin does not answer or the game says no", async () => {
  const game = fakeGame();
  const { kernel } = start(game, packet());
  game.main.run("rconFails = true");
  await assert.rejects(kernel.invoke("sim-rest", "finish"), /simrest:plugin-silent/);
  assert.equal(game.main.sandbox.applied.length, 0);

  game.main.run("rconFails = false; acceptResults = false");
  await assert.rejects(kernel.invoke("sim-rest", "finish"), /simrest:rejected/);
  assert.equal(game.main.run("readMatchResult()"), null, "our result is not left in the reader");
  kernel.stop();
});

test("sim-rest: only a live, played career game can be simulated", async () => {
  const game = fakeGame();
  const { kernel } = start(game, packet());
  game.main.run(`matchStatus = { phase: "starting" }`);
  await assert.rejects(kernel.invoke("sim-rest", "peek"), /simrest:not-started/);
  game.main.run(`matchStatus = { phase: "inmatch" }`);
  game.league.run("fixtures[0].spectating = true");
  await assert.rejects(kernel.invoke("sim-rest", "finish"), /simrest:spectating/);
  game.main.run("state.pendingMatch = null");
  await assert.rejects(kernel.invoke("sim-rest", "peek"), /simrest:not-live/);
  assert.equal(game.main.sandbox.sent.length, 0);
  kernel.stop();
});

test("sim-rest: a reading that fails is reported, nothing is sent", async () => {
  const game = fakeGame();
  const { kernel } = start(game, { ok: false, why: "connect" });
  await assert.rejects(kernel.invoke("sim-rest", "finish"), /simrest:read-failed/);
  assert.equal(game.main.sandbox.sent.length, 0);
  kernel.stop();
});

test("sim-rest: its actions are made for a running match, the core blocks other plugin actions meanwhile", async () => {
  const game = fakeGame();
  const { kernel } = start(game, packet());
  // the game's state has pendingMatch = 7: a match is running
  assert.equal(kernel.matchRunning(), true);
  kernel.registerAction("other", "change", () => "changed");
  await assert.rejects(kernel.invoke("other", "change"), /locked/);
  assert.deepEqual(await kernel.invoke("sim-rest", "peek"), { us: 2, them: 1, secondsLeft: 151, overtime: false });
  // the core's own actions stay reachable
  assert.ok(await kernel.invoke("core", "overview"));
  kernel.settings.set("sim-rest", "enabled", false);
  await assert.rejects(kernel.invoke("sim-rest", "peek"), /simrest:off/);
  game.main.run("state.pendingMatch = null");
  assert.equal(await kernel.invoke("other", "change"), "changed");
  kernel.stop();
});

// ---------------------------------------------------------------- the window part

test("sim-rest ui: the button goes into the match screen's buttons; the panel is controller-ready", () => {
  const t = (x, v) => {
    let s = typeof x === "object" ? x.de : String(x);
    if (v) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
    return s;
  };
  const game = '<div class="ml-actions"><button class="btn danger" data-action="cancel-play">Cancel match</button></div>';
  const withBtn = ui.withButton(t, game);
  assert.match(withBtn, /<div class="ml-actions"><button class="btn simrest-btn" data-action="simrest-open" data-focus-key="simrest.open">Rest simulieren<\/button><button class="btn danger"/);
  assert.equal(ui.withButton(t, "<div>no buttons</div>"), "<div>no buttons</div>");

  const panel = ui.panelHtml(t, { reading: false, error: null, busy: false, live: { us: 2, them: 1, secondsLeft: 151, overtime: false }, names: { mine: "<Vitality>", opp: "Karmine" } });
  assert.match(panel, /&lt;Vitality&gt;/);
  assert.match(panel, /noch 2:31/);
  assert.match(panel, /data-action="simrest-go" data-focus-key="simrest.go"/);
  assert.match(panel, /data-action="simrest-close" data-focus-key="simrest.close"/);
  assert.match(panel, /nicht rückgängig/);
  assert.doesNotMatch(panel, /ß/);
  assert.match(ui.panelHtml(t, { reading: true, error: null, live: null, busy: false, names: { mine: "", opp: "" } }), /simrest-close/);
  assert.match(ui.panelHtml(t, { reading: false, error: "x", live: null, busy: false, names: { mine: "", opp: "" } }), /simrest\.retry/);

  assert.match(ui.errorText(t, new Error("simrest:plugin-silent")), /Karriere-Plugin/);
  assert.match(ui.errorText(t, new Error("A match is in progress.")), /A match is in progress\./);
  assert.equal(ui.clock(65), "1:05");
  assert.match(ui.lastLineHtml(t, { gameNo: 1, from: { us: 1, them: 0, secondsLeft: 240, overtime: false }, final: [3, 1], ot: false }), /Spiel 1 simuliert: von 1–0 \(noch 4:00\) auf 3–1/);

  const S = { career: { pendingMatch: 7, fixtures: [{ id: 7, games: [] }] }, matchStatus: { phase: "inmatch" } };
  assert.equal(ui.liveFixture(S).id, 7);
  assert.equal(ui.liveFixture({ ...S, matchStatus: { phase: "starting" } }), null);
  assert.equal(ui.liveFixture({ ...S, career: { pendingMatch: 7, fixtures: [{ id: 7, spectating: true }] } }), null);
});

test("sim-rest ui: open, read, confirm and back on the match screen (fake window)", async () => {
  const listeners = [];
  const prev = { document: global.document, raf: global.requestAnimationFrame };
  global.document = { addEventListener: (type, fn) => listeners.push({ type, fn }), querySelector: () => null };
  global.requestAnimationFrame = (fn) => fn();
  try {
    let hook = null;
    let back = null;
    let renders = 0;
    const invoked = [];
    let S = { career: { pendingMatch: 7, fixtures: [{ id: 7, homeId: 10, awayId: 20, games: [] }] }, matchStatus: { phase: "inmatch" } };
    const globals = { matchCancelling: false, matchExitIntent: null, sideOf: () => 10, mySideTeam: () => ({ name: "Vitality" }), teamById: () => ({ name: "Karmine" }), showToast: () => {} };
    const ctx = {
      t: (x, v) => {
        let s = typeof x === "object" ? x.de : String(x);
        if (v) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m));
        return s;
      },
      settings: { get: () => true },
      game: { snapshot: () => S, render: () => renders++, get: (n) => globals[n], set: (n, v) => { if (n === "S") S = v; } },
      hooks: { after: (id, fn) => { assert.equal(id, "hub:matchExitHtml"); hook = fn; } },
      ui: { onBack: (fn) => { back = fn; }, toast: () => {} },
      focus: { pointer: true },
      log: { error: () => {} },
      invoke: async (name) => {
        invoked.push(name);
        if (name === "peek") return { us: 2, them: 1, secondsLeft: 151, overtime: false };
        if (name === "finish") return { gameNo: 1, final: [4, 2], overtime: false, from: { us: 2, them: 1, secondsLeft: 151, overtime: false }, fixtureId: 7 };
        return null;
      },
    };
    ui(ctx);
    const game = '<div class="ml-actions"><button class="btn danger" data-action="cancel-play">Cancel match</button></div>';
    assert.match(hook(game), /simrest-open/);
    const click = async (action) => {
      const el = { dataset: { action }, disabled: false };
      const ev = { target: { closest: () => el }, preventDefault() {}, stopPropagation() {} };
      for (const l of listeners) if (l.type === "click") l.fn(ev);
      await new Promise((r) => setTimeout(r, 0));
    };
    await click("simrest-open");
    assert.match(hook(game), /simrest-go/);
    assert.match(hook(game), /2<span class="simrest-dash">–<\/span>1/);
    assert.equal(back("pad"), true, "○ closes the panel");
    assert.match(hook(game), /simrest-open/);
    assert.equal(back("pad"), false, "with the panel closed ○ is the game's own back");

    await click("simrest-open");
    await click("simrest-go");
    assert.deepEqual(invoked.filter((n) => n !== "last"), ["peek", "peek", "finish"]);
    const after = hook(game);
    assert.match(after, /Spiel 1 simuliert: von 2–1 \(noch 2:31\) auf 4–2/);
    assert.match(after, /simrest-open/);

    // not live any more: the game's buttons only
    S = { ...S, matchStatus: { phase: "starting" } };
    assert.doesNotMatch(hook(game), /simrest-open/);
    assert.ok(renders > 0);
  } finally {
    global.document = prev.document;
    global.requestAnimationFrame = prev.raf;
  }
});
