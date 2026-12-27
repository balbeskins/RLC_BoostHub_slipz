"use strict";

/**
 * Ranked: the rating maths, without any game access (tested in test/ranked.test.js).
 *
 *  - MMR per mode (1 = 1v1, 2 = 2v2, 3 = 3v3) with an uncertainty u (0 = settled .. 1 = unknown): Elo with a K that
 *    grows with the uncertainty. Settled, an even game moves ±9 (like Rocket League); a fresh account ±36.
 *  - The rank ladder: Bronze I … Grand Champion III, Supersonic Legend, each rank below SSL in divisions I–IV.
 *    The thresholds are our own round numbers in the range players know; 1v1 is compressed like the real one.
 *  - Placements, the soft reset at a season start, the rating → skill mapping of the game's player ratings,
 *    and the population curve that turns an MMR into a position among "all Rocket League players".
 */

const MODES = [1, 2, 3];
const MODE_KEYS = { 1: "1v1", 2: "2v2", 3: "3v3" };

/** the ranks, lowest first; `t` = tier family (for the emblem), `n` = I/II/III */
const TIERS = [
  ["bronze", 1], ["bronze", 2], ["bronze", 3],
  ["silver", 1], ["silver", 2], ["silver", 3],
  ["gold", 1], ["gold", 2], ["gold", 3],
  ["platinum", 1], ["platinum", 2], ["platinum", 3],
  ["diamond", 1], ["diamond", 2], ["diamond", 3],
  ["champion", 1], ["champion", 2], ["champion", 3],
  ["gc", 1], ["gc", 2], ["gc", 3],
  ["ssl", 0],
].map(([t, n], i) => ({ i, t, n }));

/** lower MMR bound of every rank (same order as TIERS) */
const BOUNDS = {
  team: [0, 160, 225, 290, 350, 410, 470, 530, 590, 655, 715, 775, 835, 915, 995, 1075, 1195, 1315, 1435, 1575, 1715, 1860],
  solo: [0, 150, 210, 270, 330, 390, 450, 510, 570, 630, 690, 750, 810, 870, 930, 990, 1050, 1110, 1170, 1230, 1290, 1350],
};
const SSL = TIERS.length - 1;
const GC1 = 18;
const CHAMP1 = 15;

const bounds = (mode) => (Number(mode) === 1 ? BOUNDS.solo : BOUNDS.team);
/** how much an MMR gap means: Elo scale per mode (1v1 is compressed) */
const scaleOf = (mode) => (Number(mode) === 1 ? 320 : 400);

