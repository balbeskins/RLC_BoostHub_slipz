"use strict";

/**
 * Everybody in this career as lists to look things up in: players, clubs, coaches (pure). It reads the career the
 * window already has and writes nothing; ratings nobody has scouted stay the page's business (`rating`).
 */

const list = (x) => (Array.isArray(x) ? x : []);
/** "Kaydóp" is found by "kaydop" */
const fold = (s) => String(s == null ? "" : s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const byName = (a, b) => String(a.name).localeCompare(String(b.name));

/** a club of the league: no country, no pair of a 1v1/2v2 event, no team without a club, none that sits this season out */
const isClub = (t) => !!(t && t.id != null && t.name && !t.national && !t.duelSide && !t.rlcFreeAgent && !t.resting);

/** does every word of the search stand in one of these texts? An exact name comes first, then the ones that begin with it */
function matcher(query) {
  const q = fold(query).trim();
  const words = q.split(/\s+/).filter(Boolean);
  return {
    on: words.length > 0,
    hit: (...texts) => {
      const all = texts.map(fold);
      return words.every((w) => all.some((x) => x.includes(w)));
    },
    near: (name) => (fold(name) === q ? 0 : fold(name).startsWith(q) ? 1 : 2),
  };
}

/**
 * @param {any} c the career
 * @param {{ query?: string, region?: string, homes?: Record<string, string>, rating?: (p: any) => number, nation?: (p: any) => string }} [q]
 *   (out: nobody to suggest to an org: he does not play now, or a friend of the shared career plays him)
 *   homes: where players without a club live; rating: what is known of one (0 = nothing)
 */
function players(c, q = {}) {
  const m = matcher(q.query);
  const clubs = new Map(list(c && c.teams).filter(Boolean).map((t) => [t.id, t]));
  const rating = q.rating || ((p) => Number(p.rating) || 0);
  const out = [];
  for (const p of list(c && c.players)) {
    if (!p || p.id == null || !p.name) continue;
    // who stopped is found by name (in RLCS History: who plays for nobody right now, he can come back)
    if (p.retired && !m.on) continue;
    const at = p.teamId != null && p.teamId >= 0 ? clubs.get(p.teamId) : null;
    const club = isClub(at) ? at : null;
    const region = (at && at.region) || (q.homes || {})[p.id] || null;
    if (q.region && region !== q.region) continue;
    const nation = (q.nation && q.nation(p)) || p.nation || "";
    if (m.on && !m.hit(p.name, club ? club.name : "", club ? club.abbrev : "", nation)) continue;
    out.push({ id: p.id, name: p.name, age: p.age || null, nation, region, club: club ? club.id : null, clubName: club ? club.name : null, retired: !!p.retired && !c.historical, out: !!p.retired || p.rlcCoop != null, me: p.id === c.userPlayerId, rating: rating(p) || 0 });
  }
  return out.sort((a, b) => (m.on ? m.near(a.name) - m.near(b.name) : 0) || Number(a.retired) - Number(b.retired) || b.rating - a.rating || byName(a, b));
}

/** the clubs by their points of the season, then by name */
function clubs(c, q = {}) {
  const m = matcher(q.query);
  const points = (c && c.ranking) || {};
  const all = list(c && c.teams).filter(isClub).map((t) => ({ id: t.id, name: t.name, tag: t.abbrev || "", region: t.region || null, points: Number(points[t.id]) || 0, coach: (t.manager && t.manager.name) || null, players: list(t.playerIds).length, me: t.id === c.userTeamId }));
  all.sort((a, b) => b.points - a.points || byName(a, b));
  all.forEach((t, i) => (t.place = t.points ? i + 1 : null));
  const out = all.filter((t) => (!q.region || t.region === q.region) && (!m.on || m.hit(t.name, t.tag, t.coach)));
  return m.on ? out.map((t, i) => [t, i]).sort((a, b) => m.near(a[0].name) - m.near(b[0].name) || a[1] - b[1]).map((x) => x[0]) : out;
}

/** the coaches and where they work (only a player's career has them) */
function coaches(c, q = {}) {
  const m = matcher(q.query);
  const out = [];
  for (const t of list(c && c.teams)) {
    const x = isClub(t) && t.manager;
    if (!x || !x.name || (q.region && t.region !== q.region) || (m.on && !m.hit(x.name, t.name, t.abbrev))) continue;
    out.push({ id: t.id, name: x.name, style: x.style || "", since: x.since || null, club: t.id, clubName: t.name, region: t.region || null, me: t.id === c.userTeamId });
  }
  return out.sort((a, b) => (m.on ? m.near(a.name) - m.near(b.name) : 0) || byName(a, b));
}

module.exports = { players, clubs, coaches, isClub, fold };
if (typeof ctx === "object" && ctx) ctx.profilesWiki = module.exports;
