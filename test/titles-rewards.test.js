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

test("a ranked season gives titles and tracker colours by the reward level and the final places", () => {
  assert.deepEqual(R.seasonTitles(3, 1, {}), [], "Silver: nothing");
  assert.deepEqual(R.seasonTitles(3, 2, {}).map((t) => t.code), ["tc:lime"], "Gold: a colour for the trackers");
  const gc = R.seasonTitles(3, 6, {});
  assert.deepEqual(gc.filter((t) => t.text).map((t) => t.text), ["S3 CHAMPION", "S3 GRAND CHAMPION"]);
  assert.deepEqual(gc.filter((t) => t.color).map((t) => t.color), ["lime", "ice", "purple", "red"]);
  const top = R.seasonTitles(4, -1, { 1: 1, 2: 87, 3: 101 });
  assert.deepEqual(top.filter((t) => t.text).map((t) => t.text), ["S4 #1 1V1", "S4 TOP 100 2V2"], "a #1 is no top 100 as well; #101 is nothing");
  assert.deepEqual(top.filter((t) => t.color).map((t) => t.color), ["pink", "gold"]);
  // top 10 between #1 and the top 100 (testers: places 2-10 deserved more than a top 100)
  const ten = R.seasonTitles(4, -1, { 1: 10, 2: 2, 3: 11 });
  assert.deepEqual(ten.filter((t) => t.text).map((t) => t.text), ["S4 TOP 10 1V1", "S4 TOP 10 2V2", "S4 TOP 100 3V3"]);
  assert.deepEqual(R.seasonTitles(0, 7, {}), [], "no season, nothing");
});

test("the reward card: every reward with what it gives and whether it is reached", () => {
  const rows = R.seasonRewards(2, 5, { 2: 40 });
  assert.deepEqual(rows.map((r) => [r.id, r.got]), [["gold", true], ["diamond", true], ["champion", true], ["gc", false], ["ssl", false], ["top100", true], ["top10", false], ["top1", false]]);
  assert.deepEqual(R.seasonRewards(2, 5, { 2: 7 }).filter((r) => r.id.startsWith("top")).map((r) => [r.id, r.got]), [["top100", true], ["top10", true], ["top1", false]]);
  assert.equal(rows.find((r) => r.id === "gold").title, null, "Gold gives a colour only");
  assert.equal(rows.find((r) => r.id === "gc").title, "S2 GRAND CHAMPION");
  assert.ok(rows.every((r) => r.need && r.need.de && r.need.en && R.BRIGHT.includes(r.color)));
});

