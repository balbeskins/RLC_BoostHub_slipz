"use strict";

const nodeTest = require("node:test");
// test/youth-academy.test.js borrows the fake game below; only run these tests when this file is run itself
const test = require.main === module ? nodeTest : () => {};
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { objectTarget } = require("../core/kernel/hooks");
const R = require("../core/plugins/staff/roles");

const PLUGINS = path.join(__dirname, "..", "core", "plugins");

// ---------------------------------------------------------------- a small manager career and game

function day(date, n) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const between = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

function makeState() {
  const players = [];
  const add = (id, teamId, rating, age, extra) => players.push({ id, name: "P" + id, teamId, rating, ratingExact: rating, potential: rating + 10, age, morale: 70, followers: 1000, wage: 1000, contractSeasons: 2, ...extra });
  [1, 2, 3, 4].forEach((id, i) => add(id, 0, 70 + i, 19 + i));
  for (let t = 1; t <= 4; t++) [1, 2, 3].forEach((n) => add(t * 10 + n, t, 65 + n + t, 22));
  return {
    mode: "manager",
    economy: "real",
    currentDate: "2026-01-05",
    lastProcessedDate: null,
    startDate: "2025-10-01",
    userTeamId: 0,
    nextId: 1000,
    teams: [
      { id: 0, name: "Home", region: "eu", playerIds: [1, 2, 3, 4], lineup: [1, 2, 3], budget: 1000000, wageBudget: 20000 },
      { id: 1, name: "Alpha", region: "eu", playerIds: [11, 12, 13] },
      { id: 2, name: "Bravo", region: "eu", playerIds: [21, 22, 23] },
      { id: 3, name: "Charlie", region: "eu", playerIds: [31, 32, 33] },
      { id: 4, name: "Delta", region: "na", playerIds: [41, 42, 43] },
    ],
    players,
    staff: [{ id: 1, role: "scout", name: "Game Scout", wage: 300 }],
    scouts: { jobs: [], reports: {}, partial: {} },
    training: { lastDate: null, slots: [] },
    facility: null,
    fixtures: [],
    inbox: [],
    ledger: [],
  };
}

