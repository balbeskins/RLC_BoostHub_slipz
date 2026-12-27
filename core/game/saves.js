// @ts-check
"use strict";

/**
 * Damaged saves and failed writes. The game reads a save as soon as it is JSON and takes its contents as they are: one
 * save with other contents (cut and repaired by a sync tool, edited by hand, written by a mod) made it throw while it
 * listed the saves at its start, and the hub never opened its window. Here
 *
 * - a save whose career is none counts as unreadable, so the game goes on to its copy and its backups by itself,
 * - a save that is listed but has only its copy left (the PC went off between two steps of a save) can be loaded,
 * - what cannot be read at all is remembered (`unreadable()`), so somebody can say so instead of a career just missing,
 * - a write that Windows refuses for a moment (a virus scanner, a sync tool) is tried again, and one that really fails
 *   is announced ("game:save-failed"): the game only writes a line into its log.
 *
 * And a save costs less (a career of three seasons: 195 ms each time, about a second on a PC with a slow disk, while
 * the hub stood still): before every save the game read and took apart the whole old one just to know that it is good
 * (the one we wrote ourselves is), and it wrote a line break and spaces for every value, half of the file.
 */

const fs = require("fs");
const { again } = require("../kernel/storage");

const objects = (/** @type {any} */ v) => Array.isArray(v) && v.every((x) => x && typeof x === "object");

/** why this is no career the game can work with ("" = it is one) @param {any} state */
function whyBroken(state) {
  if (!state || typeof state !== "object" || Array.isArray(state)) return "no career in it";
  for (const k of ["teams", "players"]) if (!objects(state[k])) return `its ${k} are damaged`;
  for (const k of ["fixtures", "events"]) if (state[k] != null && !objects(state[k])) return `its ${k} are damaged`;
  if (state.currentDate != null && !/^\d{4}-\d\d-\d\d/.test(String(state.currentDate))) return "its date is damaged";
  return "";
}

/**
 * @param {any} kernel
 * @param {(name: string) => any} get a top-level value of the game's main file
 * @param {any} log
 */
function guardSaves(kernel, get, log) {
  /** saves nothing could be read of: id -> why @type {Map<string, string>} */
  const lost = new Map();
  const told = new Set();
  const once = (/** @type {string} */ line) => {
    if (told.has(line)) return;
    told.add(line);
    log.warn(line);
  };
  const around = (/** @type {string} */ name, /** @type {any} */ fn, priority = 1e5) => {
    if (kernel.ensureHook(`main:${name}`)) kernel.hooks.around(`main:${name}`, "core", fn, { priority });
  };

  /** the saves as we wrote them last: file -> size and time. One that still looks like that is good @type {Map<string, string>} */
  const written = new Map();
  let writing = false;
  const stampOf = (/** @type {string} */ file) => {
    try {
      const s = fs.statSync(file);
      return `${s.size}/${s.mtimeMs}`;
    } catch (e) {
      return "";
    }
  };

  around("readSaveFile", (/** @type {any} */ next, /** @type {string} */ file, /** @type {any} */ id) => {
    // (while a save is written the game only asks whether the old one may become the copy)
    if (writing && written.has(file) && written.get(file) === stampOf(file)) return { name: String(id || ""), savedAt: null, state: {} };
    const save = next(file, id);
    if (!save) return save;
    const why = whyBroken(save.state);
    if (!why) return save;
    once(`save file ${String(file).split(/[\\/]/).slice(-1)[0]} not used: ${why}`);
    return null;
  });

  around("saveSummary", (/** @type {any} */ next, /** @type {string} */ id) => {
    let r = null;
    let why = "";
    try {
      r = next(id);
      if (!r && !get("readSave")(id)) why = "neither the save nor a backup of it can be read";
    } catch (e) {
      why = String((e && /** @type {any} */ (e).message) || e);
    }
    if (why) {
      lost.set(id, why);
      once(`save "${id}" cannot be shown: ${why}`);
    } else lost.delete(id);
    return r;
  });

  around("loadState", (/** @type {any} */ next, /** @type {any} */ id) => {
    try {
      const file = id && get("saveFilePath")(id);
      if (file && !fs.existsSync(file)) {
        const save = get("readSave")(id);
        if (save) {
          fs.writeFileSync(file, JSON.stringify(save, null, 1));
          log.warn(`save "${id}": its file was missing, taken from its copy`);
        }
      }
    } catch (e) {
      log.warn(`save "${id}": its copy could not be taken over:`, e);
    }
    return next(id);
  });

  // outermost: what the plugins do to a save is done once per try, like the game's own steps
  around(
    "writeSave",
    (/** @type {any} */ next, /** @type {any} */ id, /** @type {any[]} */ ...rest) => {
      const plain = JSON.stringify;
      try {
        const r = again(() => {
          writing = true;
          JSON.stringify = (/** @type {any} */ value, /** @type {any} */ replacer) => plain(value, replacer);
          try {
            return next(id, ...rest);
          } finally {
            JSON.stringify = plain;
            writing = false;
          }
        });
        const pathOf = get("saveFilePath");
        const file = typeof pathOf === "function" ? pathOf(id) : "";
        const stamp = file ? stampOf(file) : "";
        if (stamp) written.set(file, stamp);
        return r;
      } catch (e) {
        const err = /** @type {any} */ (e);
        log.error(`save "${id}" not written: ${(err && err.message) || err}`);
        kernel.events.emit("game:save-failed", { id, code: (err && err.code) || "", why: String((err && err.message) || err) });
        throw e;
      }
    },
    1e6
  );

  return { unreadable: () => [...lost].map(([id, why]) => ({ id, why })) };
}

module.exports = { guardSaves, whyBroken };
