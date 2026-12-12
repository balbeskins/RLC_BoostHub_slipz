"use strict";

/**
 * Ratings for players that come from a pack, on the game's own scale.
 *
 * The game rates its real pros from their club: a club has a strength (the weakest RLCS clubs about 60, the best
 * about 95), and each pro gets that strength plus or minus 3. Free agents it knows sit between 44 and 92, most of
 * them 55 to 75. A rating here is made the same way, and every step is written into `basis`, so anyone can see why:
 *
 *   1. anchor   the strength of the game's club the player joins, or the game's own rating of that free agent.
 *               Without one: the level of the player's team (tier) plus the best results:
 *                 tier 1 (world level, majors / worlds) 84 · tier 2 (an RLCS region's top 16) 74
 *                 tier 3 (qualifiers, semi-pro) 66 · tier 4 (academies, amateurs) 58 · unknown 52
 *               results (best one counts, each further top-4 finish +0.5, at most +10 in all):
 *                 tier-1 event: 1st +8, 2nd +6, top 4 +4, top 8 +2
 *                 tier-2 event: 1st +5, 2nd +4, top 4 +3, top 8 +1.5
 *                 tier-3 event: 1st +2, top 4 +1
 *   2. role     substitute -3; inactive -5; retired -8; content creator -10
 *   3. age      under 17 -3, 17 -2, 18 -1, 19-25 0, 26-27 -1, 28-29 -2, 30 and older -4
 *   4. limits   45 to 95 (the game's limits for real pros); a rating the pack sets itself is kept (40 to 99)
 *
 * Potential: the rating plus room to grow by age (16 and younger +14, 17 +12, 18 +10, 19 +8, 20 +6, 21 +5,
 * 22 +4, 23 +3, 24 +2, 25 +1, older 0; nothing for inactive or retired players), at most 99.
 */

const { clamp } = require("./util");

const TIER_BASE = { 1: 84, 2: 74, 3: 66, 4: 58, 5: 52 };
const PLACE_POINTS = {
  1: [[1, 8], [2, 6], [4, 4], [8, 2]],
  2: [[1, 5], [2, 4], [4, 3], [8, 1.5]],
  3: [[1, 2], [4, 1]],
};
const BONUS_MAX = 10;
const STATUS_ADJ = { active: 0, substitute: -3, inactive: -5, retired: -8, creator: -10 };
const RATING = { min: 45, max: 95, ownMin: 40, ownMax: 99 };

/** points for one result: { tier, place } */
function resultPoints(r) {
  if (!r) return 0;
  const table = PLACE_POINTS[Number(r.tier)];
  const place = Number(r.place);
  if (!table || !Number.isFinite(place) || place < 1) return 0;
  for (const [upTo, pts] of table) if (place <= upTo) return pts;
  return 0;
}

/** the results bonus: the best result, +0.5 for every further top-4 finish, at most +10 */
function resultBonus(results) {
  const list = (Array.isArray(results) ? results : []).map((r) => ({ r, p: resultPoints(r) })).filter((x) => x.p > 0);
  if (!list.length) return 0;
  list.sort((a, b) => b.p - a.p);
  const more = list.slice(1).filter((x) => Number(x.r.place) <= 4).length;
  return Math.min(BONUS_MAX, list[0].p + 0.5 * more);
}

function ageAdj(age) {
  // unknown age (null too, which Number() would make 0): no change
  const a = age == null || age === "" ? NaN : Number(age);
  if (!Number.isFinite(a)) return 0;
  if (a < 17) return -3;
  if (a < 18) return -2;
  if (a < 19) return -1;
  if (a <= 25) return 0;
  if (a <= 27) return -1;
  if (a <= 29) return -2;
  return -4;
}

function growthRoom(age) {
  const a = age == null || age === "" ? NaN : Number(age);
  if (!Number.isFinite(a)) return 4;
  if (a <= 16) return 14;
  const table = { 17: 12, 18: 10, 19: 8, 20: 6, 21: 5, 22: 4, 23: 3, 24: 2, 25: 1 };
  return table[Math.floor(a)] != null ? table[Math.floor(a)] : 0;
}

/**
 * @param {{ status?: string, role?: string, age?: number|null, tier?: number|null, results?: {tier:number,place:number}[],
 *   anchor?: number|null, anchorWhat?: string, rating?: number|null, potential?: number|null }} input
 * @param {{ soften?: (r: number) => number }} [opts] soften: the game's own top-end softening, applied like it does for its pros
 * @returns {{ rating: number, potential: number, basis: string[] }}
 */
function deriveRating(input, opts = {}) {
  const p = input || {};
  const basis = [];
  let rating;
  if (p.rating != null && Number.isFinite(Number(p.rating))) {
    rating = clamp(Math.round(Number(p.rating)), RATING.ownMin, RATING.ownMax);
    basis.push(`rating from the pack: ${rating}`);
  } else {
    let base;
    if (p.anchor != null && Number.isFinite(Number(p.anchor))) {
      base = Number(p.anchor);
      basis.push(`anchor ${base} (${p.anchorWhat || "the game's club strength"})`);
    } else {
      const tier = TIER_BASE[Number(p.tier)] != null ? Number(p.tier) : 5;
      base = TIER_BASE[tier];
      basis.push(`tier ${tier}: ${base}`);
      const bonus = resultBonus(p.results);
      if (bonus) {
        base += bonus;
        basis.push(`results +${bonus}`);
      }
    }
    const status = statusKey(p);
    const sAdj = STATUS_ADJ[status] || 0;
    if (sAdj) basis.push(`${status} ${sAdj}`);
    const aAdj = ageAdj(p.age);
    if (aAdj) basis.push(`age ${p.age} ${aAdj}`);
    let r = base + sAdj + aAdj;
    if (typeof opts.soften === "function") {
      const s = Number(opts.soften(Math.round(r)));
      if (Number.isFinite(s) && s !== Math.round(r)) basis.push(`softened at the top: ${s}`);
      if (Number.isFinite(s)) r = s;
    }
    rating = clamp(Math.round(r), RATING.min, RATING.max);
  }
  let potential;
  if (p.potential != null && Number.isFinite(Number(p.potential))) {
    potential = clamp(Math.round(Number(p.potential)), rating, 99);
    basis.push(`potential from the pack: ${potential}`);
  } else {
    const status = statusKey(p);
    const room = status === "retired" || status === "inactive" ? 0 : growthRoom(p.age);
    potential = clamp(rating + room, rating, 99);
    if (room) basis.push(`room to grow +${room}`);
  }
  return { rating, potential, basis };
}

/** active | substitute | inactive | retired | creator */
function statusKey(p) {
  const s = String((p && p.status) || "active").toLowerCase();
  if (s === "retired" || s === "inactive" || s === "creator") return s;
  if (String((p && p.role) || "").toLowerCase() === "substitute") return "substitute";
  return "active";
}

/** a club's strength from its best three ratings (the game rates its pros around their club's strength) */
function teamStrength(ratings) {
  const top = (ratings || []).filter((r) => Number.isFinite(r)).sort((a, b) => b - a).slice(0, 3);
  if (!top.length) return 60;
  return Math.round(top.reduce((s, r) => s + r, 0) / top.length);
}

module.exports = { deriveRating, resultBonus, resultPoints, ageAdj, growthRoom, teamStrength, statusKey, TIER_BASE, RATING };
