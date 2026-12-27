"use strict";

/**
 * Young prodigies: children of 7 to 12 the ranked ladder talks about (issue 102, Will's idea). Pure functions.
 *
 *  - They are no players of the game: too young for the RLCS and every event with an age limit, so nobody can sign or
 *    field them. They play ranked, that is all anybody knows of them: an MMR in 1v1, 2v2 and 3v3.
 *  - Every month a few new names turn up. Nearly all of them are low ranked; one in a hundred is at 1900 or more, one
 *    in ten thousand at 2300 or more (the top 100).
 *  - The club pins the ones it wants to follow. Who is not pinned is forgotten after a while.
 *  - Their MMR grows month by month towards what their talent gives. At 15, the age the RLCS asks for, a pinned one is
 *    a prospect of the academy like any other: a report, estimated better the longer he was followed.
 */

const M = require("./model");

const AGE = { from: 7, prodigy: 12, ofAge: 15 };
/** the odds of a find, for all ranks and modes: { at least this MMR, chance, potential } */
const TOP = { mmr: 2300, room: 200, chance: 0.0001, pot: [92, 97] };
const HIGH = { mmr: 1900, room: 400, chance: 0.01, pot: [82, 91] };
const LOW = { pot: 68, sd: 5.5, floor: 58, cap: 81, max: 1850 };
/** new names a month, and how many months an unpinned one stays on the page */
const PER_MONTH = 6;
const STAY_MONTHS = 3;
const PINS = 12;
/** months of MMR kept per child (three modes would be too much for a save: the best mode's) */
const HISTORY = 24;
const MODES = ["1v1", "2v2", "3v3"];

const clamp = M.clamp;
const bell = (rand) => (rand() + rand() + rand() + rand() - 2) / Math.sqrt(4 / 12);
const between = (rand, [lo, hi]) => lo + Math.floor(rand() * (hi - lo + 1));

/** the MMR (best mode) a child of this potential reaches by 15 */
const mmrAt15 = (potential) => Math.round(850 + (clamp(Number(potential) || 60, 58, 97) - 58) * 43);

/** what the "talent" setting of the academy does to the odds of the two rare kinds */
const oddsOf = (talent) => (talent === "high" ? 2 : talent === "low" ? 0.5 : 1);

/**
 * One new name.
 * @param {() => number} rand
 * @param {{ id: number, name: string, nation: string|null, month: string, talent?: string }} o month "2026-03"
 */
function makeProdigy(rand, o) {
  const age = AGE.from + Math.floor(rand() * (AGE.prodigy - AGE.from + 1));
  const k = oddsOf(o.talent);
  const roll = rand();
  let best;
  let potential;
  if (roll < TOP.chance * k) {
    best = TOP.mmr + Math.floor(rand() * TOP.room);
    potential = between(rand, TOP.pot);
  } else if (roll < (HIGH.chance + TOP.chance) * k) {
    best = HIGH.mmr + Math.floor(rand() * HIGH.room);
    potential = between(rand, HIGH.pot);
  } else {
    potential = clamp(Math.round(LOW.pot + LOW.sd * bell(rand)), LOW.floor, LOW.cap);
    // a part of the way to what he reaches at 15, the older the further
    const way = 0.22 + 0.09 * (age - AGE.from);
    best = clamp(Math.round(mmrAt15(potential) * way + 60 * bell(rand)), 100, LOW.max);
  }
  // 2v2 or 3v3 is the best mode of nearly everybody; duels lag behind
  const three = rand() < 0.5;
  const gap = () => Math.round(20 + rand() * 90);
  const mmr = [0, three ? best - gap() : best, three ? best : best - gap()];
  mmr[0] = best - Math.round(120 + rand() * 230);
  return {
    id: o.id,
    name: o.name,
    nation: o.nation || null,
    age,
    mmr: mmr.map((x) => Math.max(50, x)),
    peak: best,
    potential,
    seen: o.month,
    months: 0,
    pinned: false,
    log: [best],
  };
}

const bestOf = (p) => Math.max(...p.mmr);

