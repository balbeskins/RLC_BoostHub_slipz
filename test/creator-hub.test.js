"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { loadMain, loadWindow, byKey, text } = require("../sdk/testing");
const M = require("../core/plugins/creator-hub/model");
const X = require("../core/plugins/creator-hub/texts");
const V = require("../core/plugins/creator-hub/videos");
const S = require("../core/plugins/creator-hub/streams");
const PR = require("../core/plugins/creator-hub/pr");

const DIR = path.join(__dirname, "..", "core", "plugins", "creator-hub");
const seq = (...v) => {
  let i = 0;
  return () => v[i++ % v.length];
};

// ---------------------------------------------------------------- model

test("model: derived channels are fixed per person and scale with Y", () => {
  const p = { id: 7, followers: 100000, age: 23 };
  assert.deepEqual(M.playerReach(p), M.playerReach({ ...p }), "the same person, the same numbers");
  const big = M.playerReach({ ...p, followers: 200000 });
  const small = M.playerReach(p);
  assert.equal(big.y, 200000);
  assert.ok(big.youtube >= small.youtube * 1.9 && big.twitch >= small.twitch * 1.9, "twice the Y, about twice the rest");
  assert.deepEqual(M.playerReach({ id: 1, followers: 0 }), { y: 0, youtube: 0, twitch: 0 });
  // a creator's main platform is their own number
  assert.equal(M.creatorReach({ id: "a", platform: "youtube", followers: 500000 }).youtube, 500000);
  assert.equal(M.creatorReach({ id: "b", platform: "twitch", followers: 300000 }).twitch, 300000);
  const club = M.clubReach({ id: 3, followers: 80000 });
  assert.equal(club.y, 80000);
  assert.ok(club.youtube > 0 && club.twitch > 0);
});

test("model: the user's channels start small and follow their Y followers", () => {
  const ch = M.startChannels({ id: 10, followers: 2000 }, "2026-01-01");
  assert.ok(ch.youtube.subs >= 12 && ch.twitch.followers >= 8);
  assert.equal(ch.lastY, 2000);
  const yt = ch.youtube.subs;
  const tw = ch.twitch.followers;
  const up = M.organic(ch, 3000);
  assert.equal(up.youtube, 220);
  assert.equal(up.twitch, 140);
  assert.equal(ch.youtube.subs, yt + 220);
  assert.equal(ch.twitch.followers, tw + 140);
  assert.deepEqual(M.organic(ch, 3000), { youtube: 0, twitch: 0 }, "no change, no growth");
  const down = M.organic(ch, 2000);
  assert.ok(down.youtube < 0 && Math.abs(down.youtube) < up.youtube, "a loss costs less than a gain brings");
  M.organic(ch, 0);
  M.organic(ch, 0);
  assert.ok(ch.youtube.subs >= 0 && ch.twitch.followers >= 0, "never below zero");
});

test("model: rankings by reach, per platform, with the user's row", () => {
  const state = {
    userPlayerId: 2,
    userTeamId: 1,
    teams: [
      { id: 1, name: "Home", followers: 50000 },
      { id: 2, name: "Away", followers: 900000 },
      { id: 3, name: "Nation", national: true, followers: 9e6 },
    ],
    players: [
      { id: 1, name: "Star", teamId: 2, followers: 2e6 },
      { id: 2, name: "Me", teamId: 1, followers: 10 },
      { id: 3, name: "Mid", teamId: 1, followers: 40000 },
      { id: 4, name: "Gone", teamId: 2, followers: 9e6, retired: true },
    ],
  };
  const mine = { y: 10, youtube: 5, twitch: 3 };
  const r = M.rankings(state, "players", { limit: 1, mine });
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].name, "Star");
  assert.equal(r.rows[0].rank, 1);
  assert.equal(r.count, 3, "retired players are left out");
  assert.equal(r.mine.name, "Me");
  assert.equal(r.mine.rank, 3);
  assert.equal(r.mine.total, 18, "the user's own numbers, not derived ones");
  const clubs = M.rankings(state, "clubs", { limit: 5 });
  assert.deepEqual(clubs.rows.map((x) => x.name), ["Away", "Home"], "national teams are left out");
  assert.ok(clubs.rows.every((x) => x.verified));
  const creators = M.rankings(state, "creators", { limit: 5, by: "twitch", creators: [{ id: "a", name: "A", platform: "twitch", followers: 1000 }, { id: "b", name: "B", platform: "youtube", followers: 5e6 }] });
  assert.equal(creators.by, "twitch");
  assert.ok(creators.rows.every((x, i, a) => i === 0 || a[i - 1].score >= x.score));
  assert.equal(M.compact(950), "950");
  assert.equal(M.compact(35000), "35K");
  assert.equal(M.compact(1234567), "1.2M");
  assert.equal(M.compact(2000000), "2M");
});

// ---------------------------------------------------------------- texts

test("texts: every chat trigger has lines in both languages, no sharp s", () => {
  for (const k of X.CHAT_TRIGGERS) {
    assert.ok(X.CHAT[k], `chat lines for ${k}`);
    assert.ok(X.CHAT[k].de.length >= 3 && X.CHAT[k].en.length >= 3, `enough lines for ${k}`);
  }
  for (const pack of [X.CHAT, X.COMMENTS]) for (const k of Object.keys(pack)) for (const l of pack[k].de) assert.ok(!l.includes("ß"), l);
  assert.ok(X.CHAT.bigDeficit.en.includes("L") && X.CHAT.bigDeficit.en.includes("push yourself"));
});

test("texts: pick fills names and skips what was just said", () => {
  const recent = new Set();
  const a = X.pick(X.CHAT, "bigDeficit", "de", seq(0.04), { vars: { name: "ikwy", score: "0:10" }, recent });
  const b = X.pick(X.CHAT, "bigDeficit", "de", seq(0.04, 0.5), { vars: { name: "ikwy", score: "0:10" }, recent });
  assert.notEqual(a, b, "the same line is not said twice in a row");
  assert.ok(!/\{\w+\}/.test(a + b), "no placeholders left");
  assert.equal(X.pick(X.CHAT, "nothing", "de", seq(0)), "");
  const pack = X.chatPack("en", { name: "ikwy", opp: "Bravo" });
  assert.ok(pack.goalFor.includes("ikwy 🐐"));
  assert.ok(pack.rival.some((l) => l.includes("Bravo")));
  assert.match(X.chatName(seq(0.1, 0.2, 0.9, 0.9)), /^[a-z0-9_]+$/);
});

// ---------------------------------------------------------------- videos

function videoFacts(extra) {
  return {
    career: "player",
    date: "2026-03-10",
    me: { name: "ikwy", rating: 80 },
    team: "GHT",
    subs: 20000,
    recent: [{ opp: "Bravo", won: true, score: "3:1", date: "2026-03-08" }],
    titles: [],
    mvps: [],
    rivals: [],
    rank: null,
    events: [],
    roster: [],
    ...extra,
  };
}

