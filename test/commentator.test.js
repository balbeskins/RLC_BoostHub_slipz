"use strict";

// The commentator: its lines, the director, the recap, the interviews, the wiring and the page.
// No process is started or stopped here: Rocket League and the hub are faked by the SDK's test helpers.

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const { loadMain, loadWindow, byKey, text } = require("../sdk/testing");
const D = require("../core/plugins/commentator/lines");
const E = require("../core/plugins/commentator/engine");

const DIR = path.join(__dirname, "..", "core", "plugins", "commentator");
const seq = (...v) => {
  let i = 0;
  return () => v[i++ % v.length];
};
/** a repeatable random source */
const randOf = (seed = 1) => {
  let h = seed >>> 0 || 1;
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
};
const holes = (s) => Array.from(String(s).matchAll(/\{(\w+)\}/g), (m) => m[1]).sort().join(",");

// ---------------------------------------------------------------- lines

test("lines: every caster kind, question and reaction in German and English, parallel, the same facts, no sharp s", () => {
  for (const [kind, set] of Object.entries(D.CASTER)) {
    assert.ok(set.who === "pbp" || set.who === "color", kind);
    assert.ok(set.de.length >= 2 && set.de.length === set.en.length, `${kind}: parallel lists`);
    set.de.forEach((de, i) => {
      assert.ok(!de.includes("ß"), de);
      assert.equal(holes(de), holes(set.en[i]), `${kind}:${i} names the same facts in both languages`);
    });
  }
  for (const who of ["player", "coach"]) {
    for (const [k, q] of Object.entries(D.QUESTIONS[who])) {
      for (const L of ["de", "en"]) {
        assert.equal(q[L][1].length, 3, `${who}.${k}: three answers`);
        assert.ok(![q[L][0], ...q[L][1]].some((x) => x.includes("ß")), `${who}.${k}`);
      }
      assert.equal(holes(q.de[0]), holes(q.en[0]), `${who}.${k}`);
    }
  }
  for (const set of Object.values(D.REACTIONS)) for (const l of set.de) assert.ok(!l.includes("ß"), l);
  const lines = Object.values(D.CASTER).reduce((n, s) => n + s.en.length, 0);
  assert.ok(lines >= 150, `lots of variety (${lines} lines)`);
});

test("pickLine: fits the known facts, never twice in a match, the last matches' lines come last", () => {
  const memo = E.newMemo();
  E.nextMatch(memo);
  const rand = randOf(3);
  const seen = new Set();
  for (let i = 0; i < D.CASTER.goal.en.length; i++) {
    const l = E.pickLine("goal", "en", { team: "Nova", opp: "Bravo", score: "1:0" }, memo, rand);
    if (!l) break;
    assert.ok(!seen.has(l.id), "not twice in one match");
    assert.ok(!/\{scorer\}|\{\w+\}/.test(l.text), "no unknown fact");
    seen.add(l.id);
  }
  assert.equal(E.pickLine("goal", "en", { team: "Nova", opp: "Bravo", score: "1:0" }, memo, rand), null, "every fitting line was said: silence, not a repeat");
  assert.ok(seen.size >= 4);
  // the next match: lines of the last one only when nothing fresh is left
  E.nextMatch(memo);
  const first = E.pickLine("opener", "en", { team: "Nova", opp: "Bravo", score: "1:0", scorer: "ikwy" }, memo, rand);
  E.nextMatch(memo);
  const again = E.pickLine("opener", "en", { team: "Nova", opp: "Bravo", score: "1:0", scorer: "ikwy" }, memo, rand);
  assert.notEqual(again.id, first.id, "a fresh line before last match's");
  assert.match(E.pickLine("opener", "de", { team: "Nova", opp: "Bravo", score: "1:0" }, memo, rand).text, /Nova/);
  // the memo forgets what is older than the window
  for (let i = 0; i <= E.MEMO_MATCHES + 1; i++) E.nextMatch(memo);
  assert.equal(Object.keys(memo.used).length, 0);
});

