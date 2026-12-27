"use strict";

/**
 * The recognized organizer (issue 104, Will's idea; pure logic, no game access).
 *
 * Whoever is a big name in the scene can apply for recognition: a big following (Y, YouTube and Twitch together), or
 * results the RLCS knows. The answer comes after a few days. A recognized organizer gets, for a year,
 *  - a grant towards the prize pool of a few own tournaments (paid at the start, less with a half-empty field), and
 *  - titles of the tournament in words of his own: the champion's, the finalist's and one for everybody who played.
 * A no is remembered for a while; a flop makes the next yes less likely.
 *
 * Kept in the tournaments' data: official = { status: "pending" | "yes" | "no", asked, answerOn, until, left, share, by }.
 */

const E = require("../ewc/engine");
const { addDays, cmpDate, daysBetween } = E.dates;

const L = (de, en) => ({ de, en });
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const RULES = {
  reach: 200000,
  /** results 0..1 (the club's place in the ranking, a player's own level): this much is known among the RLCS */
  results: 0.85,
  answerMin: 3,
  answerMax: 6,
  /** a yes holds this long, with this many grants; a no may be asked again after `cooldown` days */
  days: 365,
  grants: 3,
  cooldown: 60,
  /** the grant: a share of the prize pool by standing, up to `cap` real dollars */
  share: [0.3, 0.6],
  cap: 300000,
  chance: { base: 0.6, more: 0.3, flop: -0.3, good: 0.1, max: 0.95 },
};
/** the colours an own title can have (titles/rewards.js LOOK) */
const LOOKS = ["gold", "ice", "purple", "red", "lime", "white"];
/** which places can have a title of their own */
const PLACES = ["champion", "finalist", "participant"];
const TITLE_MAX = 40;

/** does the user have the name for it? who: { reach, results } */
function standing(who) {
  const reach = Math.max(0, Number(who && who.reach) || 0);
  const results = clamp(Number(who && who.results) || 0, 0, 1);
  const byReach = reach >= RULES.reach;
  const byResults = results >= RULES.results;
  // how far over the bar: 0 just there, 1 five times the reach or the very best
  const over = Math.max(byReach ? clamp(Math.log(reach / RULES.reach) / Math.log(5), 0, 1) : 0, byResults ? (results - RULES.results) / (1 - RULES.results) : 0);
  return { ok: byReach || byResults, by: byReach ? "reach" : byResults ? "results" : null, reach, results, need: RULES.reach, needResults: RULES.results, over };
}

/** is the recognition valid today */
const valid = (o, today) => !!(o && o.status === "yes" && o.until && cmpDate(today, o.until) <= 0);

/** can the user apply today: { ok } or { ok: false, why: "pending" | "valid" | "cooldown" | "name", until? } */
function canApply(o, today, st) {
  if (o && o.status === "pending") return { ok: false, why: "pending", until: o.answerOn };
  if (valid(o, today)) return { ok: false, why: "valid", until: o.until };
  if (o && o.status === "no" && daysBetween(o.answerOn, today) < RULES.cooldown) return { ok: false, why: "cooldown", until: addDays(o.answerOn, RULES.cooldown) };
  if (!st.ok) return { ok: false, why: "name" };
  return { ok: true };
}

/** the chance of a yes; last: how the user's last own event went ("good" | "flop" | null) */
function chanceOf(st, last) {
  const c = RULES.chance;
  return clamp(c.base + c.more * st.over + (last === "flop" ? c.flop : last === "good" ? c.good : 0), 0.05, c.max);
}

/** the application goes out: the answer is drawn now and told on its day */
function apply(data, today, st, last, rand) {
  const can = canApply(data.official, today, st);
  if (!can.ok) return Object.assign({ error: `official-${can.why}` }, can);
  const wait = RULES.answerMin + Math.floor(rand() * (RULES.answerMax - RULES.answerMin + 1));
  const yes = rand() < chanceOf(st, last);
  data.official = { status: "pending", asked: today, answerOn: addDays(today, wait), yes, by: st.by, share: Math.round((RULES.share[0] + (RULES.share[1] - RULES.share[0]) * st.over) * 100) / 100 };
  return { ok: true, answerOn: data.official.answerOn };
}