/** the game functions the plugins use, written like the game: inner calls go through `L` */
function makeLeague(get) {
  const L = {
    TRAIN_COOLDOWN_DAYS: 7,
    ROSTER_MAX: 7,
    FACILITY_LEGACY_SCALE: 35,
    FACILITIES: [1, 2, 3, 4, 5, 6].map((tier) => ({ tier, price: tier * 10000 })),
    facilityName: (f) => "HQ-" + f.tier,
    addDays: day,
    daysBetween: between,
    realMoney: (s) => s.economy === "real",
    teamById: (s, id) => s.teams.find((t) => t.id === id) || null,
    playerById: (s, id) => s.players.find((p) => p.id === id) || null,
    wageBill: (s) => {
      const team = L.teamById(s, s.userTeamId);
      const players = team.playerIds.reduce((sum, id) => sum + (L.playerById(s, id).wage || 0), 0);
      const staff = (s.staff || []).reduce((sum, m) => sum + (m.wage || 0), 0);
      return { players, staff, total: players + staff };
    },
    wageRoom: (s) => L.teamById(s, s.userTeamId).wageBudget - L.wageBill(s).total,
    pushLedger: (s, kind, amount, note) => s.ledger.push({ date: s.currentDate, kind, amount, note }),
    pushInbox: (s, m) => s.inbox.push({ id: s.nextId++, date: s.currentDate, ...m }),
    facilityTier: (s) => (s.facility && s.facility.tier) || 0,
    facilityUpgradeCost: (s, tier) => tier * 10000,
    scoutWage: () => 300,
    trainingReady: (s) => !s.training.lastDate || L.daysBetween(s.training.lastDate, s.currentDate) >= L.TRAIN_COOLDOWN_DAYS,
    trainingDaysLeft: (s) => (L.trainingReady(s) ? 0 : L.TRAIN_COOLDOWN_DAYS - L.daysBetween(s.training.lastDate, s.currentDate)),
    trainableIds: (s) => L.teamById(s, s.userTeamId).playerIds.slice(),
    trainingPlan: (s) => [0, 1, 2].map((i) => ({ pid: (s.training.slots[i] && s.training.slots[i].pid) ?? null })),
    setTrainingSlot: (s, i, pid) => {
      const plan = L.trainingPlan(s);
      plan[i].pid = pid;
      s.training.slots = plan;
      return { ok: true };
    },
    trainingHeld: () => ({}),
    trainingGain: (s) => Object.fromEntries(L.trainingPlan(s).filter((x) => x.pid != null).map((x) => [x.pid, 0.1])),
    runTraining: (s) => {
      if (!L.trainingReady(s)) return { ok: false, error: "not ready" };
      const plan = L.trainingPlan(s).filter((x) => x.pid != null);
      if (!plan.length) return { ok: false, error: "empty" };
      for (const x of plan) {
        const p = L.playerById(s, x.pid);
        p.ratingExact += 0.1;
        p.rating = Math.floor(p.ratingExact);
      }
      s.training.lastDate = s.currentDate;
      return { ok: true };
    },
    startScouting: (s, pid) => {
      if (s.scouts.jobs.length >= 3) return { ok: false, error: "busy" };
      const busy = new Set(s.scouts.jobs.map((j) => j.scoutId));
      const free = s.staff.filter((m) => m.role === "scout").find((m) => !busy.has(m.id));
      s.scouts.jobs.push({ id: s.nextId++, playerId: pid, scoutId: free ? free.id : null, startDate: s.currentDate, endDate: day(s.currentDate, 10) });
      return { ok: true, days: 10 };
    },
    SCOUT_SLOTS: 3,
    scoutSlotsUsed: (s) => s.scouts.jobs.length,
    scoutRoster: (s) => s.staff.filter((m) => m.role === 'scout').map((m) => ({ id: m.id, name: m.name, out: s.scouts.jobs.some((j) => j.scoutId === m.id), watching: null })),
    reachableCeiling: (p) => p.potential,
    processScouting: (s) => {
      const due = s.scouts.jobs.filter((j) => j.endDate <= s.currentDate);
      s.scouts.jobs = s.scouts.jobs.filter((j) => j.endDate > s.currentDate);
      for (const j of due) {
        const p = L.playerById(s, j.playerId);
        const c = L.reachableCeiling(p);
        s.scouts.reports[p.id] = { rating: p.rating, potLo: c - 1, potHi: c + 5, date: s.currentDate };
        L.pushInbox(s, { type: "scout_report", title: "Scout report: " + p.name, body: `${p.name}: ceiling ${c - 1}-${c + 5}.` });
      }
    },
    adjustMorale: (p, delta) => {
      p.morale = Math.max(0, Math.min(100, p.morale + delta));
    },
    startAbsence: (s, rand, p, reason, days) => {
      p.absence = { reason: reason.t, cat: reason.cat || "injury", since: s.currentDate, until: day(s.currentDate, days), days };
    },
    sponsorIncome: (s, team) => (team ? 10000 : 0),
    bumpFollowers: (s, target, amount) => {
      target.followers += amount;
      return amount;
    },
    seedStaff: (s) => {
      if (s.staff.length) return;
      for (let i = 1; i <= 3; i++) s.staff.push({ id: i, role: "scout", name: "Seed " + i, wage: 300 });
    },
    processDailyEvents: (s, rand) => {
      if (s.lastProcessedDate === s.currentDate) return;
      s.lastProcessedDate = s.currentDate;
      L.processScouting(s, rand);
    },
    fixtureHomeWon: (f) => f.homeWins > f.awayWins,
    seasonComplete: () => false,
    usedNamesSet: (s) => new Set(s.players.map((p) => p.name)),
    proHandle: (rand) => "kid" + Math.floor(rand() * 100000),
    nationPool: () => ["Switzerland", "Germany"],
    wageFor: (p) => Math.max(100, (p.rating - 40) * 20),
    makePlayer: (rand, used, o) => ({ id: o.id, name: o.name || "x", teamId: o.teamId, rating: o.rating, age: o.age, nation: o.nation || null, form: 0, morale: 72, potential: o.rating + 5, ratingExact: o.rating, contractSeasons: 1, wage: 0, season: {}, career: {} }),
    startNextSeason: (s) => {
      for (const p of s.players) p.age += 1;
      return "season";
    },
    // a series is settled: form up for the winners, applyFormLoss (an inner call) for the losers
    applySeriesResult: (s, ids, won) => {
      for (const id of ids) {
        const p = L.playerById(s, id);
        if (won) p.form = Math.min(5, (p.form || 0) + 1);
        else L.applyFormLoss(s, p);
      }
    },
    applyFormLoss: (s, p) => {
      p.form = Math.max(-5, (p.form || 0) - 1);
    },
    mediaRestDays: () => 7,
    roundWage: (s, x) => (s.economy === "real" ? Math.round(x / 50) * 50 : Math.round(x / 500) * 500),
    negotiationKey: (s, kind, id) => kind + ":" + id,
    contractInfo: (s, kind, id) => {
      s.negotiations = s.negotiations || {};
      const key = L.negotiationKey(s, kind, id);
      if (!s.negotiations[key]) s.negotiations[key] = { demand: 1000, attempts: 0 };
      const neg = s.negotiations[key];
      return { player: L.playerById(s, id), neg, key, demand: neg.demand };
    },
    creatorDemand: () => 2000,
  };
  // the engine exports the same functions (the core keeps the exported copy in step with "league:" hooks)
  const engine = {};
  for (const k of Object.keys(L)) if (typeof L[k] === "function") engine[k] = L[k];
  engine.advanceDay = (s, rand) => {
    s.currentDate = day(s.currentDate, 1);
    L.processDailyEvents(s, rand);
  };
  return { L, engine };
}