/** one month: every mode moves towards what the talent gives by 15, with better and worse months */
function growMonth(p, rand) {
  const left = Math.max(1, (AGE.ofAge - p.age) * 12);
  const best = bestOf(p);
  const goal = Math.max(mmrAt15(p.potential), best + 5);
  const gain = ((goal - best) / left) * (0.5 + rand()) + 14 * bell(rand);
  p.mmr = p.mmr.map((x) => clamp(Math.round(x + gain + 6 * bell(rand)), 50, 2600));
  p.peak = Math.max(p.peak, bestOf(p));
  p.months = (Number(p.months) || 0) + 1;
  p.log = (Array.isArray(p.log) ? p.log : []).concat(bestOf(p)).slice(-HISTORY);
  return p;
}

/**
 * A month of the board: everybody grows, unpinned ones leave after a while, new names come.
 * @param {any[]} list the children (changed)
 * @param {() => number} rand
 * @param {{ month: string, talent?: string, name: (r: () => number) => string, nation: (r: () => number) => string|null, nextId: () => number, count?: number }} o
 */
function boardMonth(list, rand, o) {
  for (const p of list) {
    growMonth(p, rand);
    if (p.pinned) p.followed = (Number(p.followed) || 0) + 1;
  }
  const stay = list.filter((p) => p.pinned || p.months < STAY_MONTHS);
  for (let i = 0; i < (o.count == null ? PER_MONTH : o.count); i++) stay.push(makeProdigy(rand, { id: o.nextId(), name: o.name(rand), nation: o.nation(rand), month: o.month, talent: o.talent }));
  return stay;
}

/** how sure the club is of his potential: followed for long, the estimate gets narrow */
function estimateWidth(p) {
  return clamp(12 - Math.floor((Number(p.followed) || 0) / 3), 3, 12);
}

/** of age: the report the academy gets of a pinned one (the same fields as a scout's find) */
function toProspect(p, rand, id) {
  const potential = Math.min(M.POTENTIAL.top, p.potential);
  // a child already at 2000 is nearer to what he can be than one at 900
  const room = clamp(Math.round(26 - (bestOf(p) - 800) / 110), 8, 28);
  const rating = clamp(potential - room, 40, 70);
  const w = estimateWidth(p);
  const centre = potential + Math.round((rand() * 2 - 1) * w * 0.6);
  return {
    id,
    name: p.name,
    nation: p.nation,
    age: AGE.ofAge,
    rating,
    potential,
    estLo: Math.max(rating + 1, centre - w),
    estHi: Math.min(99, Math.max(centre + w, rating + 2)),
    ratingLo: Math.max(40, rating - 2),
    ratingHi: rating + 2,
    status: "report",
    prodigy: true,
    peakMmr: p.peak,
  };
}

/** the odds as the page tells them, for the talent setting */
const chances = (talent) => ({ high: { mmr: HIGH.mmr, chance: HIGH.chance * oddsOf(talent) }, top: { mmr: TOP.mmr, chance: TOP.chance * oddsOf(talent) } });

/** what the window sees: never the true potential */
function shown(p) {
  const best = bestOf(p);
  return {
    id: p.id,
    name: p.name,
    nation: p.nation,
    age: p.age,
    // 13 and 14: followed on, no child prodigy any more, still too young
    prodigy: p.age <= AGE.prodigy,
    yearsLeft: Math.max(0, AGE.ofAge - p.age),
    mmr: Object.fromEntries(MODES.map((m, i) => [m, p.mmr[i]])),
    best,
    bestMode: MODES[p.mmr.indexOf(best)],
    peak: p.peak,
    level: best >= TOP.mmr ? "top" : best >= HIGH.mmr ? "high" : "low",
    seen: p.seen,
    pinned: !!p.pinned,
    followed: Number(p.followed) || 0,
    log: (p.log || []).slice(),
    change: p.log && p.log.length > 1 ? p.log[p.log.length - 1] - p.log[p.log.length - 2] : 0,
  };
}

module.exports = { AGE, TOP, HIGH, LOW, PER_MONTH, STAY_MONTHS, PINS, HISTORY, MODES, mmrAt15, makeProdigy, growMonth, boardMonth, estimateWidth, toProspect, chances, shown, bestOf };