test("videos: presets need what really happened", () => {
  const by = (list) => Object.fromEntries(list.map((p) => [p.id, p]));
  let p = by(V.presetsFor(videoFacts(), "en"));
  assert.equal(p.recent.ok, true);
  assert.equal(p.title.ok, false);
  assert.match(p.title.need, /title/);
  assert.equal(p.tutorial.ok, true);
  assert.ok(p.tutorial.options.length >= 5, "mechanics to pick from");
  assert.equal(p.rival.ok, false);
  assert.equal(p.roster, undefined, "player portraits are for clubs");
  p = by(V.presetsFor(videoFacts({ recent: [{ opp: "Bravo", won: true, score: "3:1", date: "2026-02-01" }] }), "en"));
  assert.equal(p.recent.ok, false, "a series five weeks ago is too old");
  p = by(V.presetsFor(videoFacts({ titles: [{ event: "Paris Major", kind: "major", date: "2026-03-01" }], rivals: [{ id: 5, name: "zen" }] }), "de"));
  assert.equal(p.title.ok, true);
  assert.equal(p.rival.ok, true);
  assert.deepEqual(p.rival.options, [{ id: 5, name: "zen" }]);
  assert.equal(p.recent.name, "Meine letzten Games");
  const club = by(V.presetsFor(videoFacts({ career: "manager", roster: [{ id: 1, name: "A" }] }), "en"));
  assert.equal(club.recent.name, "Matchday highlights");
  assert.equal(club.roster.ok, true);
  assert.equal(club.tutorial, undefined);
});

test("videos: titles from the facts, own titles, nothing when the moment is missing", () => {
  const f = videoFacts({ titles: [{ event: "Paris Major", kind: "major", date: "2026-03-01" }] });
  assert.match(V.titleFor("title", f, {}, "en", seq(0)), /Paris Major/);
  assert.match(V.titleFor("recent", f, {}, "en", seq(0)), /Bravo/);
  assert.match(V.titleFor("tutorial", f, { pick: "flipreset" }, "de", seq(0.3)), /Flip Reset/);
  assert.equal(V.titleFor("custom", f, { title: "  my   own  " }, "en", seq(0)), "my own");
  assert.equal(V.titleFor("custom", f, { title: "" }, "en", seq(0)), null);
  assert.equal(V.titleFor("mvp", f, {}, "en", seq(0)), null, "no MVP, no MVP video");
});

test("videos: views follow subscribers and the moment; the days add up", () => {
  const luck = () => seq(0.5);
  const recent = V.expectedViews({ preset: "recent", subs: 20000, y: 30000, moment: { n: 1, wins: 1 } }, luck()).total;
  const title = V.expectedViews({ preset: "title", subs: 20000, y: 30000, moment: { kind: "worlds" } }, luck()).total;
  const small = V.expectedViews({ preset: "recent", subs: 200, y: 300, moment: { n: 1, wins: 1 } }, luck()).total;
  assert.ok(title > recent * 2, "a world title sells better than a regular week");
  assert.ok(small < recent / 5);
  const again = V.expectedViews({ preset: "recent", subs: 20000, y: 30000, moment: { n: 1, wins: 1 }, sameKindDays: 2 }, luck()).total;
  assert.ok(again < recent, "the same kind of video two days later gets fewer views");
  const announced = V.expectedViews({ preset: "recent", subs: 20000, y: 30000, moment: { n: 1, wins: 1 }, announced: true }, luck()).total;
  assert.ok(announced > recent);
  const weak = V.expectedViews({ preset: "tutorial", subs: 20000, y: 0, rating: 50, pick: "flipreset" }, luck()).quality;
  const strong = V.expectedViews({ preset: "tutorial", subs: 20000, y: 0, rating: 95, pick: "flipreset" }, luck()).quality;
  assert.ok(strong > weak, "a better player's tutorial convinces more");
  for (const ever of [false, true]) {
    let sum = 0;
    for (let d = 0; d <= 80; d++) sum += V.dayShare(d, ever);
    assert.ok(Math.abs(sum - 1) < 1e-9, `shares add up to 1 (evergreen ${ever})`);
  }
  assert.ok(V.dayShare(0, false) > V.dayShare(0, true), "a normal video is watched sooner");
});

test("videos: a video grows day by day; its comments stay the same", () => {
  const v = V.makeVideo({ id: 1, preset: "title", title: "We won", date: "2026-03-10", subs: 10000, y: 0, moment: { kind: "major" } }, seq(0.5, 0.3, 0.7));
  assert.equal(v.cat, "champion");
  const d0 = V.grow(v);
  assert.equal(v.age, 0);
  assert.ok(d0.views > 0 && v.views === d0.views);
  for (let i = 0; i < 40; i++) V.grow(v);
  assert.ok(Math.abs(v.views - v.total) <= 40, "about all views are in after the curve");
  assert.ok(v.likes > 0 && v.comments > 0 && v.subs > 0);
  const randFor = (key) => {
    let h = 0;
    for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return () => ((h = (h * 1103515245 + 12345) >>> 0) % 1000) / 1000;
  };
  v.owner = "ikwy";
  const a = V.commentsOf(v, "en", randFor);
  const b = V.commentsOf(v, "en", randFor);
  assert.deepEqual(a, b);
  assert.ok(a.length > 0 && a.length <= 8);
  assert.ok(a.every((c) => c.text && c.name && !/\{\w+\}/.test(c.text)));
  assert.equal(V.payout(250000), 750);
});

// ---------------------------------------------------------------- streams

test("streams: a game becomes moments in order, ending on its score", () => {
  for (const [my, their, ot] of [[0, 10, false], [3, 2, true], [2, 3, true], [4, 4, false], [5, 1, false]]) {
    if (my === their) continue;
    const m = S.gameMoments({ my, their, overtime: ot }, seq(0.1, 0.9, 0.4, 0.6, 0.2));
    assert.equal(m[0].trigger, "kickoff");
    const last = m[m.length - 1];
    assert.equal(X.baseOf(last.trigger), my > their ? "win" : "loss");
    assert.equal(last.my, my);
    assert.equal(last.their, their);
    const goals = m.filter((x) => X.GOALS.has(x.trigger));
    assert.equal(goals.length, my + their, `${my}:${their}`);
    if (ot) {
      const i = m.findIndex((x) => x.trigger === "overtime");
      assert.ok(i > 0, "overtime comes");
      assert.equal(m[i].my, m[i].their, "level at the end of regulation");
    }
  }
  const crushed = S.gameMoments({ my: 0, their: 10 }, seq(0.5));
  assert.ok(crushed.some((x) => x.trigger === "bigDeficit"), "a 0:10 brings the big deficit");
  // goal draws and save draws alternate: two goals against, then two of ours
  const back = S.gameMoments({ my: 3, their: 2 }, seq(0.99, 0.99, 0.99, 0.99, 0.0, 0.99, 0.0, 0.99, 0.0, 0.99));
  assert.ok(back.some((x) => x.trigger === "comeback"), "0:2 to 2:2 is a comeback");
});

