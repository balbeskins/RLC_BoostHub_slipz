// @ts-check
// Game logic of the example plugin (runs in the game's main process).
"use strict";

/** @param {import("../../types/boosthub").MainContext} ctx */
module.exports = function activate(ctx) {
  // this plugin's data inside each career save
  const store = ctx.store.define({
    version: 1,
    defaults: () => ({ days: 0, matches: 0 }),
  });

  ctx.events.on("game:day-advanced", ({ state }) => {
    store.get(state).days++;
  });

  ctx.events.on("game:match-finished", ({ state, ok }) => {
    if (ok && state && ctx.settings.get("countMatches", state)) store.get(state).matches++;
  });

  ctx.events.on("game:career-loaded", ({ type }) => ctx.log.info(`career loaded (${type})`));

  // the window reads this with ctx.snapshot(): small and plain, sent with every snapshot
  ctx.ui.snapshot((state) => ({ ...store.get(state), greeting: ctx.settings.get("greeting") }));

  ctx.log.info("hello world started");
};