const RULES = {
  kSettled: 18, // even game, settled: ±9
  kUncertain: 3, // K = kSettled * (1 + kUncertain * u)
  uDecay: 0.82, // per game
  uFloor: 0.02,
  uIdle: 0.004, // per day without a game
  uIdleCap: 0.35,
  uSeason: 0.6, // after the soft reset
  placements: 10,
  resetKeep: 0.8, // above the anchor, 80 % of the distance stays
  resetAnchor: { team: 1435, solo: 1110 },
  minMmr: 0,
  maxMmr: 3600,
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

// ------------------------------------------------------------------ ranks

/** the rank of an MMR: { i, t, n, div (1-4, 0 for SSL), lo, hi } */
function rankOf(mmr, mode) {
  const b = bounds(mode);
  const m = num(mmr, 0);
  let i = 0;
  for (let k = b.length - 1; k >= 0; k--) {
    if (m >= b[k]) {
      i = k;
      break;
    }
  }
  const lo = b[i];
  const hi = i < SSL ? b[i + 1] : null;
  let div = 0;
  if (i < SSL) {
    const step = (hi - lo) / 4;
    div = clamp(Math.floor((m - lo) / step) + 1, 1, 4);
  }
  return { ...TIERS[i], div, lo, hi };
}

/** the MMR at the start of a rank (for the start-rank choice) */
function mmrOfTier(i, mode) {
  const b = bounds(mode);
  const k = clamp(Math.round(num(i, 0)), 0, SSL);
  return k < SSL ? Math.round(b[k] + (b[k + 1] - b[k]) * 0.3) : b[k] + 20;
}

const ROMAN = ["", "I", "II", "III", "IV"];
const TIER_NAMES = {
  bronze: { de: "Bronze", en: "Bronze" },
  silver: { de: "Silber", en: "Silver" },
  gold: { de: "Gold", en: "Gold" },
  platinum: { de: "Platin", en: "Platinum" },
  diamond: { de: "Diamant", en: "Diamond" },
  champion: { de: "Champion", en: "Champion" },
  gc: { de: "Grand Champion", en: "Grand Champion" },
  ssl: { de: "Supersonic Legend", en: "Supersonic Legend" },
};
/** "Grand Champion II", "Supersonic Legend"; with the division: "Diamond III · Div IV" */
function rankName(r, lang = "en", withDiv = false) {
  if (!r) return "";
  const base = (TIER_NAMES[r.t] || TIER_NAMES.bronze)[lang === "de" ? "de" : "en"];
  const name = r.n ? `${base} ${ROMAN[r.n]}` : base;
  return withDiv && r.div ? `${name} · Div ${ROMAN[r.div]}` : name;
}

const SHORT = { bronze: "B", silver: "S", gold: "G", platinum: "P", diamond: "D", champion: "C", gc: "GC", ssl: "SSL" };
/** "GC3 DIV3", "SSL" */
const rankShort = (r) => (r ? `${SHORT[r.t] || "B"}${r.n || ""}${r.div ? ` DIV${r.div}` : ""}` : "");
/** the rank of an MMR in one playlist (1v1 has bounds of its own), null without a number */
const mmrToRank = (mmr, mode) => (mmr == null || mmr === "" || !Number.isFinite(Number(mmr)) ? null : rankOf(mmr, mode));
/**
 * A peak as every page writes it: the number is never alone, its rank and division stand beside it.
 * "1,795 · Grand Champion III · Div III"; compact: "1,795 · GC3 DIV3". Without a number "–".
 * @param {any} mmr @param {any} mode @param {{ compact?: boolean, lang?: string }} [o]
 */
function formatPeakRank(mmr, mode, o = {}) {
  const r = mmrToRank(mmr, mode);
  return r ? `${Math.round(Number(mmr)).toLocaleString("en-US")} · ${o.compact ? rankShort(r) : rankName(r, o.lang, true)}` : "–";
}

// ------------------------------------------------------------------ Elo with uncertainty

/** the expected score of a side with MMR a against b */
function expected(a, b, mode) {
  return 1 / (1 + Math.pow(10, (num(b) - num(a)) / scaleOf(mode)));
}

const kOf = (u) => RULES.kSettled * (1 + RULES.kUncertain * clamp(num(u, 1), 0, 1));

/**
 * The change of one player's MMR after a game: his own K (uncertainty), his team's average against theirs.
 * @returns {number} rounded change (never 0 for a game that counted: at least ±1)
 */
function delta(teamMmr, oppMmr, won, u, mode, mul) {
  const e = expected(teamMmr, oppMmr, mode);
  const f = Number.isFinite(Number(mul)) && Number(mul) > 0 ? Number(mul) : 1;
  const raw = kOf(u) * ((won ? 1 : 0) - e) * f;
  const d = Math.round(raw);
  if (d === 0) return won ? 1 : -1;
  return d;
}

/** the uncertainty after one more game */
const afterGame = (u) => Math.max(RULES.uFloor, num(u, 1) * RULES.uDecay);
/** the uncertainty after idle days */
function afterIdle(u, days) {
  const now = num(u, 0);
  if (now >= RULES.uIdleCap) return now;
  return Math.min(RULES.uIdleCap, now + RULES.uIdle * Math.max(0, num(days, 0)));
}

const avg = (list) => (list.length ? list.reduce((a, b) => a + num(b), 0) / list.length : 0);

/**
 * One game between two teams of entries { mmr, u }: returns the changes per player (same order).
 * A zero-sum variant for the simulated world: one K for everybody (the average uncertainty), so the
 * world's mean MMR never drifts.
 */
function teamGame(a, b, aWon, mode, opts = {}) {
  const ma = avg(a.map((x) => x.mmr));
  const mb = avg(b.map((x) => x.mmr));
  if (opts.zeroSum) {
    const u = avg([...a, ...b].map((x) => num(x.u, 0)));
    const e = expected(ma, mb, mode);
    const raw = kOf(u) * ((aWon ? 1 : 0) - e);
    // unbiased rounding: a fixed "at least ±1" would hand heavy favourites a little MMR every game and stretch
    // the whole ladder over the seasons
    const lo = Math.floor(raw);
    const r = typeof opts.rand === "function" ? opts.rand() : 0.5;
    const d = lo + (r < raw - lo ? 1 : 0);
    return { a: a.map(() => d), b: b.map(() => -d) };
  }
  return {
    a: a.map((x) => delta(ma, mb, aWon, x.u, mode)),
    b: b.map((x) => delta(mb, ma, !aWon, x.u, mode)),
  };
}

// ------------------------------------------------------------------ the top of the ladder like the real game

/**
 * The ranked world grows one shape for 2v2 and 3v3, the real game's ladders do not (Season 24, end of 2026):
 *  - 2v2 is higher and wider at the top: #1 about 2,680-2,730, #10 2,537, #50 2,410, #100 about 2,320, SSL 1,861.
 *  - 3v3 is narrow: #1 about 2,050-2,120, #2 2,039, SSL 1,868 and only a few hundred players above it.
 *  - 1v1 already fits (real #1 1,808-1,836, #2 1,787; ours about 1,820-1,850): no map.
 * With the setting "Top of the world: like Rocket League" a mode's top goes along its map (compact MMR -> the real
 * game's MMR at the same rank); below the first point nothing changes.
 * The stored skills (ceilings, the pros' ratings) and everything that measures strength or counts players (the
 * bots' rating, the population curve, the soft reset) stay on the compact scale: stretch and unstretch convert.
 */
const STRETCH = {
  2: [
    [1860, 1860],
    [1900, 1939],
    [2000, 2137],
    [2100, 2314],
    [2200, 2446],
    [2300, 2593],
    [2400, 2730],
    [2600, 2950],
    [3200, 3550],
  ],
  3: [
    [1650, 1650],
    [1760, 1740],
    [1866, 1815],
    [2012, 1885],
    [2077, 1922],
    [2137, 1958],
    [2240, 2010],
    [2300, 2038],
    [2360, 2085],
    [3200, 2700],
  ],
};
function mapAlong(pts, x, from, to) {
  const v = num(x, 0);
  if (v <= pts[0][from]) return v;
  for (let i = 1; i < pts.length; i++) {
    if (v <= pts[i][from]) {
      const a = pts[i - 1];
      const b = pts[i];
      return a[to] + ((v - a[from]) / (b[from] - a[from])) * (b[to] - a[to]);
    }
  }
  const a = pts[pts.length - 2];
  const b = pts[pts.length - 1];
  return b[to] + ((v - b[from]) * (b[to] - a[to])) / (b[from] - a[from]);
}
const stretches = (mode, top) => top === "real" && !!STRETCH[Number(mode)];
/** compact MMR -> the world's MMR (top "real": the mode's map, 2v2 higher, 3v3 narrower; else as it is) */
function stretch(mmr, mode, top = "real") {
  return stretches(mode, top) ? Math.round(mapAlong(STRETCH[Number(mode)], mmr, 0, 1)) : num(mmr, 0);
}
/** the world's MMR -> compact MMR (the other way round) */
function unstretch(mmr, mode, top = "real") {
  return stretches(mode, top) ? Math.round(mapAlong(STRETCH[Number(mode)], mmr, 1, 0)) : num(mmr, 0);
}

// ------------------------------------------------------------------ seasons

/** the soft reset at a season start: above the anchor the distance shrinks, below nothing changes (`top`: the
 *  world's top, see stretch: the reset is done on the compact scale) */
function softReset(mmr, mode, top) {
  if (stretches(mode, top)) return stretch(softReset(unstretch(mmr, mode, top), mode), mode, top);
  const a = Number(mode) === 1 ? RULES.resetAnchor.solo : RULES.resetAnchor.team;
  const m = num(mmr, 0);
  if (m <= a) return Math.round(m);
  return Math.round(a + (m - a) * RULES.resetKeep);
}

/** placement state: { done, played, of } */
function placement(played, of = RULES.placements) {
  const n = Math.max(0, Math.round(num(played)));
  const total = Math.max(0, Math.round(num(of, RULES.placements)));
  return { done: n >= total, played: Math.min(n, total), of: total };
}

// ------------------------------------------------------------------ skill from the game's player rating

/**
 * The game's player rating (about 40-99, real pros 46-92) as a skill on the MMR scale. A rating-46 pro is about
 * Grand Champion I in 2s, a rating-70 one a Supersonic Legend, the very best (90+) at the top of the world.
 */
function skillOfRating(rating, mode) {
  const r = num(rating, 60);
  if (Number(mode) === 1) return 1150 + (r - 46) * 12;
  return 1450 + (r - 46) * 18;
}
/** the other way round, for the bots of a ranked match (the game clamps its ratings to 40-99) */
function ratingOfSkill(skill, mode) {
  const s = num(skill, 1450);
  const r = Number(mode) === 1 ? 46 + (s - 1150) / 12 : 46 + (s - 1450) / 18;
  return Math.round(r * 10) / 10;
}

/** MMR per career rating point (the slope of skillOfRating) */
const perPoint = (mode) => (Number(mode) === 1 ? 12 : 18);

/**
 * How much weaker than the top a ranked player plays, by how far his MMR is below the #5 of the world. The gap is
 * counted in team MMR (1v1 gaps are scaled up by 18/12, its ladder is compressed). Flat near the top, steeper further
 * down: the top 100-200 still play close to the best pros, the drop gets steep only between the top ~1000 and
 * Grand Champion, and from a 900-point gap on it is the old straight line (1/18 a point), so everything from
 * Champion down plays exactly as before.
 *   gap      0   300   500    900   (then 1/18 a point)
 *   points   0  3.75  11.75   50
 */
const TOP_CURVE = [
  [0, 0],
  [300, 3.75],
  [500, 11.75],
  [900, 50],
];
const ABOVE_TOP = 25; // gap points per rating point above the #5
const ABOVE_CAP = 3; // the #1 plays at most this much above the best pros
function dropBelowTop(gap) {
  const g = Math.max(0, num(gap, 0));
  for (let i = 1; i < TOP_CURVE.length; i++) {
    const [x1, y1] = TOP_CURVE[i];
    if (g <= x1) {
      const [x0, y0] = TOP_CURVE[i - 1];
      return y0 + ((g - x0) / (x1 - x0)) * (y1 - y0);
    }
  }
  const [xl, yl] = TOP_CURVE[TOP_CURVE.length - 1];
  return yl + (g - xl) / 18;
}

/**
 * The career rating a player of a ranked match is played at in Rocket League. It is measured from the top of the
 * ranked world, not on an absolute scale: the #5 of the ladder (`top.mmr`) plays like the five best pros of the
 * career (`top.rating`), and below him the strength drops along TOP_CURVE. The game then puts that rating onto the
 * user's difficulty (engine.botRating: the difficulty's bot shift), so on "Professional" the best of ranked play
 * like the best pros do there, and on an easier difficulty the user still meets "the best in the world", at his
 * level. No clamp below: the game's own bot scale has a floor, and points below 40 still make a bot weaker there.
 */
function botRatingFor(mmr, mode, top, worldTop = "compact") {
  const t = top && Number.isFinite(top.mmr) && Number.isFinite(top.rating) ? top : { mmr: stretch(skillOfRating(92, mode), mode, worldTop), rating: 92 };
  // measured on the compact scale: a stretched top plays exactly as strong as before
  const gap = ((unstretch(t.mmr, mode, worldTop) - unstretch(num(mmr, t.mmr), mode, worldTop)) * 18) / perPoint(mode);
  const r = gap >= 0 ? t.rating - dropBelowTop(gap) : t.rating + Math.min(ABOVE_CAP, -gap / ABOVE_TOP);
  return Math.round(r * 10) / 10;
}

// ------------------------------------------------------------------ the air at the top

/**
 * Near the top of the world every point is fought for: the user's MMR gains shrink and his losses grow with his
 * worldwide position (before the game), and his opponents come in their better form on average. Nothing changes
 * below the top 3000. Interpolated on log10(position).
 *   position   10    100   200   1000  3000
 *   gain      .55   .65   .70   .85    1
 *   loss = 1 + (1 - gain) / 2           (at #100: 1.18; an even record then loses MMR: the break-even is ~64 %)
 *   form      1.6   1.5   1.2   0.6    0     (rating points added to every opponent's form of the day)
 */
const TOP_AIR = [
  [10, 0.55, 1.6],
  [100, 0.65, 1.5],
  [200, 0.7, 1.2],
  [1000, 0.85, 0.6],
  [3000, 1, 0],
];
function topAir(pos) {
  const p = num(pos, 0);
  if (!(p >= 1)) return { gain: 1, loss: 1, form: 0 };
  const x = Math.log10(p);
  const pts = TOP_AIR.map(([q, g, f]) => [Math.log10(q), g, f]);
  let gain = 1;
  let form = 0;
  if (x <= pts[0][0]) [, gain, form] = pts[0];
  else if (x >= pts[pts.length - 1][0]) [, gain, form] = pts[pts.length - 1];
  else {
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) {
        const k = (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]);
        gain = pts[i - 1][1] + k * (pts[i][1] - pts[i - 1][1]);
        form = pts[i - 1][2] + k * (pts[i][2] - pts[i - 1][2]);
        break;
      }
    }
  }
  const r2 = (v) => Math.round(v * 100) / 100;
  return { gain: r2(gain), loss: r2(1 + (1 - gain) / 2), form: Math.round(form * 10) / 10 };
}