function boot(ids = ["staff"]) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-staff-"));
  const builtin = path.join(base, "builtin");
  for (const id of ids) fs.cpSync(path.join(PLUGINS, id), path.join(builtin, id), { recursive: true });
  const kernel = new Kernel({
    coreVersion: "0.1.0",
    gameVersion: "0.2.0-beta.38",
    dataDir: path.join(base, "data"),
    logger: new Logger({ console: false }),
    pluginDirs: [{ path: builtin, source: "builtin" }],
  });
  let state = makeState();
  const { L, engine } = makeLeague();
  // the game's setup/player-bots.js: a player's playstyles (here from p.style / p.extra)
  const playerBots = {
    load: () => ({ playstyleNames: { bruiser: "Bruiser", technical: "Technical", trickster: "Trickster" } }),
    playstyleFor: (p) => (p && p.style ? { main: p.style, plus: false, extra: p.extra || [] } : null),
  };
  const gameRequire = (m) => {
    if (m === "./setup/player-bots") return playerBots;
    throw new Error("not in the fake game: " + m);
  };
  const scopes = { league: L, main: { engine, I18N: { getLanguage: () => "de" }, require: gameRequire } };
  kernel.game = {
    state: () => state,
    careerType: (s) => (s ? (s.mode === "player" ? "player" : "manager") : null),
    scopeGet: (scope, name) => (scopes[scope] ? scopes[scope][name] : undefined),
    scopeSet: (scope, name, v) => {
      scopes[scope][name] = v;
    },
    scopes: { main: () => {}, league: () => {} },
    save: () => true,
    status: () => ({}),
  };
  // like the core's game adapter: league's top-level function and the engine's exported copy are one hook point
  const linked = new Set(Object.keys(L).filter((n) => typeof L[n] === "function" && engine[n] === L[n]));
  kernel.addHookAlias((id) => (id.startsWith("engine:") && linked.has(id.slice(7)) ? "league:" + id.slice(7) : null));
  kernel.addHookResolver("engine", (n) => (typeof engine[n] === "function" ? objectTarget(engine, n) : null));
  kernel.addHookResolver("league", (n) =>
    typeof L[n] === "function"
      ? {
          label: "league " + n,
          get: () => L[n],
          set: (fn) => {
            L[n] = fn;
            if (linked.has(n)) engine[n] = fn;
          },
        }
      : null
  );
  kernel.start();
  const inst = (id) => kernel.plugins.records.get(id).instance;
  const call = (id, action, payload) => kernel.invoke(id, action, payload);
  /** advance n days the way the game does: date + daily events */
  const advance = (n, rand = () => 0) => {
    for (let i = 0; i < n; i++) engine.advanceDay(state, rand);
  };
  return {
    kernel,
    L,
    engine,
    get state() {
      return state;
    },
    set state(s) {
      state = s;
    },
    inst,
    call,
    advance,
  };
}

