"use strict";

// Titles you earn (titles plugin, rewards.js and the picks in logic.js): ranked seasons, trackers, events, and how
// they reach Rocket League's match title lines.

const test = require("node:test");
const assert = require("node:assert/strict");
const R = require("../core/plugins/titles/rewards");
const logic = require("../core/plugins/titles/logic");

test("every look is a real Rocket League title (its colour and glow come from it)", () => {
  const cat = logic.indexCatalog(require("../core/plugins/titles/rl-titles.json"));
  for (const [k, id] of Object.entries(R.LOOK)) assert.ok(cat.byId.has(id), `${k}: ${id}`);
  // Grand Champion and Supersonic Legend look like Rocket League's own season titles
  assert.equal(R.LOOK.red, "Season15GrandChampion");
  assert.equal(R.LOOK.ssl, "S15_SuperSonic_Legend");
});

test("a ranked season gives its titles by the reward level and the final places", () => {
  assert.deepEqual(R.seasonTitles(3, 4, {}), [], "Diamond: no title");
  assert.deepEqual(R.seasonTitles(3, 5, {}).map((t) => t.text), ["S3 CHAMPION"]);
  assert.deepEqual(R.seasonTitles(3, 7, {}).map((t) => t.text), ["S3 CHAMPION", "S3 GRAND CHAMPION", "S3 SUPERSONIC LEGEND"]);
  const top = R.seasonTitles(4, -1, { 1: 1, 2: 87, 3: 101 });
  assert.deepEqual(top.map((t) => t.text), ["S4 #1 1V1", "S4 TOP 100 2V2"], "a #1 is no top 100 as well; #101 is nothing");
  assert.ok(top.every((t) => /^rs:4:/.test(t.code)));
  assert.equal(new Set(R.seasonTitles(5, 7, { 2: 1, 3: 1 }).map((t) => t.code)).size, 5, "one code each");
  assert.deepEqual(R.seasonTitles(0, 7, {}), [], "no season, no title");
});

test("the ranked screen's preview: what the season gives, what is reached", () => {
  const p = R.seasonPreview(2, 6, { 2: 40 });
  assert.deepEqual(p.map((x) => [x.id, x.got]), [["champion", true], ["gc", true], ["ssl", false], ["top100", true], ["top1", false]]);
  assert.ok(p.every((x) => x.need && x.need.de && x.need.en));
});

test("trackers: every one pickable from the start, the number of the player's own, in the hub's language", () => {
  const zero = R.trackerTitles({}, "en");
  assert.equal(zero.length, 8);
  assert.equal(zero.find((x) => x.code === "tr:goals").text, "GOALS: 0", "there from the start");
  const t = R.trackerTitles({ goals: 124123, mvps: 1234, shots: 250, games: 120, rankedWins: 30 }, "en");
  const by = Object.fromEntries(t.map((x) => [x.code, x]));
  assert.equal(by["tr:goals"].text, "GOALS: 124,123");
  assert.equal(by["tr:mvps"].text, "MVPS: 1,234");
  assert.equal(by["tr:shots"].text, "SHOTS ON TARGET: 250");
  assert.equal(by["tr:matches"].text, "MATCHES: 120");
  assert.equal(by["tr:ranked"].text, "RANKED WINS: 30");
  assert.ok(t.every((x) => x.look === "tracker" && x.live), "Rocket League's tracker look");
  const de = Object.fromEntries(R.trackerTitles({ goals: 124123, saves: 5 }, "de").map((x) => [x.code, x.text]));
  assert.equal(de["tr:goals"], "TORE: 124'123");
  assert.equal(de["tr:saves"], "PARADEN: 5");
});

test("an event's title, and the stored list keeps one per code", () => {
  const t = R.eventTitle("tournaments", 12, "BoostHub\tCup 2027");
  assert.equal(t.text, "BoostHub Cup 2027 Champion");
  assert.equal(t.code, "ev:tournaments:12");
  assert.equal(R.eventTitle("x", 1, "  "), null);
  let list = R.addTo([], t, "2027-03-01");
  list = R.addTo(list, t, "2027-03-02");
  assert.equal(list.length, 1);
  assert.equal(list[0].at, "2027-03-02");
});

test("match lines: a pick of an earned title, and the best earned title for a player without one", () => {
  const state = { userPlayerId: 1, userTeamId: 10, teams: [{ id: 10, playerIds: [1, 2] }] };
  const players = { 1: { id: 1, name: "ikwy", isUser: true, teamId: 10 }, 2: { id: 2, name: "Mate", teamId: 10 }, 3: { id: 3, name: "Zen", teamId: 20 }, 4: { id: 4, name: "Vatira", teamId: 20 } };
  const earned = {
    1: [{ key: "earn:rs:2:gc", id: "Season15GrandChampion", text: "S2 GRAND CHAMPION" }],
    3: [{ key: "earn:rs:2:ssl", id: "S15_SuperSonic_Legend", text: "S2 SUPERSONIC LEGEND" }],
  };
  const out = logic.applyPicks(["vatira\tRLCS_2026_World_Champion\t"], [1, 2, 3, 4], {
    state,
    lookup: (id) => players[id],
    picks: { 1: "earn:rs:2:gc" },
    chosen: () => null,
    keyOf: (n) => n.toLowerCase(),
    extra: (key, p) => (earned[p.id] || []).find((e) => e.key === key) || null,
    best: (p) => (earned[p.id] || [])[0] || null,
  });
  assert.ok(out.includes("@you\tSeason15GrandChampion\tS2 GRAND CHAMPION"), "the user's pick");
  assert.ok(out.includes("zen\tS15_SuperSonic_Legend\tS2 SUPERSONIC LEGEND"), "a pro without a game title shows the earned one");
  assert.ok(out.includes("vatira\tRLCS_2026_World_Champion\t"), "the game's own title stays");
  assert.ok(!out.some((l) => l.startsWith("mate\t")), "nothing earned, nothing added");
});
