"use strict";

/**
 * Player condition: the numbers and rules, without the game or the core (main.js wires them up).
 *
 * The condition itself lives in the core (ctx.career.condition / nudge): fitness (body), mind (head), fatigue (load).
 * This file says how it moves from day to day, what a match does to it, what it does to a match, and how
 * the team's chemistry grows from games played together.
 */

// ------------------------------------------------------------------ dates (YYYY-MM-DD, as the game keeps them)

const DAY = 86400000;
const toMs = (/** @type {string} */ d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const isDate = (/** @type {any} */ d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d);
function addDays(/** @type {string} */ d, /** @type {number} */ n) {
  return new Date(toMs(d) + n * DAY).toISOString().slice(0, 10);
}
function daysBetween(/** @type {string} */ a, /** @type {string} */ b) {
  return Math.round((toMs(b) - toMs(a)) / DAY);
}

const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));
const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;

// ------------------------------------------------------------------ the rules

const RULES = {
  /** fatigue per game played, and per series on top (travel, warm-up, nerves) */
  perGame: 2.2,
  perSeries: 1,
  /** the user's weekly drill, a manager's training session */
  perDrill: 6,
  perSession: 4,
  /** fatigue that goes away on a day without load, and on a day with load */
  recover: 6,
  recoverLoaded: 2,
  /** where the head drifts to, and how fast (share of the distance per day) */
  mindHome: 65,
  mindDrift: 0.06,
  /** burnout: fatigue at or above `burnoutAt` for `burnoutDays` days; over when fatigue is below `burnoutEnd` */
  burnoutAt: 85,
  burnoutDays: 7,
  burnoutEnd: 40,
  /** days caught up at most in one go (a long jump over the off-season) */
  maxDays: 60,
  /** history samples kept */
  history: 60,
  /** a teammate below this fitness may drop out for a few days (the game's own absences) */
  absenceBelow: 25,
  absenceChance: 0.04,
};

const STRENGTH = { low: 0.5, normal: 1, high: 1.5 };
const strengthOf = (/** @type {any} */ s) => STRENGTH[/** @type {keyof typeof STRENGTH} */ (s)] || 1;

/**
 * One day for one player. c = { fitness, mind, fatigue } (changed in place), p = { high, burnout } (the
 * plugin's own record), day = what the day brought: { loaded, rest: "rest"|"holiday"|null, physio, psych }.
 * Returns what happened: "burnout" | "recovered" | null.
 */
function dayStep(c, p, day) {
  let rec = day.loaded ? RULES.recoverLoaded : RULES.recover;
  if (c.fitness < 50) rec *= 0.7; // a worn body recovers slower
  if (c.mind < 30) rec *= 0.7; // and so does a head that cannot switch off
  if (day.rest === "rest") rec *= 1.8;
  if (day.rest === "holiday") rec *= 2.5;
  c.fatigue = clamp(c.fatigue - rec, 0, 100);

  if (c.fatigue >= 80) c.fitness -= 1.2;
  else if (c.fatigue >= 65) c.fitness -= 0.4;
  else c.fitness += 1.5;
  if (day.physio) c.fitness += 1;
  c.fitness = clamp(c.fitness, 0, 100);

  let dm = (RULES.mindHome - c.mind) * RULES.mindDrift;
  if (Math.abs(dm) < 0.3) dm = Math.abs(RULES.mindHome - c.mind) < 0.3 ? RULES.mindHome - c.mind : Math.sign(dm) * 0.3;
  c.mind += dm;
  if (day.psych) c.mind += 2;
  if (day.rest === "holiday") c.mind += 1;
  if (p.burnout) c.mind -= 0.4;
  if (c.fitness < 35) c.mind -= 0.3;
  c.mind = clamp(c.mind, 0, 100);

  let event = null;
  if (c.fatigue >= RULES.burnoutAt) p.high = (p.high || 0) + 1;
  else if (c.fatigue < RULES.burnoutAt - 5) p.high = 0;
  if (!p.burnout && (p.high || 0) >= RULES.burnoutDays) {
    p.burnout = day.date || true;
    event = "burnout";
  } else if (p.burnout && c.fatigue < RULES.burnoutEnd) {
    p.burnout = null;
    p.high = 0;
    event = "recovered";
  }
  return event;
}

// ------------------------------------------------------------------ matches

