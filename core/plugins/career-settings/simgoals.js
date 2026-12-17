// @ts-check
"use strict";

/**
 * Fewer goals in simulated games, like the RLCS (players' feedback: "in even matchups you rarely see shutouts, and
 * you regularly see games where both teams score 3+ goals each").
 *
 * The game plays a simulated game with its match model (engine/sim-model.js rates(): goals of each side as a Poisson
 * rate). Its goal total was fitted on the community bots' own matches: about 6.3 goals in five minutes when both sides
 * are even. Bots score more than pros: in the RLCS a team scores about 2.5 goals a game. So the rates are scaled to
 * that: with 2.5 a side, a shutout comes in about one game of six (8 % for each side), and both sides score 3 or
 * more in about one game of five (before: 37 %, and a shutout in one of twelve). Who wins stays as likely as before
 * (the share of goals is not changed), only the scores are lower. Everything that asks the model gets the same
 * rates: whole simulated games, "Sim the rest", the win chances.
 */

/** the game's goals in five minutes between even sides (sim-model.json total.base) */
const GAME_EVEN_TOTAL = 6.304;
/** the RLCS: about 2.5 goals a team in a game */
const REAL_EVEN_TOTAL = 5.0;
const FACTOR = REAL_EVEN_TOTAL / GAME_EVEN_TOTAL;

/** the setting's values: "real" (the default) scales, "game" leaves the game's model alone */
const MODES = ["real", "game"];

/**
 * The game's rates, scaled. r: { home, away, share, gap } from simModel.rates.
 * @param {any} r @param {string} mode
 */
function scale(r, mode) {
  if (mode === "game" || !r || typeof r !== "object" || !Number.isFinite(r.home) || !Number.isFinite(r.away)) return r;
  return { ...r, home: r.home * FACTOR, away: r.away * FACTOR };
}

module.exports = { scale, FACTOR, MODES, GAME_EVEN_TOTAL, REAL_EVEN_TOTAL };
