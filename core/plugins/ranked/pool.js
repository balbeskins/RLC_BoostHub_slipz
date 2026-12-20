"use strict";

/**
 * The shared queue of a co-op career (pure rules; ranked main.js runs it). Every real person of the career searches
 * on their own; who searches the same mode at the same time, close in MMR, lands in the same match on a random side,
 * like the real Rocket League queue. Nobody picks "against him" beforehand.
 */

/** the MMR two searches may be apart: wider the longer they wait (as the real queue widens), capped */
function gap(secs) {
  return Math.min(700, 120 + Math.max(0, Number(secs) || 0) * 8);
}

/** do these two searches fit: the same mode, close enough for the longer of the two waits */
function fits(a, b, now) {
  if (!a || !b || a.mode !== b.mode) return false;
  const waited = Math.max((now - (Number(a.since) || now)) / 1000, (now - (Number(b.since) || now)) / 1000);
  return Math.abs((Number(a.mmr) || 0) - (Number(b.mmr) || 0)) <= gap(waited);
}

/**
 * The seat a friend takes in a searching match: a random side (1v1, or no free mate: the other side), there the queue
 * player closest in MMR. free(e) says whether a seat may go (not a party mate, not a person). null: no seat.
 * @param {{ mode: number, mates: any[], opps: any[] }} p
 * @param {number} mmr the friend's MMR
 * @param {() => number} rand
 * @param {(e: any) => boolean} free
 * @returns {{ side: "mates"|"opps", k: number } | null}
 */
function seat(p, mmr, rand, free) {
  const freeIn = (side) => (p[side] || []).some((e) => free(e));
  const canMate = p.mode > 1 && freeIn("mates");
  const canOpp = freeIn("opps");
  if (!canMate && !canOpp) return null;
  const side = !canMate ? "opps" : !canOpp ? "mates" : rand() < 0.5 ? "mates" : "opps";
  let k = -1;
  p[side].forEach((e, i) => {
    if (!free(e)) return;
    if (k < 0 || Math.abs(e.mmr - mmr) < Math.abs(p[side][k].mmr - mmr)) k = i;
  });
  return k < 0 ? null : { side, k };
}

/**
 * Friends of the queue who can play one match together without the host: the longest waiting one first, then
 * whoever fits them (same mode, close in MMR for the wait), up to the match's size (2 x mode). Only groups of two
 * or more. entries: [{ pid, mode, mmr, since }]; returns [[pid, ...], ...].
 */
function groups(entries, now) {
  const left = (entries || []).filter((e) => e && Number.isFinite(e.mmr)).slice().sort((a, b) => (a.since || 0) - (b.since || 0));
  const out = [];
  while (left.length) {
    const first = left.shift();
    const g = [first];
    for (let i = 0; i < left.length && g.length < first.mode * 2; ) {
      if (g.every((x) => fits(x, left[i], now))) g.push(left.splice(i, 1)[0]);
      else i++;
    }
    if (g.length >= 2) out.push(g.map((x) => x.pid));
  }
  return out;
}

/**
 * The sides of a match of friends: at random (each side holds `mode` at most), like the real queue; the first of
 * them (the one whose game hosts the match) always on blue (team 0), since the host's game is blue. pids: in the
 * order the match takes them (the server first). Returns { pid: 0 | 1 }.
 */
function sides(pids, mode, rand) {
  const out = {};
  const n = pids.length;
  if (!n) return out;
  out[pids[0]] = 0;
  let blue = 1;
  let orange = 0;
  for (let i = 1; i < n; i++) {
    const roomBlue = mode - blue;
    const roomOrange = mode - orange;
    // a free choice while both sides have room; the last seats where room is
    const team = roomOrange <= 0 ? 0 : roomBlue <= 0 ? 1 : rand() < 0.5 ? 0 : 1;
    out[pids[i]] = team;
    if (team === 0) blue++;
    else orange++;
  }
  return out;
}

module.exports = { gap, fits, seat, groups, sides };
