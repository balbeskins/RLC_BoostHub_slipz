"use strict";

const lib = require("./lib");

/**
 * World stats (main process). Reads only; writes nothing into the career.
 *
 *  - snapshot: the region of every free agent's nationality, from the game's own nation table (the window cannot
 *    reach it), so free agents show up in their region
 *  - action "extras": what other features know about one player (ranked MMR, season awards, records held)
 *  - service "region-stats": the same numbers for other plugins (a player's line, a leaderboard)
 */
module.exports = function activate(ctx) {
  /** the game's nation -> region function, wherever it lives */
  let nationFn;
  function regionOfNation() {
    if (nationFn !== undefined) return nationFn;
    nationFn = null;
    const scopes = ["world", "league", "main", "events"].concat(ctx.game.scopes ? ctx.game.scopes() : []);
    for (const s of scopes) {
      try {
        const f = ctx.game.get(s, "regionOfNation");
        if (typeof f === "function") {
          nationFn = f;
          break;
        }
      } catch (e) {
        /* the next scope */
      }
    }
    if (!nationFn) ctx.log.info("the game's regionOfNation was not found: free agents without a club stay without region");
    return nationFn;
  }

  const nationCache = new WeakMap();
  /** { nationality: region } for the players without a club */
  function nationRegions(state) {
    const n = Array.isArray(state.players) ? state.players.length : 0;
    const hit = nationCache.get(state);
    if (hit && hit.n === n) return hit.map;
    const f = regionOfNation();
    const map = {};
    if (f) {
      const teams = new Set((state.teams || []).map((t) => t && t.id));
      for (const p of state.players || []) {
        if (!p || !p.nation || teams.has(p.teamId) || p.nation in map) continue;
        try {
          const r = f(p.nation);
          if (typeof r === "string" && r) map[p.nation] = r;
        } catch (e) {
          /* unknown nation */
        }
      }
    }
    nationCache.set(state, { n, map });
    return map;
  }

  ctx.ui.snapshot((state) => ({ nationRegion: nationRegions(state) }));

  // ---- the numbers, cached per career day

  let cache = null;
  function data(state) {
    let played = 0;
    for (const f of state.fixtures || []) if (f && f.played) played++;
    const estimate = ctx.settings.get("estimate") !== false;
    const key = [state.season, state.currentDate, played, (state.seasonHistory || []).length, (state.players || []).length, estimate].join("|");
    if (cache && cache.state === state && cache.key === key) return cache.data;
    const map = nationRegions(state);
    const d = lib.compute(state, { estimate, regionOf: (n) => map[n] || null });
    cache = { state, key, data: d };
    return d;
  }

  // ---- what other features know about a player

  const plug = (state, id) => {
    const p = state && state.rlcCore && state.rlcCore.plugins && state.rlcCore.plugins[id];
    return p && p.data ? p.data : null;
  };
  const tryRequire = (file) => {
    try {
      return require(file);
    } catch (e) {
      return null;
    }
  };
  const awardsLogic = tryRequire("../awards/logic");
  const recordsBook = tryRequire("../records/book");
  const rating = tryRequire("../ranked/rating");

  function awardsOf(state, pid) {
    const d = plug(state, "awards");
    const cats = awardsLogic && Array.isArray(awardsLogic.CATEGORIES) ? awardsLogic.CATEGORIES : [];
    const out = [];
    for (const a of (d && d.awards) || []) {
      if (!a || a.p !== pid) continue;
      const c = cats.find((x) => x.key === a.c);
      out.push({ c: a.c, label: c ? c.label : null, season: a.s, year: a.y, region: a.r || null });
    }
    return out;
  }

  function recordsOf(state, pid) {
    const d = plug(state, "records");
    const out = [];
    for (const [id, entries] of Object.entries((d && d.books) || {})) {
      const i = (entries || []).findIndex((e) => e && e.pid === pid);
      if (i < 0) continue;
      const c = recordsBook && recordsBook.catById ? recordsBook.catById.get(id) : null;
      out.push({ id, place: i + 1, v: entries[i].v, season: entries[i].season != null ? entries[i].season : null, label: c ? c.label : null, unit: c ? c.unit : null });
    }
    return out.sort((a, b) => a.place - b.place).slice(0, 12);
  }

  function rankedOf(pid) {
    const svc = ctx.services.get("ranked");
    if (!svc || typeof svc.of !== "function") return null;
    const out = {};
    for (const mode of [1, 2, 3]) {
      let r = null;
      try {
        r = svc.of(pid, mode);
      } catch (e) {
        r = null;
      }
      if (!r || r.mmr == null) continue;
      let name = null;
      if (rating && typeof rating.rankOf === "function" && typeof rating.rankName === "function") {
        try {
          const rk = rating.rankOf(r.mmr, mode);
          name = { de: rating.rankName(rk, "de"), en: rating.rankName(rk, "en") };
        } catch (e) {
          name = null;
        }
      }
      out[mode] = { mmr: Math.round(r.mmr), tier: r.tier, pos: r.pos != null ? r.pos : null, name };
    }
    return Object.keys(out).length ? out : null;
  }

  ctx.actions.register("extras", (q) => {
    const state = ctx.game.state();
    const pid = q && q.id != null ? Number(q.id) : null;
    if (!state || pid == null) return null;
    return { awards: awardsOf(state, pid), records: recordsOf(state, pid), ranked: rankedOf(pid) };
  });

  // ---- for other plugins

  ctx.services.provide("region-stats", {
    /** a player's season and career lines (estimates included when they are on), or null */
    player: (pid) => {
      const state = ctx.game.state();
      if (!state) return null;
      const p = data(state).players.find((x) => x.id === Number(pid));
      return p ? { id: p.id, region: p.region, season: { ...p.season }, career: { ...p.career }, estSeason: p.estSeason, estCareer: p.estCareer } : null;
    },
    /** a leaderboard: [{ rank, id, name, region, value, games, est }] */
    board: (q) => {
      const state = ctx.game.state();
      if (!state) return [];
      const b = lib.board(data(state), q || {});
      return b.rows.slice(0, Math.max(1, Math.min(500, Number(q && q.limit) || 100))).map((r) => ({ rank: r.rank, id: r.p.id, name: r.p.name, region: r.p.region, value: r.value, games: r.games, est: r.est }));
    },
  });
};