/**
 * How long the search for opponents takes (ms), like a real queue: 5-9 s for most, longer near the top of the
 * ladder (fewer players of that level) and at night (fewer players online). Never under 5 s, never over 30 s.
 *   position   1     10    100   1000  >=5000
 *   factor     2.2   1.88  1.55  1.24  1
 *   hour       2-6 h x1.4, 0-1 h and 7 h x1.15
 * @param {number|null} pos   the user's position in the mode (null: not placed)
 * @param {number} hour       the local hour, 0-23
 * @param {number} u          a random number 0..1
 */
const SEARCH = { min: 5000, spread: 4000, top: 1.2, topEnd: 3.7, max: 30000 };
function searchTime(pos, hour, u) {
  const p = num(pos, 0);
  const top = p >= 1 ? clamp(1 + SEARCH.top * (1 - Math.log10(p) / SEARCH.topEnd), 1, 1 + SEARCH.top) : 1;
  const hr = ((Math.floor(num(hour, 12)) % 24) + 24) % 24;
  const night = hr >= 2 && hr <= 6 ? 1.4 : hr <= 1 || hr === 7 ? 1.15 : 1;
  const base = SEARCH.min + clamp(num(u, 0.5), 0, 1) * SEARCH.spread;
  return Math.round(clamp(base * top * night, SEARCH.min, SEARCH.max));
}

