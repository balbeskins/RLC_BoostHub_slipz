"use strict";

/**
 * Commentator: the casters' director and the interviews. Pure functions and a small state machine (main.js feeds
 * it, the tests call it directly).
 *
 * The director takes the moments of a match (kickoff, goal, save, demo, overtime, the clock, the end) and gives the
 * lines the two casters say. The ideas follow broadcast practice (credited in FEATURES.md: rl-casters-engine, MIT):
 *  - every call has a priority: a goal, overtime and the end are always called; saves and demos only when the
 *    casters are not still talking (a gap per pace) and not every time;
 *  - the colour caster adds what a moment means (an assist, the momentum, the stakes) after some calls;
 *  - pace: calm, normal or a lot (the setting);
 *  - anti-repeat: a line is never said twice in one match, and lines of the last few matches come last (the memo
 *    is kept in the save, like the social plugin's line memo).
 */

const D = require("./lines");

const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const langOf = (lang) => (String(lang || "").startsWith("de") ? "de" : "en");
const fill = (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
const holes = (text) => Array.from(String(text).matchAll(/\{(\w+)\}/g), (m) => m[1]);
/** a line can be said when every fact it names is known */
const usable = (text, vars) => holes(text).every((k) => vars && vars[k] != null && vars[k] !== "");
/** "2:14" from seconds */
const clock = (s) => `${Math.floor(Math.max(0, num(s)) / 60)}:${String(Math.floor(Math.max(0, num(s)) % 60)).padStart(2, "0")}`;

/** the memo: lines a few matches back are said last, a line of this match never again */
const MEMO_MATCHES = 3;
function newMemo() {
  return { match: 0, used: {} };
}
/** a new match starts: the memo counts it and forgets what is older than the window */
function nextMatch(memo) {
  const m = memo && typeof memo === "object" ? memo : newMemo();
  if (!m.used || typeof m.used !== "object") m.used = {};
  m.match = num(m.match) + 1;
  for (const [id, at] of Object.entries(m.used)) if (m.match - num(at) > MEMO_MATCHES) delete m.used[id];
  return m;
}

/**
 * One line of a kind: { id, who, kind, text } or null (no line fits, or every fitting one was said in this match).
 * Prefers lines not said in the last matches, else the one said longest ago.
 * @param {string} kind
 * @param {string} lang
 * @param {object} vars
 * @param {{ match: number, used: Record<string, number> }} memo
 * @param {() => number} rand
 * @param {(o: { de: string, en: string }) => string} [t] translate function (main.js passes ctx.t)
 */
function pickLine(kind, lang, vars, memo, rand, t) {
  const set = D.CASTER[kind];
  if (!set) return null;
  const L = langOf(lang);
  const m = memo || newMemo();
  const cands = [];
  for (let i = 0; i < set.en.length; i++) {
    const base = set[L][i] != null ? set[L][i] : set.en[i];
    if (!usable(base, vars)) continue;
    const id = `${kind}:${i}`;
    const at = m.used[id];
    if (at != null && num(at) === num(m.match)) continue; // said in this match
    cands.push({ i, id, ago: at == null ? Infinity : num(m.match) - num(at) });
  }
  if (!cands.length) return null;
  const fresh = cands.filter((c) => c.ago > MEMO_MATCHES);
  let c;
  if (fresh.length) c = fresh[Math.floor(rand() * fresh.length) % fresh.length];
  else c = cands.slice().sort((a, b) => b.ago - a.ago)[0];
  m.used[c.id] = num(m.match);
  const de = set.de[c.i];
  const en = set.en[c.i];
  const text = typeof t === "function" && de != null && en != null ? t({ de, en }) : set[L][c.i] != null ? set[L][c.i] : en;
  return { id: c.id, who: set.who, kind, text: fill(text, vars) };
}

/**
 * What a match is worth: { level 0..5, tags }. Tags, most important first: final, decider, worlds, major,
 * playoff, seriesPoint, rival, showmatch, trial, rankUp, star, ranked.
 * info: { kind: "club"|"ranked"|"show"|"trial", stage, eventKind, international, decider, seriesPoint, rival, star,
 *         rankUp, rank }
 */
function stakesOf(info) {
  const o = info || {};
  const tags = [];
  let level = 1;
  const stage = String(o.stage || "");
  const final = stage === "final" || stage === "grand-final";
  const playoff = !final && (stage === "playoffs" || stage === "third" || stage === "semi" || stage === "quarter" || /playoff|semi|quarter/.test(stage));
  if (final) tags.push("final"), (level = Math.max(level, 4));
  if (o.decider) tags.push("decider"), (level = Math.max(level, 3));
  if (o.eventKind === "worlds") tags.push("worlds"), (level += 1);
  else if (o.eventKind === "major") tags.push("major"), (level += 0.5);
  if (playoff) tags.push("playoff"), (level = Math.max(level, 2.5));
  if (o.seriesPoint && !o.decider) tags.push("seriesPoint"), (level += 0.5);
  if (o.rival) tags.push("rival"), (level += 0.5);
  if (o.kind === "show") tags.push("showmatch"), (level = Math.max(level, 2.5));
  if (o.kind === "trial") tags.push("trial"), (level = Math.max(level, 3));
  if (o.rankUp) tags.push("rankUp"), (level = Math.max(level, 2));
  if (o.star) tags.push("star"), (level += 0.25);
  if (o.kind === "ranked" && o.rank) tags.push("ranked");
  return { level: Math.min(5, Math.round(level * 4) / 4), tags };
}

/** pace: the casters' gap between minor calls (ms), the chance of a colour line after a call, of a minor call */
const PACE = {
  calm: { gap: 9000, color: 0.25, minor: 0.35 },
  normal: { gap: 5000, color: 0.5, minor: 0.7 },
  lot: { gap: 2500, color: 0.85, minor: 1 },
};

/**
 * The director of one match. context: { my: { name }, their: { name }, user, event, rival, star, rank, stakes,
 * seriesPoint: "my"|"their"|null }. opts: { lang, pace, memo, rand, t }.
 * feed(ev, now) takes one moment and returns the lines to say (often none):
 *   { type: "kickoff" }                                   the first kickoff (later kickoffs are not called)
 *   { type: "goal", team: "my"|"their", scorer?, assister?, left?, ot?, score? }  score: [my, their] after it, as the
 *                                                         scoreboard has it (the match may have been put back since)
 *   { type: "score", my, their }                          the scoreboard went back: nothing is said, the count follows
 *   { type: "save", team, player?, epic? }                team: whose save it is
 *   { type: "demo", team, attacker?, victim? }            team: the attacker's
 *   { type: "overtime" } · { type: "clock", left } · { type: "end", ot? }
 */
function createDirector(context, opts = {}) {
  const c = context || {};
  const lang = langOf(opts.lang);
  const pace = PACE[opts.pace] || PACE.normal;
  const memo = opts.memo || newMemo();
  const rand = typeof opts.rand === "function" ? opts.rand : Math.random;
  const t = opts.t;
  const stakes = c.stakes || { level: 1, tags: [] };
  const st = { my: 0, their: 0, down: { my: 0, their: 0 }, streak: { team: null, n: 0 }, kicked: false, ot: false, last30: false, ended: false, lastAt: -Infinity, lastKind: null };
  const name = (side) => (side === "my" ? (c.my && c.my.name) : (c.their && c.their.name)) || (side === "my" ? "Blue" : "Orange");
  const other = (side) => (side === "my" ? "their" : "my");
  const base = { event: c.event || null, rival: c.rival || null, star: c.star || null, rank: c.rank || null, user: c.user || null };
  const varsFor = (side, extra) => ({ ...base, team: name(side), opp: name(other(side)), score: `${st[side]}:${st[other(side)]}`, ...extra });
  const say = (kind, vars, out) => {
    const l = pickLine(kind, lang, vars, memo, rand, t);
    if (l) out.push(l);
    return l;
  };
  /** after a call, the colour caster maybe adds a line */
  const colour = (kinds, vars, out) => {
    if (rand() >= pace.color) return null;
    for (const k of kinds) {
      const l = say(k, vars, out);
      if (l) return l;
    }
    return null;
  };

  /** the scoreboard's count; when it is lower than ours the match was put back, and what came before is not its story */
  function setScore(my, their) {
    const a = Math.max(0, my);
    const b = Math.max(0, their);
    if (a < st.my || b < st.their) {
      st.down = { my: 0, their: 0 };
      st.streak = { team: null, n: 0 };
    }
    st.my = a;
    st.their = b;
  }

  function feed(ev, now = Date.now()) {
    const out = [];
    if (!ev || st.ended) return out;
    const type = ev.type;
    const quiet = now - st.lastAt < pace.gap;
    if (type === "kickoff") {
      if (st.kicked) return out;
      st.kicked = true;
      say(stakes.level >= 3 ? "kickoffBig" : "kickoff", varsFor("my"), out);
      // the colour caster sets the scene: the most important things at stake (one, two when it is big)
      const want = stakes.level >= 3 ? 2 : 1;
      let n = 0;
      for (const tag of stakes.tags) {
        if (n >= want) break;
        const vars = tag === "seriesPoint" ? varsFor(c.seriesPoint === "their" ? "their" : "my") : varsFor("my");
        if (say(tag, vars, out)) n++;
      }
    } else if (type === "goal") {
      const side = ev.team === "their" ? "their" : "my";
      if (Array.isArray(ev.score)) setScore(num(ev.score[0]) - (side === "my" ? 1 : 0), num(ev.score[1]) - (side === "their" ? 1 : 0));
      const before = { s: st[side], o: st[other(side)] };
      st[side] += 1;
      st.down[other(side)] = Math.max(st.down[other(side)], st[side] - st[other(side)]);
      st.streak = st.streak.team === side ? { team: side, n: st.streak.n + 1 } : { team: side, n: 1 };
      const left = ev.left != null ? Math.max(0, Math.round(num(ev.left))) : null;
      const vars = varsFor(side, { scorer: ev.scorer || null, assister: ev.assister || null, left });
      const S = st[side];
      const O = st[other(side)];
      let kind = "goal";
      if (ev.ot || st.ot) kind = "otWinner";
      else if (S === 1 && O === 0) kind = "opener";
      else if (S === O) kind = left != null && left <= 60 ? "lateEqualizer" : st.down[side] >= 2 ? "comeback" : "equalizer";
      else if (before.s === before.o && S === O + 1) kind = left != null && left <= 30 ? "lateWinner" : "goAhead";
      else if (S - O === 3 || S - O === 5) kind = "bigLead";
      else if (O - S >= 2) kind = "consolation";
      say(kind, vars, out) || say("goal", vars, out);
      if (kind === "otWinner") st.ended = true;
      if (kind !== "otWinner") {
        const follow = [];
        if (ev.assister) follow.push("assist");
        if (st.streak.n >= 2) follow.push("momentum");
        if (S === O && left != null && left <= 90) follow.push("tense");
        follow.push("afterGoal");
        colour(follow, vars, out);
      }
      if (kind === "otWinner") end(out, side);
    } else if (type === "score") {
      setScore(num(ev.my), num(ev.their));
    } else if (type === "save") {
      if (quiet || (!ev.epic && rand() >= pace.minor)) return out;
      say(ev.epic ? "epicSave" : "save", varsFor(ev.team === "their" ? "their" : "my", { player: ev.player || null }), out);
    } else if (type === "demo") {
      if (quiet || rand() >= pace.minor * 0.6) return out;
      say("demo", varsFor(ev.team === "their" ? "their" : "my", { attacker: ev.attacker || null, victim: ev.victim || null }), out);
    } else if (type === "overtime") {
      if (st.ot) return out;
      st.ot = true;
      say("overtime", varsFor("my"), out);
      colour(["tense"], varsFor("my"), out);
    } else if (type === "clock") {
      const left = num(ev.left);
      if (st.ot || st.last30 || left > 30 || left <= 0) return out;
      st.last30 = true;
      const lead = st.my === st.their ? "my" : st.my > st.their ? "my" : "their";
      say("last30", varsFor(lead), out);
      if (st.my === st.their) colour(["tense"], varsFor(lead), out);
    } else if (type === "end") {
      if (st.my === st.their) return out; // no winner known (a forfeit is told by its own notice)
      end(out, st.my > st.their ? "my" : "their");
    }
    if (out.length) {
      st.lastAt = now;
      st.lastKind = out[0].kind;
    }
    return out;
  }
  /** the match is over: the result, a title, a comeback, a shutout; the colour caster's last word */
  function end(out, winner) {
    st.ended = true;
    const vars = varsFor(winner);
    const loser = other(winner);
    // a golden goal was the result already; a final gets its title call either way
    const called = st.lastKind === "otWinner" || out.some((l) => l.kind === "otWinner");
    if (stakes.tags.includes("final") && c.event) say("title", vars, out);
    else if (!called) {
      const kind = st.down[winner] >= 2 ? "comebackWin" : st[loser] === 0 ? "shutout" : "fullTime";
      say(kind, vars, out) || say("fullTime", vars, out);
    }
    colour(["afterEnd"], vars, out);
  }
  return { feed, state: st, memo };
}

/**
 * The moments in a score update from our BakkesMod plugin ("stream-score": { my, their, ot, ended, start }).
 * prev: the last update of this match (null at the start). Our goals first, then theirs (an update can hold both).
 */
function eventsFromScore(prev, cur) {
  const out = [];
  if (!cur) return out;
  const p = cur.start || !prev ? { my: 0, their: 0, ot: false, ended: false } : prev;
  if (cur.start || !prev) out.push({ type: "kickoff" });
  const wasOt = !!p.ot;
  // the match was put back (a lobby that started afresh): the count follows without a word
  if (num(cur.my) < num(p.my) || num(cur.their) < num(p.their)) out.push({ type: "score", my: num(cur.my), their: num(cur.their) });
  if (cur.ot && !wasOt && num(cur.my) === num(cur.their)) out.push({ type: "overtime" });
  for (let i = num(p.my); i < num(cur.my); i++) out.push({ type: "goal", team: "my", ot: !!cur.ot && num(cur.my) !== num(cur.their) });
  for (let i = num(p.their); i < num(cur.their); i++) out.push({ type: "goal", team: "their", ot: !!cur.ot && num(cur.my) !== num(cur.their) });
  if (cur.ended && !p.ended) out.push({ type: "end", ot: !!cur.ot });
  return out;
}

/**
 * A moment as our BakkesMod plugin would send it ("match-event", see README.md), checked; null when it is not one.
 * The DLL sends `my` (true: the user's team) so the core needs no team colours.
 */
function eventOf(raw) {
  if (!raw || typeof raw !== "object") return null;
  // the moment's kind is `type`; `kind` is the envelope's ("rlcareercore-event") unless a caller passes its own
  const kind = String(raw.type || (raw.kind && !String(raw.kind).startsWith("rlcareercore") ? raw.kind : "") || "");
  const team = raw.my === false || raw.team === "their" ? "their" : "my";
  const name = (x) => (typeof x === "string" && x.trim() ? x.trim().slice(0, 32) : null);
  const left = raw.left != null && Number.isFinite(Number(raw.left)) ? Math.max(0, Math.min(3600, Number(raw.left))) : null;
  if (kind === "kickoff") return { type: "kickoff" };
  if (kind === "goal") return { type: "goal", team, scorer: name(raw.player), assister: name(raw.assister), left, ot: !!raw.ot, ...(Array.isArray(raw.score) && raw.score.length === 2 && raw.score.every((n) => Number.isInteger(n) && n >= 0 && n < 100) ? { score: raw.score.slice() } : null) };
  if (kind === "save" || kind === "epic-save") return { type: "save", team, player: name(raw.player), epic: kind === "epic-save" || !!raw.epic };
  if (kind === "demo") return { type: "demo", team, attacker: name(raw.player), victim: name(raw.victim) };
  if (kind === "overtime") return { type: "overtime" };
  if (kind === "clock" && left != null) return { type: "clock", left };
  if (kind === "end") return { type: "end", ot: !!raw.ot };
  return null;
}

/**
 * The casters' recap of a match played in Rocket League, from its report ("bm:match-report": goals with the team
 * and the game second, every player's numbers). length: the match's regulation seconds.
 */
function recapOf(report, context, opts = {}) {
  const r = report || {};
  const lang = langOf(opts.lang);
  const memo = opts.memo || newMemo();
  const rand = typeof opts.rand === "function" ? opts.rand : Math.random;
  const length = Math.max(30, num(opts.length) || 300);
  const c = context || {};
  const mine = r.team === 1 ? 1 : 0;
  const names = { my: (c.my && c.my.name) || "Blue", their: (c.their && c.their.name) || "Orange" };
  const out = [];
  const score = { my: 0, their: 0 };
  const goals = (Array.isArray(r.goals) ? r.goals : []).slice().sort((a, b) => num(a.t) - num(b.t));
  for (const g of goals) {
    const side = (g.team === 1 ? 1 : 0) === mine ? "my" : "their";
    score[side] += 1;
    const o = side === "my" ? "their" : "my";
    const ot = num(g.t) > length;
    const vars = { team: names[side], opp: names[o], score: `${score[side]}:${score[o]}`, clock: clock(ot ? num(g.t) - length : g.t) };
    // a recap may say a line twice (each goal has its own time): the match's memo first, then any line
    const kind = ot ? "recapOt" : "recapGoal";
    const l = pickLine(kind, lang, vars, memo, rand, opts.t) || pickLine("recapGoal", lang, vars, memo, rand, opts.t) || pickLine(kind, lang, vars, newMemo(), rand, opts.t);
    if (l) out.push(l);
  }
  const best = (Array.isArray(r.players) ? r.players : []).slice().sort((a, b) => num(b.score) - num(a.score))[0];
  if (best && best.name) {
    const player = best.you && c.user ? c.user : best.name;
    const l = pickLine("recapMvp", lang, { player, points: num(best.score) }, memo, rand, opts.t);
    if (l) out.push(l);
  }
  return out;
}

/** the recap of a series the hub played itself (no Rocket League): one line per game */
function recapOfFixture(games, context, opts = {}) {
  const lang = langOf(opts.lang);
  const memo = opts.memo || newMemo();
  const rand = typeof opts.rand === "function" ? opts.rand : Math.random;
  const c = context || {};
  const out = [];
  (Array.isArray(games) ? games : []).forEach((g, i) => {
    if (!g) return;
    const my = num(g.my);
    const their = num(g.their);
    if (my === their) return;
    const side = my > their ? "my" : "their";
    const vars = { game: i + 1, team: side === "my" ? c.my && c.my.name : c.their && c.their.name, score: side === "my" ? `${my}:${their}` : `${their}:${my}` };
    const kind = g.ot ? "recapGameOt" : "recapGame";
    const l = pickLine(kind, lang, vars, memo, rand, opts.t) || pickLine("recapGame", lang, vars, memo, rand, opts.t) || pickLine(kind, lang, vars, newMemo(), rand, opts.t);
    if (l) out.push(l);
  });
  return out;
}

// ------------------------------------------------------------------ interviews

/** a line's points in a fixture game (the game's own score when it has one) */
const pointsOf = (l) => (l && l.score != null ? num(l.score) : num(l && l.goals) * 100 + num(l && l.assists) * 50 + num(l && l.saves) * 50 + num(l && l.shots) * 20) + (l && l.mvp ? 60 : 0);

/**
 * The players of one side of a fixture by their points over every game, best first: [{ id, points, goals }].
 * lines(game) gives that side's lines of a game.
 */
function rankSide(games, lines) {
  const by = new Map();
  for (const g of Array.isArray(games) ? games : []) {
    for (const l of lines(g) || []) {
      if (!l || l.id == null) continue;
      const x = by.get(l.id) || { id: l.id, points: 0, goals: 0 };
      x.points += pointsOf(l);
      x.goals += num(l.goals);
      by.set(l.id, x);
    }
  }
  return [...by.values()].sort((a, b) => b.points - a.points);
}

/**
 * Is the user interviewed (player career)? When the best player of the team, or a key player: second best with at
 * least 85 % of the best's points, or the one who scored the most.
 */
function userIsKey(ranked, userId) {
  if (!ranked.length) return false;
  const i = ranked.findIndex((x) => x.id === userId);
  if (i < 0) return false;
  if (i === 0) return true;
  const me = ranked[i];
  const mostGoals = Math.max(...ranked.map((x) => x.goals));
  return (i === 1 && me.points >= ranked[0].points * 0.85) || (me.goals > 0 && me.goals === mostGoals);
}

/** the effects of one answer by tone; won: the match was won */
const TONE = {
  humble: { fans: 1, team: 1, coach: 1, rival: 1, buzz: 0 },
  confident: { fans: 2, team: 0.5, coach: 0, rival: 0, buzz: 1 },
  cocky: { fans: 1, team: -1, coach: -2, rival: -3, buzz: 3 },
};
const TONES = ["humble", "confident", "cocky"];

/** the sum of the answers' effects; after a defeat confidence counts less and cockiness costs the fans */
function effectsOf(tones, won) {
  const out = { fans: 0, team: 0, coach: 0, rival: 0, buzz: 0 };
  for (const tone of tones || []) {
    const e = TONE[tone];
    if (!e) continue;
    for (const k of Object.keys(out)) out[k] += e[k];
    if (!won && tone === "confident") out.fans -= 1.5;
    if (!won && tone === "cocky") out.fans -= 3;
  }
  for (const k of Object.keys(out)) out[k] = Math.round(out[k] * 10) / 10;
  return out;
}
/** the tone that stands out (the one Y quotes): cocky over humble over confident */
function loudest(tones) {
  const list = tones || [];
  if (list.includes("cocky")) return "cocky";
  if (list.filter((x) => x === "humble").length >= list.filter((x) => x === "confident").length) return "humble";
  return "confident";
}

/**
 * The questions for an interview: 2 (3 after a big match), the ones about this match first, none of the last
 * interviews' questions when it can help it.
 * o: { who: "player"|"coach", won, margin, score, ot, comeback, title, best, rival, star, opp, event, big }
 * qmemo: { [questionKey]: interviewNumber }, n: this interview's number
 * @returns {{ who, intro, questions: { key, text, answers: { tone, text }[] }[] }}
 */
function interviewFor(o, opts = {}) {
  const lang = langOf(opts.lang);
  const rand = typeof opts.rand === "function" ? opts.rand : Math.random;
  const qmemo = opts.qmemo || {};
  const n = num(opts.n);
  const t = opts.t;
  const who = o.who === "coach" ? "coach" : "player";
  const pack = D.QUESTIONS[who];
  const vars = { opp: o.opp, score: o.score, event: o.event, rival: o.rival, star: o.star };
  const ctxKeys = [];
  const add = (k, when) => when && pack[k] && !ctxKeys.includes(k) && ctxKeys.push(k);
  if (o.won) {
    add("title", o.title && o.event);
    add("ot", o.ot);
    add("comeback", o.comeback);
    add("best", o.best);
    add("rival", o.rival);
    add("star", o.star);
    add("close", o.margin === 1);
    add("win", true);
    add("players", true);
    add("next", o.big && !o.title);
    add("fans", true);
  } else {
    add(num(o.margin) >= 3 ? "lossBig" : "loss", true);
    add("rival", o.rival);
    add("star", o.star);
    add("players", true);
    add("next", true);
  }
  const want = o.big ? 3 : 2;
  const fits = (k) => {
    const set = pack[k][lang] || pack[k].en;
    return usable(set[0], vars) && set[1].every((a) => usable(a, vars));
  };
  const keys = ctxKeys.filter(fits);
  // the most fitting first; a question of the last two interviews only when nothing else is left
  const recent = (k) => qmemo[k] != null && n - num(qmemo[k]) <= 2;
  let picked = keys.filter((k) => !recent(k)).slice(0, want);
  if (picked.length < want) picked = picked.concat(keys.filter((k) => !picked.includes(k))).slice(0, want);
  const text = (k, i) => {
    const de = D.QUESTIONS[who][k].de;
    const en = D.QUESTIONS[who][k].en;
    const pick = (x) => (i == null ? x[0] : x[1][i]);
    return fill(typeof t === "function" ? t({ de: pick(de), en: pick(en) }) : pick(pack[k][lang] || en), vars);
  };
  const intro = D.INTRO[o.big ? "big" : "normal"];
  const ii = Math.floor(rand() * intro.en.length) % intro.en.length;
  return {
    who,
    intro: typeof t === "function" ? t({ de: intro.de[ii], en: intro.en[ii] }) : (intro[lang] || intro.en)[ii],
    questions: picked.map((k) => ({ key: k, text: text(k), answers: TONES.map((tone, i) => ({ tone, text: text(k, i) })) })),
  };
}

/** the Y reaction to an interview: { text, handle } (a fan account quotes the answer) */
function reactionOf(tone, name, quote, opts = {}) {
  const lang = langOf(opts.lang);
  const rand = typeof opts.rand === "function" ? opts.rand : Math.random;
  const set = D.REACTIONS[tone] || D.REACTIONS.confident;
  const i = Math.floor(rand() * set.en.length) % set.en.length;
  const line = typeof opts.t === "function" ? opts.t({ de: set.de[i], en: set.en[i] }) : (set[lang] || set.en)[i];
  return { text: fill(line, { name, quote }), handle: D.FANS[Math.floor(rand() * D.FANS.length) % D.FANS.length] };
}

module.exports = {
  PACE,
  TONE,
  TONES,
  MEMO_MATCHES,
  langOf,
  fill,
  usable,
  clock,
  newMemo,
  nextMatch,
  pickLine,
  stakesOf,
  createDirector,
  eventsFromScore,
  eventOf,
  recapOf,
  recapOfFixture,
  pointsOf,
  rankSide,
  userIsKey,
  effectsOf,
  loudest,
  interviewFor,
  reactionOf,
};
