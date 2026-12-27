// @ts-check
"use strict";

/** The browser lives in the window (ui.js); the main process has nothing to do for it. @param {any} ctx */
module.exports = function activate(ctx) {
  ctx.log.info("browser ready");
};
