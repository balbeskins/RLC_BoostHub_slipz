"use strict";

/**
 * Titles (main process): the titles players show above their car in Rocket League.
 *
 *  - pick    your club's players and your own player show the title you chose (Garage → Title)
 *  - duels   winners of the game's own 1v1/2v2 events get 1v1/2v2 World / Regional Champion titles
 *  - multi   "Nx RLCS World Champion" for players with several 3v3 world titles
 *
 * Game parts used (engine/titles.js unless noted):
 *   TIER, KINDS                      the title kinds (the duel kinds are added while "duels" is on)
 *   best, choices                    hooked: the multiple title goes on top
 *   chosen, describe, give, seasonYear, keyOf
 *   engine:matchTitleLines           hooked: the picked titles replace the game's choice in the match lines
 *   engine:bestTitle                 hooked: banners ask the exported best(), which does not see the hook above
 *   league:finishDuel                hooked: a 1v1/2v2 event is over, its winners get their title
 *   league:playerById                players of a match
 *
 *  - all     every Rocket League title can be picked (rl-titles.json, from OpenRLApi, MIT)
 *  - custom  your own titles: your text in one of Rocket League's title colours
 */
const logic = require("./logic");

let catalogCache = null;
/** every Rocket League title (loaded once, the first time it is needed) */
function catalog() {
  if (!catalogCache) {
    try {
      catalogCache = logic.indexCatalog(require("./rl-titles.json"));
    } catch (e) {
      catalogCache = logic.indexCatalog(null);
    }
  }
  return catalogCache;
}

