"use strict";

/**
 * Bot presets on disk: one JSON file per preset in one folder (Documents\RL Career Core\bot-presets in a normal
 * install), so players can share them by sending the file and drop the ones they got into the folder. Built-in
 * presets live in presets.js and are never written.
 *
 * Ids: "builtin:<key>" for the built-in ones, "file:<name>" for a file <name>.json in the folder.
 * A file that is not a preset (or is broken) is listed with an error, never changed or deleted.
 */

const fs = require("fs");
const path = require("path");
const P = require("./presets");

const MAX_FILES = 200; // more than anybody keeps; a folder full of other things never slows the menu down
const MAX_BYTES = 64 * 1024;
const FILE_ID = /^file:([a-z0-9][a-z0-9-]{0,59})$/;

/** @param {string|null} dir the folder; null = no folder (presets can only be built in) */
function createStore(dir) {
  const fileOf = (id) => {
    const m = FILE_ID.exec(String(id || ""));
    return m && dir ? path.join(dir, `${m[1]}.json`) : null;
  };

  function ensure() {
    if (!dir) return false;
    fs.mkdirSync(dir, { recursive: true });
    return true;
  }

  /** the folder's presets, by name: [{ id, file, preset, mtime }] or [{ id, file, error }] */
  function list() {
    if (!dir || !fs.existsSync(dir)) return [];
    const out = [];
    let names = [];
    try {
      names = fs.readdirSync(dir).filter((n) => /\.json$/i.test(n));
    } catch (e) {
      return [];
    }
    for (const name of names.slice(0, MAX_FILES)) {
      const key = name.replace(/\.json$/i, "");
      // a file someone named by hand ("Mein Preset.json"): listed under the name it has, read only by that id
      const id = /^[a-z0-9][a-z0-9-]{0,59}$/.test(key) ? `file:${key}` : null;
      const file = path.join(dir, name);
      try {
        const st = fs.statSync(file);
        if (!st.isFile()) continue;
        if (st.size > MAX_BYTES) {
          out.push({ id, file: name, error: "big" });
          continue;
        }
        const preset = P.fromFile(JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, "")));
        if (!preset) out.push({ id, file: name, error: "format" });
        else if (!id) out.push({ id: null, file: name, error: "name", preset });
        else out.push({ id, file: name, preset, mtime: st.mtimeMs });
      } catch (e) {
        out.push({ id, file: name, error: "read" });
      }
    }
    const label = (x) => String((x.preset && (typeof x.preset.name === "string" ? x.preset.name : x.preset.name.en)) || x.file).toLowerCase();
    return out.sort((a, b) => label(a).localeCompare(label(b)));
  }

  /** a preset by id (built-in or file), or null */
  function get(id) {
    const b = P.builtin(id);
    if (b) return b.preset;
    const file = fileOf(id);
    if (!file || !fs.existsSync(file)) return null;
    try {
      return P.fromFile(JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, "")));
    } catch (e) {
      return null;
    }
  }

  /** a free file name for a new preset */
  function freeId(name) {
    const base = P.slug(name);
    for (let i = 1; i < 1000; i++) {
      const key = i === 1 ? base : `${base.slice(0, 54)}-${i}`;
      if (!fs.existsSync(path.join(dir, `${key}.json`))) return `file:${key}`;
    }
    throw new Error("no free file name");
  }

  /**
   * Write a preset: over its own file when `id` is one of the folder's, else as a new file named after it.
   * Written through a temporary file, so a crash never leaves half a preset. Returns the id.
   */
  function save(preset, id) {
    if (!ensure()) throw new Error("no presets folder");
    const p = P.clean(preset);
    if (!(typeof p.name === "string" ? p.name : p.name.en || p.name.de)) throw new Error("name");
    const target = fileOf(id) ? id : freeId(p.name);
    const file = fileOf(target);
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(P.toFile(p), null, 2) + "\n", "utf8");
    fs.renameSync(tmp, file);
    return target;
  }

  /** delete a preset file of the folder (never a built-in one); false when there is none */
  function remove(id) {
    const file = fileOf(id);
    if (!file || !fs.existsSync(file)) return false;
    fs.rmSync(file, { force: true });
    return true;
  }

  return { dir, ensure, list, get, save, remove, fileOf };
}

module.exports = { createStore, FILE_ID };