test("stakes: league < playoffs < decider < final; worlds, rivals, a rank-up and stars add", () => {
  const league = E.stakesOf({ kind: "club", stage: "groups" });
  const playoff = E.stakesOf({ kind: "club", stage: "playoffs" });
  const decider = E.stakesOf({ kind: "club", stage: "playoffs", decider: true });
  const final = E.stakesOf({ kind: "club", stage: "grand-final", eventKind: "worlds" });
  assert.ok(league.level < playoff.level && playoff.level < decider.level && decider.level < final.level);
  assert.deepEqual(final.tags.slice(0, 2), ["final", "worlds"]);
  assert.ok(E.stakesOf({ kind: "club", rival: true }).tags.includes("rival"));
  const ranked = E.stakesOf({ kind: "ranked", rankUp: true, rank: "Diamond II" });
  assert.deepEqual(ranked.tags, ["rankUp", "ranked"]);
  assert.ok(ranked.level > league.level);
  assert.ok(E.stakesOf({ kind: "trial" }).tags.includes("trial"));
});

// ---------------------------------------------------------------- the director

const ctxOf = (extra) => ({ my: { name: "Team Nova" }, their: { name: "Bravo" }, user: "ikwy", stakes: E.stakesOf({}), ...extra });

test("director: every goal gets its own call: opener, equaliser, lead back, comeback, late equaliser, golden goal", () => {
  const d = E.createDirector(ctxOf(), { lang: "en", pace: "normal", rand: seq(0.99) });
  let now = 0;
  const kinds = (ev) => d.feed(ev, (now += 20000)).map((l) => l.kind);
  assert.deepEqual(kinds({ type: "kickoff" }), ["kickoff"]);
  assert.deepEqual(kinds({ type: "kickoff" }), [], "later kickoffs are not called");
  assert.deepEqual(kinds({ type: "goal", team: "their" }), ["opener"]);
  assert.deepEqual(kinds({ type: "goal", team: "their" }), ["goal"]);
  assert.deepEqual(kinds({ type: "goal", team: "my" }), ["goal"]);
  assert.deepEqual(kinds({ type: "goal", team: "my", scorer: "ikwy" }), ["comeback"], "level after two down");
  assert.deepEqual(kinds({ type: "goal", team: "their" }), ["goAhead"]);
  assert.deepEqual(kinds({ type: "goal", team: "my", left: 40 }), ["lateEqualizer"]);
  assert.deepEqual(kinds({ type: "clock", left: 25 }), ["last30"], "the last 30 seconds");
  assert.deepEqual(kinds({ type: "clock", left: 10 }), [], "only once");
  assert.deepEqual(kinds({ type: "overtime" }), ["overtime"]);
  const ot = d.feed({ type: "goal", team: "my", scorer: "ikwy", ot: true }, (now += 20000));
  assert.equal(ot[0].kind, "otWinner");
  assert.match(ot[0].text, /Team Nova|ikwy/);
  assert.deepEqual(kinds({ type: "end", ot: true }), [], "the golden goal was the result");
});

test("director: the stakes at kickoff, a title in a final, a shutout, a big lead; the colour caster follows by pace", () => {
  const final = ctxOf({ event: "Paris Major", stakes: E.stakesOf({ stage: "final", eventKind: "major" }) });
  const d = E.createDirector(final, { lang: "en", rand: seq(0.1) });
  const start = d.feed({ type: "kickoff" }, 0);
  assert.equal(start[0].kind, "kickoffBig");
  assert.deepEqual(start.slice(1).map((l) => l.kind), ["final", "major"], "the colour caster sets the scene");
  assert.ok(start.slice(1).every((l) => l.who === "color"));
  let now = 0;
  for (let i = 0; i < 3; i++) d.feed({ type: "goal", team: "my", assister: i === 0 ? "Mate" : null }, (now += 20000));
  const end = d.feed({ type: "end" }, (now += 20000)).map((l) => l.kind);
  assert.equal(end[0], "title");
  const s = E.createDirector(ctxOf(), { lang: "de", rand: seq(0.99) });
  for (let i = 0; i < 3; i++) s.feed({ type: "goal", team: "my" }, i * 20000);
  assert.equal(s.feed({ type: "goal", team: "my" }, 80000)[0].kind, "goal");
  assert.deepEqual(s.feed({ type: "end" }, 100000).map((l) => l.kind), ["shutout"]);
  const big = E.createDirector(ctxOf(), { lang: "en", rand: seq(0.99) });
  for (let i = 0; i < 2; i++) big.feed({ type: "goal", team: "their" }, i * 20000);
  assert.equal(big.feed({ type: "goal", team: "their" }, 60000)[0].kind, "bigLead");
  assert.equal(big.feed({ type: "goal", team: "my" }, 80000)[0].kind, "consolation");
  // pace: the colour caster talks more on "a lot" than on "calm"
  const colour = (pace) => {
    let n = 0;
    for (let k = 0; k < 40; k++) {
      const x = E.createDirector(ctxOf(), { lang: "en", pace, rand: randOf(k + 1) });
      for (let i = 0; i < 4; i++) n += x.feed({ type: "goal", team: i % 2 ? "their" : "my" }, i * 20000).filter((l) => l.who === "color").length;
    }
    return n;
  };
  assert.ok(colour("lot") > colour("normal") && colour("normal") > colour("calm"));
});

