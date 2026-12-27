"use strict";

/**
 * The academy's rules: levels, places and upkeep, intake days, prospects, weekly growth and loan offers.
 * Pure functions (no game, no ctx), so they can be tested on their own. Money is real money
 * (legacy economy: × the game's scale, see main.js).
 *
 *  - The facility (levels 1-8) gives quality: weekly growth, better finds, a few base places, weekly upkeep.
 *  - More places are bought one by one (each dearer than the last) and cost upkeep too, as does every
 *    prospect in the academy: the budget is the only limit on how many prospects a club keeps.
 *  - New prospects only come on the intake days of the season (2-4, setting): scouts search in the
 *    four weeks before an intake day and report on it.
 *  - Potential: most finds end up between 70 and 85; 90+ needs a high level, a good scout and a youth coach.
 *  - Growth: steady in the academy, faster on loan (playing time).
 */

const L = (de, en) => ({ de, en });

/**
 * level 1..8: price of the step, facility upkeep a week, base places, weekly growth chance, gain per success.
 * Scouting quality also rises with the level (see POTENTIAL).
 */
const LEVELS = [
  { price: 60000, upkeep: 400, places: 3, chance: 0.22, gain: 0.3 },
  { price: 120000, upkeep: 600, places: 3, chance: 0.24, gain: 0.315 },
  { price: 220000, upkeep: 900, places: 4, chance: 0.26, gain: 0.33 },
  { price: 380000, upkeep: 1300, places: 4, chance: 0.28, gain: 0.345 },
  { price: 620000, upkeep: 1800, places: 5, chance: 0.3, gain: 0.36 },
  { price: 1000000, upkeep: 2500, places: 5, chance: 0.32, gain: 0.375 },
  { price: 1600000, upkeep: 3400, places: 6, chance: 0.34, gain: 0.39 },
  { price: 2500000, upkeep: 4500, places: 6, chance: 0.36, gain: 0.405 },
];
const MAX_LEVEL = LEVELS.length;
/** extra places: the first costs `price`, each further one `grow` times more; every place costs `upkeep` a week */
const PLACE = { price: 25000, grow: 1.3, upkeep: 200, max: 30 };
/** board, coaching and pocket money of one prospect in the academy, a week */
const PROSPECT_UPKEEP = 350;
/** scouts can be sent at most this many days before an intake day ... */
const SEARCH_DAYS = 28;
/** ... and no later than this many days before it */
const MIN_SEARCH_DAYS = 7;
const SEARCH_FEE = 4000;
/** intake days: the first this many days after the season start, then spread over the season */
const FIRST_INTAKE_DAYS = 28;
const MIN_INTAKE_GAP = 42;
const SEASON_FALLBACK_DAYS = 330;
const INTAKES = { min: 2, max: 4, default: 3 };
const LEAVE_AGE = 19;
const LOAN_WEEKS = [4, 8, 12];
const MIN_AVAILABLE = 3;

/** what a search looks for: rating bounds, room below the potential and a small shift of the potential */
const FOCUS = {
  balanced: { rating: [44, 58], room: [14, 26], pot: 0, name: L("Allrounder", "All-rounder") },
  talent: { rating: [40, 52], room: [20, 32], pot: 1, name: L("Rohdiamant", "Raw talent") },
  ready: { rating: [52, 64], room: [8, 16], pot: -1, name: L("Sofort bereit", "Ready now") },
};

/**
 * Potential of a find: a bell around `base` (+ level, scout, youth coach, talent setting, focus) with spread `sd`;
 * above `soft` it is squeezed, and it never passes the cap: 84 + level + coach tier + scout tier - 1 (max 97).
 */
const POTENTIAL = { base: 74, perLevel: 0.7, perScout: 0.8, perCoach: 0.6, sd: 5, soft: 86, squeeze: 0.5, floor: 60, capBase: 84, top: 97 };

/**
 * playing time at the host club: `mult` on the loan manager's chance per game,
 * `week` = weekly chance of LOAN_GAIN from training and playing with the host
 */
const PLAYTIME = {
  starter: { mult: 1.25, week: 0.5, name: L("Stammspieler", "Starter") },
  rotation: { mult: 1, week: 0.4, name: L("Rotation", "Rotation") },
  bench: { mult: 0.7, week: 0.25, name: L("Ergänzung", "Squad player") },
};
const LOAN_GAIN = 0.3;
/** a lost game of the host counts this much of a won one */
const LOAN_LOSS = 0.5;

