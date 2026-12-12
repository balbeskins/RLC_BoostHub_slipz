"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const E = require("../core/plugins/ewc/engine");
const EWC = require("../core/plugins/ewc/ewc");
const { validateManifest } = require("../core/kernel/manifest");

// ------------------------------------------------------------------ a synthetic manager career

const REGIONS = ["eu", "na", "mena", "sam", "oce", "apac", "ssa"];
const PER_REGION = { eu: 12, na: 10, mena: 8, sam: 8, oce: 4, apac: 4, ssa: 4 };

function career(opts = {}) {
  const teams = [];
  const players = [];
  const ranking = {};
  let pid = 1;
  let tid = 1;
  for (const r of REGIONS) {
    for (let i = 0; i < PER_REGION[r]; i++) {
      const t = { id: tid++, name: `${r.toUpperCase()} ${i + 1}`, region: r, playerIds: [], budget: 1000000, followers: 10000 };
      for (let k = 0; k < 3; k++) {
        players.push({ id: pid, name: `P${pid}`, teamId: t.id, rating: 80 - i, form: 0, followers: 1000 });
        t.playerIds.push(pid++);
      }
      // points: the region's first clubs best, EU and NA a bit ahead of the rest
      ranking[t.id] = 300 - i * 20 + (r === "eu" ? 15 : r === "na" ? 10 : 0);
      teams.push(t);
    }
  }
  teams.push({ id: 900, name: "Nation", national: true, region: "eu", playerIds: [1, 2, 3] });
  const start = "2026-01-01";
  const add = (d) => E.dates.addDays(start, d);
  const events = [
    { id: 1, kind: "major", index: 1, startDate: add(97), endDate: add(101), stage: "done" },
    { id: 2, kind: "major", index: 2, startDate: add(187), endDate: add(191), stage: opts.majorDone === false ? "playoffs" : "done" },
    { id: 3, kind: "lcq", index: 1, startDate: add(266), endDate: add(268), stage: "pending" },
    { id: 4, kind: "worlds", index: 1, startDate: add(305), endDate: add(310), stage: "pending" },
  ];
  return {
    mode: "manager",
    season: 1,
    currentDate: opts.date || add(192),
    userTeamId: opts.user || 1,
    userRegion: "eu",
    regions: REGIONS.map((id) => ({ id, name: id })),
    teams,
    players,
    ranking,
    events,
    fixtures: [],
    nextId: 5000,
    seriesLength: "shortened",
    boardPressure: 2,
  };
}

/** a seeded random number */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function recorder() {
  const log = { mails: [], news: [], paid: [], fame: [], board: [] };
  const fx = {
    say: (t, vars) => String(typeof t === "string" ? t : t.en).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? vars[k] : m)),
    mail: (title, body) => log.mails.push({ title, body }),
    news: (n) => log.news.push(n),
    pay: (teamId, amount) => log.paid.push({ teamId, amount }),
    fame: (teamId, share) => log.fame.push({ teamId, share }),
    board: (d) => log.board.push(d),
    money: (n) => `$${n}`,
    date: (d) => d,
    ordinal: (n) => `#${n}`,
  };
  return { log, fx };
}

/**
 * What the game does every day: its event pass (our progress after it), then every due fixture is played, again
 * and again until nothing changes; then the next day. The stronger club (lower id here) wins more often.
 */
function playDays(state, data, env, days, rand) {
  for (let d = 0; d < days; d++) {
    for (let pass = 0; pass < 20; pass++) {
      EWC.progress(state, data, env);
      const due = state.fixtures.filter((f) => !f.played && E.dates.cmpDate(f.date, state.currentDate) <= 0);
      if (!due.length) break;
      for (const f of due) {
        const need = Math.ceil(f.bestOf / 2);
        while (f.homeWins < need && f.awayWins < need) {
          const pHome = 0.5 + (f.awayId - f.homeId) / 400;
          if (rand() < pHome) f.homeWins++;
          else f.awayWins++;
        }
        f.played = true;
      }
    }
    state.currentDate = E.dates.addDays(state.currentDate, 1);
  }
}