test("director: saves and demos only with a gap and by pace; a goal is always called; nothing repeats in a long match", () => {
  const count = (pace) => {
    const d = E.createDirector(ctxOf(), { lang: "en", pace, rand: randOf(7) });
    let n = 0;
    for (let i = 0; i < 60; i++) n += d.feed({ type: i % 3 ? "save" : "demo", team: "my", player: "ikwy", attacker: "ikwy", victim: "Zen" }, i * 3000).length;
    return n;
  };
  assert.ok(count("lot") > count("calm"), "a lot talks more than calm");
  const d = E.createDirector(ctxOf(), { lang: "en", pace: "lot", rand: randOf(9) });
  assert.equal(d.feed({ type: "save", team: "my", player: "ikwy", epic: true }, 0)[0].kind, "epicSave");
  assert.deepEqual(d.feed({ type: "save", team: "my", player: "ikwy" }, 500), [], "the casters are still talking");
  assert.ok(d.feed({ type: "goal", team: "my" }, 600).length >= 1, "a goal cuts in");
  const all = [];
  const long = E.createDirector(ctxOf(), { lang: "de", pace: "lot", rand: randOf(11) });
  for (let i = 0; i < 200; i++) {
    const ev = i % 5 === 0 ? { type: "goal", team: i % 10 ? "my" : "their", scorer: "ikwy" } : { type: i % 2 ? "save" : "demo", team: "their", player: "Zen", attacker: "Zen", victim: "ikwy" };
    all.push(...long.feed(ev, i * 10000));
  }
  const ids = all.map((l) => l.id);
  assert.equal(new Set(ids).size, ids.length, "no line twice in one match");
  assert.ok(all.every((l) => !/\{\w+\}/.test(l.text)));
});

test("the score from Rocket League becomes moments; a moment of the DLL is checked", () => {
  assert.deepEqual(E.eventsFromScore(null, { my: 0, their: 0, start: true }).map((e) => e.type), ["kickoff"]);
  assert.deepEqual(E.eventsFromScore({ my: 0, their: 0 }, { my: 1, their: 1 }).map((e) => `${e.type}:${e.team || ""}`), ["goal:my", "goal:their"]);
  assert.deepEqual(E.eventsFromScore({ my: 2, their: 2 }, { my: 2, their: 2, ot: true }).map((e) => e.type), ["overtime"]);
  const ot = E.eventsFromScore({ my: 2, their: 2, ot: true }, { my: 3, their: 2, ot: true, ended: true });
  assert.deepEqual(ot.map((e) => e.type), ["goal", "end"]);
  assert.equal(ot[0].ot, true);
  // the DLL's event: `type` is the moment, the envelope's `kind` is not
  assert.deepEqual(E.eventOf({ v: 1, kind: "rlcareercore-event", event: "match-event", type: "goal", my: false, player: "Zen", left: 74.4 }), { type: "goal", team: "their", scorer: "Zen", assister: null, left: 74.4, ot: false });
  assert.deepEqual(E.eventOf({ kind: "rlcareercore-event", type: "demo", my: true, player: "ikwy", victim: "Zen" }), { type: "demo", team: "my", attacker: "ikwy", victim: "Zen" });
  assert.equal(E.eventOf({ kind: "rlcareercore-event", event: "match-event" }), null);
  assert.equal(E.eventOf({ type: "clock" }), null, "a clock without the time");
});

