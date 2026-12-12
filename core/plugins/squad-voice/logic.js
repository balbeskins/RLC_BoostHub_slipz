"use strict";

/**
 * Squad voice: the pure part. How a coach (lineup wishes) and an org (signing / releasing) judge a player's
 * proposal. No game access here: main.js gathers the facts, this file weighs them, tests run it directly.
 *
 * Every judgement is a sum of named parts. The biggest part against the wish becomes the coach's reason for a "no",
 * the biggest part for it the reason for a "yes", so the answer in the chat always matches what decided it.
 */

const KINDS = ["start", "bench", "sign", "release"];
/** how many series a lineup change lasts: a full "yes" and a trial */
const SERIES = { yes: 2, trial: 1 };
/** days between two wishes before the coach finds it too much */
const CALM_DAYS = 3;
/** days the org takes to answer */
const ORG_DAYS = [1, 3];

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const num = (x, d = 0) => (typeof x === "number" && isFinite(x) ? x : d);
const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/** how much weight the user's word has in the dressing room, by squad status (the game's squadStatusKey) */
const ROLE_WEIGHT = { key: 0.55, starter: 0.3, rotation: 0, prospect: -0.25, sub: -0.3 };
/** how open coaches are, by the plugin's setting */
const OPENNESS = { strict: -0.45, normal: 0, open: 0.45 };

/** one named part of a judgement */
const part = (name, value) => [name, Math.round(value * 1000) / 1000];

/**
 * Parts shared by every wish: trust, standing, nagging, the setting.
 * @param {{ trust?: number, role?: string, recent?: number, openness?: string }} f
 */
function common(f, trustWeight) {
  const trust = clamp(num(f.trust, 50), 0, 100);
  return [
    part("trust", ((trust - 50) / 50) * trustWeight),
    part("role", num(ROLE_WEIGHT[/** @type {string} */ (f.role)], 0)),
    part("nagging", -0.4 * Math.max(0, num(f.recent))),
    part("openness", num(OPENNESS[/** @type {string} */ (f.openness)], 0)),
  ];
}

/**
 * A lineup wish: "start X" (X comes in for `out`) or "bench Y" (the coach's next best comes in for Y).
 * @param {{
 *   kind: "start"|"bench", trust?: number, role?: string, recent?: number, openness?: string,
 *   ratingIn: number, ratingOut: number, chemIn?: number, chemOut?: number,
 *   moraleIn?: number, moraleOut?: number, teamMood?: number, style?: string,
 *   ageIn?: number, ageOut?: number, outIsFav?: boolean, inIsFav?: boolean,
 * }} f
 */
function lineupParts(f) {
  const parts = [part("base", f.kind === "bench" ? -0.65 : -0.45), ...common(f, 1.25)];
  const gap = num(f.ratingIn) - num(f.ratingOut);
  // the coach's own eye: a rating gap counts most (a point is a lot in this game)
  parts.push(part("rating", clamp(gap * 0.14, -1.6, 0.9)));
  // the player's argument: who plays well with whom
  parts.push(part("chemistry", clamp((num(f.chemIn) - num(f.chemOut)) / 100, -1, 1) * 1.1));
  // an unhappy starter is easier to drop, a happy bench player easier to bring in
  parts.push(part("mood", ((num(f.moraleIn, 60) - 50) / 50) * 0.15 + ((50 - num(f.moraleOut, 60)) / 50) * 0.2));
  // a struggling dressing room makes a coach open to change
  const mood = num(f.teamMood, 60);
  parts.push(part("dressingRoom", mood < 40 ? 0.25 : mood > 75 ? -0.1 : 0));
  let style = 0;
  if (f.style === "youth" && num(f.ageIn, 30) < num(f.ageOut, 0)) style = 0.3;
  else if (f.style === "experience" && num(f.ageIn) > num(f.ageOut, 99)) style = 0.3;
  else if (f.style === "stars" && gap > 0) style = 0.2;
  if (style) parts.push(part("style", style));
  if (f.outIsFav) parts.push(part("favourite", -0.9));
  if (f.inIsFav) parts.push(part("favouriteIn", 0.4));
  return parts;
}

