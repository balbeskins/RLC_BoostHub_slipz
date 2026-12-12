"use strict";

/**
 * The rules of "Play as a pro", without game access (main.js wires them in, the tests use them directly).
 *
 * The game builds a new player career as usual, with a made-up player for you. Then the pro you picked
 * becomes you: the game's own "isUser" flag and state.userPlayerId move to him, and the made-up player
 * leaves the world. Everything of the pro stays his: rating, age, country, contract, wage, followers, titles.
 */

/** compare names without case, accents and punctuation ("Zen" = "zen", "M0nkey M00n" = "m0nkeym00n") */
function fold(s) {
  return String(s == null ? "" : s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const sameName = (a, b) => !!fold(a) && fold(a) === fold(b);

/** the pro of your club with that name (never the made-up player), or null */
function findPro(state, name) {
  if (!state || !Array.isArray(state.players)) return null;
  const key = fold(name);
  if (!key) return null;
  return state.players.find((p) => p && p.id !== state.userPlayerId && p.teamId === state.userTeamId && !p.retired && fold(p.name) === key) || null;
}

/**
 * Make `proName` (a pro of your club) the player you play, in a fresh player career.
 * @returns {{ ok: true, pro: any, madeId: any } | { ok: false, why: string }}
 */
function becomePro(state, proName) {
  if (!state || state.mode !== "player") return { ok: false, why: "not a player career" };
  const team = (state.teams || []).find((t) => t && t.id === state.userTeamId);
  const made = (state.players || []).find((p) => p && p.id === state.userPlayerId);
  const pro = findPro(state, proName);
  if (!team || !made) return { ok: false, why: "the new career has no player of yours" };
  if (!pro) return { ok: false, why: `${proName} is not a player of your club` };

  pro.isUser = true;
  // things the game set up for the player of a new career
  if (made.econ && !pro.econ) pro.econ = made.econ;
  if (pro.strengthProgress == null) pro.strengthProgress = 0;

  // the made-up player leaves: the club, the line-up, the world and the news about his first deal
  const madeId = made.id;
  state.players = state.players.filter((p) => p !== made);
  team.playerIds = (team.playerIds || []).filter((id) => id !== madeId);
  team.lineup = (team.lineup || []).filter((id) => id !== madeId);
  for (const id of team.playerIds) {
    if (team.lineup.length >= 3) break;
    if (!team.lineup.includes(id)) team.lineup.push(id);
  }
  for (const key of ["headlines", "news"]) {
    if (Array.isArray(state[key])) state[key] = state[key].filter((n) => !n || n.playerId !== madeId);
  }
  state.userPlayerId = pro.id;
  return { ok: true, pro, madeId };
}

module.exports = { fold, sameName, findPro, becomePro };