test("recap: the goals with the game time, overtime, the player of the match; a series the hub played", () => {
  const report = { team: 1, score: [1, 3], overtime: true, goals: [{ team: 1, t: 34 }, { team: 0, t: 120 }, { team: 1, t: 250 }, { team: 1, t: 312 }], players: [{ name: "Zen", team: 0, score: 410 }, { name: "x", you: true, team: 1, score: 690 }] };
  const lines = E.recapOf(report, ctxOf(), { lang: "en", rand: randOf(2), length: 300 });
  assert.equal(lines.length, 5);
  assert.match(lines[0].text, /0:34/);
  assert.match(lines[0].text, /Team Nova/, "the user's side by the report's team");
  assert.match(lines[1].text, /Bravo/);
  assert.match(lines[3].text, /0:12/, "12 seconds into overtime");
  assert.equal(lines[3].kind, "recapOt");
  assert.match(lines[4].text, /ikwy/, "the user by name, not the game's");
  const series = E.recapOfFixture([{ my: 3, their: 1 }, { my: 2, their: 3, ot: true }, null], ctxOf(), { lang: "de", rand: randOf(4) });
  assert.equal(series.length, 2);
  assert.match(series[0].text, /3:1/);
  assert.equal(series[1].kind, "recapGameOt");
  assert.match(series[1].text, /Bravo/);
});

// ---------------------------------------------------------------- interviews

test("interview: who is asked, which questions, what the answers do", () => {
  const ranked = E.rankSide([{ home: [{ id: 10, goals: 2, saves: 1 }, { id: 11, goals: 0, assists: 1 }, { id: 12, saves: 3, shots: 2 }] }], (g) => g.home);
  assert.deepEqual(ranked.map((x) => x.id), [10, 12, 11]);
  assert.equal(E.userIsKey(ranked, 10), true, "the best");
  assert.equal(E.userIsKey(ranked, 11), false, "a quiet game");
  assert.equal(E.userIsKey([{ id: 1, points: 400, goals: 0 }, { id: 2, points: 360, goals: 0 }], 2), true, "second, close behind");
  assert.equal(E.userIsKey([{ id: 1, points: 600, goals: 0 }, { id: 2, points: 300, goals: 0 }, { id: 3, points: 200, goals: 1 }], 3), true, "the top scorer");
  // a title: three questions, the title first
  const title = E.interviewFor({ who: "player", won: true, margin: 1, score: "4:3", ot: true, title: true, best: true, opp: "Bravo", event: "Paris Major", star: "Zen", big: true }, { lang: "en", rand: seq(0) });
  assert.equal(title.questions.length, 3);
  assert.deepEqual(title.questions.map((q) => q.key), ["title", "ot", "best"]);
  assert.match(title.questions[0].text, /Paris Major/);
  assert.deepEqual(title.questions[0].answers.map((a) => a.tone), ["humble", "confident", "cocky"]);
  // a heavy defeat; an everyday win asks two
  const loss = E.interviewFor({ who: "player", won: false, margin: 4, score: "0:4", opp: "Bravo" }, { lang: "de", rand: seq(0) });
  assert.equal(loss.questions[0].key, "lossBig");
  assert.match(loss.questions[0].text, /0:4/);
  assert.equal(E.interviewFor({ who: "player", won: true, margin: 2, score: "3:1", opp: "Bravo" }, { lang: "en", rand: seq(0) }).questions.length, 2);
  // the coach; the last interviews' questions come last
  const coach = E.interviewFor({ who: "coach", won: true, margin: 2, score: "3:1", opp: "Bravo" }, { lang: "en", rand: seq(0), qmemo: { win: 4 }, n: 5 });
  assert.equal(coach.questions[0].key, "players", "the win question was asked just now: it comes last");
  assert.equal(coach.questions.length, 2);
  // effects: humble pleases the team and the coach, cocky the buzz and costs the rival, worse after a defeat
  const humble = E.effectsOf(["humble", "humble"], true);
  const cocky = E.effectsOf(["cocky", "cocky"], true);
  assert.ok(humble.team > 0 && humble.coach > 0 && humble.buzz === 0);
  assert.ok(cocky.rival < 0 && cocky.coach < 0 && cocky.buzz > humble.buzz);
  assert.ok(E.effectsOf(["cocky"], false).fans < E.effectsOf(["cocky"], true).fans, "cockiness after a defeat costs the fans");
  assert.ok(E.effectsOf(["confident"], false).fans < E.effectsOf(["confident"], true).fans);
  assert.equal(E.loudest(["humble", "cocky"]), "cocky");
  assert.equal(E.loudest(["humble", "confident", "humble"]), "humble");
  const r = E.reactionOf("cocky", "ikwy", "Get used to it.", { lang: "en", rand: seq(0) });
  assert.match(r.text, /ikwy/);
  assert.match(r.text, /Get used to it\./);
  assert.ok(D.FANS.includes(r.handle));
});