// ---------------------------------------------------------------- tests

test("staff: plugin starts, provides the service and hooks the game", () => {
  const g = boot();
  const rec = g.kernel.plugins.records.get("staff");
  assert.equal(rec.status, "active", rec.problems.join("; "));
  assert.ok(g.kernel.services.get("staff"));
  const hooked = g.kernel.hooks.list().filter((h) => h.handlers.some((x) => x.owner === "staff")).map((h) => h.id);
  for (const id of ["league:processDailyEvents", "engine:startScouting", "league:adjustMorale", "league:startAbsence", "engine:runTraining", "league:facilityUpgradeCost", "league:applyFormLoss", "league:applySeriesResult", "league:mediaRestDays", "league:contractInfo", "league:creatorDemand"]) {
    assert.ok(hooked.includes(g.kernel.canonicalHook(id)), id);
  }
});

test("roles: tiers, strength and the older mod's tier words", () => {
  assert.equal(R.ROLES.length, 12);
  assert.equal(R.effectOf("media_trainer", 3, 1.25).rest, 3, "whole days do not scale");
  assert.equal(R.effectOf("financial_director", 2, 1).report, true);
  assert.equal(R.effectOf("data_analyst", 1, 1).preview, false);
  assert.equal(R.effectOf("physio", 3, 1).shorten, 0.4);
  assert.equal(R.effectOf("physio", 3, 1.25).shorten, 0.5);
  assert.ok(Math.abs(R.effectOf("physio", 1, 0.75).shorten - 0.1125) < 0.001);
  assert.equal(R.effectOf("loan_manager", 2, 1.25).capacity, 2, "whole numbers do not scale");
  assert.equal(R.tierOf({ tier: "mid" }), 2);
  assert.equal(R.tierOf({}), 1, "the game's own scouts are tier I");
  assert.equal(R.effectOf("nope", 1), null);
  const name = R.pickName(["Lena Keller"], () => 0.01);
  assert.notEqual(name, "Lena Keller");
});

test("staff: hiring checks HQ, wage room and budget; upgrades charge the fee", async () => {
  const g = boot();
  let r = await g.call("staff", "hire", { role: "assistant_coach", tier: 2 });
  assert.equal(r.ok, false);
  assert.match(r.error, /HQ-2/);

  r = await g.call("staff", "hire", { role: "assistant_coach", tier: 1 });
  assert.equal(r.ok, true, r.error);
  const coach = g.state.staff.find((m) => m.role === "assistant_coach");
  assert.equal(coach.tier, 1);
  assert.equal(coach.wage, 350, "300 × 1.2, rounded to 50");
  assert.equal(r.fee, 0);

  g.state.facility = { tier: 4 };
  const before = g.state.teams[0].budget;
  r = await g.call("staff", "hire", { role: "assistant_coach", tier: 3 });
  assert.equal(r.ok, true, r.error);
  assert.equal(coach.tier, 3, "the same person, upgraded");
  assert.equal(g.state.staff.filter((m) => m.role === "assistant_coach").length, 1);
  assert.ok(r.fee > 0);
  assert.equal(g.state.teams[0].budget, before - r.fee);
  assert.equal(g.state.ledger.at(-1).kind, "staff");

  // the wage budget is the game's: no room, no hire
  g.state.teams[0].wageBudget = 0;
  r = await g.call("staff", "hire", { role: "physio", tier: 1 });
  assert.equal(r.ok, false);
  assert.match(r.error, /Lohnbudget/);

  // scouts: up to three, each its own person
  g.state.teams[0].wageBudget = 100000;
  assert.equal((await g.call("staff", "hire", { role: "scout", tier: 1 })).ok, true);
  assert.equal((await g.call("staff", "hire", { role: "scout", tier: 1 })).ok, true);
  r = await g.call("staff", "hire", { role: "scout", tier: 1 });
  assert.equal(r.ok, false);
  r = await g.call("staff", "hire", { role: "scout", tier: 2, memberId: 1 });
  assert.equal(r.ok, true, r.error);
  assert.equal(g.state.staff.find((m) => m.id === 1).tier, 2, "the game's scout was upgraded");
});

