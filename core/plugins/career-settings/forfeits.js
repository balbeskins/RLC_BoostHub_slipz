"use strict";

/**
 * Forfeits in every match (pure, tested in test/career-settings.test.js).
 *
 * Ranked has its own (ranked/main.js): the bots' nerve from their MMR, its own settings. Every other match the hub
 * plays in Rocket League (career series, tournaments, showmatches, Kick Off) gets one here, before each game of a
 * series: the opponents give up when they are hopelessly behind (the same nerve model as ranked, ranked/forfeit.js:
 * weak and shaky players give up earlier, pros rarely, at 10:0 everybody has had enough), and the user may give up
 * through Rocket League's pause menu when behind. Our BakkesMod plugin rolls in the match and ends it with the
 * score it has, the game's own way (the hub records it like a game whose time ran out).
 */

const F = require("../ranked/forfeit");

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);

/**
 * The user's side of a fixture: { mine, theirs } team ids, or null when the user does not play in it. A side is not
 * always the club: in the RLCS 1v1 and 2v2 it is the entered players, in the World Cup the nation. Only the game knows
 * those (its own userSideId); without it nobody could forfeit there.
 */
function sidesOf(state, fx, userSideId) {
  if (!state || !fx) return null;
  const uid = state.userPlayerId;
  const lineups = fx.lineups && typeof fx.lineups === "object" ? fx.lineups : null;
  let mine = null;
  if (lineups && uid != null) {
    for (const id of [fx.homeId, fx.awayId]) {
      const list = lineups[id];
      if (Array.isArray(list) && list.includes(uid)) mine = id;
    }
  }
  if (mine == null && typeof userSideId === "function") {
    try {
      const id = userSideId(state, fx);
      if (id != null && (id === fx.homeId || id === fx.awayId)) mine = id;
    } catch (e) {
      /* the club below */
    }
  }
  if (mine == null) mine = fx.homeId === state.userTeamId ? fx.homeId : fx.awayId === state.userTeamId ? fx.awayId : null;
  if (mine == null) return null;
  return { mine, theirs: mine === fx.homeId ? fx.awayId : fx.homeId };
}

/**
 * The "forfeit-profile" command for the next game of `fx`, or null (ranked, a match the user only watches,
 * both switched off). o: { bots, mine (booleans), lineupFor(state, team, fx), rating(player), mind(player), and the
 * game's userSideId(state, fx), teamById(state, id), teamSizeOf(fx) }
 */
function profileFor(state, fx, o = {}) {
  if (!state || !fx || fx.rlcRanked || fx.spectating) return null;
  const bots = o.bots !== false;
  const mineOn = o.mine !== false;
  if (!bots && !mineOn) return null;
  const sides = sidesOf(state, fx, o.userSideId);
  if (!sides) return null;
  const players = Array.isArray(state.players) ? state.players : [];
  const teams = Array.isArray(state.teams) ? state.teams : [];
  const byId = (id) => players.find((p) => p && p.id === id) || null;
  /** one of the game's functions, null when it is missing or fails */
  const ask = (fn, ...args) => {
    try {
      return typeof fn === "function" ? fn(...args) : null;
    } catch (e) {
      return null;
    }
  };
  const size = Math.max(1, Math.min(4, num(fx.teamSize || ask(o.teamSizeOf, fx) || 3, 3)));
  const lineupOf = (teamId) => {
    const own = fx.lineups && Array.isArray(fx.lineups[teamId]) ? fx.lineups[teamId] : null;
    if (own && own.length) return own.slice(0, size);
    const team = teams.find((t) => t && t.id === teamId) || ask(o.teamById, state, teamId) || null;
    let ids = team ? ask(o.lineupFor, state, team, fx) : null;
    if (!Array.isArray(ids) || !ids.length) ids = team && Array.isArray(team.playerIds) ? team.playerIds : [];
    return ids.slice(0, size);
  };
  const theirs = lineupOf(sides.theirs).map(byId).filter(Boolean);
  const ours = lineupOf(sides.mine).map(byId).filter(Boolean);
  let orange = null;
  if (bots && theirs.length) {
    const rows = theirs.map((p) => {
      let rating = num(p.rating, 70);
      if (typeof o.rating === "function") rating = num(o.rating(p), rating);
      let mind = null;
      if (typeof o.mind === "function") {
        const m = o.mind(p);
        mind = m == null ? null : num(m, null);
      }
      return { name: String(p.name || p.nick || "?"), rating, pro: true, mind, form: num(p.form) };
    });
    orange = F.teamProfile(rows, { seed: `${fx.id}:${Array.isArray(fx.games) ? fx.games.length : 0}:${state.currentDate || ""}` });
  }
  let you = null;
  if (mineOn) {
    const me = byId(state.userPlayerId);
    const names = [me ? me.name || me.nick || "?" : "?", ...ours.filter((p) => p.id !== state.userPlayerId).map((p) => p.name || "?")];
    you = { names };
  }
  if (!orange && !you) return null;
  const cmd = F.command(fx.id, size, { orange, blue: null }, you);
  return { cmd, orange };
}

module.exports = { sidesOf, profileFor };