// ---------------------------------------------------------------- main

/** a career with a final of the user's team, its games and lines */
function finalCareer(main, extra = {}) {
  const state = main.newCareer({ currentDate: "2026-05-10", pendingMatch: 50 });
  state.players.push({ id: 21, name: "Zen", teamId: 2, rating: 90, followers: 800000 });
  state.events = [{ id: 7, name: "Paris Major", kind: "major", startDate: "2026-05-01", endDate: "2026-05-10" }];
  state.fixtures = [{ id: 50, eventId: 7, stage: "final", homeId: 1, awayId: 2, date: "2026-05-10", bestOf: 1, games: [], ...extra }];
  return state;
}
/** the final is played: one game won 3:2 in overtime, the user the best */
function playFinal(state, lines = true) {
  const f = state.fixtures[0];
  f.played = true;
  f.homeWins = 1;
  f.awayWins = 0;
  f.games = [{ homeGoals: 3, awayGoals: 2, overtime: true, homeLines: lines ? [{ id: 10, goals: 2, saves: 2 }, { id: 11, goals: 1 }] : [], awayLines: [{ id: 21, goals: 2 }] }];
}

test("main: a match in Rocket League is called live from its score, the casters recap it, the lines go to the game once it can show them", async () => {
  const main = loadMain(DIR);
  const state = finalCareer(main);
  const sent = [];
  let caster = false;
  main.services.set("bm-plugin", { status: () => ({ alive: true, caster }), send: (cmd, p) => (sent.push({ cmd, p }), true) });
  main.emit("game:match-starting", { state, args: [50] });
  const api = main.instance;
  const c = api.live().context;
  assert.equal(c.my.name, "Your Team");
  assert.equal(c.their.name, "Rivals");
  assert.equal(c.event, "Paris Major");
  assert.equal(c.star, "Zen", "the best-known opponent");
  assert.deepEqual(c.stakes.tags.slice(0, 2), ["final", "major"]);
  main.emit("bm:stream-score", { my: 0, their: 0, start: true });
  assert.equal(sent.length, 0, "an older DLL without the caster command gets nothing");
  caster = true;
  main.emit("bm:stream-score", { my: 1, their: 0 });
  main.emit("bm:stream-score", { my: 1, their: 1 });
  main.emit("bm:stream-score", { my: 2, their: 2 });
  main.emit("bm:stream-score", { my: 2, their: 2, ot: true });
  main.emit("bm:stream-score", { my: 3, their: 2, ot: true, ended: true });
  const lines = main.services.get("commentator").lines();
  const kinds = lines.map((l) => l.kind);
  assert.equal(kinds[0], "kickoffBig");
  assert.ok(kinds.includes("opener") && kinds.includes("equalizer") && kinds.includes("overtime") && kinds.includes("otWinner"), kinds.join(", "));
  assert.ok(kinds.includes("title"), "a final won: the title call");
  assert.ok(lines.every((l) => l.name && l.text && !/\{\w+\}/.test(l.text)));
  assert.ok(sent.length > 0 && sent.every((s) => s.cmd === "caster" && s.p.on === true && s.p.lines.every((l) => l.text && (l.who === "pbp" || l.who === "color"))));
  // full time: the report, the recap (once; not sent to the game: the match is over)
  const before = sent.length;
  main.emit("bm:match-report", { team: 0, score: [3, 2], overtime: true, online: false, hub: true, goals: [{ team: 0, t: 40 }, { team: 1, t: 100 }, { team: 0, t: 200 }, { team: 1, t: 280 }, { team: 0, t: 330 }], players: [{ name: "You", you: true, team: 0, score: 700 }] });
  main.emit("bm:match-report", { team: 0, score: [3, 2], online: false, goals: [] });
  const recap = main.services.get("commentator").lines().filter((l) => l.kind === "recap");
  assert.equal(recap.length, 6, "five goals and the player of the match, once");
  assert.equal(sent.length, before);
  // an online match is not ours
  assert.deepEqual(api.onReport({ online: true }), []);
  // the next match in Rocket League starts fresh, also after the series is in the save
  main.emit("game:match-finished", { state, ok: true });
  main.emit("bm:stream-score", { my: 0, their: 0, start: true });
  assert.equal(api.live().finished, false);
  assert.equal(api.live().lines.length >= 1, true);
});