// ------------------------------------------------------------------ "all Rocket League players"

/**
 * How many players of the whole game have at least this MMR (per mode): a log-linear curve through round
 * anchor points. It is only used below the part of the ladder our ranked world fills completely.
 */
const POPULATION = {
  team: [[0, 3000000], [835, 900000], [1075, 300000], [1435, 40000], [1860, 2500], [2100, 150], [2300, 3], [2500, 0.1]],
  solo: [[0, 1200000], [810, 260000], [990, 70000], [1170, 9000], [1350, 900], [1550, 40], [1750, 1], [1900, 0.05]],
};
function popAbove(mmr, mode) {
  const pts = Number(mode) === 1 ? POPULATION.solo : POPULATION.team;
  const m = num(mmr, 0);
  if (m <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    if (m <= x1) {
      const [x0, y0] = pts[i - 1];
      const f = (m - x0) / (x1 - x0);
      return Math.exp(Math.log(y0) + f * (Math.log(y1) - Math.log(y0)));
    }
  }
  const [xa, ya] = pts[pts.length - 2];
  const [xb, yb] = pts[pts.length - 1];
  const slope = (Math.log(yb) - Math.log(ya)) / (xb - xa);
  return Math.exp(Math.log(yb) + slope * (m - xb));
}

/**
 * The position of an MMR among all players of a mode. `sorted` = the MMRs of the ranked world, highest first.
 * The world is taken as complete for its best `dense` entries; below that the population curve continues from
 * where the world stops being complete, so the numbers grow smoothly into the tens of thousands.
 * `share` scales the curve for a region (the world list is already the region's).
 */