const baseEnv = (fx, extra) => Object.assign({ lib: E.bracketLib(null), fx, moneyScale: 1 }, extra || {});

// ------------------------------------------------------------------ the bracket engine

test("engine: single elimination of 16 is seeded 1v16, 8v9 ... and the top seeds meet last", () => {
  const slots = E.singleElim("X", 16, {});
  const first = slots.filter((s) => s.round === 0).map((s) => [s.a.seed + 1, s.b.seed + 1]);
  assert.deepEqual(first, [[1, 16], [8, 9], [4, 13], [5, 12], [2, 15], [7, 10], [3, 14], [6, 11]]);
  assert.equal(slots.length, 15);
  const final = slots.find((s) => s.id === "X-final");
  assert.deepEqual(final.place, { win: 1, lose: 2 });
  assert.equal(slots.find((s) => s.stage === "semi").place.lose, 3);
  assert.equal(slots.find((s) => s.stage === "quarter").place.lose, 5);
  assert.equal(slots.find((s) => s.stage === "r16").place.lose, 9);
});

test("engine: serpentine split gives group A seeds 1,4,5,8 ... and group B 2,3,6,7 ...", () => {
  const field = Array.from({ length: 16 }, (_, i) => i + 1);
  const [a, b] = E.serpentine(field, 2, 8);
  assert.deepEqual(a, [1, 4, 5, 8, 9, 12, 13, 16]);
  assert.deepEqual(b, [2, 3, 6, 7, 10, 11, 14, 15]);
});

test("engine: a GSL group of 8 resolves winners' and elimination matches, then deciders", () => {
  const lib = E.bracketLib(null);
  const slots = lib.gsl8("G", 5);
  const seeds = [10, 11, 12, 13, 14, 15, 16, 17];
  let open = lib.open(slots, seeds);
  assert.deepEqual(open.map((s) => [s.teamA, s.teamB]), [[10, 17], [11, 16], [12, 15], [13, 14]]);
  for (const s of open) lib.record(slots, s.id, s.teamA);
  open = lib.open(slots, seeds);
  assert.deepEqual(open.map((s) => s.id), ["G-win1", "G-win2", "G-elim1", "G-elim2"]);
  assert.deepEqual(open.map((s) => [s.teamA, s.teamB]), [[10, 11], [12, 13], [17, 16], [15, 14]]);
  for (const s of open) lib.record(slots, s.id, s.teamA);
  open = lib.open(slots, seeds);
  // deciders: loser of the winners' match against the winner of the other side's elimination match
  assert.deepEqual(open.map((s) => [s.id, s.teamA, s.teamB]), [["G-dec1", 11, 15], ["G-dec2", 13, 17]]);
  for (const s of open) lib.record(slots, s.id, s.teamB);
  assert.deepEqual(lib.groupQualifiers(slots, "G"), [10, 12, 15, 17]);
  assert.equal(lib.open(slots, seeds).length, 0);
});

test("engine: prizes by place share the line above", () => {
  assert.equal(E.prizeFor(EWC.PRIZES, 1), 400000);
  assert.equal(E.prizeFor(EWC.PRIZES, 5), 30000);
  assert.equal(E.prizeFor(EWC.PRIZES, 7), 30000);
  assert.equal(E.prizeFor(EWC.PRIZES, 12), 15000);
  assert.equal(E.prizeFor(EWC.PRIZES, 16), 10000);
});

// ------------------------------------------------------------------ the Esports World Cup

test("ewc: dates hang on Major 2 and the RLCS LCQ; events already past are skipped", () => {
  const state = career();
  const data = EWC.plan(state, EWC.newData(), {});
  const [q, w] = data.events;
  assert.equal(w.startDate, E.dates.addDays(state.events[2].startDate, -10));
  assert.equal(E.dates.daysBetween(w.startDate, w.endDate), 4);
  assert.equal(q.startDate, E.dates.addDays(w.startDate, -5));
  assert.equal(q.stage, "pending");
  assert.equal(w.stage, "pending");

  const late = career({ date: E.dates.addDays(w.startDate, 1) });
  const d2 = EWC.plan(late, EWC.newData(), {});
  assert.equal(d2.events[0].stage, "skipped");
  assert.equal(d2.events[1].stage, "skipped");

  const between = career({ date: E.dates.addDays(q.startDate, 1) });
  const d3 = EWC.plan(between, EWC.newData(), {});
  assert.equal(d3.events[0].stage, "skipped");
  assert.equal(d3.events[1].stage, "pending");
});