test("main: the commentary can be switched off; a match of other teams is not called", async () => {
  const main = loadMain(DIR);
  const state = finalCareer(main);
  main.settings.set("casterOn", false);
  main.emit("game:match-starting", { state, args: [50] });
  main.emit("bm:stream-score", { my: 0, their: 0, start: true });
  main.emit("bm:stream-score", { my: 1, their: 0 });
  assert.deepEqual(main.services.get("commentator").lines(), []);
  const other = loadMain(DIR);
  const s2 = other.newCareer();
  s2.teams.push({ id: 3, name: "C" });
  s2.fixtures = [{ id: 9, homeId: 2, awayId: 3, date: "2026-01-01" }];
  other.emit("game:match-starting", { state: s2, args: [9] });
  assert.equal(other.instance.live(), null);
});

test("main: a World Cup match after a club match: the casters call the nations, not the club match again", async () => {
  const main = loadMain(DIR);
  const state = finalCareer(main);
  main.emit("game:match-starting", { state, args: [50] });
  assert.equal(main.instance.live().context.their.name, "Rivals");
  main.emit("game:match-finished", { state, ok: true });
  state.intl = {
    nations: [
      { id: 90003, national: true, name: "Brazil", lineup: [] },
      { id: 90010, national: true, name: "Germany", lineup: [10] },
    ],
  };
  state.fixtures.push({ id: 60, wcId: 1, homeId: 90003, awayId: 90010, date: "2026-05-11", bestOf: 1, games: [] });
  state.pendingMatch = 60;
  main.emit("game:match-starting", { state, args: [60] });
  const c = main.instance.live().context;
  assert.equal(c.my.name, "Germany");
  assert.equal(c.their.name, "Brazil");
  // a World Cup match of two other nations is not ours, and the last match's casters are gone
  state.fixtures.push({ id: 61, wcId: 1, homeId: 90003, awayId: 90011, date: "2026-05-12", bestOf: 1, games: [] });
  main.emit("game:match-starting", { state, args: [61] });
  assert.equal(main.instance.live(), null);
});

test("main: the DLL's moments name the players and the clock; the score is then not called twice", async () => {
  const main = loadMain(DIR);
  const state = finalCareer(main, { stage: "groups", eventId: null });
  main.settings.set("casterPace", "lot");
  main.emit("game:match-starting", { state, args: [50] });
  main.emit("bm:match-event", { kind: "rlcareercore-event", event: "match-event", type: "kickoff" });
  main.emit("bm:match-event", { kind: "rlcareercore-event", event: "match-event", type: "goal", my: true, player: "You", assister: "Mate", left: 250 });
  main.emit("bm:stream-score", { my: 1, their: 0 });
  main.emit("bm:match-event", { kind: "rlcareercore-event", event: "match-event", type: "clock", left: 30 });
  const lines = main.services.get("commentator").lines();
  assert.equal(lines.filter((l) => /opener|goal/.test(l.kind)).length, 1, "the goal once");
  assert.ok(lines.some((l) => l.kind === "last30"));
});