test("staff: hires, promotions and departures go into the career memory, like the player's own staff", async () => {
  const g = boot();
  g.state.facility = { tier: 4 };
  let r = await g.call("staff", "hire", { role: "social_media", tier: 1 });
  assert.equal(r.ok, true, r.error);
  r = await g.call("staff", "hire", { role: "social_media", tier: 2 });
  assert.equal(r.ok, true, r.error);
  const hired = g.kernel.career.memory({ type: "staff.hired" });
  assert.equal(hired.length, 2);
  assert.equal(hired[0].data.promoted, true, "the newest: moved up");
  assert.equal(hired[1].data.role, "social_media");
  assert.deepEqual(hired[1].teams, [g.state.userTeamId]);
  const m = g.state.staff.find((x) => x.role === "social_media");
  assert.equal((await g.call("staff", "fire", { id: m.id })).ok, true);
  const gone = g.kernel.career.memory({ type: "staff.fired" });
  assert.equal(gone.length, 1);
  assert.equal(gone[0].data.role, "social_media");
  assert.match(gone[0].text, new RegExp(m.name));
});

test("staff: firing, busy scouts and the game's scout seeding", async () => {
  const g = boot();
  g.engine.startScouting(g.state, 11);
  let r = await g.call("staff", "fire", { id: 1 });
  assert.equal(r.ok, false, "a scout on a job cannot be fired");
  g.state.scouts.jobs = [];
  r = await g.call("staff", "fire", { id: 1 });
  assert.equal(r.ok, true);
  assert.equal(g.state.staff.length, 0);
  // loading the save again: the game would hire three scouts; not after the player fired them
  g.engine.seedStaff(g.state);
  assert.equal(g.state.staff.length, 0);
  // an unknown role from an older mod can be fired too
  g.state.staff.push({ id: 9, role: "kit_manager", name: "Old", wage: 500 });
  const view = await g.call("staff", "view");
  assert.equal(view.others.length, 1);
  assert.equal((await g.call("staff", "fire", { id: 9 })).ok, true);
});

test("scout: better scouts are quicker, only free scouts start, reports get closer", async () => {
  const g = boot();
  g.state.facility = { tier: 6 };
  await g.call("staff", "hire", { role: "scout", tier: 3, memberId: 1 });
  const r = g.engine.startScouting(g.state, 11);
  assert.equal(r.ok, true);
  const job = g.state.scouts.jobs[0];
  assert.equal(between(job.startDate, job.endDate), 7, "10 days, 35 % shorter");
  const busy = g.engine.startScouting(g.state, 12);
  assert.equal(busy.ok, false, "the only scout is busy");
  g.advance(7);
  const rep = g.state.scouts.reports[11];
  assert.ok(rep, "report written");
  const truth = g.state.players.find((p) => p.id === 11).potential;
  assert.ok(rep.potHi - rep.potLo <= 2, "tier III: within ±1");
  assert.ok(rep.potLo <= truth + 1 && rep.potHi >= truth - 1);
  const mail = g.state.inbox.find((m) => m.type === "scout_report");
  assert.ok(mail.body.includes(`${rep.potLo}-${rep.potHi}`), "the game's mail shows the new range");
});

test("assistant coach: shorter break, bigger gains, auto training", async () => {
  const g = boot();
  g.state.facility = { tier: 4 };
  g.state.training.lastDate = "2026-01-01";
  g.state.currentDate = "2026-01-06";
  assert.equal(g.engine.trainingReady(g.state), false);
  await g.call("staff", "hire", { role: "assistant_coach", tier: 3 });
  assert.equal(g.engine.trainingReady(g.state), true, "7 − 2 days");
  assert.equal(g.engine.trainingDaysLeft(g.state), 0);
  assert.equal(g.L.trainingReady(g.state), true, "the game's inner calls see it too");

  g.L.setTrainingSlot(g.state, 0, 1);
  const p = g.state.players.find((x) => x.id === 1);
  const was = p.ratingExact;
  assert.equal(g.engine.runTraining(g.state).ok, true);
  assert.ok(Math.abs(p.ratingExact - was - 0.115) < 1e-9, "0.1 + 15 %");
  assert.ok(Math.abs(g.engine.trainingGain(g.state)[1] - 0.115) < 1e-9);

  // auto training: tier III fills the empty slots and trains when ready
  const view = await g.call("staff", "view");
  assert.equal(view.autoTrain, true, "on when the first coach is hired");
  const others = [2, 3, 4].map((id) => g.state.players.find((x) => x.id === id).ratingExact);
  g.advance(5);
  assert.equal(g.state.training.lastDate, g.state.currentDate, "trained again after 5 days");
  const after = [2, 3, 4].map((id) => g.state.players.find((x) => x.id === id).ratingExact);
  assert.ok(after.filter((v, i) => v > others[i]).length >= 2, "empty slots were filled");
  await g.call("staff", "autoTrain", { autoTrain: false });
  const last = g.state.training.lastDate;
  g.advance(6);
  assert.equal(g.state.training.lastDate, last, "off: no training");
});