/**
 * The org on a signing or a release.
 * @param {{
 *   kind: "sign"|"release", trust?: number, role?: string, recent?: number, openness?: string,
 *   rating: number, weakestStarter?: number, avgStarter?: number, chem?: number,
 *   value?: number, budget?: number, squadSize?: number, rosterMin?: number, rosterMax?: number,
 *   contractSeasons?: number, isFav?: boolean, isStarter?: boolean, wouldStep?: boolean, mates?: number,
 * }} f
 */
function orgParts(f) {
  const parts = [part("base", f.kind === "release" ? -0.75 : -0.6), ...common(f, 0.8)];
  if (f.kind === "sign") {
    // better than the weakest of the three: he makes the side stronger
    parts.push(part("rating", clamp((num(f.rating) - num(f.weakestStarter)) * 0.11, -1.4, 1)));
    parts.push(part("chemistry", clamp(num(f.chem) / 100, -1, 1) * 0.8));
    const value = num(f.value);
    const budget = num(f.budget);
    parts.push(part("budget", value > budget ? -2.2 : value <= budget * 0.5 ? 0.35 : value <= budget * 0.85 ? 0.05 : -0.35));
    if (num(f.squadSize) >= num(f.rosterMax, 99)) parts.push(part("squadFull", -0.6));
    // a starter of a stronger club does not step down
    if (f.wouldStep === false) parts.push(part("willing", -0.9));
  } else {
    const avg = num(f.avgStarter, num(f.rating));
    parts.push(part("rating", clamp((avg - num(f.rating)) * 0.08, -0.6, 0.9)));
    // a dressing room that does not get on with him: the org listens; your own feud only a little
    parts.push(part("chemistry", clamp(-num(f.mates) / 100, -0.6, 0.6) + clamp(-num(f.chem) / 100, -0.3, 0.3)));
    if (num(f.contractSeasons, 2) <= 1) parts.push(part("contract", 0.3));
    if (f.isStarter) parts.push(part("starter", -0.7));
    if (f.isFav) parts.push(part("favourite", -1));
    if (num(f.squadSize) <= num(f.rosterMin, 3)) parts.push(part("squadThin", -2.5));
  }
  return parts;
}

const total = (parts) => parts.reduce((a, [, v]) => a + v, 0);

/**
 * Turn the parts into an answer.
 * @param {[string, number][]} parts
 * @param {number} roll 0..1 (the career's repeatable random)
 * @param {{ trial?: boolean }} [o] trial: a lineup wish can end in "one series, then we see"
 * @returns {{ score: number, outcome: "yes"|"trial"|"no", reason: string, pYes: number }}
 */
function decide(parts, roll, o = {}) {
  const score = total(parts);
  const pYes = sigmoid(score * 1.7);
  const pTrial = o.trial ? sigmoid((score + 0.75) * 1.7) : pYes;
  const r = clamp(num(roll, 0.5), 0, 1);
  const outcome = r < pYes ? "yes" : r < pTrial ? "trial" : "no";
  return { score: Math.round(score * 1000) / 1000, outcome, reason: reasonOf(parts, outcome), pYes: Math.round(pYes * 1000) / 1000 };
}

/** the part that decided it: the strongest against a "no", the strongest for a "yes" or "trial" */
function reasonOf(parts, outcome) {
  const named = parts.filter(([n]) => n !== "base");
  if (!named.length) return "none";
  const pick = outcome === "no" ? named.reduce((a, b) => (b[1] < a[1] ? b : a)) : named.reduce((a, b) => (b[1] > a[1] ? b : a));
  // no part really spoke for (or against) it: the coach just goes with his gut
  if (outcome === "no" ? pick[1] >= 0 : pick[1] <= 0) return "gut";
  return pick[0];
}