test("main: after the final the best player is interviewed; the answers move fans, coach, team-mates, the star; Y reacts", async () => {
  const main = loadMain(DIR);
  const state = finalCareer(main);
  main.emit("game:match-starting", { state, args: [50] });
  playFinal(state);
  const got = [];
  main.ctx.events.on("commentator:interview", (e) => got.push(e));
  main.emit("game:match-finished", { state, ok: true });
  const v = await main.invoke("view", {});
  assert.ok(v.pending, "an interview waits");
  assert.equal(v.pending.title, "Paris Major");
  assert.equal(v.pending.questions.length, 3, "a big match: three questions");
  assert.equal(v.pending.questions[0].key, "title");
  assert.ok(main.snapshot(state).pending);
  assert.equal((await main.invoke("answer", { id: v.pending.id, tones: ["cocky"] })).ok, false, "every question needs an answer");
  const before = { fans: main.ctx.career.score("fans", 10), coach: main.ctx.career.score("coach:1", 10), mate: main.ctx.career.score(11, 10), star: main.ctx.career.score(21, 10) };
  const r = await main.invoke("answer", { id: v.pending.id, tones: ["cocky", "cocky", "confident"] });
  assert.equal(r.ok, true, r.error);
  assert.equal(r.tone, "cocky");
  assert.ok(main.ctx.career.score("fans", 10) > before.fans, "a title: even cocky words please the fans");
  assert.ok(main.ctx.career.score("coach:1", 10) < before.coach, "the coach does not like it");
  assert.ok(main.ctx.career.score(11, 10) < before.mate, "nor the team-mate");
  assert.ok(main.ctx.career.score(21, 10) < before.star, "the star across the table remembers");
  assert.ok(main.career.post.some((p) => p.kind === "fan" && p.text.includes(r.quote)), "Y quotes it");
  assert.ok(main.career.remember.some((x) => x.type === "interview"), "the career remembers it");
  assert.equal(got.length, 1);
  assert.deepEqual(got[0].tones, ["cocky", "cocky", "confident"]);
  assert.equal((await main.invoke("view", {})).pending, null, "answered");
  assert.equal((await main.invoke("answer", { id: v.pending.id, tones: ["humble", "humble", "humble"] })).ok, false, "once");
});

test("main: a quiet game, ranked, interviews off: no interview; a waiting one is gone the next day; skipping costs a little", async () => {
  // the user did not stand out
  const quiet = loadMain(DIR);
  const s1 = finalCareer(quiet);
  quiet.emit("game:match-starting", { state: s1, args: [50] });
  playFinal(s1);
  s1.fixtures[0].games[0].homeLines = [{ id: 11, goals: 3, saves: 2 }, { id: 10, shots: 1 }];
  quiet.emit("game:match-finished", { state: s1, ok: true });
  assert.equal((await quiet.invoke("view", {})).pending, null);
  // ranked
  const rk = loadMain(DIR);
  const s2 = finalCareer(rk, { rlcRanked: { mode: 2, rank: { i: 9, div: 4, de: "Diamant I", en: "Diamond I" } } });
  rk.emit("game:match-starting", { state: s2, args: [50] });
  assert.ok(["Diamond I", "Diamant I"].includes(rk.instance.live().context.rank), "the rank, in the game's language");
  assert.equal(rk.instance.live().context.my.name, "Team You");
  playFinal(s2);
  rk.emit("game:match-finished", { state: s2, ok: true });
  assert.equal((await rk.invoke("view", {})).pending, null);
  // off
  const off = loadMain(DIR);
  const s3 = finalCareer(off);
  off.settings.set("interviews", false);
  off.emit("game:match-starting", { state: s3, args: [50] });
  playFinal(s3);
  off.emit("game:match-finished", { state: s3, ok: true });
  assert.equal((await off.invoke("view", {})).pending, null);
  // a waiting interview: gone the next day; skipped: the fans notice
  const m = loadMain(DIR);
  const s4 = finalCareer(m);
  m.emit("game:match-starting", { state: s4, args: [50] });
  playFinal(s4);
  m.emit("game:match-finished", { state: s4, ok: true });
  const p = (await m.invoke("view", {})).pending;
  assert.ok(p);
  assert.equal((await m.invoke("skip", { id: p.id })).ok, true);
  assert.ok(m.ctx.career.score("fans", 10) < 0);
  const s5 = finalCareer(m);
  m.emit("game:match-starting", { state: s5, args: [50] });
  playFinal(s5);
  m.emit("game:match-finished", { state: s5, ok: true });
  assert.ok((await m.invoke("view", {})).pending);
  s5.currentDate = "2026-05-11";
  m.emit("game:day-advanced", { state: s5 });
  assert.equal((await m.invoke("view", {})).pending, null);
});

