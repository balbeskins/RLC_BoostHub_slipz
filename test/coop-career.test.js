"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const CAREER = require("../core/plugins/coop/career");
const P = require("../core/plugins/coop/party");

function career() {
  return {
    season: 1,
    currentDate: "2026-03-10",
    userPlayerId: 3,
    teams: [
      { id: 10, name: "GHT", abbrev: "GHT", colorHex: "#e680ff", playerIds: [3, 40, 1036] },
      { id: 20, name: "TKS", abbrev: "TKS", playerIds: [50, 51, 52] },
    ],
    players: [
      { id: 3, name: "ikwy", teamId: 10, rating: 75, isUser: true },
      { id: 40, name: "Gramma", teamId: 10, rating: 74 },
      { id: 1036, name: "raaijinn", teamId: 10, rating: 92, potential: 99, age: 22, form: 2, morale: 80.4, wage: 7100, contractSeasons: 2, rlcCoop: "de8cdfa1d577", season: { games: 6, goals: 5, assists: 2, saves: 3, shots: 12, mvps: 1, wins: 4, losses: 2 }, titles: [{ k: "contender", y: 2026 }, { k: "major_contender", y: 2026, h: "Boston" }], awards: [{ kind: "mvp" }] },
      { id: 50, name: "snuckon", teamId: 20, rating: 80 },
    ],
    events: [{ id: 7, name: "Open 4" }],
    fixtures: [
      { id: 1, date: "2026-03-01", homeId: 10, awayId: 20, played: true, games: [{ homeGoals: 3, awayGoals: 1 }, { homeGoals: 0, awayGoals: 2 }, { homeGoals: 2, awayGoals: 1 }] },
      { id: 2, date: "2026-03-05", homeId: 20, awayId: 10, played: true, games: [{ homeGoals: 2, awayGoals: 1 }] },
      { id: 3, date: "2026-03-14", homeId: 10, awayId: 20, eventId: 7 },
      { id: 4, date: "2026-03-20", homeId: 20, awayId: 10 },
    ],
  };
}

test("co-op career: the friend's own path in the host's career", () => {
  const s = career();
  const y = CAREER.youOf(s, 1036, { careerName: "Team Vitality", eventName: (f) => (f.eventId === 7 ? "Open 4" : "") });
  assert.equal(y.player.name, "raaijinn");
  assert.equal(y.player.rating, 92);
  assert.equal(y.player.morale, 80);
  assert.deepEqual(y.player.season, { games: 6, wins: 4, losses: 2, goals: 5, assists: 2, saves: 3, shots: 12, mvps: 1 });
  assert.deepEqual(y.player.titles, ["contender", "major_contender Boston"]);
  assert.equal(y.player.awards, 1);
  assert.equal(y.team.name, "GHT");
  // the humans of the club: the host and the co-op friend
  assert.deepEqual(y.team.mates.map((m) => [m.name, m.human, m.you]), [["ikwy", true, false], ["Gramma", false, false], ["raaijinn", true, true]]);
  assert.deepEqual(y.next, { date: "2026-03-14", opp: "TKS", event: "Open 4" });
  // a series counts games, a single game goals; from the club's side
  assert.deepEqual(y.last.map((l) => [l.date, l.score, l.won]), [["2026-03-05", [1, 2], false], ["2026-03-01", [2, 1], true]]);
  assert.equal(CAREER.youOf(s, 999), null);
  assert.equal(CAREER.youOf(null, 1), null);
});

test("co-op career: career:you is read through clean (bounded, fixed fields), the party says what it is for", () => {
  const y = CAREER.youOf(career(), 1036, {});
  const c = P.clean("career:you", JSON.parse(JSON.stringify({ ...y, evil: "x", player: { ...y.player, name: "x".repeat(200), rating: 400 } })));
  assert.equal(c.player.name.length, 32);
  assert.equal(c.player.rating, 99);
  assert.equal(c.evil, undefined);
  assert.equal(c.team.mates.length, 3);
  assert.equal(P.clean("career:you", { nope: 1 }), null, "no player: dropped");
  assert.equal(P.clean("party:invite", { mode: 3, kind: "career", host: "ikwy" }).kind, "career");
  assert.equal(P.clean("party:invite", { mode: 2, kind: "hack" }).kind, "ranked");
  assert.equal(P.clean("party:state", { mode: 3, kind: "career", phase: "idle", mates: [] }).kind, "career");
});

test("career:you: the region's season standings, the friend's club and the host's marked", () => {
  const C = require("../core/plugins/coop/career");
  const teams = [];
  for (let i = 1; i <= 12; i++) teams.push({ id: i, name: `Club ${i}`, abbrev: `C${i}`, region: "eu", playerIds: [] });
  teams.push({ id: 50, name: "Far Away", region: "na", playerIds: [] });
  teams.push({ id: 99, name: "Free Agent", region: "eu", rlcFreeAgent: true, playerIds: [] });
  const ranking = {};
  for (let i = 1; i <= 12; i++) ranking[i] = 200 - i * 10; // club 1 leads
  ranking[50] = 999;
  ranking[99] = 500;
  const state = { teams, ranking, regions: [{ id: "eu", name: "Europe" }], userTeamId: 11, players: [{ id: 7, name: "Friend", teamId: 12 }], fixtures: [], currentDate: "2026-03-01" };
  const tb = C.tableOf(state, 12);
  assert.equal(tb.region, "Europe");
  assert.equal(tb.place, 12);
  assert.deepEqual(tb.rows.map((r) => r.pos), [1, 2, 3, 4, 5, 6, 7, 8, 11, 12]); // the top 8, then the host's club and the friend's
  assert.equal(tb.rows.find((r) => r.pos === 11).host, true);
  assert.equal(tb.rows.find((r) => r.pos === 12).you, true);
  assert.ok(!tb.rows.some((r) => r.name === "Far Away" || r.name === "Free Agent"));
  // in career:you and through clean()
  const you = C.clean(JSON.parse(JSON.stringify(C.youOf(state, 7, {}))));
  assert.equal(you.place, 12);
  assert.equal(you.table.rows.length, 10);
  // nobody has points yet: no table
  assert.equal(C.tableOf({ ...state, ranking: {} }, 12), null);
  assert.equal(C.clean({ player: { name: "x" }, table: { rows: [] } }).table, null);
});