const growthMult = (setting) => (setting === "slow" ? 0.75 : setting === "fast" ? 1.3 : 1);
const talentShift = (setting) => (setting === "low" ? -3 : setting === "high" ? 3 : 0);
const intakeCount = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(INTAKES.min, Math.min(INTAKES.max, n)) : INTAKES.default;
};

/** a small seeded random generator (0 <= x < 1) */
function rng(seed) {
  let a = hash(seed) >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(v) {
  if (typeof v === "number" && Number.isFinite(v)) return v | 0;
  const s = String(v);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h | 0;
}
const between = (rand, lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** the highest potential a search can find */
function potentialCap(level, coachTier, scoutTier, talent) {
  const lv = clamp(Number(level) || 1, 1, MAX_LEVEL);
  const coach = clamp(Number(coachTier) || 0, 0, 3);
  const tier = clamp(Number(scoutTier) || 1, 1, 3);
  const t = talent === "high" ? 1 : talent === "low" ? -1 : 0;
  return Math.min(POTENTIAL.top, POTENTIAL.capBase + lv + coach + (tier - 1) + t);
}

/** the centre of the potential bell */
function potentialMean(o) {
  const lv = clamp(Number(o.level) || 1, 1, MAX_LEVEL);
  const tier = clamp(Number(o.scoutTier) || 1, 1, 3);
  const coach = clamp(Number(o.coachTier) || 0, 0, 3);
  const focus = FOCUS[o.focus] || FOCUS.balanced;
  return POTENTIAL.base + POTENTIAL.perLevel * (lv - 1) + POTENTIAL.perScout * (tier - 1) + POTENTIAL.perCoach * coach + talentShift(o.talent) + focus.pot;
}

/** one potential: a bell curve (sum of four randoms), squeezed at the top, capped */
function rollPotential(rand, o) {
  const z = (rand() + rand() + rand() + rand() - 2) / Math.sqrt(4 / 12);
  let pot = potentialMean(o) + POTENTIAL.sd * z;
  if (pot > POTENTIAL.soft) pot = POTENTIAL.soft + (pot - POTENTIAL.soft) * POTENTIAL.squeeze;
  return clamp(Math.round(pot), POTENTIAL.floor, potentialCap(o.level, o.coachTier, o.scoutTier, o.talent));
}

/**
 * The prospects one finished search brings.
 * @param {() => number} rand
 * @param {{ level: number, focus: string, scoutTier: number, width: number, talent?: string, coachTier?: number, days?: number,
 *           name: (rand: () => number) => string, nation: (rand: () => number) => string|null, nextId: () => number }} o
 *   days = how long the scout searched (a full four weeks finds more)
 */
function makeProspects(rand, o) {
  const focus = FOCUS[o.focus] || FOCUS.balanced;
  const tier = clamp(Number(o.scoutTier) || 1, 1, 3);
  const level = clamp(Number(o.level) || 1, 1, MAX_LEVEL);
  const days = o.days == null ? SEARCH_DAYS : Number(o.days) || 0;
  const full = clamp((days - MIN_SEARCH_DAYS) / (SEARCH_DAYS - MIN_SEARCH_DAYS), 0, 1);
  let count = 1 + (rand() < 0.25 + 0.35 * full ? 1 : 0) + (rand() < 0.05 * (level - 1) ? 1 : 0);
  const out = [];
  while (count-- > 0) {
    const potential = rollPotential(rand, { ...o, level, scoutTier: tier });
    const room = between(rand, focus.room[0], focus.room[1]);
    const rating = Math.min(potential - 3, clamp(potential - room, focus.rating[0], focus.rating[1]));
    const w = Math.max(1, Number(o.width) || 8);
    const centre = potential + Math.round((rand() * 2 - 1) * w * 0.6);
    const rw = [4, 3, 2][tier - 1];
    out.push({
      id: o.nextId(),
      name: o.name(rand),
      nation: o.nation(rand),
      age: rand() < 0.7 ? 15 : 16,
      rating,
      potential,
      estLo: Math.max(rating + 1, centre - w),
      estHi: Math.min(99, centre + w),
      ratingLo: Math.max(40, rating - rw),
      ratingHi: rating + rw,
      status: "report",
    });
  }
  return out;
}

/** close to the potential a success brings less: full gain from 10 points room, half at none */
const roomFactor = (room) => 0.5 + 0.5 * Math.min(1, Math.max(0, Number(room) || 0) / 10);

/** weekly chance in the academy: the level's chance, the youth coach adds his share of it (+10 % = × 1.1) */
function academyChance(level, coachBonus) {
  const lv = LEVELS[clamp(Number(level) || 1, 1, MAX_LEVEL) - 1];
  return Math.min(0.9, lv.chance * (1 + (Number(coachBonus) || 0)));
}

/** one success: `gain` scaled by the room left, never past the potential. Changes `p.rating`, returns the gain. */
function step(p, gain) {
  const room = p.potential - p.rating;
  if (room <= 0) return 0;
  const g = Math.min(room, gain * roomFactor(room));
  const before = p.rating;
  p.rating = Math.round((p.rating + g) * 1000) / 1000;
  return p.rating - before; // what was really added (after rounding)
}

/**
 * One week in the academy for one prospect. Changes `p.rating` and returns the gain.
 * @param {{ rating: number, potential: number }} p
 * @param {number} level 1..8
 * @param {number} coachBonus the youth coach's academy bonus (0.1 = +10 % chance)
 * @param {number} mult growth setting
 * @param {() => number} rand
 */
function growWeek(p, level, coachBonus, mult, rand) {
  const lv = LEVELS[clamp(Number(level) || 1, 1, MAX_LEVEL) - 1];
  if (p.potential - p.rating <= 0 || rand() >= academyChance(level, coachBonus)) return 0;
  return step(p, lv.gain * mult);
}

/** expected weekly gain in the academy (room = the estimated room to the potential) */
function expectedAcademyWeek(level, coachBonus, mult, room = 10) {
  const lv = LEVELS[clamp(Number(level) || 1, 1, MAX_LEVEL) - 1];
  return Math.min(Math.max(0, room), academyChance(level, coachBonus) * lv.gain * mult * roomFactor(room));
}

/**
 * One week on loan (training and playing with the host club): a roll by playing time.
 * The host's games add their own rolls (main.js, with the loan manager's chance).
 */
function loanWeek(p, playtime, mult, rand) {
  const pt = PLAYTIME[playtime] || PLAYTIME.rotation;
  if (p.potential - p.rating <= 0 || rand() >= pt.week) return 0;
  return step(p, LOAN_GAIN * mult);
}

/** chance of a development roll for one game of the host club */
function loanGameChance(lmChance, playtime, won) {
  const pt = PLAYTIME[playtime] || PLAYTIME.rotation;
  return (Number(lmChance) || 0) * pt.mult * (won ? 1 : LOAN_LOSS);
}

/**
 * Expected gain of a whole loan (room ignored: the cap is the player's potential).
 * @param {{ weeks: number, games: number, playtime: string, lm: { chance: number, gain: number } | null, mult: number, winRate?: number }} o
 */
function expectedLoan(o) {
  const pt = PLAYTIME[o.playtime] || PLAYTIME.rotation;
  const mult = Number(o.mult) || 1;
  const win = o.winRate == null ? 0.5 : clamp(Number(o.winRate) || 0, 0, 1);
  const weekly = (Number(o.weeks) || 0) * pt.week * LOAN_GAIN * mult;
  const lm = o.lm || { chance: 0, gain: 0 };
  const perGame = (loanGameChance(lm.chance, o.playtime, true) * win + loanGameChance(lm.chance, o.playtime, false) * (1 - win)) * (Number(lm.gain) || 0) * mult;
  return weekly + (Number(o.games) || 0) * perGame;
}

// ------------------------------------------------------------------ places and money

/** places for prospects: the level's base places plus the bought ones */
function placesOf(level, extra) {
  const lv = clamp(Number(level) || 0, 0, MAX_LEVEL);
  return lv ? LEVELS[lv - 1].places + Math.max(0, Number(extra) || 0) : 0;
}

/** price of the next extra place (real money), or null at the limit */
function placePrice(extra) {
  const n = Math.max(0, Number(extra) || 0);
  return n >= PLACE.max ? null : Math.round((PLACE.price * Math.pow(PLACE.grow, n)) / 1000) * 1000;
}

/** what the academy costs a week (real money) */
function upkeepOf(o) {
  const lv = clamp(Number(o.level) || 0, 0, MAX_LEVEL);
  if (!lv) return { facility: 0, places: 0, prospects: 0, total: 0 };
  const facility = LEVELS[lv - 1].upkeep;
  const places = Math.max(0, Number(o.extraPlaces) || 0) * PLACE.upkeep;
  const prospects = Math.max(0, Number(o.enrolled) || 0) * PROSPECT_UPKEEP;
  return { facility, places, prospects, total: facility + places + prospects };
}

// ------------------------------------------------------------------ the season's intake days

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isoOk = (d) => typeof d === "string" && ISO.test(d.slice(0, 10));
function addDaysIso(date, n) {
  const d = new Date(date.slice(0, 10) + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const daysIso = (a, b) => Math.round((Date.parse(b.slice(0, 10) + "T00:00:00Z") - Date.parse(a.slice(0, 10) + "T00:00:00Z")) / 86400000);

/**
 * The intake days of a season: the first four weeks after the start, the others spread over the season,
 * each moved to the day after an event when one ends soon after its slot.
 * @param {{ start: string, end?: string|null, count?: number, eventEnds?: string[] }} o
 * @returns {string[]} ISO dates, ascending
 */
function intakeDates(o) {
  if (!o || !isoOk(o.start)) return [];
  const start = o.start.slice(0, 10);
  const count = intakeCount(o.count == null ? INTAKES.default : o.count);
  let span = isoOk(o.end) ? daysIso(start, o.end) : 0;
  if (!(span >= 120)) span = SEASON_FALLBACK_DAYS;
  const after = (o.eventEnds || []).filter(isoOk).map((e) => addDaysIso(e, 1)).sort();
  const last = addDaysIso(start, span - 7);
  const out = [addDaysIso(start, FIRST_INTAKE_DAYS)];
  for (let i = 1; i < count; i++) {
    const slot = addDaysIso(start, Math.round((span * i) / count));
    const gap = addDaysIso(out[out.length - 1], MIN_INTAKE_GAP);
    const from = slot > gap ? slot : gap;
    const until = addDaysIso(from, Math.round(span / count / 2));
    const date = after.find((e) => e >= from && e <= until) || from;
    if (date > last) break;
    out.push(date);
  }
  return out;
}

/**
 * Where a talent search stands today: the intake day it would report on, and whether scouts can go now.
 * @returns {{ intake: string, days: number, open: boolean, opens: string } | null} null: no intake left this season
 */
function searchPlan(dates, today) {
  for (const d of dates || []) {
    if (!(d > today)) continue;
    const days = daysIso(today, d);
    if (days < MIN_SEARCH_DAYS) continue;
    return { intake: d, days, open: days <= SEARCH_DAYS, opens: addDaysIso(d, -SEARCH_DAYS) };
  }
  return null;
}

// ------------------------------------------------------------------ older saves

/**
 * Save data v1 (levels 1-5, fixed places) -> v2 (levels 1-8, bought places).
 * The level keeps its number (on the new, dearer ladder that is what the money spent buys);
 * the old places are kept as free extra places, so nobody has to leave. Prospects stay as they are.
 */
function migrateV1(d) {
  const out = d && typeof d === "object" ? d : {};
  const OLD_PLACES = [0, 3, 4, 5, 6, 8];
  const level = clamp(Math.floor(Number(out.level) || 0), 0, 5);
  const enrolled = Array.isArray(out.prospects) ? out.prospects.filter((p) => p && p.status === "academy").length : 0;
  const base = level ? LEVELS[level - 1].places : 0;
  out.level = level;
  out.extraPlaces = level ? Math.max(0, Math.max(OLD_PLACES[level], enrolled) - base) : 0;
  if (out.seasonStart === undefined) out.seasonStart = null;
  if (out.seasonOf === undefined) out.seasonOf = null;
  return out;
}

/**
 * What a save kept from the Addon Manager's "Youth Academy" add-on (Billy, MIT; state.hubPlusData["youth-academy"]),
 * read only: its facility, everybody in it and its open reports. Its levels go up to 10, ours to 8; places are bought
 * here, so everybody who is in keeps a place. Players it signed are players of the game already: they become
 * graduates. Its loans stay with the game (who is out on loan there comes back by his own absence).
 * @param {any} old @param {{ date: string|null, players: any[], teamId: any, nextId: () => number }} o
 * @returns {{ level: number, extraPlaces: number, prospects: any[], graduates: any[] } | null} null: nothing to take over
 */
function fromAddon(old, o) {
  const a = old && typeof old === "object" ? old.youthAcademy : null;
  if (!a || typeof a !== "object") return null;
  const level = clamp(Math.floor(Number(a.tier) || 0), 0, MAX_LEVEL);
  if (!level) return null;
  const n = (v, d) => (v != null && Number.isFinite(Number(v)) ? Number(v) : d);
  const one = (p, status, scout, found) => {
    if (!p || typeof p !== "object" || !p.name || p.rating == null) return null;
    const rating = clamp(n(p.ratingExact, n(p.rating, 50)), 40, 98);
    const potential = clamp(Math.round(n(p.potential, rating + 10)), Math.ceil(rating), 99);
    const lo = Math.max(Math.floor(rating) + 1, Math.round(n(p.potentialMin, potential - 6)));
    const out = {
      id: o.nextId(), name: String(p.name).slice(0, 24), nation: p.nation || null, age: clamp(Math.round(n(p.age, 15)), 15, LEAVE_AGE - 1), rating, potential,
      estLo: Math.min(lo, 98), estHi: clamp(Math.round(n(p.potentialMax, potential + 6)), Math.min(lo, 98) + 1, 99),
      ratingLo: Math.round(n(p.ratingMin, rating - 2)), ratingHi: Math.round(n(p.ratingMax, rating + 2)),
      status, foundOn: found || o.date || null, scoutName: scout || "", focus: "balanced",
    };
    if (status === "academy") Object.assign(out, { joinedOn: p.signedDate || o.date || null, startRating: rating, gained: 0, week: 0 });
    return out;
  };
  const list = (x) => (Array.isArray(x) ? x : []);
  const inside = list(a.academyProspects).map((p) => one(p, "academy", p && p.scoutName, p && p.signedDate)).filter(Boolean);
  const open = list(a.reports)
    .flatMap((r) => list(r && r.prospects).filter((p) => p && p.status === "available").map((p) => one(p, "report", r.scoutName, r.date)))
    .filter(Boolean)
    .slice(-12);
  const byId = new Map(list(o.players).map((p) => [p && p.id, p]));
  const graduates = list(a.youthIds)
    .map((id) => byId.get(id))
    .filter((p) => p && !p.retired && p.teamId === o.teamId)
    .map((p) => ({ playerId: p.id, name: p.name, signedOn: p.signedDate || o.date || null, fromRating: p.ratingExact == null ? Number(p.rating) || 0 : Number(p.ratingExact) }));
  return { level, extraPlaces: Math.min(PLACE.max, Math.max(0, inside.length - LEVELS[level - 1].places)), prospects: inside.concat(open), graduates };
}

/** how much the player would play at a club: by the club's third best rating */
function playtimeAt(rating, hostRatings) {
  const top = hostRatings.slice().sort((a, b) => b - a);
  const third = top[2] == null ? 0 : top[2];
  if (rating >= third) return "starter";
  if (rating >= third - 5) return "rotation";
  return "bench";
}

/**
 * Three loan offers for a player (the same all week).
 * @param {() => number} rand
 * @param {{ id: number, name: string, ratings: number[] }[]} clubs candidate clubs (same region first)
 * @param {number} rating the player's rating
 */
function loanOffers(rand, clubs, rating) {
  const pool = shuffle(rand, clubs.slice());
  const weeks = shuffle(rand, LOAN_WEEKS.slice());
  return pool.slice(0, 3).map((c, i) => ({ hostId: c.id, hostName: c.name, weeks: weeks[i % weeks.length], playtime: playtimeAt(rating, c.ratings) }));
}

function shuffle(rand, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** price of the next level (real money), or null at the top */
function priceOf(level) {
  return level >= 0 && level < MAX_LEVEL ? LEVELS[level].price : null;
}

module.exports = {
  L, LEVELS, MAX_LEVEL, PLACE, PROSPECT_UPKEEP, SEARCH_DAYS, MIN_SEARCH_DAYS, SEARCH_FEE, FIRST_INTAKE_DAYS, MIN_INTAKE_GAP, INTAKES,
  LEAVE_AGE, LOAN_WEEKS, LOAN_GAIN, MIN_AVAILABLE, FOCUS, POTENTIAL, PLAYTIME,
  growthMult, talentShift, intakeCount, rng, hash, makeProspects, potentialCap, potentialMean, rollPotential,
  growWeek, academyChance, expectedAcademyWeek, loanWeek, loanGameChance, expectedLoan, roomFactor,
  playtimeAt, loanOffers, priceOf, placesOf, placePrice, upkeepOf, intakeDates, searchPlan, migrateV1, fromAddon,
  addDaysIso, daysIso, clamp,
};