/** the players of each side of a played series and how many games each played */
function lineupsOf(/** @type {any} */ f) {
  /** @type {{ home: Map<any, number>, away: Map<any, number>, goals: Map<any, number>, best: Map<any, number> }} */
  const out = { home: new Map(), away: new Map(), goals: new Map(), best: new Map() };
  for (const g of f.games || []) {
    if (!g) continue;
    for (const [side, lines] of /** @type {[ "home"|"away", any[] ][]} */ ([["home", g.homeLines], ["away", g.awayLines]])) {
      for (const l of lines || []) {
        if (!l || l.id == null) continue;
        out[side].set(l.id, (out[side].get(l.id) || 0) + 1);
        const goals = Number(l.goals) || 0;
        out.goals.set(l.id, (out.goals.get(l.id) || 0) + goals);
        out.best.set(l.id, Math.max(out.best.get(l.id) || 0, goals));
      }
    }
  }
  return out;
}

/** fatigue of one series for a player who played `games` games of it */
const seriesLoad = (/** @type {number} */ games) => (games > 0 ? r1(games * RULES.perGame + RULES.perSeries) : 0);

/** was it a big game: MVP of the series, three goals in one game or five in the series */
function bigGame(/** @type {any} */ f, /** @type {any} */ id, /** @type {ReturnType<typeof lineupsOf>} */ ls) {
  return f.mvpId === id || (ls.best.get(id) || 0) >= 3 || (ls.goals.get(id) || 0) >= 5;
}

const PLAYOFF = new Set(["upper", "lower", "quarter", "semi", "playoff", "playoffs", "knockout", "bracket"]);

/**
 * What a series result does to the head. streak: the team's run before this series (+wins, -losses).
 * mate: a teammate gets about half. Returns the mind change.
 */
function resultMind(/** @type {boolean} */ won, /** @type {number} */ streak, /** @type {string} */ stage, /** @type {boolean} */ mate) {
  const final = stage === "final" || stage === "grand-final";
  const playoff = !final && PLAYOFF.has(stage);
  let d;
  if (won) {
    d = 2 + (streak >= 2 ? 1 : 0) + (final ? 3 : playoff ? 1 : 0);
  } else {
    const run = streak < 0 ? -streak : 0; // losses before this one
    d = -(2 + Math.min(3, run) + (final ? 3 : playoff ? 1 : 0));
  }
  return mate ? r1(d / 2) : d;
}

/** the streak after a result */
const nextStreak = (/** @type {number} */ streak, /** @type {boolean} */ won) => (won ? Math.max(1, (streak > 0 ? streak : 0) + 1) : Math.min(-1, (streak < 0 ? streak : 0) - 1));

// ------------------------------------------------------------------ chemistry

/** chemistry from two directed relations */
const chemistry = (/** @type {number} */ a, /** @type {number} */ b) => r1(((Number(a) || 0) + (Number(b) || 0)) / 2);

/** bands of chemistry, for words and the timeline (index grows with chemistry) */
const CHEM_BANDS = [-50, -20, 20, 50]; // < -50 hostile, < -20 cool, < 20 neutral, < 50 good, else close
const chemBand = (/** @type {number} */ v) => CHEM_BANDS.filter((x) => v >= x).length;

/** matches alone never push a relation past these */
const CHEM_CAP_UP = 60;
const CHEM_CAP_DOWN = -35;

/**
 * Relation steps from one series played together: [user's view of mate, mate's view of user].
 * now: the current relation scores [userToMate, mateToUser].
 */
function chemSteps(/** @type {{ won: boolean, userBig: boolean, mateBig: boolean }} */ r, /** @type {[number, number]} */ now) {
  const step = (/** @type {number} */ score, /** @type {number} */ d) => {
    if (r.won === false && score > 20) d = Math.max(d, -0.5); // one bad game does not end a good friendship
    d = clamp(d, -2.5, 2.5);
    if (d > 0 && score + d > CHEM_CAP_UP) d = Math.max(0, CHEM_CAP_UP - score);
    if (d < 0 && score + d < CHEM_CAP_DOWN) d = Math.min(0, CHEM_CAP_DOWN - score);
    return r1(d);
  };
  const base = r.won ? 1.5 : -1;
  const toMate = base + (r.mateBig ? 0.8 : 0);
  const toUser = base + (r.userBig ? 0.8 : 0);
  return [step(now[0], toMate), step(now[1], toUser)];
}

// ------------------------------------------------------------------ effects

/** rating points for one player's condition (before the strength setting) */
function ratingParts(/** @type {{ fitness: number, mind: number, fatigue: number }} */ c) {
  const fatigue = c.fatigue >= 90 ? -3 : c.fatigue >= 80 ? -2 : c.fatigue >= 70 ? -1 : 0;
  const fitness = c.fitness < 25 ? -3 : c.fitness < 40 ? -2 : c.fitness < 55 ? -1 : 0;
  const mind = c.mind < 20 ? -3 : c.mind < 30 ? -2 : c.mind < 40 ? -1 : c.mind >= 85 ? 1 : 0;
  return { fatigue, fitness, mind };
}