/** @param {Parameters<typeof lineupParts>[0]} f @param {number} roll */
function judgeLineup(f, roll) {
  return decide(lineupParts(f), roll, { trial: true });
}

/** @param {Parameters<typeof orgParts>[0]} f @param {number} roll */
function judgeOrg(f, roll) {
  // nobody signs what the club cannot pay, nobody releases the last men of a squad
  if (f.kind === "sign" && num(f.value) > num(f.budget)) return { score: -9, outcome: /** @type {"no"} */ ("no"), reason: "budget", pYes: 0 };
  if (f.kind === "release" && num(f.squadSize) <= num(f.rosterMin, 3)) return { score: -9, outcome: /** @type {"no"} */ ("no"), reason: "squadThin", pYes: 0 };
  return decide(orgParts(f), roll);
}

/**
 * After the series of a lineup change: the coach judges whether the user was right.
 * @param {{ wins: number, losses: number, played?: boolean }} r played: the player brought in did play
 * @returns {{ trust: number, verdict: "right"|"wrong"|"even" }}
 */
function review(r) {
  const w = num(r.wins);
  const l = num(r.losses);
  if (w > l) return { trust: Math.min(4, 2 + (w - l)), verdict: "right" };
  if (l > w) return { trust: -Math.min(5, 2 + (l - w)), verdict: "wrong" };
  return { trust: 0, verdict: "even" };
}

/** what a "no" costs in trust: a fair ask little, an unreasonable one more */
function refusalCost(score) {
  return score < -1.6 ? -3 : score < -0.8 ? -2 : -1;
}

/** wishes of the last days (the coach notices nagging) @param {{ date: string }[]} asks @param {string} today */
function recentAsks(asks, today, days = CALM_DAYS) {
  const t = Date.parse(today);
  if (!isFinite(t)) return 0;
  return (asks || []).filter((a) => {
    const d = Date.parse(a && a.date);
    return isFinite(d) && t - d >= 0 && t - d < days * 86400000;
  }).length;
}

/**
 * Apply the active lineup changes to the coach's pick.
 * @param {any[]} pick the coach's three (ids)
 * @param {{ in: any, out: any }[]} changes
 * @param {{ user?: any, available?: (id: any) => boolean, inTeam?: (id: any) => boolean, score?: (id: any) => number }} o
 */
function applyChanges(pick, changes, o = {}) {
  const out = pick.slice();
  const ok = (id) => (o.inTeam ? o.inTeam(id) : true) && (o.available ? o.available(id) : true);
  for (const c of changes || []) {
    if (!c || c.in == null || !ok(c.in) || out.includes(c.in)) continue;
    let at = out.indexOf(c.out);
    if (at < 0) {
      // the one he replaced is out anyway: the weakest of the rest makes way (never the user)
      const others = out.map((id, i) => ({ id, i })).filter((x) => x.id !== o.user);
      if (!others.length) continue;
      const score = o.score || (() => 0);
      at = others.reduce((a, b) => (score(b.id) < score(a.id) ? b : a)).i;
    }
    out[at] = c.in;
  }
  return out;
}

/** a day number "YYYY-MM-DD" + n days */
function addDays(date, n) {
  const t = Date.parse(date);
  if (!isFinite(t)) return date;
  return new Date(t + n * 86400000).toISOString().slice(0, 10);
}

/** chemistry from two directed relations (the same formula wellbeing uses) */
const chemistry = (a, b) => Math.round(((num(a) + num(b)) / 2) * 10) / 10;

function newData() {
  return { changes: [], asks: [], pending: [] };
}

module.exports = {
  KINDS,
  SERIES,
  CALM_DAYS,
  ORG_DAYS,
  ROLE_WEIGHT,
  OPENNESS,
  lineupParts,
  orgParts,
  decide,
  reasonOf,
  judgeLineup,
  judgeOrg,
  review,
  refusalCost,
  recentAsks,
  applyChanges,
  addDays,
  chemistry,
  newData,
};