test("mental coach, physio, media trainer, engineer", async () => {
  const g = boot();
  g.state.facility = { tier: 6 };
  const p = g.state.players.find((x) => x.id === 2);
  const foe = g.state.players.find((x) => x.id === 11);
  for (const role of ["mental_coach", "physio", "media_trainer", "engineer"]) {
    const r = await g.call("staff", "hire", { role, tier: 3 });
    assert.equal(r.ok, true, role + ": " + r.error);
  }
  g.L.adjustMorale(p, -10);
  assert.equal(p.morale, 63.5, "35 % of the loss cushioned");
  g.L.adjustMorale(p, 10);
  assert.equal(p.morale, 75);
  g.L.adjustMorale(foe, -10);
  assert.equal(foe.morale, 60, "other clubs are not helped");

  g.L.startAbsence(g.state, () => 0, p, { t: "wrist", cat: "injury" }, 10);
  assert.equal(p.absence.days, 6, "40 % shorter");
  assert.equal(p.absence.until, day(g.state.currentDate, 6));
  g.L.startAbsence(g.state, () => 0, p, { t: "holiday", cat: "life" }, 10);
  assert.equal(p.absence.days, 10, "only injuries and illness");

  assert.equal(g.L.sponsorIncome(g.state, g.state.teams[0]), 12500);
  assert.equal(g.engine.sponsorIncome(g.state, g.state.teams[0]), 12500, "the finance screen shows the same");
  assert.equal(g.L.sponsorIncome(g.state, g.state.teams[1]), 10000);
  const f = p.followers;
  assert.equal(g.L.bumpFollowers(g.state, p, 100), 130);
  assert.equal(p.followers, f + 130);

  assert.equal(g.L.facilityUpgradeCost(g.state, 3), 21000);
  assert.equal(g.kernel.services.get("staff").engineerDiscount(g.state), 0.3);
});

test("youth coach: weekly development of young players, never past the potential", async () => {
  const g = boot();
  await g.call("staff", "hire", { role: "youth_coach", tier: 1 });
  const young = g.state.players.find((x) => x.id === 1); // 19
  const old = g.state.players.find((x) => x.id === 4); // 22
  young.potential = 70.3;
  const y0 = young.ratingExact, o0 = old.ratingExact;
  g.advance(1); // starts the week count
  g.advance(7);
  assert.ok(young.ratingExact > y0, "grew");
  assert.equal(old.ratingExact, o0, "22 is too old");
  g.advance(28);
  assert.ok(young.ratingExact <= 70.3 + 1e-9, "stops at the potential");
});

test("difficulty and costs settings change effects and wages", async () => {
  const g = boot();
  g.kernel.settings.set("staff", "difficulty", "easy", g.state);
  g.kernel.settings.set("staff", "costs", 200, g.state);
  const r = await g.call("staff", "hire", { role: "engineer", tier: 1 });
  assert.equal(r.wage, 550, "300 × 0.9 × 2, rounded to 50");
  assert.equal(g.L.facilityUpgradeCost(g.state, 1), 8750, "10 % × 1.25");
  g.kernel.settings.set("staff", "hqUnlocks", false, g.state);
  assert.equal((await g.call("staff", "hire", { role: "engineer", tier: 3 })).ok, true);
  assert.equal((await g.call("staff", "hire", { role: "physio", tier: 3 })).ok, true, "no HQ needed now");
});

