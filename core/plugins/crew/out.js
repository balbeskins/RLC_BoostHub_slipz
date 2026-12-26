"use strict";

/**
 * The crew out of a career and back in (pure on the career state; the game's own transfer comes in through `g`).
 *
 * Nobody is deleted: old results, tables and news still name them. They are out the way the game knows it (retired) and
 * the way the editor takes a player out: the game's transfer without a fee, and a club left under three players signs a
 * free agent of its level. Only the players this plugin added (rlcCrew): somebody who just has the same name (the
 * user's own player, a player of World plus) is not ours to take out.
 *
 * In the save: player.rlcCrewOut (the day he left), data.out ({ crew key: 1 }: who left because of the switch).
 */

const { transfer } = require("../editor/clubs");

const ours = (p) => !!p && p.rlcCrew != null && !p.isUser && p.rlcCoop == null;

/** everybody out: { out: names, signed: names the clubs took instead, stay: names (a manager's own squad of three) } */
function takeOut(state, data, g) {
  const res = { out: [], signed: [], stay: [] };
  const list = state.players.filter((p) => ours(p) && !p.retired && p.id !== state.userPlayerId);
  // the free agents first: no club shall sign one of them for another
  list.sort((a, b) => (a.teamId >= 0 ? 1 : 0) - (b.teamId >= 0 ? 1 : 0));
  for (const p of list) {
    if (p.teamId >= 0) {
      const r = g.transfer ? transfer(state, { playerId: p.id, to: -1 }, g) : null;
      if (!r || !r.ok) {
        res.stay.push(p.name);
        continue;
      }
      for (const name of r.signed) res.signed.push(name);
    }
    p.retired = true;
    p.rlcCrewOut = state.currentDate || true;
    (data.out = data.out || {})[p.rlcCrew] = 1;
    res.out.push(p.name);
  }
  // a crew member a club signed for one who left, and who then left himself, is no news
  res.signed = res.signed.filter((name) => !res.out.includes(name));
  return res;
}

/** ... and back as free agents; one whose player the game has cleared away meanwhile may join anew. Returns how many */
function back(state, data) {
  let n = 0;
  const there = new Set();
  for (const p of state.players) {
    if (!p || p.rlcCrew == null) continue;
    there.add(String(p.rlcCrew));
    if (!p.rlcCrewOut) continue;
    delete p.rlcCrewOut;
    p.retired = false;
    p.teamId = -1;
    n++;
  }
  for (const key of Object.keys(data.out || {})) if (!there.has(key) && data.added) delete data.added[key];
  delete data.out;
  return n;
}

module.exports = { takeOut, back };
