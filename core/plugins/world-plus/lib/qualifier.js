"use strict";

/**
 * Open events in regions with more than 16 orgs.
 *
 * The game plays every open with a field of 16 (EVENT_FIELD) and takes the region's best 16 by ranking points.
 * With more orgs, the others never play, never earn points, and never get in: they starve forever.
 *
 * Here the field stays 16, made like this:
 *   - the best (16 - slots) by ranking points are in (ties: last season's ranking, then strength, then id);
 *   - your own club, when it is not among them, plays the Open's qualifier in the career (`played`: the clubs that
 *     came through it; the user's club is in the Open only when it is one of them). Without a played qualifier
 *     (the tournaments plugin off, no free days) your club is in, as before;
 *   - the other `slots` places go through a qualifier among all the rest. Qualifier score =
 *       strength (average of the club's best three ratings)
 *       + 3 for every open in a row the club has missed (so nobody waits for ever)
 *       + a draw from 0 to 8, the same for the same event every time it is asked
 *     the best scores take the places (ties: id).
 * A field once made for an event is remembered, so asking again gives the same field.
 */

const { hash32 } = require("./util");

const FIELD = 16;
const MISS_BONUS = 3;
const DRAW_MAX = 8;
const HISTORY = 8;

/**
 * @param {{
 *   teams: { id: number, points?: number, last?: number, strength?: number }[],
 *   size?: number, slots?: number, userTeamId?: number|null, key: string,
 *   history?: { key: string, ids: number[] }[], played?: number[]|null
 * }} q
 * @returns {{ ids: number[], direct: number[], qualified: number[], scores: Record<string, number> }}
 */
function qualifierField(q) {
  const size = q.size || FIELD;
  const teams = (q.teams || []).slice();
  if (teams.length <= size) return { ids: teams.map((t) => t.id), direct: teams.map((t) => t.id), qualified: [], scores: {} };
  const slots = Math.max(1, Math.min(size - 1, Math.round(q.slots == null ? 4 : q.slots)));
  const rank = (a, b) => (b.points || 0) - (a.points || 0) || (b.last || 0) - (a.last || 0) || (b.strength || 0) - (a.strength || 0) || a.id - b.id;
  teams.sort(rank);

  const played = Array.isArray(q.played) ? q.played : null;
  const direct = [];
  const user = q.userTeamId != null ? teams.find((t) => t.id === q.userTeamId) : null;
  // a played qualifier decides for the user's club too: it is seeded only by its points
  if (user && !played) direct.push(user);
  for (const t of teams) {
    if (direct.length >= size - slots) break;
    if (t !== user || played) direct.push(t);
  }
  let rest = teams.filter((t) => !direct.includes(t));
  const through = [];
  if (played) {
    for (const id of played) {
      const t = rest.find((x) => x.id === id);
      if (t && direct.length + through.length < size) through.push(t);
    }
    // a club that lost in the qualifier never gets a place on paper (the user's club above all)
    rest = rest.filter((t) => !through.includes(t) && t !== user && !played.includes(t.id) && !(q.lost || []).includes(t.id));
  }
  const missed = missedStreaks(q.history || [], rest.map((t) => t.id));
  const scores = {};
  for (const t of rest) scores[t.id] = (t.strength || 0) + MISS_BONUS * (missed[t.id] || 0) + (hash32(`${q.key}|${t.id}`) % (DRAW_MAX + 1));
  rest.sort((a, b) => scores[b.id] - scores[a.id] || a.id - b.id);
  const qualified = through.concat(rest.slice(0, size - direct.length - through.length));
  return { ids: [...direct, ...qualified].map((t) => t.id), direct: direct.map((t) => t.id), qualified: qualified.map((t) => t.id), scores };
}

/**
 * Does the user's club have to qualify for an Open: not among the (size - slots) seeded clubs by ranking points.
 * Same order as qualifierField. teams: as qualifierField's; -> { need, direct: ids seeded, pool: the rest in seed order }
 */
function qualifierNeed(q) {
  const size = q.size || FIELD;
  const teams = (q.teams || []).slice();
  if (teams.length <= size || q.userTeamId == null || !teams.some((t) => t.id === q.userTeamId)) return { need: false, direct: [], pool: [] };
  const slots = Math.max(1, Math.min(size - 1, Math.round(q.slots == null ? 4 : q.slots)));
  const rank = (a, b) => (b.points || 0) - (a.points || 0) || (b.last || 0) - (a.last || 0) || (b.strength || 0) - (a.strength || 0) || a.id - b.id;
  teams.sort(rank);
  const direct = teams.slice(0, size - slots).map((t) => t.id);
  const pool = teams.slice(size - slots).map((t) => t.id);
  return { need: !direct.includes(q.userTeamId), direct, pool, slots };
}

/** how many of the last fields (newest last) each team missed in a row */
function missedStreaks(history, ids) {
  const out = {};
  for (const id of ids) {
    let n = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      if ((history[i].ids || []).includes(id)) break;
      n++;
    }
    out[id] = n;
  }
  return out;
}

/**
 * The field for an event, remembered in `memory` ({ [regionId]: [{ key, ids }] }, the plugin's career data).
 * @param {any} memory @param {string} regionKey @param {string} key @param {() => number[]} make
 */
function rememberedField(memory, regionKey, key, make) {
  const list = (memory[regionKey] = Array.isArray(memory[regionKey]) ? memory[regionKey] : []);
  const hit = list.find((x) => x && x.key === key);
  if (hit) return hit.ids.slice();
  const ids = make(list);
  list.push({ key, ids: ids.slice() });
  while (list.length > HISTORY) list.shift();
  return ids;
}

module.exports = { qualifierField, qualifierNeed, missedStreaks, rememberedField, FIELD, MISS_BONUS, DRAW_MAX };
