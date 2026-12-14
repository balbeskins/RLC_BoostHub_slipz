"use strict";

const T = require("./trust-mail");

/**
 * The career view's main-process part: numbers the player career shows, kept the way the game shows them.
 * Today one thing: the trust change in a drill's training mail (see trust-mail.js for why it can be fractional).
 */
module.exports = function activate(ctx) {
  for (const id of ["league:applyDrillSession", "league:simulateDrill"]) {
    if (!ctx.hooks.has(id)) {
      ctx.log.warn(`game function ${id.slice(7)} not found: its training mail keeps the game's trust number`);
      continue;
    }
    ctx.hooks.around(id, (next, state, ...rest) => {
      const ok = state && typeof state === "object";
      const before = ok ? Number(state.trust) || 0 : 0;
      const firstId = ok ? Number(state.nextId) || 0 : 0;
      const ret = next(state, ...rest);
      try {
        if (ok) T.tidyDrill(state, before, firstId, ret);
      } catch (e) {
        ctx.log.warn("could not tidy the drill's trust number:", e);
      }
      return ret;
    });
  }

  // mails from before this fix, already in the save
  ctx.events.on("game:career-loaded", ({ state }) => {
    try {
      const n = T.tidySavedMails(state);
      if (n) ctx.log.info(`rounded the trust number in ${n} training mail(s)`);
    } catch (e) {
      ctx.log.warn("could not tidy saved training mails:", e);
    }
  });
};
