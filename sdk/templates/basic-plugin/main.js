// @ts-check
"use strict";

/**
 * My Plugin: the game logic (runs in the game's main process, next to the game's own code).
 *
 * Everything registered through ctx is removed by the core when the plugin stops, and every error is caught
 * and logged: a mistake here never stops the game or the other plugins.
 *
 * @param {import("../../types/boosthub").MainContext} ctx
 */
module.exports = function activate(ctx) {
  // 1. Data that belongs to one career lives in the save, in this plugin's own box. Version it from the start.
  const store = ctx.store.define({
    version: 1,
    defaults: () => ({ matches: 0, last: null }),
    // migrations: { 2: (data) => ({ ...data, newField: 0 }) },
  });

  // 2. React to the game. Payloads carry `state`, the loaded career.
  ctx.events.on("game:match-finished", ({ state, ok }) => {
    if (!ok || !state || !ctx.game.runsFor(state)) return;
    const data = store.get(state);
    data.matches++;
    data.last = state.currentDate || null;
    // tell the window part (ui.js hears it with ctx.on("counted", ...))
    if (ctx.settings.get("notify")) ctx.ui.push("counted", { matches: data.matches });
  });

  // 3. Give the window a small, plain copy of what it shows. It arrives with every snapshot of the game,
  //    so the window can draw at once without asking (ctx.snapshot() there).
  ctx.ui.snapshot((state) => {
    const data = store.get(state);
    return { matches: data.matches, last: data.last };
  });

  // 4. Things the window may ask for (ctx.invoke("reset") there). Refused during a match unless duringMatch: true.
  ctx.actions.register("reset", () => {
    const state = ctx.game.state();
    if (!state) throw new Error("no career loaded");
    store.get(state).matches = 0;
    return true;
  });

  ctx.log.info("started");
};