test("staff: nothing happens in a player career", async () => {
  const g = boot();
  g.state.facility = { tier: 6 };
  await g.call("staff", "hire", { role: "mental_coach", tier: 3 });
  g.state.mode = "player";
  const p = g.state.players.find((x) => x.id === 2);
  g.L.adjustMorale(p, -10);
  assert.equal(p.morale, 60);
  assert.deepEqual(await g.call("staff", "view"), { manager: false });
  const r = await g.call("staff", "hire", { role: "physio", tier: 1 });
  assert.equal(r.ok, false);
});

test("staff view: roles, tiers and locks for the window", async () => {
  const g = boot();
  const v = await g.call("staff", "view");
  assert.equal(v.manager, true);
  assert.equal(v.roles.length, 12);
  assert.ok(v.stylesOn);
  assert.deepEqual(v.styles.map((s) => s.key), ["bruiser", "technical", "trickster"]);
  assert.equal(v.styleFocus, "bruiser");
  const scout = v.roles.find((r) => r.key === "scout");
  assert.equal(scout.hired.length, 1);
  assert.equal(scout.tiers[1].locked, true);
  assert.equal(scout.tiers[1].needName, "HQ-2");
  assert.ok(scout.tiers[2].fee > 0);
  assert.equal(typeof scout.tiers[0].effect.de, "string");
  assert.ok(!/ß/.test(JSON.stringify(v)), "Swiss German: no ß");
});

test("mental coach: a lost series costs form less often, other clubs as always", async () => {
  const g = boot();
  g.state.facility = { tier: 6 };
  assert.equal((await g.call("staff", "hire", { role: "mental_coach", tier: 3 })).ok, true);
  const p = g.state.players.find((x) => x.id === 2);
  const foe = g.state.players.find((x) => x.id === 11);
  let drops = 0;
  let foeDrops = 0;
  for (let i = 0; i < 200; i++) {
    g.state.currentDate = day("2026-01-05", i);
    p.form = 0;
    foe.form = 0;
    g.L.applySeriesResult(g.state, [2, 11], false);
    if (p.form < 0) drops++;
    if (foe.form < 0) foeDrops++;
  }
  assert.equal(foeDrops, 200);
  assert.ok(drops > 100 && drops < 175, `about 70 % of the losses still cost form (${drops})`);
});

test("playstyle coach: players of his style who played improve after series, up to the potential", async () => {
  const g = boot();
  g.state.facility = { tier: 6 };
  assert.equal((await g.call("staff", "hire", { role: "playstyle_coach", tier: 3 })).ok, true);
  const fit = g.state.players.find((x) => x.id === 2);
  const extra = g.state.players.find((x) => x.id === 3);
  const other = g.state.players.find((x) => x.id === 4);
  const foe = g.state.players.find((x) => x.id === 11);
  fit.style = "bruiser";
  extra.style = "technical";
  extra.extra = ["bruiser"];
  other.style = "trickster";
  foe.style = "bruiser";
  fit.potential = fit.ratingExact + 0.5;
  const before = { fit: fit.ratingExact, extra: extra.ratingExact, other: other.ratingExact, foe: foe.ratingExact };
  for (let i = 0; i < 60; i++) {
    g.state.currentDate = day("2026-01-05", i);
    g.L.applySeriesResult(g.state, [2, 3, 4], true);
    g.L.applySeriesResult(g.state, [11], false);
  }
  assert.ok(fit.ratingExact > before.fit, "main style grew");
  assert.ok(fit.ratingExact <= fit.potential + 1e-9, "never past the potential");
  assert.ok(extra.ratingExact > before.extra, "extra style counts too");
  assert.equal(other.ratingExact, before.other, "another style does not");
  assert.equal(foe.ratingExact, before.foe, "other clubs do not");
  assert.ok(g.state.inbox.some((m) => /Spielstil-Coach: Bruiser/.test(m.title)), "a mail when someone improved");

  // another focus
  assert.equal((await g.call("staff", "styleFocus", { style: "trickster" })).ok, true);
  assert.equal((await g.call("staff", "styleFocus", { style: "nope" })).ok, false);
  const v = await g.call("staff", "view");
  assert.equal(v.styleFocus, "trickster");
  assert.equal(v.styleCount, 1);

  // the classic bot system has no playstyles
  g.L.botSystemOf = () => ({ id: "classic" });
  const o0 = other.ratingExact;
  for (let i = 0; i < 30; i++) {
    g.state.currentDate = day("2026-04-01", i);
    g.L.applySeriesResult(g.state, [4], true);
  }
  assert.equal(other.ratingExact, o0);
});