test("ewc: 15 invitations (holder, regional slots, ranking), the next 16 play the LCQ", () => {
  const state = career();
  const data = EWC.newData();
  data.holder = 35; // a SAM club further down the ranking
  const inv = EWC.invitations(state, data);
  assert.equal(inv.invites.length, 15);
  assert.deepEqual(inv.invites[0], { teamId: 35, why: "holder" });
  const byRegion = {};
  for (const x of inv.invites.filter((y) => y.why === "region")) {
    const r = state.teams.find((t) => t.id === x.teamId).region;
    byRegion[r] = (byRegion[r] || 0) + 1;
  }
  assert.deepEqual(byRegion, { eu: 3, na: 3, mena: 3, sam: 2, oce: 1, apac: 1, ssa: 1 });
  assert.equal(inv.lcq.length, 16);
  const invited = new Set(inv.invites.map((x) => x.teamId));
  assert.ok(inv.lcq.every((id) => !invited.has(id)), "nobody invited plays the LCQ");
  assert.ok(!inv.lcq.includes(900) && !invited.has(900), "national teams never take part");
  // without a holder the 15th place comes from the ranking
  const noHolder = EWC.invitations(state, EWC.newData());
  assert.equal(noHolder.invites.filter((x) => x.why === "ranking").length, 1);
});

