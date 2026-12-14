// @ts-check
"use strict";

/**
 * Editor: what can be changed and in which range (the game's own limits), without the game (test/editor.test.js).
 */

/** player fields: [min, max, step]; the rating's top is the game's (99 in a player career, 95 for a manager's players) */
const PLAYER = {
  rating: [40, 99, 1],
  potential: [40, 99, 1],
  age: [16, 40, 1],
  form: [-5, 5, 1],
  morale: [0, 100, 1],
  followers: [0, 50000000, 1],
};
/** team fields */
const TEAM = {
  budget: [0, 1000000000, 1],
  followers: [0, 50000000, 1],
};
/** the user's money in a player career */
const WALLET = [-1000000, 1000000000, 1];

const clamp = (/** @type {number} */ v, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, v));

/**
 * The value a field gets: a number inside its range, whole numbers only; null when the field cannot be changed.
 * @param {"player"|"team"|"wallet"} kind @param {string} field @param {any} value @param {{ manager?: boolean }} [o]
 */
function valueFor(kind, field, value, o) {
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  const range = kind === "wallet" ? WALLET : kind === "team" ? TEAM[field] : PLAYER[field];
  if (!range) return null;
  let [min, max] = range;
  if (kind === "player" && (field === "rating" || field === "potential") && o && o.manager) max = 95;
  return clamp(Math.round(n), min, max);
}

/**
 * Put a value on a player the way the game keeps it: the rating also as ratingExact (the game's drift works on it),
 * the potential never below the rating.
 * @param {any} p @param {string} field @param {number} v
 */
function applyPlayer(p, field, v) {
  if (field === "rating") {
    p.rating = v;
    if (!p.isUser || typeof p.ratingExact === "number") p.ratingExact = v;
    if (typeof p.potential === "number" && p.potential < v) p.potential = v;
    if (p.isUser) p.strengthProgress = 0;
  } else if (field === "potential") p.potential = Math.max(v, Number(p.rating) || 0);
  else p[field] = v;
  return p;
}

module.exports = { PLAYER, TEAM, WALLET, valueFor, applyPlayer };