test("main: a series the hub played itself gets a recap per game; the manager's coach is interviewed and the board listens", async () => {
  const main = loadMain(DIR, { careerType: "manager" });
  const state = finalCareer(main, { bestOf: 3 });
  main.emit("game:match-starting", { state, args: [50] });
  const f = state.fixtures[0];
  f.played = true;
  f.homeWins = 2;
  f.awayWins = 1;
  f.games = [{ homeGoals: 1, awayGoals: 2 }, { homeGoals: 3, awayGoals: 0 }, { homeGoals: 2, awayGoals: 1, overtime: true }];
  main.emit("game:match-finished", { state, ok: true });
  const recap = main.services.get("commentator").lines().filter((l) => l.kind === "recap");
  assert.equal(recap.length, 3, "one line per game");
  assert.match(recap[2].text, /Your Team/);
  const v = await main.invoke("view", {});
  assert.equal(v.pending.who, "coach");
  assert.equal(v.last.lines.length, 3, "the last match stays for the panel");
  const r = await main.invoke("answer", { id: v.pending.id, tones: v.pending.questions.map(() => "humble") });
  assert.equal(r.ok, true);
  assert.ok(main.ctx.career.score("club:1", "coach:1") > 0, "the board likes a humble coach");
  assert.ok(main.ctx.career.score("coach:2", "coach:1") > 0, "and so does the other coach");
});

// ---------------------------------------------------------------- the window

test("the page: the casters' lines and the interview: one question after the other, then what it did", async () => {
  const calls = [];
  const pending = {
    id: "iv:50",
    who: "player",
    name: "You",
    opp: "Rivals",
    won: true,
    score: "1:0",
    big: false,
    title: null,
    intro: "A few words after the game?",
    questions: [
      { key: "win", text: "What made the difference?", answers: E.TONES.map((tone) => ({ tone, text: `${tone} answer` })) },
      { key: "fans", text: "A word for the fans?", answers: E.TONES.map((tone) => ({ tone, text: `${tone} fans` })) },
    ],
  };
  const view = { ok: true, on: true, live: null, last: { title: "Your Team – Rivals", lines: [{ id: 1, who: "pbp", name: "Play-by-play", kind: "opener", text: "Lead for Your Team!" }] }, pending, inGame: false };
  const win = loadWindow(DIR, {
    language: "en",
    invoke: async (action, payload) => {
      calls.push({ action, payload });
      if (action === "answer") return { ok: true, effects: { fans: 1.5, team: 1.5, coach: 1, rival: 1, buzz: 1 }, tone: "humble", quote: "humble answer", post: "Classy as always" };
      return view;
    },
  });
  try {
    const page = win.render("commentator.feed");
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
    assert.match(text(page), /Lead for Your Team!/);
    assert.match(text(page), /Post-match interview/);
    assert.match(text(page), /coming update/, "says where the lines show today");
    win.click(byKey(page, "commentator.feed/answer")[0]);
    const o = win.overlays[win.overlays.length - 1];
    assert.match(text(o.body), /What made the difference\?/);
    assert.match(text(o.body), /Question 1 of 2/);
    win.click(byKey(o.body, "commentator.feed/iv/0/humble")[0]);
    assert.match(text(o.body), /A word for the fans\?/);
    win.click(byKey(o.body, "commentator.feed/iv/1/confident")[0]);
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
    const sent = calls.find((c) => c.action === "answer");
    assert.deepEqual(sent.payload, { id: "iv:50", tones: ["humble", "confident"] });
    assert.match(text(o.body), /humble answer/);
    assert.match(text(o.body), /Classy as always/);
    assert.match(text(o.body), /Fans/);
  } finally {
    win.leave();
    win.restore();
  }
});
