// @ts-check
"use strict";

const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const M = require("./model");

/**
 * Player photos (main process): the pack's list (photos.json) and the user's own pictures.
 *
 * Own pictures come two ways, both by the player's name key, so they hold in every career:
 *   - picked in the player profile: kept with the plugin's global data (data\rlc-core\plugins\player-photos.json);
 *     the window shrinks the picture before it sends it
 *   - files in the plugin's folder (data\rlc-core\plugins\player-photos\), named after the player: "Hyderr.jpg"
 *     (letters and digits count, case does not: the game's own rule for its photos). A picked picture comes first.
 */
/** @param {any} ctx */
module.exports = function activate(ctx) {
  let pack = /** @type {Record<string, any> | null} */ (null);
  function packList() {
    if (pack) return pack;
    try {
      const j = JSON.parse(fs.readFileSync(path.join(ctx.dir, "photos.json"), "utf8"));
      pack = (j && j.players) || {};
    } catch (e) {
      pack = {};
    }
    return pack;
  }
  const own = () => {
    const d = ctx.data.get();
    if (!d.pictures || typeof d.pictures !== "object") d.pictures = {};
    return /** @type {Record<string, string>} */ (d.pictures);
  };

  ctx.services?.provide("career-portrait", {
    forPlayer: (/** @type {string} */ name) => {
      if (ctx.settings.get("own") === false) return null;
      const k = M.keyOf(name);
      return own()[k] || folderPictures()[k] || null;
    },
  });

  /** the pictures in the plugin's folder: name key -> file URL (with the file's time, so a new one shows) */
  function folderPictures() {
    const out = /** @type {Record<string, string>} */ ({});
    let dir = "";
    try {
      dir = ctx.filesDir;
      for (const f of fs.readdirSync(dir)) {
        if (!/\.(jpe?g|png|webp)$/i.test(f)) continue;
        const key = M.keyOf(f.replace(/\.[^.]+$/, ""));
        if (!key || out[key]) continue;
        const file = path.join(dir, f);
        out[key] = `${pathToFileURL(file).href}?v=${Math.round(fs.statSync(file).mtimeMs)}`;
      }
    } catch (e) {
      ctx.log.warn(`could not read the picture folder ${dir}: ${(e && e.message) || e}`);
    }
    return out;
  }

  /** everything the window needs, once: the pack's files (by name key) and the own pictures */
  ctx.actions.register(
    "list",
    () => {
      const files = /** @type {Record<string, { file: string }>} */ ({});
      for (const [k, v] of Object.entries(packList())) if (v && v.file) files[k] = { file: v.file };
      return { pack: files, own: Object.assign(folderPictures(), own()) };
    },
    { duringMatch: true },
  );

  ctx.actions.register("setPicture", (/** @type {any} */ p) => {
    const key = M.keyOf(p && p.name);
    if (!key) throw new Error("no player");
    if (!M.isPicture(p.src)) throw new Error("not a picture (JPEG, PNG or WebP, at most 700 KB)");
    own()[key] = p.src;
    ctx.data.saveNow();
    return { ok: true };
  });

  ctx.actions.register("openFolder", () => {
    const dir = ctx.filesDir;
    let shell = null;
    try {
      shell = require("electron").shell;
    } catch (e) {
      shell = null;
    }
    if (shell) shell.openPath(dir);
    return { ok: !!shell, dir };
  });

  ctx.actions.register("clearPicture", (/** @type {any} */ p) => {
    const key = M.keyOf(p && p.name);
    delete own()[key];
    ctx.data.saveNow();
    return { ok: true };
  });
};