/** the day's look: an answer that is due. Returns "yes", "no" or null */
function answer(data, today) {
  const o = data.official;
  if (!o || o.status !== "pending" || cmpDate(o.answerOn, today) > 0) return null;
  const yes = !!o.yes;
  delete o.yes; // told now
  o.status = yes ? "yes" : "no";
  if (yes) Object.assign(o, { until: addDays(today, RULES.days), left: RULES.grants });
  else o.answerOn = today;
  return o.status;
}

/** the grant for a prize pool, in the career's money (0: none) */
function grantFor(prize, o, today, scale) {
  if (!valid(o, today) || !(o.left > 0)) return 0;
  return Math.round(Math.min((Number(prize) || 0) * (Number(o.share) || 0), RULES.cap * (scale || 1)));
}

/** a title's text: one line, no signs the game reads as something else, at most 40 characters */
function cleanTitle(text) {
  return String(text == null ? "" : text).replace(/[\u0000-\u001f\u007f\t|{}<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, TITLE_MAX).trim();
}
/** the own titles of a tournament's settings, or null when there is none */
function titlesOf(input) {
  if (!input || typeof input !== "object") return null;
  const out = {};
  for (const k of PLACES) {
    const text = cleanTitle(input[k]);
    if (text) out[k] = text;
  }
  if (!Object.keys(out).length) return null;
  out.look = LOOKS.includes(input.look) ? input.look : "gold";
  return out;
}

/** what the pages show */
function viewOf(o, today, st, scale) {
  const can = canApply(o, today, st);
  const on = valid(o, today);
  return {
    status: on ? "yes" : o && o.status === "pending" ? "pending" : o && o.status === "no" && can.why === "cooldown" ? "no" : "none",
    can: can.ok,
    why: can.ok ? null : can.why,
    until: can.until || null,
    left: on ? o.left || 0 : 0,
    share: on ? o.share : null,
    cap: Math.round(RULES.cap * (scale || 1)),
    reach: Math.round(st.reach),
    need: st.need,
    results: st.results,
    needResults: st.needResults,
    grants: RULES.grants,
  };
}

const TEXT = {
  yesTitle: L("Du bist jetzt anerkannter Veranstalter", "You are a recognized organizer now"),
  yesBody: L(
    "Deine Bewerbung ist angenommen, sie gilt bis {until}. Für {n} eigene Turniere gibt es einen Zuschuss von {share} % des Preisgelds, höchstens {cap}. Und du darfst eigene Titel vergeben. Beides stellst du beim Planen eines Turniers ein.",
    "Your application was accepted, it is valid until {until}. For {n} tournaments of your own there is a grant of {share}% of the prize pool, {cap} at most. And you may award titles of your own. You set both when you plan a tournament."
  ),
  noTitle: L("Deine Bewerbung als Veranstalter", "Your application as an organizer"),
  noBody: L("Diesmal hat es nicht gereicht. Ab {again} kannst du dich noch einmal bewerben. Mehr Reichweite, gute Ergebnisse und ein gelungenes Turnier helfen.", "It was not enough this time. You can apply again from {again}. More reach, good results and a successful tournament help."),
  newsHead: L("{host} ist anerkannter Veranstalter", "{host} is a recognized organizer"),
  newsBody: L("{host} darf ab sofort geförderte Turniere mit eigenen Titeln ausrichten.", "{host} may now run funded tournaments with titles of their own."),
};

module.exports = { RULES, LOOKS, PLACES, TITLE_MAX, TEXT, standing, valid, canApply, chanceOf, apply, answer, grantFor, cleanTitle, titlesOf, viewOf };
