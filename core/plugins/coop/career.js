// @ts-check
"use strict";

/**
 * A career together (co-op step 2): the friend's own path in the host's career.
 *
 * The host's career is the one truth; each friend is a real player of it, on the host's club. What the friend sees of
 * it comes from the host's hub as one message, career:you (host -> friend, sealed like every co-op message), sent
 * when the friend comes online, after every day and after every match. This file makes it (youOf) and reads it
 * (clean), both pure.
 *
 *   career:you { at, career, date, season, player, team, next, last, place, table }
 *     player  the friend's player: name, rating, potential, age, form, morale, wage, contract seasons, season stats,
 *             titles (the newest), awards count
 *     team    the club: name, tag, colour, the mates (name, rating, human: one of the co-op players or the host)
 *     next    the club's next match: date, opponent, event
 *     last    the club's last results (up to 5): date, opponent, won, score
 *     place   the club's place in its region's season standings, or null
 *     table   those standings: { region, place, rows: { pos, name, tag, pts, you, host } } (tableOf)
 */

const str = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, max);
const int = (v, lo, hi, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
};
const obj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : null);
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const date = (v) => (typeof v === "string" && DATE.test(v.slice(0, 10)) ? v.slice(0, 10) : null);

const STAT_KEYS = ["games", "wins", "losses", "goals", "assists", "saves", "shots", "mvps"];
const stats = (s) => {
  const o = obj(s) || {};
  const out = {};
  for (const k of STAT_KEYS) out[k] = int(o[k], 0, 99999, 0);
  return out;
};

/** a fixture's score from the user club's side: [ours, theirs] over its games, or null */
function scoreOf(f, teamId) {
  const games = Array.isArray(f && f.games) ? f.games : [];
  if (!games.length) return null;
  const home = f.homeId === teamId;
  let ours = 0;
  let theirs = 0;
  for (const g of games) {
    const h = Number(g && g.homeGoals);
    const a = Number(g && g.awayGoals);
    if (!Number.isFinite(h) || !Number.isFinite(a)) continue;
    // a series counts games won; a single game counts goals
    if (games.length > 1) {
      if (h === a) continue;
      if (h > a === home) ours++;
      else theirs++;
    } else {
      ours = home ? h : a;
      theirs = home ? a : h;
    }
  }
  return [ours, theirs];
}

/**
 * The friend's part of the host's career.
 * @param {any} state the host's career
 * @param {number} pid the friend's player
 * @param {{ teamName?: (id: any) => string, eventName?: (f: any) => string, careerName?: string, humans?: number[] }} [o]
 */
function youOf(state, pid, o = {}) {
  if (!state || !Array.isArray(state.players)) return null;
  const p = state.players.find((x) => x && Number(x.id) === Number(pid));
  if (!p) return null;
  const teams = Array.isArray(state.teams) ? state.teams : [];
  const team = teams.find((t) => t && t.id === p.teamId) || null;
  const nameOfTeam = (id) => {
    if (o.teamName) {
      const n = o.teamName(id);
      if (n) return n;
    }
    const t = teams.find((x) => x && x.id === id);
    return t ? t.name : "?";
  };
  const humans = new Set([...(o.humans || []), state.userPlayerId].map(Number));
  const today = date(state.currentDate) || "";
  const fixtures = Array.isArray(state.fixtures) ? state.fixtures : [];
  const mine = team ? fixtures.filter((f) => f && (f.homeId === team.id || f.awayId === team.id)) : [];
  const played = (f) => !!(f.played || (Array.isArray(f.games) && f.games.length && f.winnerId != null) || f.result);
  const next = mine
    .filter((f) => !played(f) && (date(f.date) || "") >= today)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))[0] || null;
  const last = mine
    .filter((f) => played(f) || (Array.isArray(f.games) && f.games.length))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, 5);
  const opp = (f) => (f.homeId === team.id ? f.awayId : f.homeId);
  const titles = Array.isArray(p.titles) ? p.titles.slice(-3) : [];
  return {
    at: Date.now(),
    career: str(o.careerName || "", 48),
    date: today,
    season: int(state.season, 0, 999, 0),
    player: {
      id: p.id,
      name: str(p.name, 32),
      rating: int(p.rating, 0, 99, 0),
      potential: int(p.potential, 0, 99, 0),
      age: int(p.age, 0, 99, 0),
      form: int(p.form, -9, 9, 0),
      morale: int(p.morale, 0, 100, 0),
      wage: int(p.wage, 0, 1e7, 0),
      contract: int(p.contractSeasons, 0, 20, 0),
      followers: int(p.followers, 0, 1e9, 0),
      season: stats(p.season),
      career: stats(p.career),
      titles: titles.map((x) => str((x && (x.h ? `${x.k} ${x.h}` : x.k)) || "", 40)).filter(Boolean),
      awards: Array.isArray(p.awards) ? p.awards.length : 0,
    },
    team: team
      ? {
          name: str(team.name, 40),
          tag: str(team.abbrev || "", 6),
          color: typeof team.colorHex === "string" && /^#[0-9a-f]{6}$/i.test(team.colorHex) ? team.colorHex : null,
          mates: (team.playerIds || [])
            .map((id) => state.players.find((x) => x && x.id === id))
            .concat(state.players.filter((x) => x && x.teamId === team.id && !(team.playerIds || []).includes(x.id)))
            .filter((x) => x && !x.retired)
            .slice(0, 8)
            .map((x) => ({ name: str(x.name, 32), rating: int(x.rating, 0, 99, 0), human: humans.has(Number(x.id)) || !!x.rlcCoop, you: Number(x.id) === Number(pid) })),
        }
      : null,
    next: next ? { date: date(next.date), opp: str(nameOfTeam(opp(next)), 40), event: str(o.eventName ? o.eventName(next) : "", 48) } : null,
    last: last.map((f) => {
      const sc = scoreOf(f, team.id);
      return { date: date(f.date), opp: str(nameOfTeam(opp(f)), 40), score: sc, won: sc ? sc[0] > sc[1] : null };
    }),
    ...(() => {
      const table = team ? tableOf(state, team.id) : null;
      return { table, place: table ? table.place : null };
    })(),
  };
}

