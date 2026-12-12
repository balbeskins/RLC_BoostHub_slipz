"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../core/plugins/duo-picks/duo");

function career() {
  const players = [
    { id: 1, teamId: 10, rating: 80, form: 0 },
    { id: 2, teamId: 10, rating: 86, form: 0 },
    { id: 3, teamId: 10, rating: 83, form: 2 },
    { id: 4, teamId: 10, rating: 90, form: 0, retired: true },
    { id: 5, teamId: 11, rating: 95, form: 0 },
  ];
  return {
    mode: "manager",
    season: 3,
    userTeamId: 10,
    teams: [
      { id: 10, region: "eu", playerIds: [1, 2, 3, 4] },
      { id: 11, region: "eu", playerIds: [5] },
    ],
    players,
    boardExpect: { domestic: 3, continental: 3 },
    duels: { season: 3, entries: {}, events: [] },
  };
}
const open = (id, mode, extra) => Object.assign({ id, mode, kind: "open", regionId: "eu", stage: "pending", name: `RLCS ${mode}v${mode} Open` }, extra || {});

test("duo-picks: the staff enter the best player and the best duo when nobody was picked", () => {
  const state = career();
  const data = D.newData();
  assert.deepEqual(D.autoEnter(state, data, open(100, 1)), [2]);
  assert.deepEqual(D.autoEnter(state, data, open(101, 2)), [2, 3]);
  assert.deepEqual(state.duels.entries, { 1: [2], 2: [2, 3] });
  assert.deepEqual(data.auto, { 100: [2], 101: [2, 3] });
});

test("duo-picks: the manager's own pick and 'sit out' stay; other regions and other events are left alone", () => {
  const state = career();
  const data = D.newData();
  state.duels.entries = { 1: [1], 2: null };
  assert.equal(D.autoEnter(state, data, open(100, 1)), null);
  assert.equal(D.autoEnter(state, data, open(101, 2)), null);
  assert.deepEqual(state.duels.entries, { 1: [1], 2: null });
  // a pick that is no longer valid (player left) is replaced
  state.duels.entries[1] = [5];
  assert.deepEqual(D.autoEnter(state, data, open(100, 1)), [2]);
  // not the club's region, finals, already drawn
  state.duels.entries = {};
  assert.equal(D.autoEnter(state, data, open(102, 1, { regionId: "na" })), null);
  assert.equal(D.autoEnter(state, data, open(103, 1, { kind: "finals" })), null);
  assert.equal(D.autoEnter(state, data, open(104, 1, { stage: "groups" })), null);
  assert.deepEqual(state.duels.entries, {});
});

test("duo-picks: the board judges the club's Opens once, by its domestic level; a world title is a bonus", () => {
  const state = career();
  const data = D.newData();
  state.teams.push({ id: 500, entry: true, duelSide: true }, { id: 501, duelSide: true });
  state.duels.events = [
    open(100, 1, { stage: "done", placings: [{ place: 1, teamId: 501 }, { place: 6, teamId: 500 }] }),
    open(101, 2, { stage: "done", placings: [{ place: 9, teamId: 500 }] }),
    open(102, 1, { stage: "done", regionId: "na", placings: [{ place: 1, teamId: 500 }] }),
    { id: 103, mode: 1, kind: "finals", stage: "done", name: "Finals", placings: [{ place: 1, teamId: 500 }] },
    open(104, 2, { stage: "done", skipped: true }),
  ];
  const out = D.judge(state, data);
  assert.deepEqual(out.map((j) => [j.event.id, j.kind, j.place, j.target]), [
    [100, "met", 6, 8],
    [101, "missed", 9, 8],
    [103, "worlds", 1, 1],
  ]);
  // once only
  assert.equal(D.judge(state, data).length, 0);
  // a new season starts over
  state.season = 4;
  state.duels.season = 4;
  state.duels.events = [];
  assert.equal(D.judge(state, data).length, 0);
  assert.equal(data.season, 4);
  assert.deepEqual(data.judged, {});
});

test("duo-picks: board rows for the club's Opens", () => {
  const state = career();
  state.teams.push({ id: 500, entry: true, duelSide: true });
  state.boardExpect.domestic = 4;
  state.duels.entries = { 2: null };
  state.duels.events = [
    open(100, 1, { stage: "done", placings: [{ place: 3, teamId: 500 }] }),
    open(101, 2),
    open(102, 1, { regionId: "na" }),
  ];
  const rows = D.boardRows(state, D.newData());
  assert.deepEqual(rows.map((r) => [r.name, r.target, r.status, r.place]), [
    ["RLCS 1v1 Open", 4, "met", 3],
    ["RLCS 2v2 Open", 4, "none", null],
  ]);
});