test("media trainer: shorter rest after media jobs", async () => {
  const g = boot();
  assert.equal(g.L.mediaRestDays(g.state), 7);
  g.state.facility = { tier: 6 };
  await g.call("staff", "hire", { role: "media_trainer", tier: 3 });
  assert.equal(g.L.mediaRestDays(g.state), 4);
  g.state.mode = "player";
  assert.equal(g.L.mediaRestDays(g.state), 7, "manager careers only");
});

test("financial director: new negotiations and creators ask for less, once", async () => {
  const g = boot();
  const old = g.L.contractInfo(g.state, "renew", 2);
  assert.equal(old.demand, 1000);
  assert.equal((await g.call("staff", "hire", { role: "financial_director", tier: 3 })).ok, true, "no HQ needed");
  assert.equal(g.L.contractInfo(g.state, "renew", 2).demand, 1000, "a talk that was already open stays");
  const neu = g.L.contractInfo(g.state, "free", 11);
  assert.equal(neu.demand, 850);
  assert.equal(g.state.negotiations["free:11"].demand, 850);
  assert.equal(g.L.contractInfo(g.state, "free", 11).demand, 850, "not cut twice");
  assert.equal(g.L.creatorDemand(g.state, { handle: "x" }), 1700);
});

test("data analyst and financial director: monthly reports and an opponent report before the series", async () => {
  const g = boot();
  g.state.fixtures = [
    { id: 500, date: "2026-01-10", homeId: 0, awayId: 1, homeWins: 3, awayWins: 1, played: true, bestOf: 5 },
    { id: 501, date: "2026-02-02", homeId: 2, awayId: 0, homeWins: 0, awayWins: 0, played: false, bestOf: 5 },
  ];
  g.state.players.find((x) => x.id === 3).form = -3;
  assert.equal((await g.call("staff", "hire", { role: "data_analyst", tier: 3 })).ok, true);
  assert.equal((await g.call("staff", "hire", { role: "financial_director", tier: 2 })).ok, true);
  g.advance(1); // Jan 6: the month count starts
  assert.equal(g.state.inbox.length, 0);
  g.advance(26); // Feb 1
  const titles = g.state.inbox.map((m) => m.title);
  const month = g.state.inbox.find((m) => m.title === "Analyse: dein Januar 2026");
  assert.ok(month, titles.join(" | "));
  assert.match(month.body, /1 Serien: 1 Siege, 0 Niederlagen/);
  assert.match(month.body, /gegen Alpha/);
  assert.match(month.body, /P3 ist schwach in Form \(-3\)/);
  assert.ok(titles.includes("Finanzbericht Januar 2026"), titles.join(" | "));
  const prev = g.state.inbox.find((m) => m.title === "Gegner-Analyse: Bravo");
  assert.ok(prev, "the day before the series");
  assert.match(prev.body, /DIREKTVERGLEICH/);
  g.advance(1);
  assert.equal(g.state.inbox.filter((m) => m.title === "Gegner-Analyse: Bravo").length, 1, "once per series");

  // reports off: the effects stay, the mails go
  g.kernel.settings.set("staff", "reports", false, g.state);
  const n = g.state.inbox.length;
  g.advance(30);
  assert.equal(g.state.inbox.length, n);
});

test("small start: a new manager career gets one scout from the game, not three", async () => {
  let g = boot();
  g.state.staff = [];
  g.engine.seedStaff(g.state);
  assert.deepEqual(g.state.staff.map((m) => m.role), ["scout"]);
  g = boot();
  g.kernel.settings.set("staff", "smallStart", false, g.state);
  g.state.staff = [];
  g.engine.seedStaff(g.state);
  assert.equal(g.state.staff.length, 3);
});

module.exports = { makeState, makeLeague, boot, day, between };