test("streams: more viewers, more chat; viewers and gains stay sane", () => {
  assert.ok(S.burstSize(5000, "goalFor", seq(0.5)) > S.burstSize(5, "goalFor", seq(0.5)));
  assert.ok(S.burstSize(1e7, "win", seq(0.9)) <= 10, "a big chat never floods the page");
  assert.ok(S.idleSize(5000, seq(0.5)) >= S.idleSize(50, seq(0.5)));
  const lines = S.chatFor({ trigger: "bigDeficit", viewers: 2000, lang: "en", vars: { name: "ikwy", score: "0:10" } }, seq(0.1, 0.3, 0.5, 0.7));
  assert.ok(lines.length >= 2 && lines.every((l) => l.name && l.text));
  assert.ok(S.moveViewers(10, "loss", seq(0), 8) >= 8, "never below the floor");
  assert.ok(S.startViewers({ followers: 100000, y: 50000 }, seq(0.5)) > S.startViewers({ followers: 100, y: 0 }, seq(0.5)));
  const g = S.gains("win", 1000, seq(0.5));
  assert.ok(g.follows > 0 && g.subs >= 0);
  const sum = S.summary({ title: "x", date: "2026-03-10", sumViewers: 3000, samples: 3, peak: 1500, games: 2, wins: 1, follows: 40, subs: 5 });
  assert.equal(sum.avg, 1000);
  assert.ok(sum.revenue >= 5 * S.SUB_DOLLARS);
});

// ---------------------------------------------------------------- the Twitch chat

/** a seeded random source like ctx.career.rand (the tests need many varied draws) */
const seeded = (key) => {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return (h % 100000) / 100000;
  };
};

test("chat texts: both languages for every role, visit and slot; no sharp s", () => {
  for (const role of X.ROLES) {
    assert.ok(X.ROLE_WEIGHT[role], `weights for ${role}`);
    for (const [k, set] of Object.entries(X.ROLE_CHAT[role] || {})) {
      assert.ok(X.CHAT_TRIGGERS.includes(k), `${role}.${k} is a trigger`);
      assert.ok(set.de.length && set.en.length, `${role}.${k} in both languages`);
    }
  }
  for (const set of [...Object.values(X.VISIT), ...Object.values(X.SLOTS)]) assert.ok(set.de.length >= 3 && set.en.length >= 3);
  for (const l of X.allChatTexts()) assert.ok(!l.includes("ß"), l);
  assert.ok(X.CHAT.idle.de.length >= 40 && X.CHAT.idle.en.length >= 40, "a big pool for the chatter between games");
});