/** what the user's head does to his teammates: -1 when he is low, +1 when he is high and one of the best */
function teamPull(/** @type {number} */ userMind, /** @type {boolean} */ userIsTop) {
  if (userMind < 35) return -1;
  if (userMind > 80 && userIsTop) return 1;
  return 0;
}

/** rating points from chemistry with the user */
const chemRating = (/** @type {number} */ chem) => (chem >= 60 ? 2 : chem >= 30 ? 1 : chem <= -50 ? -2 : chem <= -25 ? -1 : 0);

/** training gain factor: tired players learn less, burnt out ones hardly at all */
function trainingFactor(/** @type {{ fatigue: number }} */ c, /** @type {boolean} */ burnout) {
  if (burnout) return 0.3;
  return clamp(1 - Math.max(0, c.fatigue - 50) / 100, 0.5, 1);
}

/** a morale change for the user, coloured by his head: low mind makes losses hurt more */
function moraleFactor(/** @type {number} */ delta, /** @type {number} */ mind) {
  if (delta < 0) {
    if (mind < 50) return 1 + (50 - mind) / 100; // mind 20: losses hurt 30 % more
    if (mind > 75) return 0.85;
    return 1;
  }
  if (mind < 30) return 0.85; // hard to enjoy a win
  return 1;
}

// ------------------------------------------------------------------ words for the UI and mails

const LEVELS = {
  fitness: [
    [85, "top"],
    [65, "fit"],
    [45, "knocked"],
    [25, "weak"],
    [-1, "limit"],
  ],
  mind: [
    [85, "high"],
    [65, "good"],
    [45, "even"],
    [30, "down"],
    [-1, "floor"],
  ],
};
/** a word key for a value: fitness / mind (high is good), fatigue (high is bad) */
function level(/** @type {"fitness"|"mind"|"fatigue"} */ key, /** @type {number} */ v) {
  if (key === "fatigue") return v < 25 ? "fresh" : v < 50 ? "normal" : v < 70 ? "high" : v < 85 ? "veryhigh" : "max";
  for (const [min, word] of LEVELS[key]) if (v >= /** @type {number} */ (min)) return /** @type {string} */ (word);
  return "limit";
}

/** what matters now, as a key: the most pressing thing first */
function focus(/** @type {{ fitness: number, mind: number, fatigue: number }} */ c, /** @type {{ burnout?: any, high?: number }} */ p) {
  if (p.burnout) return "burnout";
  if ((p.high || 0) >= 3) return "burnoutSoon";
  if (c.fitness < 35) return "body";
  if (c.fatigue >= 80) return "tired";
  if (c.mind < 35) return "head";
  if (c.fatigue >= 65) return "load";
  if (c.fitness < 55) return "bodyCare";
  if (c.mind >= 80) return "flying";
  return "fine";
}

/** a trend from a sample some days ago: +1 up, -1 down, 0 even */
const trend = (/** @type {number} */ now, /** @type {number|undefined} */ then) => (then == null || Math.abs(now - then) < 3 ? 0 : now > then ? 1 : -1);

// ------------------------------------------------------------------ help for the user

/**
 * What the user can book. cost: a share of the weekly wage (min), cooldown in days, days of the effect.
 * The effect itself is applied in main.js; the texts are in ui.js.
 */
const HELP = {
  rest: { cost: 0, min: 0, cooldown: 4, days: 1 },
  physio: { cost: 0.5, min: 300, cooldown: 7, days: 3 },
  psych: { cost: 1, min: 600, cooldown: 14, days: 5 },
  holiday: { cost: 2.5, min: 1500, cooldown: 28, days: 3 },
};
const helpCost = (/** @type {keyof typeof HELP} */ key, /** @type {number} */ wage) => {
  const h = HELP[key];
  if (!h || !h.cost) return 0;
  return Math.max(h.min, Math.round(((Number(wage) || 0) * h.cost) / 50) * 50);
};

module.exports = {
  RULES,
  STRENGTH,
  strengthOf,
  addDays,
  daysBetween,
  isDate,
  clamp,
  r1,
  dayStep,
  lineupsOf,
  seriesLoad,
  bigGame,
  resultMind,
  nextStreak,
  chemistry,
  chemBand,
  chemSteps,
  CHEM_CAP_UP,
  CHEM_CAP_DOWN,
  ratingParts,
  teamPull,
  chemRating,
  trainingFactor,
  moraleFactor,
  level,
  focus,
  trend,
  HELP,
  helpCost,
};
