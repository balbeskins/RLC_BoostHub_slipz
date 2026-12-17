// @ts-check
"use strict";

/**
 * Menu music (main part): finds the player's music folder (<RL Career Core>\music, next to data\), lists its
 * files for the window and opens it. Nothing is shipped or downloaded.
 */

const fs = require("fs");
const path = require("path");
const F = require("./files");

module.exports = function activate(ctx) {
  // ctx.filesDir is <install>\data\plugins\menu-music: the install is three folders up
  const folder = () => {
    const dir = path.resolve(ctx.filesDir, "..", "..", "..", "music");
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch (e) {
      ctx.log.warn(`music folder: ${e.message}`);
    }
    return dir;
  };

  ctx.actions.register("list", () => {
    const dir = folder();
    return { dir, tracks: F.list(dir) };
  }, { duringMatch: true });

  /** is a match being played (the window pauses then) */
  ctx.actions.register("status", () => ({ match: !!ctx.game.matchRunning() }), { duringMatch: true });

  ctx.actions.register("openFolder", () => {
    const dir = folder();
    let shell = null;
    try {
      shell = require("electron").shell;
    } catch (e) {
      shell = null;
    }
    if (shell) shell.openPath(dir);
    return { ok: !!shell, dir, toast: { de: `Musikordner: ${dir}`, en: `Music folder: ${dir}` } };
  }, { duringMatch: true });

  return {};
};
