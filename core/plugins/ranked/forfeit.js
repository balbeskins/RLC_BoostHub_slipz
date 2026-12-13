"use strict";

/**
 * Ranked: when the bots give up (pure, tested in test/ranked.test.js). The same nerve model gives every other match
 * its profile (career-settings/forfeits.js: career series, tournaments, showmatches, Kick Off).
 *
 * The core decides who has which nerve; our BakkesMod plugin does the rolling in the match. Before a ranked match
 * the core sends a profile per team through the command files (to-game):
 *
 *   { cmd: "forfeit-profile", match: <fixture id>, mode, teams: { orange: { names, tolerance, perGoal, timeWeight,
 *     seed, votes }, blue: null } }
 *
 * The plugin checks after every goal and every 30 s:
 *   p = clamp((deficit - tolerance + 1) * perGoal * (1 + timeWeight * elapsedFraction), 0, 0.9)
 * rolls with the seed, shows the vote, ends the match with the current score and tells the core ("forfeit" event).
 * After the match (or a cancel) the core clears it: { cmd: "forfeit-profile", match, teams: {} }.
 *
 * One player's nerve ("grit", 0..1) comes from how good he is (the strength he plays at), whether he is a pro,
 * his head (mind) and his form of the day, and a mood of the match. Weak, shaky players give up early; pros
 * rarely, but at 10:0 even a pro has had enough. A team votes: everybody has to agree, so a team gives up later
 * than its weakest player would alone and earlier than its toughest.
 */

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

const RULES = {
  tolMin: 2, // a goal deficit below this never makes anybody think about it
  tolSpan: 5, // grit 1 adds this much patience
  perGoalMax: 0.12, // chance a check per goal over the line, the softest player
  perGoalMin: 0.035, // the toughest
  timeMin: 0.25, // how much the clock weighs: tough players care less about it
  timeSpan: 0.6,
  moodSpan: 0.2, // the mood of the match: +-0.1 grit
  checkEvery: 30, // seconds (the plugin's clock)
  pMax: 0.9,
};

/** a stable 31-bit integer from a string */
function seedOf(text) {
  let h = 2166136261;
  for (const ch of String(text)) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 2147483647;
}

/** a small deterministic random from a seed (mulberry32) */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * One player's grit, 0 (gives up at once) .. 1 (never, nearly).
 * p: { rating (the strength he plays at, career scale), pro, mind (0-100, optional), form (rating points), mood (-1..1) }
 */
function gritOf(p) {
  const x = p || {};
  const lvl = clamp((num(x.rating, 70) - 60) / 35, 0, 1);
  let g = 0.12 + 0.45 * lvl + (x.pro ? 0.25 : 0);
  if (x.mind != null && Number.isFinite(Number(x.mind))) g += (num(x.mind) - 70) / 150;
  g += num(x.form) * 0.025;
  g += clamp(num(x.mood), -1, 1) * (RULES.moodSpan / 2);
  return clamp(g, 0, 1);
}

/** one player's numbers from his grit */
function playerProfile(grit) {
  const g = clamp(num(grit, 0.5), 0, 1);
  return {
    tolerance: RULES.tolMin + g * RULES.tolSpan,
    perGoal: RULES.perGoalMax - g * (RULES.perGoalMax - RULES.perGoalMin),
    timeWeight: RULES.timeMin + (1 - g) * RULES.timeSpan,
  };
}

/**
 * The profile of one team for the plugin.
 * players: [{ name, rating, pro, mind, form }]; o: { seed: string|number }
 * -> { names, tolerance (int), perGoal, timeWeight, seed (int), votes, grit: [...] } (grit only for the log/tests)
 */
function teamProfile(players, o = {}) {
  const list = (Array.isArray(players) ? players : []).filter(Boolean);
  if (!list.length) return null;
  const base = typeof o.seed === "number" ? o.seed >>> 0 : seedOf(o.seed != null ? o.seed : list.map((p) => p.name).join("|"));
  const mood = rng(base ^ 0x5bd1e995);
  const grits = list.map((p) => gritOf({ ...p, mood: p.mood != null ? p.mood : mood() * 2 - 1 }));
  const each = grits.map(playerProfile);
  const avgOf = (k) => each.reduce((a, e) => a + e[k], 0) / each.length;
  // a vote of all: closer to the most stubborn player, and every extra "yes" needed makes it a little less likely
  const tolMax = Math.max(...each.map((e) => e.tolerance));
  const tolerance = Math.round(avgOf("tolerance") + (tolMax - avgOf("tolerance")) * 0.6);
  const geo = Math.exp(each.reduce((a, e) => a + Math.log(e.perGoal), 0) / each.length);
  const perGoal = geo * Math.pow(0.85, list.length - 1);
  return {
    names: list.map((p) => String(p.name || "?")),
    tolerance: clamp(tolerance, RULES.tolMin, RULES.tolMin + RULES.tolSpan),
    perGoal: Math.round(clamp(perGoal, 0.01, RULES.perGoalMax) * 1000) / 1000,
    timeWeight: Math.round(clamp(avgOf("timeWeight"), 0, 1) * 100) / 100,
    seed: (base % 2147483646) + 1,
    votes: list.length,
    grit: grits.map((g) => Math.round(g * 100) / 100),
  };
}

/** the plugin's chance at one check (the formula of the protocol) */
function chance(profile, deficit, elapsedFraction) {
  if (!profile) return 0;
  const x = (num(deficit) - num(profile.tolerance) + 1) * num(profile.perGoal) * (1 + num(profile.timeWeight) * clamp(num(elapsedFraction), 0, 1));
  return clamp(x, 0, RULES.pMax);
}

/** the chance to have given up after `checks` checks at this deficit (for tests and the tuning) */
function oddsAfter(profile, deficit, checks, elapsedFraction = 0.5) {
  const p = chance(profile, deficit, elapsedFraction);
  return 1 - Math.pow(1 - p, Math.max(0, num(checks)));
}

/** the command for the plugin; teams: { orange: profile|null, blue: profile|null } ({} clears) */
function command(match, mode, teams, you) {
  const clean = (t) => (t ? { names: t.names, tolerance: t.tolerance, perGoal: t.perGoal, timeWeight: t.timeWeight, seed: t.seed, votes: t.votes } : null);
  const out = {};
  if (teams && "orange" in teams) out.orange = clean(teams.orange);
  if (teams && "blue" in teams) out.blue = clean(teams.blue);
  const cmd = { cmd: "forfeit-profile", match, mode: Number(mode) || null, teams: out };
  // the user may give up too (through the pause menu in the match): their team, names for the notice
  if (you && Array.isArray(you.names) && you.names.length) cmd.you = { names: you.names.map((n) => String(n || "?")) };
  return cmd;
}

/** a forfeit report of the plugin, checked: { match, team, score: [blue, orange], elapsed } | null */
function readReport(value) {
  if (!value || typeof value !== "object") return null;
  if (value.kind != null && value.kind !== "rlcareercore-event" && value.kind !== "rlcareercore-forfeit") return null;
  const name = value.ev || value.event;
  if (name !== "forfeit") return null;
  if (value.team !== "orange" && value.team !== "blue") return null;
  const score = Array.isArray(value.score) && value.score.length === 2 ? value.score.map((n) => Math.max(0, Math.round(num(n)))) : null;
  return { match: num(value.match, null), team: value.team, score, elapsed: num(value.elapsed, null), votes: num(value.votes, null), at: num(value.at, 0) };
}

module.exports = { RULES, seedOf, rng, gritOf, playerProfile, teamProfile, chance, oddsAfter, command, readReport };
