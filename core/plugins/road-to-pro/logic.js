"use strict";

/**
 * Road to Pro: the rules, without the game or the core (main.js wires them up).
 *
 *  - how good the scouts think you are: your ranked rank (the best mode, once placed), your player rating, the
 *    region ladder; ranked counts more, as in real Rocket League where the ladder is how unsigned players get seen
 *  - what a club looks for: the weakest of its three best players (the bar of a starting spot)
 *  - how often a club notices you, how a trial goes, what it offers
 * Every random step takes a seeded `rand` so a day plays out the same when it is played again.
 */

/** ranked tier index (0 Bronze I … 18 Grand Champion I … 21 Supersonic Legend) and division (1-4) → rating scale */
function levelOfRank(tier, div) {
  if (!Number.isFinite(tier) || tier < 0) return null;
  const d = Number.isFinite(div) ? Math.max(1, Math.min(4, div)) : 1;
  return Math.round((48 + tier * 2.3 + (d - 1) * 0.4) * 10) / 10;
}

/**
 * The scouts' read of you. modes: ranked's standing per mode ([{ mode, tier, div, placement: { done }, regionPos }]).
 * rating: your player rating. Ranked weighs more; without a placed mode only the rating counts.
 * @returns {{ level: number, rank: number|null, best: any, ladder: number }}
 */
function scoutLevel(modes, rating) {
  const placed = (Array.isArray(modes) ? modes : []).filter((m) => m && m.placement && m.placement.done && Number.isFinite(m.tier));
  // 2v2 and 3v3 are what clubs play; 1v1 counts a little less
  const scored = placed.map((m) => ({ m, lv: levelOfRank(m.tier, m.div) - (m.mode === 1 ? 2 : 0) })).sort((a, b) => b.lv - a.lv);
  const best = scored[0] || null;
  const r = Number.isFinite(rating) ? rating : 55;
  if (!best) return { level: Math.round(r * 10) / 10, rank: null, best: null, ladder: 0 };
  // a name on the region ladder: the top of it gets seen more
  const pos = best.m.regionPos && Number.isFinite(best.m.regionPos.rank) ? best.m.regionPos.rank : Number.isFinite(best.m.regionPos) ? best.m.regionPos : null;
  const ladder = pos == null ? 0 : pos <= 25 ? 4 : pos <= 100 ? 2 : pos <= 500 ? 1 : 0;
  const level = Math.min(99, Math.round((0.6 * best.lv + 0.4 * r + ladder) * 10) / 10);
  return { level, rank: best.lv, best: best.m, ladder };
}

/** the bar of a starting spot at a club: the weakest of its three best ratings (a club of fewer than three takes anyone) */
function clubBar(ratings) {
  const top = (ratings || []).filter(Number.isFinite).sort((a, b) => b - a).slice(0, 3);
  if (top.length < 3) return 0;
  return top[2];
}

const PACE = { slow: 0.6, normal: 1, fast: 1.6 };

/** the most a following on stream and YouTube can do: a little below the bar, a little more often */
const VIS_LEVEL = 1.5;
const VIS_RATE = 0.5;
/**
 * What a streamer's following (creator-hub's visibility, 0..1) is worth to the scouts: { level, rate }. Only on the
 * road; never instead of ranked (the scouts still need a placed mode, see main.js), and capped.
 */
function visibilityBonus(vis, onRoad) {
  const v = Number(vis);
  if (!onRoad || !Number.isFinite(v) || v <= 0) return { level: 0, rate: 0 };
  const x = Math.min(1, v);
  return { level: Math.round(x * VIS_LEVEL * 100) / 100, rate: Math.round(x * VIS_RATE * 100) / 100 };
}

/**
 * The chance a club notices you today. Below its bar minus a margin: never. pace: "slow" | "normal" | "fast".
 * Clubs with a free spot (fewer than five players) look harder. visibility: the streamer's following (0..1), a
 * small capped bonus (visibilityBonus).
 */
function noticeChance(level, bar, opts = {}) {
  const vb = visibilityBonus(opts.visibility, true);
  const fit = level - (bar - 7) + vb.level;
  if (!(fit > 0)) return 0;
  const room = opts.roster != null && opts.roster < 5 ? 1.4 : 1;
  return Math.min(0.12, (0.006 + fit * 0.006) * (PACE[opts.pace] || 1) * room * (1 + vb.rate));
}

const logistic = (x) => 1 / (1 + Math.exp(-x));

/**
 * The chance a trial goes well. played: { won, diff } when it was played in Rocket League (a win counts, a big
 * loss hurts), else the scouts decide on the numbers alone.
 */
function trialChance(level, bar, played) {
  let p = logistic((level - bar + 3) / 3);
  if (played) {
    p += played.won ? 0.25 : -0.2;
    const diff = Number(played.diff) || 0;
    p += Math.max(-0.15, Math.min(0.15, diff * 0.04));
  }
  return Math.max(0.03, Math.min(0.97, p));
}

/** what a club offers after a good trial: a starting spot when you are at its bar, a wage by your level */
function offerFor(level, bar, rand) {
  const starter = level >= bar;
  const wage = Math.round((250 + Math.max(0, level - 55) * 45 * (starter ? 1.15 : 1)) / 50) * 50;
  return { role: starter ? "starter" : "squad", wage: Math.max(200, wage), seasons: starter ? 2 : 1 + (rand() < 0.5 ? 1 : 0) };
}

const DAY = 86400000;
const toMs = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const isDate = (d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d);
const addDays = (d, n) => new Date(toMs(d) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((toMs(b) - toMs(a)) / DAY);

/** a small seeded random: the same seed, the same numbers */
function seeded(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let s = h >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

module.exports = { levelOfRank, scoutLevel, clubBar, visibilityBonus, VIS_LEVEL, VIS_RATE, noticeChance, trialChance, offerFor, PACE, isDate, addDays, daysBetween, seeded };