test("chat texts: pick leaves out lines with unknown facts, fills slots, and never repeats in a stream", () => {
  const rand = seeded("pick");
  // a ranked game: no opponent known, so no line names one
  for (let i = 0; i < 40; i++) assert.ok(!/\{|undefined/.test(X.pick(X.CHAT, "goalAgainst", "en", rand, { vars: { name: "ikwy", score: "0:1" } })));
  const used = new Set();
  const seen = new Set();
  let empty = 0;
  for (let i = 0; i < 400; i++) {
    const line = X.pick(X.CHAT, "kickoff", "de", rand, { vars: { name: "ikwy" }, used });
    if (!line) {
      empty++;
      continue;
    }
    assert.ok(!seen.has(X.lineKey(line)), `said twice: ${line}`);
    seen.add(X.lineKey(line));
  }
  assert.ok(seen.size > X.CHAT.kickoff.de.length, "used lines come back with a start or an end");
  assert.ok(empty > 0, "when every shape is used, the chat says nothing rather than repeat");
  assert.equal(X.lineKey("clip it 🔥"), X.lineKey("Clip it!"), "emoji and punctuation do not make a new line");
  const idle = X.pick(X.CHAT, "idle", "en", seeded("slots"), { vars: { name: "ikwy" }, used: new Set() });
  assert.ok(idle && !/\{(place|thing|car|mech)\}/.test(idle), idle);
  assert.ok(!X.chatPack("en", { name: "ikwy" }).idle.some((l) => /\{/.test(l)), "the BakkesMod pack has no open slots");
  for (let i = 0; i < 200; i++) assert.match(X.chatName(rand), /^[a-z0-9_]+$/);
});

test("chat: every goal has its own moment: lead, equaliser, lost lead, overtime winner, shutout, series", () => {
  assert.equal(S.goalTrigger(true, 1, 0), "goalFor");
  assert.equal(S.goalTrigger(true, 2, 1), "goAhead");
  assert.equal(S.goalTrigger(true, 1, 1), "equalize");
  assert.equal(S.goalTrigger(true, 2, 2, { wasBehind: true }), "comeback");
  assert.equal(S.goalTrigger(true, 4, 1), "bigLead");
  assert.equal(S.goalTrigger(true, 3, 2, { ot: true }), "otWinner");
  assert.equal(S.goalTrigger(false, 0, 1), "goalAgainst");
  assert.equal(S.goalTrigger(false, 1, 1), "theyLevel");
  assert.equal(S.goalTrigger(false, 0, 3), "bigDeficit");
  assert.equal(S.goalTrigger(false, 2, 3, { ot: true }), "otLoser");
  assert.equal(S.resultTrigger(3, 0), "shutout");
  assert.equal(S.resultTrigger(1, 0), "win");
  assert.equal(S.resultTrigger(1, 2), "loss");
  assert.equal(S.seriesTrigger(1, 0, 1), null, "a single game is no series");
  assert.equal(S.seriesTrigger(1, 0, 3), "seriesPointFor");
  assert.equal(S.seriesTrigger(0, 1, 3), "seriesPointAgainst");
  assert.equal(S.seriesTrigger(1, 1, 5), null);
  assert.equal(S.seriesTrigger(3, 1, 5), "seriesWin");
  assert.equal(S.seriesTrigger(1, 2, 3), "seriesLoss");
  const ot = S.gameMoments({ my: 3, their: 2, overtime: true }, seeded("ot"));
  assert.deepEqual(ot.slice(-2).map((x) => x.trigger), ["otWinner", "win"]);
  for (const k of ["goAhead", "equalize", "theyLevel", "otWinner", "otLoser", "shutout", "seriesWin", "seriesLoss"]) assert.ok(X.CHAT[k], k);
  assert.ok(S.gains("shutout", 1000, seq(0.5)).follows >= S.gains("win", 1000, seq(0.5)).follows, "a shutout counts as a win");
});

test("chat: the regulars are the same people every stream, each with a role and badges", () => {
  const small = S.regulars(seeded("tw:regulars:player:10"), 50);
  const again = S.regulars(seeded("tw:regulars:player:10"), 50);
  const big = S.regulars(seeded("tw:regulars:player:10"), 500000);
  assert.deepEqual(small, again, "the same channel, the same regulars");
  assert.ok(big.length > small.length, "a bigger channel has more regulars");
  assert.deepEqual(big.slice(0, small.length), small, "and the first ones stay");
  assert.deepEqual(big.slice(0, 5).map((r) => r.role), ["mod", "hype", "backseat", "troll", "lurker"]);
  assert.ok(big[0].badges.includes("mod") && big[1].badges.includes("vip"));
  assert.equal(new Set(big.map((r) => r.name)).size, big.length);
  assert.notDeepEqual(S.regulars(seeded("tw:regulars:player:11"), 50), small, "another channel, other people");
  // the lurker hardly writes, the backseater loves a goal against
  assert.ok(S.roleWeight("lurker", "goalFor") < S.roleWeight("hype", "goalFor"));
  assert.ok(S.roleWeight("backseat", "goalAgainst") > S.roleWeight("hype", "goalAgainst"));
});

test("chat: a long stream never repeats a line, a chatter never says the same twice in a row", () => {
  const rand = seeded("long stream");
  const cast = S.regulars(seeded("cast"), 20000);
  const used = new Set();
  const visitors = [{ id: "creator:x", name: "SomeCreator", badges: ["verified"], left: 3 }];
  const all = [];
  const moments = ["start", ...Array(60).fill("idle")];
  for (let g = 0; g < 8; g++) moments.push("matchup", ...S.gameMoments({ my: g % 3, their: (g + 1) % 4 }, rand).map((m) => m.trigger), ...Array(30).fill("idle"));
  for (const trigger of moments) {
    for (const l of S.chatFor({ trigger, viewers: 3000, lang: "en", vars: { name: "ikwy", opp: "Bravo", oppStar: "Zed", mate: "Kai", score: "1:0" }, used, cast, visitors }, rand)) all.push(l);
  }
  assert.ok(all.length > 300, `a busy chat (${all.length} lines)`);
  const keys = all.map((l) => X.lineKey(l.text));
  assert.equal(new Set(keys).size, keys.length, "no line twice in one stream");
  const last = new Map();
  for (const l of all) {
    assert.notEqual(last.get(l.name), l.text, `${l.name} said "${l.text}" twice in a row`);
    last.set(l.name, l.text);
    assert.ok(Array.isArray(l.badges));
  }
  const names = new Set(all.map((l) => l.name));
  assert.ok(cast.filter((r) => r.role !== "lurker").every((r) => names.has(r.name)), "the regulars write");
  assert.ok(all.some((l) => l.badges.includes("mod")) && all.some((l) => l.badges.includes("sub")));
  assert.ok(all.some((l) => l.name === "SomeCreator" && l.badges.includes("verified")), "the visitor speaks");
  assert.equal(visitors[0].left, 0, "and only as often as planned");
  const lurks = all.filter((l) => l.name === cast[4].name).length;
  const hypes = all.filter((l) => l.name === cast[1].name).length;
  assert.ok(lurks < hypes, `the lurker writes less (${lurks} vs ${hypes})`);
});

test("chat: pros and creators drop by more with more viewers and a bigger name", () => {
  const p = (viewers, fame, level) => S.visitChance({ viewers, fame, level });
  assert.ok(p(5000, 1e6) > p(20, 100));
  assert.ok(p(100, 1e6) > p(100, 10));
  assert.equal(p(5000, 1e6, "off"), 0);
  assert.ok(p(100, 1000, "often") > p(100, 1000, "normal") && p(100, 1000, "normal") > p(100, 1000, "rare"));
  assert.equal(S.visitChance({ viewers: 10, fame: 10, here: S.visitorsMax(10) }), 0, "a stream has a few visitors at most");
  assert.ok(S.visitChance({ viewers: 100, fame: 100, boost: 6 }) > p(100, 100), "right after a game more likely");
  const pool = [
    { id: "a", name: "Small", kind: "creator", reach: 1000 },
    { id: "b", name: "Huge", kind: "pro", reach: 5000000 },
  ];
  const share = (fame) => {
    const r = seeded(`visit:${fame}`);
    let huge = 0;
    for (let i = 0; i < 500; i++) if (S.pickVisitor(pool, r, { fame }).id === "b") huge++;
    return huge;
  };
  assert.ok(share(1e7) > share(10), "a bigger streamer draws bigger names");
  assert.equal(S.pickVisitor(pool, seeded("x"), { seen: ["a", "b"] }), null, "nobody comes twice");
});

test("chat: the match report brings the MVP, a hat trick and the saves", () => {
  const report = (you, other) => ({ score: [4, 2], players: [{ name: "Me", team: 0, you: true, ...you }, { name: "Kai", team: 0, score: 300 }, { name: "Bot", team: 1, score: 900, ...other }] });
  assert.deepEqual(S.reportMoments(report({ score: 800, goals: 3, saves: 4 })).map((m) => m.trigger), ["mvp", "hatTrick", "saves"]);
  const other = S.reportMoments(report({ score: 100, goals: 1, saves: 0 }));
  assert.deepEqual(other, [{ trigger: "mvpOther", vars: { mvp: "Kai" } }], "the MVP comes from the winning side");
  assert.deepEqual(S.reportMoments({ score: [1, 0], players: [{ name: "x", team: 0 }] }), [], "not the user's match");
});

// ---------------------------------------------------------------- the social media manager

test("pr: tiers, kinds and texts", () => {
  assert.equal(PR.effectOf(0), null);
  const one = PR.effectOf(1, {});
  assert.equal(one.kinds.results, true);
  assert.equal(one.kinds.videos, false, "videos from tier II");
  const three = PR.effectOf(3, { results: false });
  assert.equal(three.kinds.results, false, "switched off by the user");
  assert.equal(three.calm, true);
  assert.deepEqual(PR.TIERS.map((x) => x.reach), [0.05, 0.1, 0.18], "the same as the staff role");
  const staffRole = require("../core/plugins/staff/roles").BY_KEY.get("social_media");
  assert.deepEqual(staffRole.tiers.map((x) => x.reach), PR.TIERS.map((x) => x.reach), "staff and Social Hub agree");
  assert.equal(PR.milestonePassed(9000, 26000), 25000);
  assert.equal(PR.milestonePassed(26000, 27000), 0);
  assert.equal(PR.candidates, undefined, "no own hiring here: he is hired in the staff");
  const ps = require("../core/plugins/player-staff/model");
  assert.deepEqual(ps.EFFECT.social.reach, PR.TIERS.map((x) => x.reach), "player staff and Social Hub agree");
  const text = PR.postText("win", "de", seq(0), { opp: "NiP", score: "3:1" });
  assert.ok(/NiP/.test(text) && /3:1/.test(text), text);
  assert.ok(!/\{/.test(PR.postText("title", "en", seq(0.5), { event: "Worlds" })));
});

// ---------------------------------------------------------------- main

test("main: the user's channels are made once and follow Y every day; view and service", async () => {
  const main = loadMain(DIR);
  const state = main.newCareer();
  state.players[0].followers = 5000;
  state.teams[0].followers = 20000;
  let v = await main.invoke("view", {});
  assert.equal(v.ok, true);
  assert.equal(v.career, "player");
  assert.equal(v.me.name, "You");
  assert.equal(v.me.reach.y, 5000);
  const subs = v.youtube.subs;
  assert.ok(subs > 0);
  state.players[0].followers = 6000;
  main.emit("game:day-advanced", { state });
  v = await main.invoke("view", {});
  assert.equal(v.youtube.subs, subs + 220, "a part of the new Y followers came to YouTube");
  assert.ok(v.ranking.players.rows.some((r) => r.me) || v.ranking.players.mine, "the user is in the ranking");
  assert.ok(Array.isArray(v.top.youtube) && v.top.youtube.length <= 5);
  const svc = main.services.get("creator-hub");
  assert.deepEqual(svc.reach(state), v.me.reach);
  assert.ok(svc.chatPack("de", { name: "You" }).win.length > 0);
  assert.deepEqual(main.snapshot(state).reach, v.me.reach);
});

test("main: in a manager career the channels are the club's", async () => {
  const main = loadMain(DIR, { careerType: "manager" });
  const state = main.newCareer();
  state.teams[0].followers = 40000;
  const v = await main.invoke("view", {});
  assert.equal(v.career, "manager");
  assert.equal(v.me.kind, "club");
  assert.equal(v.me.name, "Your Team");
  assert.equal(v.me.reach.y, 40000);
  assert.ok(v.ranking.clubs.rows.some((r) => r.me));
});

test("main: upload a video, one a day; it grows, is paid at the start of the month", async () => {
  const main = loadMain(DIR);
  const state = main.newCareer({ currentDate: "2026-03-10" });
  state.players[0].followers = 30000;
  state.players[0].awards = [{ kind: "mvp", event: "Open 4", date: "2026-03-01" }];
  state.events = [{ id: 7, name: "Open 4", kind: "open", startDate: "2026-02-28", endDate: "2026-03-09", slots: [{ teamA: 1, teamB: 2 }] }];
  state.fixtures = [{ id: 1, eventId: 7, stage: "final", homeId: 1, awayId: 2, date: "2026-03-01", played: true, homeWins: 3, awayWins: 1 }];
  let v = await main.invoke("view", {});
  const p = Object.fromEntries(v.youtube.presets.map((x) => [x.id, x]));
  assert.equal(p.recent.ok, true, "the final counts as a series");
  assert.equal(p.title.ok, true, "a won final is a title");
  assert.equal(p.mvp.ok, true);
  assert.equal(p.vlog.ok, true);
  const pre = await main.invoke("yt.preview", { preset: "title" });
  const r = await main.invoke("yt.upload", { preset: "title", announce: true });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.video.title, pre.title, "the preview shows the title the video gets");
  assert.match(r.video.title, /Open 4/);
  assert.ok(r.video.views > 0);
  assert.ok(main.career.post.some((x) => x.mine && /Open 4/.test(x.text)), "announced on Y");
  const again = await main.invoke("yt.upload", { preset: "qa" });
  assert.equal(again.ok, false, "one video a day");
  const bad = await main.invoke("yt.upload", { preset: "rival" });
  assert.equal(bad.ok, false);
  v = await main.invoke("view", {});
  assert.equal(v.youtube.videos, 1);
  assert.equal(v.youtube.canUpload, false);
  const views0 = v.youtube.list[0].views;
  // the next days: more views; then a new month pays them
  const wallet = state.wallet.balance;
  for (const d of ["2026-03-11", "2026-03-12", "2026-04-01"]) {
    state.currentDate = d;
    main.emit("game:day-advanced", { state });
  }
  v = await main.invoke("view", {});
  assert.ok(v.youtube.list[0].views > views0);
  assert.equal(v.youtube.canUpload, true);
  assert.ok(state.wallet.balance > wallet, "YouTube paid");
  assert.ok(main.career.mail.some((m) => /YouTube/.test(m.title)));
  const detail = await main.invoke("yt.video", { id: r.video.id });
  assert.equal(detail.ok, true);
  assert.ok(Array.isArray(detail.comments));
});

test("main: a stream covers the team's next game, the chat reacts, it ends with a summary and pays", async () => {
  const main = loadMain(DIR);
  const state = main.newCareer({ currentDate: "2026-03-10" });
  state.players[0].followers = 20000;
  // an old game: the stream must not count it
  state.fixtures = [{ id: 1, homeId: 1, awayId: 2, date: "2026-03-01", played: true, homeWins: 1, awayWins: 0, games: [{ homeGoals: 2, awayGoals: 1 }] }];
  const live = await main.invoke("tw.live", { title: "Matchday!" });
  assert.equal(live.ok, true, live.error);
  assert.equal(live.live.title, "Matchday!");
  assert.ok(live.live.viewers >= 3);
  assert.equal((await main.invoke("tw.live", {})).ok, false, "one stream at a time");
  assert.equal(main.services.get("creator-hub").live(state).title, "Matchday!");
  assert.ok(main.snapshot(state).live, "the LIVE pill knows");
  // the team loses a game 0:10 while live
  state.fixtures.push({ id: 2, homeId: 2, awayId: 1, date: "2026-03-10", played: false, games: [{ homeGoals: 10, awayGoals: 0 }] });
  main.emit("game:match-finished", { state, ok: true });
  const t1 = await main.invoke("tw.tick", { since: 0 });
  assert.equal(t1.live.games, 1, "the new game, not the old one");
  assert.equal(t1.live.wins, 0);
  const texts = t1.live.chat.map((l) => l.text).join(" | ");
  assert.ok(t1.live.chat.length > 3, texts);
  // a ranked game too
  main.emit("ranked:game", { mode: 2, won: true });
  const t2 = await main.invoke("tw.tick", { since: t1.live.seq });
  assert.equal(t2.live.games, 2);
  assert.ok(t2.live.chat.every((l) => l.id > t1.live.seq), "only new lines");
  // the next day: the stream ends by itself with a mail
  const followers = (await main.invoke("view", {})).twitch.followers;
  state.currentDate = "2026-03-11";
  main.emit("game:day-advanced", { state });
  const v = await main.invoke("view", {});
  assert.equal(v.twitch.live, null);
  assert.equal(v.twitch.streams, 1);
  assert.equal(v.twitch.last[0].games, 2);
  assert.ok(v.twitch.followers >= followers);
  assert.ok(main.career.mail.some((m) => /Stream/.test(m.title)));
  assert.equal(main.services.get("creator-hub").live(state), null);
  // the month ends: subs and ads are paid
  const wallet = state.wallet.balance;
  const subs = v.twitch.subs;
  state.currentDate = "2026-04-01";
  main.emit("game:day-advanced", { state });
  if (subs > 0) assert.ok(state.wallet.balance > wallet, "Twitch paid");
  // ending by hand, with a raid
  const again = await main.invoke("tw.live", {});
  assert.equal(again.ok, true);
  const raidTo = v.twitch.raidTargets[0];
  const end = await main.invoke("tw.end", { raid: raidTo ? raidTo.id : null });
  assert.equal(end.ok, true);
  if (raidTo) assert.equal(end.summary.raided.name, raidTo.name);
  assert.equal((await main.invoke("tw.end", {})).ok, false, "not live any more");
});

test("main: LIVE in Rocket League: live goals make the chat react, the game is not gone through twice, the overlay is sent", async () => {
  const main = loadMain(DIR);
  const state = main.newCareer({ currentDate: "2026-03-10" });
  state.fixtures = [];
  const sent = [];
  let alive = true;
  main.services.set("bm-plugin", { state: () => ({ alive }), send: (cmd, p) => (sent.push({ cmd, p }), true) });
  assert.equal((await main.invoke("tw.live", { title: "Ranked 🔥 grind" })).ok, true);
  const api = main.instance;
  // the hub's match in Rocket League: 0:3, then 3:3, overtime, 4:3
  api.onScore({ start: true, my: 0, their: 0 });
  for (const [my, their] of [[0, 1], [0, 2], [0, 3], [1, 3], [2, 3], [3, 3]]) api.onScore({ my, their });
  api.onScore({ my: 3, their: 3, ot: true });
  api.onScore({ my: 4, their: 3, ot: true, ended: true });
  const t = await main.invoke("tw.tick", { since: 0 });
  assert.equal(t.live.games, 1);
  assert.equal(t.live.wins, 1);
  const kinds = new Set(t.live.chat.map((l) => l.kind));
  for (const k of ["kickoff", "goalAgainst", "comeback", "overtime", "win"]) assert.ok(kinds.has(k) || t.live.chat.length >= 40, `the chat reacted: ${k}`);
  // the result comes in: not gone through again
  state.fixtures.push({ id: 5, homeId: 1, awayId: 2, date: "2026-03-10", played: true, homeWins: 1, awayWins: 0, games: [{ homeGoals: 4, awayGoals: 3, overtime: true }] });
  main.emit("game:match-finished", { state, ok: true });
  const t2 = await main.invoke("tw.tick", { since: t.live.seq });
  assert.equal(t2.live.games, 1, "counted once");
  // the overlay: on, no emoji, the settings
  api.beat();
  const last = sent.filter((x) => x.cmd === "stream").pop();
  assert.ok(last && last.p.on, "sent while Rocket League runs");
  assert.equal(last.p.title, "Ranked grind");
  assert.equal(last.p.overlay.position, "top-left");
  assert.ok(last.p.lines.length > 0 && last.p.lines.every((l) => !/[\u{1F000}-\u{1FAFF}]/u.test(l.text)));
  // Rocket League closed: nothing piles up; the stream ends: off at once
  alive = false;
  const before = sent.length;
  api.beat();
  assert.equal(sent.length, before);
  assert.equal((await main.invoke("tw.end", {})).ok, true);
  assert.deepEqual(sent[sent.length - 1], { cmd: "stream", p: { on: false } });
  api.deactivate();
});

test("main: a player's social media manager comes from the player staff; he posts results, announces videos", async () => {
  const main = loadMain(DIR);
  const state = main.newCareer({ currentDate: "2026-03-10" });
  state.wallet = { balance: 5000 };
  state.players[0].followers = 9000;
  state.fixtures = [{ id: 1, eventId: 7, stage: "group", homeId: 1, awayId: 2, date: "2026-03-01", played: true, homeWins: 2, awayWins: 0, games: [] }];
  let v = await main.invoke("view", {});
  assert.equal(v.pr.who, null);
  assert.equal(v.pr.staff, false, "no player staff: nothing to hire him with");
  assert.deepEqual(main.actions().filter((a) => /^pr\.(hire|fire)$/.test(a)), [], "no hiring here");
  // the player staff (Team → Staff) has him: one system
  let member = null;
  main.services.set("player-staff", {
    member: (role) => (role === "social" ? member : null),
    effect: (role, which) => (role === "social" && which === "reach" && member ? 0.12 : 0),
    adopt: () => false,
  });
  v = await main.invoke("view", {});
  assert.equal(v.pr.staff, true);
  assert.equal(v.pr.tiers.length, 3, "what each tier does, for the hint to the staff");
  member = { name: "Livia Duarte", tier: 2, role: "social", wage: 300, since: "2026-03-10" };
  v = await main.invoke("view", {});
  assert.equal(v.pr.who.name, "Livia Duarte");
  assert.equal(v.pr.who.reach, 0.12, "his reach is the staff's effect (strength setting and his mood)");
  assert.equal(v.pr.who.wage, 300);
  main.emit("game:day-advanced", { state });
  // an old series is not posted; a new one is
  const posts = main.career.post.length;
  state.fixtures.push({ id: 2, eventId: 7, stage: "final", homeId: 2, awayId: 1, date: "2026-03-10", played: true, homeWins: 1, awayWins: 3, games: [] });
  state.events = [{ id: 7, name: "Open 4", kind: "open", startDate: "2026-03-08", endDate: "2026-03-10", slots: [] }];
  main.emit("game:match-finished", { state, ok: true });
  assert.equal(main.career.post.length, posts + 1, "one post for the new series");
  assert.ok(/Open 4/.test(main.career.post[main.career.post.length - 1].text), "a won final is a title post");
  main.emit("game:match-finished", { state, ok: true });
  assert.equal(main.career.post.length, posts + 1, "never twice");
  // a video is announced by him (tier II)
  const up = await main.invoke("yt.upload", { preset: "qa" });
  assert.equal(up.ok, true, up.error);
  assert.equal(main.career.post.length, posts + 2, "the video announced");
  // a follower milestone
  state.players[0].followers = 26000;
  state.currentDate = "2026-03-11";
  main.emit("game:day-advanced", { state });
  assert.ok(main.career.post.some((x) => /25K/.test(x.text)), "25K milestone");
  // his wage is the staff's: nothing paid here on the 1st
  state.currentDate = "2026-04-01";
  main.emit("game:day-advanced", { state });
  assert.ok(!main.career.money.some((m) => /social media/i.test(m.note)), "no second wage");
  // the staff page shows his posts
  const sm = main.services.get("creator-hub").socialManager(state);
  assert.equal(sm.name, "Livia Duarte");
  assert.ok(sm.log.length >= 3 && sm.log[0].text);
  // let go in the staff: he stops
  member = null;
  assert.equal((await main.invoke("view", {})).pr.who, null);
  // switching a kind off
  assert.equal((await main.invoke("pr.prefs", { id: "videos", on: false })).ok, true);
  assert.equal((await main.invoke("view", {})).pr.kinds.find((k) => k.id === "videos").on, false);
});

test("main: a manager hired in the Social Hub before 0.3.0 moves to the player staff once", async () => {
  const main = loadMain(DIR);
  const state = main.newCareer({ currentDate: "2026-03-10" });
  await main.invoke("view", {});
  main.ctx.store.get(state).pr.own = { name: "Finn Kovac", tier: 3, since: "2026-01-04", paidMonth: "2026-03" };
  const adopted = [];
  let member = null;
  let open = false;
  main.services.set("player-staff", {
    member: (role) => (role === "social" ? member : null),
    effect: () => 0,
    adopt: (q) => {
      if (!open) return false;
      adopted.push(q);
      member = { name: q.name, tier: q.tier, role: q.role, wage: 600, since: q.since };
      return true;
    },
  });
  let v = await main.invoke("view", {});
  assert.equal(v.pr.who, null, "the player staff is off: he waits in the save");
  open = true;
  v = await main.invoke("view", {});
  assert.deepEqual(adopted, [{ role: "social", name: "Finn Kovac", tier: 3, since: "2026-01-04" }]);
  assert.equal(v.pr.who.name, "Finn Kovac");
  assert.equal(v.pr.who.reach, PR.TIERS[2].reach, "the tier's reach when the staff gives none");
  await main.invoke("view", {});
  assert.equal(adopted.length, 1, "once");
});

// ---------------------------------------------------------------- the page

function viewData() {
  const me = { kind: "player", id: 10, name: "You", handle: "you", club: "Your Team", verified: false, reach: { y: 5000, youtube: 900, twitch: 400 }, total: 6300 };
  const row = (rank, name, extra) => ({ kind: "player", id: rank, name, team: "Rivals", rank, reach: { y: 1000, youtube: 10, twitch: 5 }, total: 1015, score: 1015, verified: false, ...extra });
  const set = { by: "total", rows: [row(1, "Star"), row(2, "Mid")], mine: { ...row(9, "You"), me: true }, count: 9 };
  return {
    ok: true,
    career: "player",
    date: "2026-01-10",
    me,
    y: { followers: 5000, posts: 3, feed: [{ id: 1, kind: "player", authorId: 20, name: "Other", handle: "other", text: "gg ez", date: "2026-01-09", likes: 3, reposts: 1, replies: 0, views: 40 }] },
    youtube: { subs: 900, views: 0, videos: 0, earned: 0, unpaid: 0, canUpload: true, list: [], presets: [{ id: "recent", name: "My latest games", ok: true, need: "", pick: null, cat: "gameplay", icon: "play" }, { id: "custom", name: "Your own video", ok: true, need: "", pick: null, cat: "gameplay", icon: "play" }] },
    twitch: { followers: 400, subs: 0, streams: 0, earned: 0, unpaid: 0, live: null, last: [], raidTargets: [] },
    pr: { who: null, kinds: [], log: [], tiers: [], staff: null },
    ranking: { players: set, clubs: { ...set, rows: [] }, creators: { ...set, rows: [] } },
    top: { youtube: [row(1, "Tuber")], twitch: [row(1, "Streamer")] },
  };
}

test("the page: replaces the game's Socials tab; profile, Y feed, channel switch, All channels", async () => {
  const calls = [];
  const win = loadWindow(DIR, {
    language: "en",
    invoke: async (action, payload) => {
      calls.push({ action, payload });
      return viewData();
    },
  });
  try {
    win.ctx.game.snapshot = () => ({ career: { mode: "player" }, rlcCore: { plugins: {} } });
    const tab = win.tabs.get("creator-hub.hub");
    assert.ok(tab, "the tab is there");
    assert.equal(tab.replaces, "hub.socials");
    assert.equal(tab.section, "career");
    let page = win.render("creator-hub.hub");
    await new Promise((r) => setImmediate(r));
    assert.match(text(page), /You/);
    assert.match(text(page), /5K/, "Y followers on the profile card");
    assert.match(text(page), /gg ez/, "the Y feed");
    assert.match(text(page), /Create post/);
    assert.match(text(page), /All channels/);
    assert.match(text(page), /Star/);
    // YouTube
    win.click(byKey(page, "creator-hub.hub/switch/youtube")[0]);
    page = win.render("creator-hub.hub");
    await new Promise((r) => setImmediate(r));
    assert.match(text(page), /Subscribers/);
    assert.match(text(page), /Tuber/);
    assert.match(text(page), /Upload video/);
    assert.match(text(page), /No videos yet/);
    // All channels, big
    win.click(byKey(page, "creator-hub.hub/ranking/all")[0]);
    page = win.render("creator-hub.hub");
    await new Promise((r) => setImmediate(r));
    assert.match(text(page), /9 channels/);
    assert.ok(calls.some((c) => c.action === "view" && c.payload && c.payload.limit === 50));
  } finally {
    win.leave();
    win.restore();
  }
});

test("covers count identical parties within the last five and ten games", () => {
  const duo = { key: "1,2", names: ["Me", "A"] };
  const trio = { key: "1,2,3", names: ["Me", "A", "B"] };
  const other = { key: "1,4", names: ["Me", "C"] };
  const facts = videoFacts({ rank: "Supersonic Legend", games: [null, duo, other, null, duo] });
  assert.equal(V.cover("ranked", facts).image, "duopreview");
  assert.equal(V.titleFor("ranked", facts, {}, "en", () => .99), "Can two pros lose at Supersonic Legend?");
  assert.equal(V.cover("custom", facts, "gameplay").image, "solopreview");
  assert.equal(V.cover("custom", facts, "tutorial").image, "guidepreview");
  assert.match(V.cover("custom", facts, "vlog").image, /^rlcsarena[123]$/);
  assert.match(V.cover("custom", facts, "question").image, /^talk[12]$/);
  facts.games.unshift(null);
  assert.equal(V.cover("ranked", facts).image, "solopreview");
  facts.games = [trio, null, null, null, null, trio, trio, null, null, trio];
  assert.equal(V.cover("ranked", facts).image, "triopreview");
  facts.games.pop();
  assert.equal(V.cover("ranked", facts).image, "solopreview");
});

test("ranked covers keep actual party members and the logo at upload", async () => {
  const main = loadMain(DIR);
  const state = main.newCareer();
  const me = state.players.find((p) => p.id === state.userPlayerId);
  const team = state.teams.find((t) => t.id === me.teamId);
  team.logo = "test.png";
  state.players.push({ id: 901, name: "X", teamId: team.id }, { id: 902, name: "Y", teamId: 99 });
  const game = (...party) => main.emit("ranked:game", { mode: party.length + 1, party });
  const cover = async (id) => (await main.invoke("view", {})).youtube.presets.find((p) => p.id === id).cover;
  game(901);
  game(901);
  game();
  const r = await main.invoke("yt.upload", { preset: "gameplay" });
  assert.equal(r.ok, true, r.error);
  assert.deepEqual([...r.video.cover.names], [me.name, "X"]);
  assert.equal(r.video.cover.logo, team.logo);
  game(901, 902);
  game(902, 901);
  const trio = await cover("ranked");
  assert.deepEqual([...trio.names], [me.name, "Y", "X"]);
  assert.ok(!trio.logo);
  state.players.find((p) => p.id === 901).name = "Changed";
  assert.equal((await main.invoke("view", {})).youtube.list[0].cover.names[1], "X");
});

test("tournament covers use the actual away lines and skip benched series", async () => {
  const main = loadMain(DIR);
  const state = main.newCareer();
  const me = state.players.find((p) => p.id === state.userPlayerId);
  state.players.push(...["X", "Y", "Reserve"].map((name, i) => ({ id: 901 + i, name, teamId: me.teamId })));
  const fixture = { played: true, homeId: 99, awayId: me.teamId, date: state.currentDate, awayWins: 3, homeWins: 0,
    rlcEvent: { owner: "tournaments", name: "Cup", stage: "final" } };
  const game = (id) => ({ awayLines: [{ id: 901 }, { id }, { id: 902 }] });
  state.fixtures = [{ ...fixture, games: [game(903)] }, { ...fixture, games: [game(me.id)] }];
  const yt = (await main.invoke("view", {})).youtube;
  for (const id of ["recent", "title"]) {
    const p = yt.presets.find((x) => x.id === id);
    assert.ok(p.ok);
    assert.deepEqual([...p.cover.names], [me.name, "X", "Y"]);
  }
});

test("own video switches scenery without changing the category", async () => {
  for (const [cat, background, image] of [["question", "vlog", "rlcsarena1"], ["vlog", "question", "talk1"], ["gameplay", "question", "solopreview"]]) {
    const main = loadMain(DIR);
    main.newCareer();
    const result = await main.invoke("yt.upload", { preset: "custom", title: "Test", cat, background });
    assert.equal(result.video.cat, cat);
    assert.equal(result.video.cover.image, image);
    assert.equal((await main.invoke("view", {})).youtube.list[0].cover.image, image);
  }
});

test("Ranked grind uses the most frequent lobby in five games and the last on ties", async () => {
  const main = loadMain(DIR);
  main.newCareer();
  const play = (lobbyTier) => main.emit("ranked:game", { mode: 2, lobbyTier, won: true });
  const icon = async () => (await main.invoke("view", {})).youtube.presets.find((p) => p.id === "ranked").cover.rankIcon;
  [18, 21, 18, 21].forEach(play);
  assert.equal(await icon(), "supersonic-legend");
  play(19);
  assert.equal(await icon(), "grand-champion-2");
  play(21);
  play(17);
  assert.equal(await icon(), "supersonic-legend");
  const result = await main.invoke("yt.upload", { preset: "ranked" });
  assert.match(result.video.title, /Supersonic Legend/);
  assert.equal(result.video.cover.rankIcon, "supersonic-legend");
  play(0);
  play(1);
  play(0);
  assert.equal(await icon(), "bronze-1");
  assert.equal((await main.invoke("view", {})).youtube.list[0].cover.rankIcon, "supersonic-legend");
});

test("ranked trio snapshots each plate's 3v3 rank, highest placed alternative or unranked", async () => {
  const main = loadMain(DIR);
  const state = main.newCareer();
  state.players.push({ id: 901, name: "X" }, { id: 902, name: "Y" });
  main.services.set("ranked", {
    userMmrs: () => ({ modes: { 3: { tier: 21, placed: false }, 2: { tier: 14, placed: true }, 1: { tier: 18, placed: true } } }),
    of: (id, mode) => id === 901 ? { tier: mode === 3 ? 0 : 21 } : null,
  });
  for (const party of [[901, 902], [902, 901]]) main.emit("ranked:game", { mode: 3, party, lobbyTier: 21 });
  const result = await main.invoke("yt.upload", { preset: "ranked" });
  const cover = result.video.cover;
  assert.deepEqual([...cover.names].slice(1), ["Y", "X"]);
  assert.deepEqual([...cover.rankIcons], ["grand-champion-1", "unranked", "bronze-1"]);
  assert.equal(cover.rankIcon, undefined);
  main.services.delete("ranked");
  assert.deepEqual([...(await main.invoke("view", {})).youtube.list[0].cover.rankIcons], [...cover.rankIcons]);
});

test("main: the Twitch chat: regulars come back, the opponent, the series and the report, visitors, badges in Rocket League", async () => {
  const main = loadMain(DIR);
  const state = main.newCareer({ currentDate: "2026-03-10" });
  state.players[0].followers = 400000;
  state.players.push({ id: 21, name: "Zed", teamId: 2, rating: 80, followers: 90000 });
  state.fixtures = [];
  const sent = [];
  main.services.set("bm-plugin", { state: () => ({ alive: true }), send: (cmd, p) => (sent.push({ cmd, p }), true) });
  main.settings.set("chatVisitors", "often");
  const api = main.instance;
  let since = 0;
  const read = async () => {
    const t = await main.invoke("tw.tick", { since });
    since = t.live.seq;
    return t.live.chat;
  };
  const stream = async (beats) => {
    const all = [];
    for (let i = 0; i < beats; i++) {
      api.beat();
      all.push(...(await read()));
    }
    return all;
  };

  assert.equal((await main.invoke("tw.live", { title: "one" })).ok, true);
  since = 0;
  const first = await stream(300);
  // a Bo3 of the team starts in Rocket League: the chat looks at the opponent
  state.fixtures.push({ id: 7, homeId: 1, awayId: 2, date: "2026-03-10", played: false, bestOf: 3, games: [], lineups: { 1: [10, 11], 2: [20, 21] } });
  const match = [];
  main.emit("game:match-starting", { state, args: [7] });
  match.push(...(await read()));
  for (const e of [{ start: true, my: 0, their: 0 }, { my: 1, their: 0 }, { my: 2, their: 0, ended: true }]) {
    api.onScore(e);
    match.push(...(await read()));
  }
  main.emit("bm:match-report", { team: 0, score: [2, 0], online: false, players: [{ name: "You", team: 0, you: true, score: 700, goals: 2, saves: 3 }, { name: "Mate", team: 0, score: 200 }, { name: "Zed", team: 1, score: 400 }] });
  match.push(...(await read()));
  const kinds = new Set(match.map((l) => l.kind));
  for (const k of ["matchup", "kickoff", "goalFor", "shutout", "seriesPointFor", "mvp", "saves"]) assert.ok(kinds.has(k), `the chat reacted: ${k} (${[...kinds].join(", ")})`);
  assert.ok(match.some((l) => /Rivals|Zed|1:0|2:0/.test(l.text)), "names and scores in the lines");
  const all1 = first.concat(match);
  const keys = all1.filter((l) => l.name).map((l) => X.lineKey(l.text));
  assert.equal(new Set(keys).size, keys.length, "no line twice in the stream");
  assert.ok(all1.some((l) => l.kind === "visitor" && (l.badges || []).includes("verified")), "a pro or creator dropped by");
  // Rocket League has no badge pictures: a text marker in front of the name
  api.beat();
  const shown = sent.filter((x) => x.cmd === "stream" && x.p.on).flatMap((x) => x.p.lines);
  assert.ok(shown.some((l) => /^\[(Verified|Mod|VIP|Sub)\] \S/.test(l.name)), "markers in the overlay");
  main.settings.set("overlayBadges", false);
  assert.ok(api.overlayPayload(state).lines.every((l) => !/^\[/.test(l.name)), "and none when switched off");
  assert.equal((await main.invoke("tw.end", {})).ok, true);

  // the next stream: the same regulars are back
  assert.equal((await main.invoke("tw.live", { title: "two" })).ok, true);
  since = 0;
  const second = await stream(300);
  const vip = (lines) => new Set(lines.filter((l) => (l.badges || []).includes("vip")).map((l) => l.name));
  assert.ok(vip(first).size === 1 && [...vip(first)][0] === [...vip(second)][0], "the same VIP regular in both streams");
  main.settings.set("chatVisitors", "off");
  assert.equal((await main.invoke("tw.end", {})).ok, true);
  assert.equal((await main.invoke("tw.live", { title: "three" })).ok, true);
  since = 0;
  assert.ok(!(await stream(200)).some((l) => (l.badges || []).includes("verified")), "no visitors when switched off");
  api.deactivate();
});
