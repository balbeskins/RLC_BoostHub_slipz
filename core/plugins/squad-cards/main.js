// @ts-check
"use strict";

const M = require("./model");

/**
 * Squad cards (main process): what the cards on Team -> Squad need beyond the game's own window data.
 *
 *   per player of the user's club   card tier (PRO / ELITE / SIGNATURE and why), pro contract, form, morale,
 *                                   chemistry with the user, condition (wellbeing), the card stats SHO / PAS /
 *                                   DEF (percentiles against the whole league, model.js cardStats)
 *   chemistry between every pair    for the links on the pitch (the same formula wellbeing and bot-tuning use)
 *   match strength                  the next opponent, both line-ups' strength for the match (the game's own
 *                                   matchRating, with every BoostHub modifier in it) and what moves ours
 *
 * It only reads: nothing here changes the career.
 */
/** @param {any} ctx */
module.exports = function activate(ctx) {
  const league = (/** @type {string} */ name) => {
    const f = ctx.game.get("league", name);
    return typeof f === "function" ? f : null;
  };
  const safe = (/** @type {string} */ what, /** @type {() => any} */ run, /** @type {any} */ fallback) => {
    try {
      return run();
    } catch (e) {
      warnOnce(what, e);
      return fallback;
    }
  };
  const warned = new Set();
  function warnOnce(/** @type {string} */ what, /** @type {any} */ e) {
    if (warned.has(what)) return;
    warned.add(what);
    ctx.log.warn(`${what}: ${(e && e.message) || e}`);
  }

  const playerOf = (/** @type {any} */ state, /** @type {any} */ id) => (id == null ? null : (state.players || []).find((/** @type {any} */ p) => p && p.id === id) || null);
  const teamOf = (/** @type {any} */ state, /** @type {any} */ id) => (state.teams || []).find((/** @type {any} */ t) => t && t.id === id) || null;
  const chem = (/** @type {any} */ a, /** @type {any} */ b) => M.chemistry(ctx.career.score(a, b), ctx.career.score(b, a));

  /** the season's year as the game writes it on titles (titles.js seasonYear: the year of the Worlds) */
  function seasonYear(/** @type {any} */ state) {
    const f = ctx.game.get("titles", "seasonYear");
    const y = typeof f === "function" ? safe("seasonYear", () => f(state), null) : null;
    return Number.isFinite(y) ? y : M.seasonYearOf(state);
  }

  /** the league's stat table, built again when the day or the number of games changes */
  let table = /** @type {{ key: string, table: any } | null} */ (null);
  function statTableFor(/** @type {any} */ state) {
    const list = state.players || [];
    let games = 0;
    for (const p of list) games += (p && p.season && p.season.games) || 0;
    const key = `${state.currentDate}|${list.length}|${games}`;
    if (!table || table.key !== key) table = { key, table: M.statTable(list) };
    return table.table;
  }

  /** the user's next series that is not played yet */
  function nextFixture(/** @type {any} */ state) {
    const team = state.userTeamId;
    const list = (state.fixtures || []).filter((/** @type {any} */ f) => f && !f.played && (f.homeId === team || f.awayId === team));
    list.sort((/** @type {any} */ a, /** @type {any} */ b) => String(a.date).localeCompare(String(b.date)));
    return list[0] || null;
  }

  /** a line-up's strength for a match: the game's matchRating (every BoostHub rating modifier is in it) */
  function lineupStrength(/** @type {any} */ state, /** @type {any} */ team, /** @type {any} */ fx) {
    const lineupFor = league("lineupFor");
    const matchRating = league("matchRating");
    let ids = fx && lineupFor ? safe("lineupFor", () => lineupFor(state, team, fx), null) : null;
    if (!Array.isArray(ids) || !ids.length) ids = Array.isArray(team.lineup) && team.lineup.length ? team.lineup : (team.playerIds || []).slice(0, 3);
    const players = ids.map((/** @type {any} */ id) => playerOf(state, id)).filter(Boolean);
    if (!players.length) return null;
    const avg = (/** @type {(p: any) => number} */ f) => players.reduce((s, /** @type {any} */ p) => s + (Number(f(p)) || 0), 0) / players.length;
    const rating = avg((p) => p.rating);
    const total = matchRating ? avg((p) => safe("matchRating", () => matchRating(p), p.rating)) : rating;
    // what moves it, averaged over the line-up: the game's form and morale, then BoostHub's modifiers by name
    const parts = /** @type {Record<string, number>} */ ({ form: avg((p) => p.form), morale: avg((p) => M.moraleMod(p.morale)) });
    for (const p of players) {
      for (const e of safe("explainRating", () => ctx.career.explainRating(p, state), []) || []) {
        const key = M.partKey(e.label);
        parts[key] = (parts[key] || 0) + e.delta / players.length;
      }
    }
    for (const k of Object.keys(parts)) parts[k] = Math.round(parts[k] * 10) / 10;
    return { ids: Array.from(ids), rating: Math.round(rating * 10) / 10, total: Math.round(total * 10) / 10, parts };
  }

  ctx.ui.snapshot((/** @type {any} */ state) => {
    if (!state || ctx.settings.get("enabled", state) === false) return { on: false };
    const team = teamOf(state, state.userTeamId);
    if (!team) return { on: false };
    const userId = ctx.career.isPlayer(state) ? state.userPlayerId : null;
    const year = seasonYear(state);
    const players = /** @type {Record<string, any>} */ ({});
    const stats = safe("statTable", () => statTableFor(state), null);
    const ids = (team.playerIds || []).filter((/** @type {any} */ id) => playerOf(state, id));
    for (const id of ids) {
      const p = playerOf(state, id);
      const tier = M.tierOf(p, { year, season: state.season });
      players[id] = {
        tier: tier.tier,
        why: tier.why,
        pro: M.isPro(p, teamOf(state, p.teamId)),
        form: Number(p.form) || 0,
        morale: Number.isFinite(p.morale) ? p.morale : null,
        chem: userId != null && id !== userId ? chem(userId, id) : null,
        cond: ctx.career.peekCondition(p),
        stats: stats ? M.cardStats(p, stats) : null,
      };
    }
    // chemistry between every two players of the club (5 players: 10 pairs)
    const pairs = /** @type {Record<string, number>} */ ({});
    for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) pairs[M.pairKey(ids[i], ids[j])] = chem(ids[i], ids[j]);

    let match = null;
    const fx = nextFixture(state);
    if (fx) {
      const oppId = fx.homeId === team.id ? fx.awayId : fx.homeId;
      const opp = teamOf(state, oppId);
      const us = lineupStrength(state, team, fx);
      const them = opp ? lineupStrength(state, opp, fx) : null;
      match = { date: fx.date, bestOf: fx.bestOf || null, opp: opp ? { id: opp.id, name: opp.name, abbrev: opp.abbrev || "" } : null, us, them };
    }
    return { on: true, userId, teamId: team.id, year, players, pairs, match };
  });
};
