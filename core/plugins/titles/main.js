"use strict";

/**
 * Titles (main process): the titles players show above their car in Rocket League.
 *
 *  - pick    your club's players and your own player show the title you chose (Team → Titles)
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
 */
const logic = require("./logic");

module.exports = function activate(ctx) {
  const store = ctx.store.define({ version: 1, defaults: () => ({ picks: {}, imported: false }) });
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
    const players = [];
    for (const id of logic.myPlayerIds(state)) {
      const p = playerById(state, id);
      if (p) players.push(logic.playerView(p, { choices: game.choices, chosen: game.chosen, pick: picks[p.id] || null }));
    }
    return { ok: true, club: team ? team.name : null, players, settings: { pick: on("pick"), duels: on("duels"), multi: on("multi") } };
  });

  ctx.actions.register("pick", (q) => {
    const state = ctx.game.state();
    if (!state || !q) return { ok: false, error: "no career" };
    const p = playerById(state, Number(q.playerId));
    if (!p || !logic.isMine(state, p)) return { ok: false, error: "not your player" };
    const key = q.key ? String(q.key) : null;
    if (!logic.validPick(key, game.choices(p))) return { ok: false, error: "unknown title" };
    const picks = picksOf(state);
    if (key) picks[p.id] = key;
    else delete picks[p.id];
    return { ok: true, player: logic.playerView(p, { choices: game.choices, chosen: game.chosen, pick: key }) };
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
