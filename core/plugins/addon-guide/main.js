// @ts-check
"use strict";

/**
 * Add-ons from the Addon Manager (main process): reads which add-ons the open career was played with and which ones
 * lie in the RLC Hub Addon Manager's folder in Documents, and says what BoostHub has for each (guide.js).
 *
 * Only the addon.json files are read (name, version, author, licence). Nothing of an add-on is ever run, copied or
 * changed: they belong to their authors, and two programs changing the same parts of the game at once break saves.
 * What the add-ons kept inside a career is taken over by the plugin that does their job (importOld there).
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const G = require("./guide");

const FOLDER = "RLC Hub Addon Manager";
const MAX_FILE = 512 * 1024;
const MAX_ADDONS = 200;

module.exports = function activate(/** @type {any} */ ctx) {
  /** Documents, where Windows has it (OneDrive moves it) */
  function documents() {
    const out = [];
    try {
      const electron = require("electron");
      if (electron && electron.app && typeof electron.app.getPath === "function") out.push(electron.app.getPath("documents"));
    } catch (e) {
      /* no Electron here (tests) */
    }
    out.push(path.join(os.homedir(), "Documents"));
    return [...new Set(out)];
  }

  /** the add-ons installed there: { id, name, version, author, license, hidden } */
  function installed(dirs = documents()) {
    for (const base of dirs) {
      const dir = path.join(base, FOLDER, "addons");
      let names;
      try {
        names = fs.readdirSync(dir, { withFileTypes: true });
      } catch (e) {
        continue; // not there
      }
      const list = [];
      for (const d of names.slice(0, MAX_ADDONS)) {
        if (!d.isDirectory()) continue;
        const file = path.join(dir, d.name, "addon.json");
        try {
          if (fs.statSync(file).size > MAX_FILE) continue;
          const a = G.clean(JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")));
          if (a) list.push(a);
        } catch (e) {
          /* no add-on, or one that cannot be read: left out */
        }
      }
      return list;
    }
    return [];
  }

  ctx.actions.register("view", (/** @type {any} */ p) => {
    const here = installed();
    const list = G.rows({ installed: here, state: ctx.game.state(), plugins: Array.isArray(p && p.plugins) ? p.plugins : [] });
    return { manager: here.length > 0, rows: list };
  });

  return { installed };
};
