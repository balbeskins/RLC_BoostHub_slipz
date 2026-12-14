"use strict";

const C = require("./logic");

/**
 * BoostHub crew (main process): the people behind BoostHub, RL Career Hub and its add-ons, and BoostHub's testers
 * (crew.json), as real players of every career.
 *
 *  - Each one is a player of the career (the game's makePlayer, a free agent at first, marked rlcCrew): so they are
 *    everywhere players are, by the game's own rules: the ranked world and its leaderboards, cups and tournaments,
 *    Y, transfers, world stats, player profiles, in a match as a bot. A player with the same name (the user named
 *    "ikwy") is that crew member already: nobody is added twice.
 *  - In Rocket League each one wears the crew title of his role above the car and on the scoreboard (the game's
 *    match title lines: our text in the colour of a Rocket League title). Not on the user's own player: his title
 *    stays his to pick.
 *  - The service "crew" ({ of(playerId), list() }) and the window's data (badge: role, title, colour, icon) for the
 *    icon on Y, in the ranked leaderboards and profiles.
 */
module.exports = function activate(ctx) {
  const store = ctx.store.define({ version: 1, defaults: () => ({ added: {} }) });
  const setting = (k) => {
    try {
      return ctx.settings.get(k);
    } catch (e) {
      return undefined;
    }
  };
  const on = () => setting("enabled") !== false;
  const safe = (what, run, fallback) => {
    try {
      return run();
    } catch (e) {
      ctx.log.error(`${what} failed:`, e);
      return fallback;
    }
  };
  const league = (name) => {
    try {
      const f = ctx.game.get("league", name);
      return typeof f === "function" ? f : null;
    } catch (e) {
      return null;
    }
  };

  let list = null;
  function crew() {
    if (list) return list;
    list = C.read(safe("crew.json", () => require("./crew.json"), null));
    for (const w of list.warnings) ctx.log.warn(`crew.json: ${w}`);
    return list;
  }
  const isCareer = (state) => !!state && Array.isArray(state.players) && ctx.game.runsFor(state);

  /** the crew members of the career: Map(playerId -> person), cached per players list */
  let cache = { players: null, n: -1, map: new Map() };
  function members(state) {
    if (!isCareer(state)) return new Map();
    if (cache.players !== state.players || cache.n !== state.players.length) cache = { players: state.players, n: state.players.length, map: C.match(state.players, crew().people) };
    return cache.map;
  }

  /** the ones not in the career yet join as free agents (once each: someone who retired stays retired) */
  function ensure(state) {
    if (!on() || !isCareer(state)) return 0;
    const make = league("makePlayer");
    if (!make) return 0;
    const d = store.get(state);
    if (!d.added || typeof d.added !== "object") d.added = {};
    const want = C.missing(state.players, crew().people).filter((x) => d.added[x.key] == null);
    if (!want.length) return 0;
    const usedFn = league("usedNamesSet");
    const used = usedFn ? safe("usedNamesSet", () => usedFn(state), new Set()) : new Set(state.players.map((p) => p && p.name));
    const pool = league("nationPool");
    let n = 0;
    for (const x of want) {
      const rand = ctx.career.rand(`crew:${x.key}`);
      const id = state.players.reduce((max, p) => Math.max(max, Number(p && p.id) || 0), 0) + 1;
      let nation = x.nation;
      if (!nation && pool) {
        const l = safe("nationPool", () => pool(state, x.home), []) || [];
        if (l.length) nation = l[Math.floor(rand() * l.length) % l.length];
      }
      const p = safe("makePlayer", () => make(rand, used, { id, teamId: -1, age: x.age, rating: x.rating, name: x.name, nation }), null);
      if (!p || typeof p !== "object") continue;
      p.name = x.name; // the crew's own name, never one the game made up
      p.home = x.home;
      p.potential = Math.max(Number(p.potential) || x.rating, x.rating);
      p.followers = Math.max(Number(p.followers) || 0, x.followers);
      p.rlcCrew = x.key;
      if (used && typeof used.add === "function") used.add(x.name);
      state.players.push(p);
      d.added[x.key] = id;
      n++;
    }
    if (n) {
      cache = { players: null, n: -1, map: new Map() };
      ctx.log.info(`crew: ${n} member(s) joined the career as free agents`);
    }
    return n;
  }
  ctx.events.on("game:career-loaded", ({ state }) => safe("crew", () => ensure(state)));
  ctx.events.on("game:day-advanced", ({ state }) => safe("crew", () => ensure(state)));

  /** a player's crew badge, or null */
  function of(state, pid) {
    if (!on()) return null;
    const x = members(state).get(Number(pid));
    return x ? C.badge(x, crew().roles) : null;
  }

  // the crew title above the car and on the scoreboard in Rocket League
  if (ctx.hooks.has("engine:matchTitleLines")) {
    ctx.hooks.after("engine:matchTitleLines", (lines, args) => {
      if (!on() || setting("titles") === false || !Array.isArray(lines)) return lines;
      return safe(
        "crew titles",
        () => {
          const state = ctx.game.state() || args[0];
          const keyOf = (() => {
            try {
              return ctx.game.get("titles", "keyOf");
            } catch (e) {
              return null;
            }
          })();
          if (typeof keyOf !== "function") return lines;
          const map = members(state);
          const out = lines.slice();
          for (const id of args[1] || []) {
            const x = map.get(Number(id));
            if (!x) continue;
            const p = state.players.find((q) => q && q.id === Number(id));
            if (!p || p.isUser || p.id === state.userPlayerId) continue;
            const who = keyOf(p.name);
            if (!who) continue;
            const line = C.titleLine(who, x, crew().roles);
            const at = out.findIndex((l) => typeof l === "string" && l.split("\t")[0] === who);
            if (at >= 0) out[at] = line;
            else out.push(line);
          }
          return out;
        },
        lines
      );
    });
  } else ctx.log.warn("engine:matchTitleLines not found: no crew titles in Rocket League");

  // the window: every crew member's badge by player id (the icon on Y and in ranked)
  ctx.ui.snapshot((state) => {
    if (!on()) return { on: false, pids: {} };
    const pids = {};
    for (const [pid, x] of members(state)) pids[pid] = C.badge(x, crew().roles);
    return { on: true, pids };
  });

  ctx.services.provide("crew", {
    /** a player's crew badge ({ key, name, role, title, color, de, en, icon }) or null */
    of: (pid) => safe("crew of", () => of(ctx.game.state(), pid), null),
    /** every crew member of the career: [{ id, ...badge }] */
    list: () => safe("crew list", () => [...members(ctx.game.state())].map(([id, x]) => ({ id, ...C.badge(x, crew().roles) })), []),
  });

  return { _internal: { ensure, members, of, crew } };
};