test("ewc: a whole EWC season: LCQ, groups, playoffs, prizes, mails, board", () => {
  const state = career({ user: 1 });
  const data = EWC.newData();
  const { log, fx } = recorder();
  const env = baseEnv(fx);
  playDays(state, data, env, 80, rng(7));
  const [lcq, ewc] = data.events;

  // LCQ: 16 clubs, one champion who takes the last place
  assert.equal(lcq.stage, "done");
  assert.equal(lcq.field.length, 16);
  assert.equal(lcq.slots.length, 15);
  assert.ok(lcq.championId != null);
  assert.ok(ewc.field.includes(lcq.championId));
  assert.equal(ewc.qual[lcq.championId], "lcq");

  // EWC: 16 clubs, 2 groups of 8 (serpentine), playoffs of 8 with a third place match
  assert.equal(ewc.stage, "done");
  assert.equal(ewc.field.length, 16);
  assert.equal(ewc.groups.length, 2);
  assert.deepEqual(ewc.groups[0].seeds, [0, 3, 4, 7, 8, 11, 12, 15].map((i) => ewc.field[i]));
  assert.equal(ewc.playoffSeeds.length, 8);
  // the playoffs start with group winners against the other group's 4th
  const qf1 = ewc.slots.find((s) => s.id.endsWith("P-qf1"));
  assert.deepEqual([qf1.teamA, qf1.teamB], [ewc.playoffSeeds[0], ewc.playoffSeeds[7]]);
  const gA = E.bracketLib(null).groupQualifiers(ewc.slots, ewc.groups[0].prefix);
  const gB = E.bracketLib(null).groupQualifiers(ewc.slots, ewc.groups[1].prefix);
  assert.deepEqual(ewc.playoffSeeds, [gA[0], gB[0], gA[1], gB[1], gA[2], gB[2], gA[3], gB[3]]);

  // every slot was played through a fixture of the game, on a day of the event
  assert.ok(ewc.slots.every((s) => s.winner != null && s.fixtureId));
  for (const s of ewc.slots) {
    const f = state.fixtures.find((x) => x.id === s.fixtureId);
    assert.equal(f.rlcEvent.owner, "ewc");
    assert.ok(E.dates.cmpDate(f.date, ewc.startDate) >= 0 && E.dates.cmpDate(f.date, ewc.endDate) <= 0, `${s.id} on ${f.date}`);
  }
  // days: openers day 1, winners'/elimination day 2, deciders day 3, quarter-finals day 4, the rest day 5
  const dayOf = (id) => E.dates.daysBetween(ewc.startDate, state.fixtures.find((f) => f.id === ewc.slots.find((s) => s.id.endsWith(id)).fixtureId).date);
  assert.deepEqual(["A-open1", "A-win1", "A-dec2", "P-qf3", "P-sf1", "P-third", "P-final"].map(dayOf), [0, 1, 2, 3, 4, 4, 4]);
  // series lengths: Bo5 groups, Bo7 elimination matches and playoffs ("authentic" is the default)
  const bo = (id) => ewc.slots.find((s) => s.id.endsWith(id)).bestOf;
  assert.deepEqual(["A-open1", "A-win2", "A-elim1", "B-dec1", "P-qf1", "P-final"].map(bo), [5, 5, 7, 7, 7, 7]);

  // placings: 1, 2, 3, 4, four 5ths, four 9ths, four 13ths
  const places = ewc.placings.map((p) => p.place);
  assert.deepEqual(places, [1, 2, 3, 4, 5, 5, 5, 5, 9, 9, 9, 9, 13, 13, 13, 13]);
  assert.equal(new Set(ewc.placings.map((p) => p.teamId)).size, 16);
  assert.equal(ewc.placings[0].teamId, ewc.championId);
  // the prize pool is exactly $1,000,000, $400K for the winner; the LCQ pays $100,000
  const paidFor = (ev) => ev.placings.reduce((s, p) => s + p.prize, 0);
  assert.equal(paidFor(ewc), 1000000);
  assert.equal(ewc.placings[0].prize, 400000);
  assert.equal(paidFor(lcq), 100000);
  assert.equal(log.paid.reduce((s, p) => s + p.amount, 0), 1100000);

  // the holder for next season, fame for the champion, a history line
  assert.equal(data.holder, ewc.championId);
  assert.ok(log.fame.some((f) => f.teamId === ewc.championId && f.share === 1));
  assert.equal(data.history.length, 1);

  // the user's club (best in EU) was invited and got a results mail; the board only reacts to a title
  assert.match(log.mails[0].title, /invitations/);
  assert.match(log.mails[0].body, /invited/);
  assert.ok(log.mails.some((m) => /Esports World Cup: the results/.test(m.title)));
  const mine = ewc.placings.find((p) => p.teamId === 1);
  assert.ok(mine);
  assert.deepEqual(log.board, mine.place === 1 ? [-1] : []);
  assert.equal(EWC.boardRow(state, data).status, mine.place === 1 ? "met" : "none");
});

test("ewc: series lengths can follow the career, and prizes scale to game money", () => {
  const state = career();
  const data = EWC.newData();
  const { fx } = recorder();
  playDays(state, data, baseEnv(fx, { bestOf: "career", moneyScale: 100 }), 80, rng(3));
  const ewc = data.events[1];
  const bo = (id) => ewc.slots.find((s) => s.id.endsWith(id)).bestOf;
  // "shortened": groups Bo3, international playoffs Bo5, final Bo7
  assert.deepEqual(["A-open1", "A-dec1", "P-qf1", "P-final"].map(bo), [3, 3, 5, 7]);
  assert.equal(ewc.placings[0].prize, 40000000);
});

test("ewc: without an LCQ the last place goes to the next club by RLCS points", () => {
  const state = career({ user: 1 });
  const data = EWC.newData();
  const { fx } = recorder();
  playDays(state, data, baseEnv(fx, { lcq: false }), 80, rng(11));
  const [lcq, ewc] = data.events;
  assert.equal(lcq.stage, "skipped");
  assert.equal(ewc.stage, "done");
  const next = data.lcqField.slice().sort((a, b) => state.ranking[b] - state.ranking[a])[0];
  assert.ok(ewc.field.includes(next));
  assert.equal(ewc.qual[next], "ranking");
  assert.ok(!state.fixtures.some((f) => f.rlcEvent && f.rlcEvent.event === lcq.id));
});