test("trackers: a title only in colour (a milestone or a ranked season), the number the player's own", () => {
  assert.deepEqual(R.trackerTitles({ goals: 72 }, "en"), [], "no colour yet: no title");
  assert.equal(R.trackerSample({ goals: 72 }, "de"), "TORE: 72", "the reward card's sample");
  const t = R.trackerTitles({ goals: 124123, mvps: 30, shots: 250, games: 120, rankedWins: 30 }, "en");
  const by = Object.fromEntries(t.map((x) => [x.code, x]));
  assert.equal(by["tr:goals"].text, "GOALS: 124,123");
  assert.equal(by["tr:goals"].look, "pink", "past every milestone");
  assert.equal(by["tr:mvps"].text, "MVPS: 30");
  assert.equal(by["tr:shots"].look, "lime", "250 shots: the first milestone");
  assert.equal(by["tr:matches"].text, "MATCHES: 120");
  assert.equal(by["tr:ranked"].text, "RANKED WINS: 30");
  assert.equal(by["tr:saves"], undefined, "no saves milestone, no season colour");
  assert.ok(t.every((x) => x.live && x.look !== "tracker"));
  // a season colour makes every tracker a title; a brighter milestone of its own still wins
  const c = Object.fromEntries(R.trackerTitles({ goals: 124123, saves: 5 }, "en", ["red"]).map((x) => [x.code, x.look]));
  assert.equal(c["tr:saves"], "red");
  assert.equal(c["tr:goals"], "pink");
  assert.equal(Object.keys(c).length, 8);
  const de = Object.fromEntries(R.trackerTitles({ goals: 124123, saves: 5 }, "de", ["ice"]).map((x) => [x.code, x.text]));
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

test("lobby titles: the same name wears the same title; high lobbies are colourful, low ones mostly plain", () => {
  const cat = logic.indexCatalog(require("../core/plugins/titles/rl-titles.json"));
  const pools = R.lobbyPools(cat);
  assert.ok(pools.gc.length > 10 && pools.ssl.length > 10, "Rocket League's season titles");
  assert.ok(pools.tour.GrandChampion.length && pools.tour.SuperSonicLegend.length && pools.tour.Bronze.length, "tournament wins per rank");
  // always the same for the same player
  assert.deepEqual(R.lobbyTitle("zen", 19, pools, "en"), R.lobbyTitle("zen", 19, pools, "en"));
  const names = Array.from({ length: 300 }, (_, i) => `player${i}`);
  const look = (t) => (t ? cat.colors[cat.byId.get(t.id)[2]] || {} : null);
  const colourful = (tier) => names.map((n) => look(R.lobbyTitle(n, tier, pools, "en"))).filter((c) => c && c.g).length / names.length;
  const shown = (tier) => names.filter((n) => R.lobbyTitle(n, tier, pools, "en")).length / names.length;
  assert.ok(shown(21) > 0.9 && shown(0) < 0.5, "nearly everyone wears one at the top, few at the bottom");
  assert.ok(colourful(21) > 0.6, `an SSL lobby glows (${colourful(21)})`);
  assert.ok(colourful(19) > colourful(10) && colourful(10) >= colourful(1), "the higher the lobby, the more glow");
  // every title is a real one of the catalog; words only for our trackers and Champion season titles
  for (const tier of [0, 5, 10, 16, 19, 21]) {
    for (const n of names.slice(0, 60)) {
      const t = R.lobbyTitle(n, tier, pools, "de");
      if (!t) continue;
      assert.ok(cat.byId.has(t.id), `${t.id} is a Rocket League title`);
      if (t.text) assert.match(t.text, /^(S\d+ CHAMPION|[A-ZÄÖÜ -]+: [\d']+)$/, t.text);
    }
  }
  // no Grand Champion season title below Grand Champion
  const gc = new Set(pools.gc.concat(pools.ssl));
  assert.ok(names.every((n) => !gc.has((R.lobbyTitle(n, 14, pools, "en") || {}).id)), "a Diamond wears no GC/SSL season title");
});

test("event placings: champion always; finalist from mid-size events; semi-finalists only at big ones", () => {
  const big = R.eventPlacingTitles("tournaments", 7, "Boost Major", 1.3, [10, 20, 30, 40]);
  assert.deepEqual(big.map((x) => [x.place, x.team]), [[1, 10], [2, 20], [3, 30], [4, 40]]);
  assert.equal(big[0].title.code, "ev:tournaments:7", "the champion's title keeps its old code");
  assert.equal(big[0].title.text, "Boost Major Champion");
  assert.equal(big[0].title.look, "gold");
  assert.equal(big[1].title.text, "Boost Major Finalist");
  assert.equal(big[2].title.text, "Boost Major Semifinalist");
  const open = R.eventPlacingTitles("tournaments", 8, "Weekend Open", 0.85, [10, 20, 30, 40]);
  assert.deepEqual(open.map((x) => x.place), [1], "a small Open: the champion only");
  const mid = R.eventPlacingTitles("tournaments", 9, "Invitational", 1.0, [10, 20, null, null]);
  assert.deepEqual(mid.map((x) => x.place), [1, 2]);
  assert.deepEqual(R.eventPlacingTitles("tournaments", 9, "  ", 1.3, [1, 2]), [], "no name, no title");
});

test("ranked season titles: a pro's place counts the user above it (one #1 per mode)", () => {
  const { placeWithUser } = require("../core/plugins/ranked/main");
  // the user #1: the best pro is #2 (it was "#1" as well), the next ones one further down
  assert.equal(placeWithUser(0, 1), 2);
  assert.equal(placeWithUser(1, 1), 3);
  // the user #5: the pros above keep their places, from #5 on one further down
  assert.equal(placeWithUser(3, 5), 4);
  assert.equal(placeWithUser(4, 5), 6);
  // no place for the user (not placed, or a manager career): as before
  assert.equal(placeWithUser(0, null), 1);
  assert.equal(placeWithUser(99, undefined), 100);
});