function position(mmr, sorted, mode, opts = {}) {
  // the population curve is on the compact scale (opts.top: the world's top, see stretch)
  const curve = (x) => popAbove(unstretch(x, mode, opts.top), mode);
  const dense = Math.max(1, Math.round(num(opts.dense, 300)));
  const share = clamp(num(opts.share, 1), 0.01, 1);
  const m = num(mmr, 0);
  let above = 0;
  // binary search: entries strictly above m
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] > m) lo = mid + 1;
    else hi = mid;
  }
  above = lo;
  const rank = above + 1;
  const n = Math.min(dense, sorted.length);
  if (rank <= n || !n) return rank;
  const edge = sorted[n - 1];
  const scale = curve(edge) * share;
  if (!(scale > 0)) return rank;
  const est = Math.round((n * curve(m) * share) / scale);
  return Math.max(rank, est);
}

module.exports = {
  STRETCH,
  stretch,
  unstretch,
  perPoint,
  botRatingFor,
  dropBelowTop,
  TOP_CURVE,
  topAir,
  TOP_AIR,
  searchTime,
  SEARCH,
  MODES,
  MODE_KEYS,
  TIERS,
  BOUNDS,
  SSL,
  GC1,
  CHAMP1,
  RULES,
  bounds,
  scaleOf,
  rankOf,
  rankName,
  rankShort,
  mmrToRank,
  formatPeakRank,
  mmrOfTier,
  expected,
  kOf,
  delta,
  afterGame,
  afterIdle,
  teamGame,
  softReset,
  placement,
  skillOfRating,
  ratingOfSkill,
  popAbove,
  position,
  clamp,
  num,
  avg,
};