test("ewc: a club in the LCQ is told so, and nothing is drawn before Major 2 is over", () => {
  const early = career({ majorDone: false, date: "2026-07-08" });
  const d0 = EWC.newData();
  const r0 = recorder();
  EWC.progress(early, d0, baseEnv(r0.fx));
  assert.equal(d0.invites, null);
  assert.equal(r0.log.mails.length, 0);

  const state = career();
  const data = EWC.newData();
  const probe = EWC.invitations(state, data);
  state.userTeamId = probe.lcq[3];
  const { log, fx } = recorder();
  EWC.progress(state, data, baseEnv(fx));
  assert.match(log.mails[0].body, /Last Chance Qualifier/);
  assert.equal(EWC.myStatus(state, data).status, "lcq");
  // the LCQ is drawn right away and its first matches are on its first day
  const lcq = data.events[0];
  assert.equal(lcq.stage, "playoffs");
  const first = state.fixtures.filter((f) => f.rlcEvent && f.rlcEvent.event === lcq.id);
  assert.equal(first.length, 8);
  assert.ok(first.every((f) => f.date === lcq.startDate));
});

test("ewc: the game resetting series lengths of open matches does not change ours", () => {
  const state = career();
  const data = EWC.newData();
  const { fx } = recorder();
  EWC.progress(state, data, baseEnv(fx));
  const f = state.fixtures[0];
  f.bestOf = 1;
  EWC.progress(state, data, baseEnv(fx));
  assert.equal(f.bestOf, 5);
});

test("ewc: the next season starts over and keeps the holder", () => {
  const state = career();
  const data = EWC.newData();
  const { fx } = recorder();
  playDays(state, data, baseEnv(fx), 80, rng(5));
  const champ = data.holder;
  state.season = 2;
  state.currentDate = "2027-07-11";
  for (const e of state.events) {
    e.startDate = E.dates.addDays(e.startDate, 365);
    e.endDate = E.dates.addDays(e.endDate, 365);
  }
  EWC.progress(state, data, baseEnv(fx));
  assert.equal(data.season, 2);
  assert.equal(data.events[1].stage, "pending");
  assert.deepEqual(data.invites.invites[0], { teamId: champ, why: "holder" });
});

test("ewc: the view for the window has group tables, slots and the user's status", () => {
  const state = career();
  const data = EWC.newData();
  const { fx } = recorder();
  playDays(state, data, baseEnv(fx), 74, rng(9));
  const v = EWC.view(state, data, baseEnv(fx));
  const ewc = v.events.find((e) => e.key === "ewc");
  assert.equal(ewc.groups.length, 2);
  assert.equal(ewc.groups[0].table.length, 8);
  assert.ok(ewc.groups[0].table.slice(0, 4).every((r) => /^q[1-4]$/.test(r.status)));
  assert.ok(ewc.groups[0].table.slice(4).every((r) => r.status === "out"));
  assert.equal(ewc.pool, 1000000);
  assert.ok(v.me && v.me.status);
  assert.equal(EWC.calendar(state, data).length, 2);
  // small enough to go with every snapshot
  assert.ok(JSON.stringify(v).length < 30000);
});

test("ewc: an old save's EWC holder is taken over (read only)", () => {
  const state = career();
  state.rlcModes = { ewc: { champion: 7, season: 0 }, events: [] };
  const data = EWC.plan(state, EWC.newData(), {});
  assert.equal(data.holder, 7);
  assert.deepEqual(state.rlcModes, { ewc: { champion: 7, season: 0 }, events: [] });
});

test("ewc: plugin manifests are valid", () => {
  for (const id of ["ewc", "duo-picks"]) {
    const file = path.join(__dirname, "..", "core", "plugins", id, "plugin.json");
    if (!fs.existsSync(file)) continue;
    const m = JSON.parse(fs.readFileSync(file, "utf8"));
    const res = validateManifest(m, id);
    assert.deepEqual(res.errors, [], `${id}: ${res.errors.join("; ")}`);
    assert.deepEqual(m.careers, ["manager"]);
  }
});