module.exports = function activate(ctx) {
  const store = ctx.store.define({ version: 1, defaults: () => ({ picks: {}, imported: false, custom: [] }) });
  const on = (key) => ctx.settings.get(key) !== false;

  const T = (name) => ctx.game.get("titles", name);
  const missing = ["TIER", "KINDS", "best", "choices", "chosen", "describe", "give", "seasonYear", "keyOf"].filter((n) => T(n) === undefined);
  if (missing.length) {
    ctx.log.warn(`the game's titles (engine/titles.js) are missing ${missing.join(", ")}: the plugin does nothing`);
    return {};
  }
  // always the current functions of the titles file (other plugins may hook them too)
  const game = {
    best: (p) => T("best")(p),
    choices: (p) => T("choices")(p),
    chosen: (p, key) => T("chosen")(p, key),
    describe: (t) => T("describe")(t),
    give: (p, t) => T("give")(p, t),
    seasonYear: (state) => T("seasonYear")(state),
    keyOf: (name) => T("keyOf")(name),
  };
  const playerById = (state, id) => {
    const fn = ctx.game.get("league", "playerById");
    if (typeof fn === "function") return fn(state, id);
    return (state.players || []).find((p) => p && p.id === id) || null;
  };

  // ---------------------------------------------------------------- 1v1 / 2v2 titles

  let removeKinds = null;
  function syncKinds() {
    if (on("duels") && !removeKinds) removeKinds = logic.installDuelKinds(T("TIER"), T("KINDS"));
    else if (!on("duels") && removeKinds) {
      removeKinds();
      removeKinds = null;
    }
  }
  syncKinds();

  function catchUp(state) {
    if (!state || !on("duels") || !ctx.game.runsFor(state)) return;
    try {
      const n = logic.giveDuelTitles(state, game);
      if (n) ctx.log.info(`${n} title(s) for 1v1/2v2 wins given`);
    } catch (e) {
      ctx.log.warn("1v1/2v2 titles: " + e.message);
    }
  }

  if (ctx.hooks.has("league:finishDuel")) {
    ctx.hooks.after("league:finishDuel", (_result, args) => catchUp(args[0]));
  } else {
    ctx.log.warn("league:finishDuel not found: 1v1/2v2 titles are only given when a career is loaded");
  }

  // ---------------------------------------------------------------- "Nx RLCS World Champion"

  ctx.hooks.around("titles:best", (next, p, ...rest) => (on("multi") ? logic.bestWithMulti(p, (x) => next(x, ...rest), game.describe) : next(p, ...rest)));
  ctx.hooks.around("titles:choices", (next, p, ...rest) => (on("multi") ? logic.choicesWithMulti(p, (x) => next(x, ...rest), game.describe) : next(p, ...rest)));
  if (ctx.hooks.has("engine:bestTitle")) {
    // the engine's bestTitle calls the titles file's exported best(), not the hooked one
    ctx.hooks.around("engine:bestTitle", (next, p, ...rest) => (on("multi") ? game.best(p) : next(p, ...rest)));
  }

  // ---------------------------------------------------------------- picks

  /** your own titles of a career: [{ n, text, color }] */
  function customOf(state) {
    if (!state || !store.has(state)) return [];
    const data = store.get(state);
    if (!Array.isArray(data.custom)) data.custom = [];
    return data.custom;
  }
  /** a pick beyond the game's own titles ("rl:<id>", "my:<n>"), as the settings allow */
  const extraFor = (state) => (key) => logic.resolveExtra(key, { cat: catalog(), custom: customOf(state), all: on("all"), mine: on("custom") });

  /** the picks of a career, with the picks of an older title mod taken over once */
  function picksOf(state) {
    const data = store.get(state);
    if (!data.picks || typeof data.picks !== "object") data.picks = {};
    if (!data.imported) {
      data.imported = true;
      const old = logic.oldPicks(state);
      for (const [id, key] of Object.entries(old)) if (data.picks[id] === undefined) data.picks[id] = key;
      if (Object.keys(old).length) ctx.log.info(`${Object.keys(old).length} title pick(s) of an older mod taken over`);
    }
    return data.picks;
  }

  if (ctx.hooks.has("engine:matchTitleLines")) {
    ctx.hooks.after("engine:matchTitleLines", (lines, args) => {
      if (!on("pick")) return lines;
      // the game passes a copy of the career ({ ...state, locker: null }): the picks live in the real one
      const state = ctx.game.state() || args[0];
      if (!state || !store.has(state)) return lines;
      const view = args[0] || state;
      return logic.applyPicks(lines, args[1], {
        state: view,
        lookup: (id) => playerById(view, id),
        picks: picksOf(state),
        chosen: game.chosen,
        keyOf: game.keyOf,
        extra: extraFor(state),
      });
    });
  } else {
    ctx.log.warn("engine:matchTitleLines not found: picked titles do not reach Rocket League");
  }

  ctx.actions.register("view", () => {
    const state = ctx.game.state();
    if (!state || !ctx.game.runsFor(state)) return { ok: false, players: [] };
    const picks = store.has(state) ? picksOf(state) : logic.oldPicks(state);
    const team = (state.teams || []).find((t) => t && t.id === state.userTeamId) || null;
    const extra = extraFor(state);
    const players = [];
    for (const id of logic.myPlayerIds(state)) {
      const p = playerById(state, id);
      if (p) players.push(logic.playerView(p, { choices: game.choices, chosen: game.chosen, pick: picks[p.id] || null, extra }));
    }
    const cat = catalog();
    return {
      ok: true,
      club: team ? team.name : null,
      players,
      settings: { pick: on("pick"), duels: on("duels"), multi: on("multi"), all: on("all"), custom: on("custom") },
      total: cat.titles.length,
      groups: logic.GROUPS,
      colors: cat.colors.map((c, i) => ({ i, c: c.c, g: c.g, de: c.de, en: c.en })),
      custom: customOf(state).map((c) => logic.myEntry(cat, c)),
      maxText: logic.MAX_TEXT,
      maxCustom: logic.MAX_CUSTOM,
    };
  });

  /** every Rocket League title: { q, group, color, offset, limit } -> { total, items } */
  ctx.actions.register("catalog", (q) => {
    if (!on("all")) return { ok: false, error: "off", total: 0, items: [] };
    return { ok: true, ...logic.searchCatalog(catalog(), q || {}) };
  });

  /** one of your own titles: { n?, text, color } adds or changes one */
  ctx.actions.register("customSave", (q) => {
    const state = ctx.game.state();
    if (!state || !ctx.game.runsFor(state)) return { ok: false, error: "no career" };
    if (!on("custom")) return { ok: false, error: "off" };
    const data = store.get(state);
    const r = logic.saveCustom(data.custom, q || {}, catalog());
    if (!r.ok) return r;
    data.custom = r.list;
    return { ok: true, entry: logic.myEntry(catalog(), r.entry), custom: data.custom.map((c) => logic.myEntry(catalog(), c)) };
  });

  /** take one of your own titles away ({ n }); players who showed it go back to automatic */
  ctx.actions.register("customDelete", (q) => {
    const state = ctx.game.state();
    if (!state || !ctx.game.runsFor(state)) return { ok: false, error: "no career" };
    const data = store.get(state);
    const n = Number(q && q.n);
    data.custom = (Array.isArray(data.custom) ? data.custom : []).filter((c) => c.n !== n);
    const picks = picksOf(state);
    for (const [id, key] of Object.entries(picks)) if (key === logic.MY_PREFIX + n) delete picks[id];
    return { ok: true, custom: data.custom.map((c) => logic.myEntry(catalog(), c)) };
  });

  ctx.actions.register("pick", (q) => {
    const state = ctx.game.state();
    if (!state || !q) return { ok: false, error: "no career" };
    const p = playerById(state, Number(q.playerId));
    if (!p || !logic.isMine(state, p)) return { ok: false, error: "not your player" };
    const key = q.key ? String(q.key) : null;
    const extra = extraFor(state);
    if (!logic.validPick(key, game.choices(p), extra)) return { ok: false, error: "unknown title" };
    const picks = picksOf(state);
    if (key) picks[p.id] = key;
    else delete picks[p.id];
    return { ok: true, player: logic.playerView(p, { choices: game.choices, chosen: game.chosen, pick: key, extra }) };
  });

  // ---------------------------------------------------------------- careers and settings

  ctx.events.on("game:career-loaded", ({ state }) => {
    if (!state || !ctx.game.runsFor(state)) return;
    catchUp(state);
    // an older mod's picks are taken over as soon as the career is opened
    if (!store.has(state) && Object.keys(logic.oldPicks(state)).length) picksOf(state);
  });
  ctx.settings.onChange(({ key }) => {
    if (key !== "duels") return;
    syncKinds();
    catchUp(ctx.game.state());
  });

  return {
    dispose() {
      if (removeKinds) removeKinds();
      removeKinds = null;
    },
  };
};
