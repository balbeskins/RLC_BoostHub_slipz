"use strict";

/**
 * Who plays a 1v1 or 2v2 (pure on the career state):
 *  - the user's own line-up for a tournament of this plugin, chosen on its page until it starts (cfg.lineup, which
 *    main.js ownLineup reads; without a choice the club's best play, as always);
 *  - the RLCS 2v2: whoever is not in his club's duo looks for a partner at another club of the region (mafe, issue
 *    111). The game only knows one duo per club, so every third player stayed at home.
 */

const playerOf = (state, id) => (state.players || []).find((p) => p && p.id === id) || null;
const teamOf = (state, id) => (state.teams || []).find((t) => t && t.id === id) || null;

/** the user's club is in this tournament with players of its own choice (not drafted, no nations, no 3v3) */
function ownIn(state, t) {
  if (!t || !t.cfg || t.mixed || t.cfg.nations || !(Number(t.cfg.teamSize) < 3)) return null;
  if (t.status !== "announced" && t.status !== "running") return null;
  const row = (t.invites || []).find((r) => r.teamId === state.userTeamId && (r.status === "accepted" || r.status === "pending"));
  return row ? teamOf(state, state.userTeamId) : null;
}

/** the user's own player always plays in a player career */
const fixedOf = (state) => (state.mode === "player" && state.userPlayerId != null ? state.userPlayerId : null);

/**
 * What the tournament's page shows of the own line-up, or null. now: the ids that play as it stands
 * @param {any} state @param {any} t @param {number[]} now
 */
function pickView(state, t, now) {
  const team = ownIn(state, t);
  if (!team) return null;
  const size = Number(t.cfg.teamSize);
  const fixed = fixedOf(state);
  const players = (team.playerIds || []).map((id) => playerOf(state, id)).filter((p) => p && !p.retired).map((p) => ({ id: p.id, name: p.name, rating: Math.round(Number(p.rating) || 0), fixed: p.id === fixed, in: now.includes(p.id) }));
  // in a player's 1v1 there is nobody to choose
  const free = size - (fixed != null && players.some((p) => p.fixed) ? 1 : 0);
  return { size, players: players.sort((a, b) => Number(b.in) - Number(a.in) || b.rating - a.rating), open: t.status === "announced" && free > 0 && players.length > size };
}

/** @returns {string} "" when it is set, else why not: "gone" (no such tournament for the club), "started", "players" */
function setPick(state, t, ids) {
  const team = ownIn(state, t);
  if (!team) return "gone";
  if (t.status !== "announced") return "started";
  const fixed = fixedOf(state);
  const list = [...new Set((Array.isArray(ids) ? ids : []).map(Number))];
  if (fixed != null && (team.playerIds || []).includes(fixed) && !list.includes(fixed)) list.unshift(fixed);
  const fits = (id) => (team.playerIds || []).includes(id) && playerOf(state, id) && !playerOf(state, id).retired;
  if (list.length !== Number(t.cfg.teamSize) || !list.every(fits)) return "players";
  t.cfg.lineup = list;
  return "";
}

/**
 * The game's duos of a region (the best two of every club) and the pairs of those who were left over, the best
 * together, never two of one club. In the order the game takes the field from: the strongest duo first.
 * @param {any} state @param {number[][]} duos @param {string} region @param {Set<number>} taken players entered elsewhere
 * @param {(p: any) => number} rating
 */
function withMixed(state, duos, region, taken, rating) {
  const used = new Set([...taken, ...duos.flat()]);
  const left = [];
  for (const t of state.teams || []) {
    if (!t || t.national || t.duelSide || t.rlcFreeAgent || t.resting || t.region !== region) continue;
    for (const id of t.playerIds || []) {
      const p = playerOf(state, id);
      // (a co-op friend's player is entered by nobody but his friend)
      if (p && !p.retired && !p.isUser && p.rlcCoop == null && !used.has(id)) left.push({ id, team: t.id, at: rating(p) });
    }
  }
  left.sort((a, b) => b.at - a.at || a.id - b.id);
  const out = duos.slice();
  while (left.length > 1) {
    const a = left.shift();
    const k = left.findIndex((x) => x.team !== a.team);
    if (k < 0) break;
    out.push([a.id, left.splice(k, 1)[0].id]);
  }
  const level = (ids) => ids.reduce((n, id) => n + rating(playerOf(state, id) || {}), 0) / ids.length;
  return out.map((ids) => ({ ids, at: level(ids) })).sort((a, b) => b.at - a.at || a.ids[0] - b.ids[0]).map((x) => x.ids);
}

module.exports = { pickView, setPick, withMixed };