/**
 * The season's standings of a club's region (the career's points, state.ranking: team id -> points), as the friend
 * sees them: { region, place, rows } with the top `top` clubs and, below them, the friend's own club and the host's
 * when they are further down. rows: { pos, name, tag, pts, you, host }. null without the club or before anybody has
 * points (a table of zeros says nothing).
 */
function tableOf(state, teamId, o = {}) {
  const teams = state && Array.isArray(state.teams) ? state.teams : [];
  const club = teams.find((t) => t && t.id === teamId);
  if (!club) return null;
  const pts = (state.ranking && typeof state.ranking === "object") ? state.ranking : {};
  const regionTeams = teams.filter((t) => t && t.region === club.region && !t.rlcFreeAgent);
  const rows = regionTeams
    .map((t) => ({ id: t.id, name: str(t.name, 40), tag: str(t.abbrev || "", 6), pts: int(pts[t.id], 0, 99999, 0) }))
    .sort((a, b) => b.pts - a.pts || a.name.localeCompare(b.name));
  if (!rows.some((r) => r.pts > 0)) return null;
  const host = state.userTeamId;
  const top = Math.max(1, Math.min(16, o.top || 8));
  const out = [];
  rows.forEach((r, i) => {
    if (i < top || r.id === teamId || r.id === host) out.push({ pos: i + 1, name: r.name, tag: r.tag, pts: r.pts, you: r.id === teamId, host: r.id === host });
  });
  const regions = Array.isArray(state.regions) ? state.regions : [];
  const reg = regions.find((r) => r && r.id === club.region);
  return { region: str((reg && reg.name) || club.region || "", 32), place: rows.findIndex((r) => r.id === teamId) + 1, rows: out };
}

/** career:you as the friend takes it: fixed fields, bounded; null when it does not fit */
function clean(body) {
  const b = obj(body);
  const p = b && obj(b.player);
  if (!b || !p) return null;
  const t = obj(b.team);
  const n = obj(b.next);
  return {
    at: int(b.at, 0, 9e15, 0),
    career: str(b.career, 48),
    date: date(b.date),
    season: int(b.season, 0, 999, 0),
    player: {
      name: str(p.name, 32),
      rating: int(p.rating, 0, 99, 0),
      potential: int(p.potential, 0, 99, 0),
      age: int(p.age, 0, 99, 0),
      form: int(p.form, -9, 9, 0),
      morale: int(p.morale, 0, 100, 0),
      wage: int(p.wage, 0, 1e7, 0),
      contract: int(p.contract, 0, 20, 0),
      followers: int(p.followers, 0, 1e9, 0),
      season: stats(p.season),
      career: stats(p.career),
      titles: (Array.isArray(p.titles) ? p.titles : []).slice(0, 3).map((x) => str(x, 40)),
      awards: int(p.awards, 0, 9999, 0),
    },
    team: t
      ? {
          name: str(t.name, 40),
          tag: str(t.tag, 6),
          color: typeof t.color === "string" && /^#[0-9a-f]{6}$/i.test(t.color) ? t.color : null,
          mates: (Array.isArray(t.mates) ? t.mates : []).slice(0, 8).map((m) => {
            const x = obj(m) || {};
            return { name: str(x.name, 32), rating: int(x.rating, 0, 99, 0), human: x.human === true, you: x.you === true };
          }),
        }
      : null,
    next: n ? { date: date(n.date), opp: str(n.opp, 40), event: str(n.event, 48) } : null,
    last: (Array.isArray(b.last) ? b.last : []).slice(0, 5).map((l) => {
      const x = obj(l) || {};
      const sc = Array.isArray(x.score) ? [int(x.score[0], 0, 99, 0), int(x.score[1], 0, 99, 0)] : null;
      return { date: date(x.date), opp: str(x.opp, 40), score: sc, won: sc ? sc[0] > sc[1] : null };
    }),
    place: b.place == null ? null : int(b.place, 1, 64, null),
    table: (() => {
      const tb = obj(b.table);
      if (!tb || !Array.isArray(tb.rows) || !tb.rows.length) return null;
      return {
        region: str(tb.region, 32),
        place: int(tb.place, 0, 999, 0),
        rows: tb.rows.slice(0, 18).map((r) => {
          const x = obj(r) || {};
          return { pos: int(x.pos, 1, 999, 1), name: str(x.name, 40), tag: str(x.tag, 6), pts: int(x.pts, 0, 99999, 0), you: x.you === true, host: x.host === true };
        }),
      };
    })(),
  };
}

module.exports = { youOf, clean, scoreOf, tableOf, STAT_KEYS };
