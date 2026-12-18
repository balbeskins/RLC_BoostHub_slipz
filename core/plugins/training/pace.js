"use strict";

/**
 * The squad's drill times as fast as the mates really play.
 *
 * The game's drill board (drills.js squadTimes) times each team-mate by his career rating and the difficulty:
 *   base x (1 + (90 - rating) x 0.01) x (1 + steps x 0.5 / 3)      steps: how many difficulties below Ultimate
 * That is flat: a rating-80 mate on World Class is only 1.3x the best pros' time. In a match the same mate plays at
 * the bot strength the game gives him (engine.botRating: the rating squeezed toward the middle, moved by the
 * difficulty), which testers saw as Platinum while his drill times beat theirs.
 *
 * Here the drill time follows that match strength instead: the bot strength -> the Rocket League rank it plays like
 * (the bot-tuning estimate, bot-tuning/presets.js) -> how much slower than the best pros a player of that rank runs
 * a drill (PACE) -> the rating that makes the game's own formula give that time. The drill code itself stays the
 * game's (the mess-ups, the spread between runs, the courses); only the rating it reads changes.
 *
 * PACE is an estimate too: nobody timed players of each rank on these maps. Top of the ladder close to the pros,
 * then steadily slower, Bronze about six times as long.
 */

/** bot-tuning's rank estimate (a built-in plugin next to this one); null where it is not there */
let P = null;
function presets() {
  if (P === null) {
    try {
      P = require("../bot-tuning/presets");
    } catch (e) {
      P = false;
    }
  }
  return P || null;
}

/** drill time / the best pros' time, per rank (bot-tuning RANKS order: Bronze I .. Supersonic Legend) */
const PACE = [
  6.0, 5.6, 5.2, // bronze
  4.8, 4.45, 4.1, // silver
  3.8, 3.5, 3.25, // gold
  3.0, 2.8, 2.6, // platinum
  2.4, 2.22, 2.05, // diamond
  1.9, 1.76, 1.63, // champion
  1.5, 1.38, 1.27, // grand champion
  1.12, // supersonic legend
];

/** the game's drill constants (drills.js: SQUAD_TOP, SQUAD_PER_POINT, SQUAD_DIFFICULTIES, SQUAD_PER_DIFFICULTY) */
const TOP = 90;
const PER_POINT = 0.01;
const DIFFICULTIES = ["beginner", "amateur", "semipro", "professional", "worldclass", "legendary", "ultimate"];
const PER_DIFFICULTY = 0.5 / 3;

const num = (v) => typeof v === "number" && Number.isFinite(v);

/** how much slower than the best pros a player at this bot strength runs a drill (null: unknown) */
function paceOf(plays, scale) {
  const P = presets();
  if (!num(plays) || !P) return null;
  const est = P.rankOf({ rating: plays }, scale);
  if (!est || !est.rank) return null;
  const i = est.rank.i;
  const next = P.RANKS[i + 1];
  if (!next || PACE[i + 1] == null) return PACE[i];
  const span = next.theta - est.rank.theta;
  const f = span > 0 ? Math.max(0, Math.min(1, est.above / span)) : 0;
  return PACE[i] + (PACE[i + 1] - PACE[i]) * f;
}

/** difficulties below Ultimate, as the game counts them (unknown: Professional) */
function stepsOf(difficulty) {
  const i = DIFFICULTIES.indexOf(difficulty);
  return DIFFICULTIES.length - 1 - (i < 0 ? DIFFICULTIES.indexOf("professional") : i);
}

/**
 * The rating to hand the game's drill board for a mate who plays at bot strength `plays` on `difficulty`, so its
 * formula gives the pace of his rank. The game's formula never goes below its difficulty factor: a mate faster than
 * that gets the factor (the rating 90 or more). Null when nothing is known.
 */
function drillRating(plays, difficulty, scale) {
  const pace = paceOf(plays, scale);
  if (pace == null) return null;
  const perRating = pace / (1 + stepsOf(difficulty) * PER_DIFFICULTY);
  return Math.round((TOP - (perRating - 1) / PER_POINT) * 10) / 10;
}

/** the time factor the game's formula gives (for tests and the log) */
function factorOf(rating, difficulty) {
  return (1 + Math.max(0, TOP - rating) * PER_POINT) * (1 + stepsOf(difficulty) * PER_DIFFICULTY);
}

module.exports = { PACE, DIFFICULTIES, paceOf, stepsOf, drillRating, factorOf };
