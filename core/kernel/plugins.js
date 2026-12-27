// @ts-check
"use strict";

const fs = require("fs");
const path = require("path");
const { validateManifest } = require("./manifest");
const semver = require("./semver");
const { restorePlugins } = require("./plugin-files");

/**
 * Finds plugins, checks them, decides which may run, and starts them in the right order.
 *
 * A plugin's status:
 *   "active"   running
 *   "disabled" turned off by the player
 *   "error"    can't run; `problems` says why (bad plugin.json, missing dependency, conflict,
 *              capability already owned, crashed while starting, ...)
 *
 * Turning a plugin on or off takes effect after a restart of the game. That keeps the rules simple
 * and the game state clean: nothing is ever half-loaded.
 */

/**
 * @typedef {{
 *   id: string, dir: string, source: string, manifest: any,
 *   status: "pending"|"active"|"disabled"|"error",
 *   problems: string[], warnings: string[],
 *   enabled: boolean, instance: any, removed?: boolean
 * }} PluginRecord
 */

class PluginManager {
  /**
   * @param {{
   *   coreVersion: string,
   *   gameVersion?: string,
   *   dirs: { path: string, source: string }[],
   *   state: import("./storage").JsonFile,
   *   logger?: any,
   *   createContext: (record: PluginRecord) => any,
   *   disposeOwner?: (id: string) => void,
   * }} opts
   */
  constructor(opts) {
    this.coreVersion = opts.coreVersion;
    this.gameVersion = opts.gameVersion || "";
    this.dirs = opts.dirs;
    this.state = opts.state;
    this.log = opts.logger || null;
    this.createContext = opts.createContext;
    this.disposeOwner = opts.disposeOwner || (() => {});
    /** @type {Map<string, PluginRecord>} */
    this.records = new Map();
    /** @type {string[]} */
    this.order = [];
    /** set when the player changed something that needs a restart */
    this.restartNeeded = false;
    /** installed since this start: they are in the folder and run from the next start on @type {Set<string>} */
    this.fresh = new Set();
  }

  /** Read every plugin folder. Folders starting with "_" or "." are skipped. */
  discover() {
    this.records.clear();
    for (const { path: root, source } of this.dirs) {
      // an install that was cut off left the plugin put aside: back before anything is read
      if (source !== "builtin") for (const id of restorePlugins(root)) if (this.log) this.log.warn(`plugin "${id}": its last install was cut off, the version before is back`);
      let entries = [];
      try {
        entries = fs.readdirSync(root, { withFileTypes: true });
      } catch (e) {
        continue;
      }
      for (const ent of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        if (!ent.isDirectory() || /^[_.]/.test(ent.name)) continue;
        const dir = path.join(root, ent.name);
        const file = path.join(dir, "plugin.json");
        if (!fs.existsSync(file)) continue;
        this._add(dir, source, file);
      }
    }
    return this.list();
  }

  /** @param {string} dir @param {string} source @param {string} file */
  _add(dir, source, file) {
    let raw;
    let readError = null;
    try {
      raw = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
    } catch (e) {
      readError = `plugin.json can't be read: ${/** @type {Error} */ (e).message}`;
    }
    const { manifest, errors, warnings } = readError ? { manifest: null, errors: [readError], warnings: [] } : validateManifest(raw);
    const id = manifest && typeof manifest.id === "string" && manifest.id ? manifest.id : `?${path.basename(dir)}`;
    if (this.records.has(id)) {
      const first = /** @type {PluginRecord} */ (this.records.get(id));
      first.warnings.push(`another copy in ${dir} was ignored`);
      return;
    }
    /** @type {PluginRecord} */
    const rec = {
      id,
      dir,
      source,
      manifest,
      status: "pending",
      problems: [...errors],
      warnings: [...warnings],
      enabled: true,
      instance: null,
    };
    if (manifest && folderName(dir) !== manifest.id) rec.warnings.push(`the folder is called "${folderName(dir)}", the plugin "${manifest.id}"`);
    this.records.set(id, rec);
  }

  /** Decide what may run. Call after discover(). */
  resolve() {
    const enabledMap = this.state.load().enabled || {};
    for (const rec of this.records.values()) {
      if (rec.problems.length) {
        rec.status = "error";
        rec.enabled = rec.manifest ? enabledMap[rec.id] ?? rec.manifest.defaultEnabled : false;
        continue;
      }
      const m = rec.manifest;
      rec.enabled = enabledMap[rec.id] ?? m.defaultEnabled;
      rec.status = rec.enabled ? "pending" : "disabled";
      if (!semver.satisfies(this.coreVersion, m.core)) rec.problems.push(`needs core ${m.core}, this is ${this.coreVersion}`);
      if (this.gameVersion && !semver.satisfies(this.gameVersion, m.game)) {
        rec.warnings.push(`tested with game ${m.game}, this is ${this.gameVersion}`);
      }
      if (rec.problems.length) rec.status = "error";
    }

    // what a plugin needs comes with it: a needed plugin that is off is turned on (for this start; the user's
    // own toggles keep both in step, see setEnabled)
    let pulled = true;
    while (pulled) {
      pulled = false;
      for (const rec of this.records.values()) {
        if (rec.status !== "pending") continue;
        for (const dep of Object.keys(rec.manifest.dependsOn || {})) {
          const other = this.records.get(dep);
          if (!other || !other.manifest || other.status !== "disabled") continue;
          other.enabled = true;
          other.status = "pending";
          other.warnings.push(`turned on because "${rec.id}" needs it`);
          pulled = true;
        }
      }
    }

    // dependencies, conflicts and capabilities can knock each other out: repeat until stable
    let changed = true;
    while (changed) {
      changed = false;
      const live = [...this.records.values()].filter((r) => r.status === "pending");
      for (const rec of live) {
        const problem = this._checkRelations(rec);
        if (problem) {
          rec.status = "error";
          rec.problems.push(problem);
          changed = true;
        }
      }
    }
    this.order = this._sort();
    return this.list();
  }

  /** @param {PluginRecord} rec @returns {string|null} */
  _checkRelations(rec) {
    const m = rec.manifest;
    for (const [dep, range] of Object.entries(m.dependsOn)) {
      const other = this.records.get(dep);
      if (!other || !other.manifest) return `needs the plugin "${dep}", which is not installed`;
      if (!semver.satisfies(other.manifest.version, String(range))) {
        // built-in plugins ship together: a range that lags behind is our slip, not the user's problem
        if (rec.source === "builtin" && other.source === "builtin") rec.warnings.push(`asks for "${dep}" ${range}, built in is ${other.manifest.version}`);
        else return `needs "${dep}" ${range}, installed is ${other.manifest.version}`;
      }
      if (other.status === "disabled") return `needs "${dep}", which is turned off`;
      if (other.status === "error") return `needs "${dep}", which can't run`;
    }
    for (const other of this.records.values()) {
      if (other === rec || other.status !== "pending") continue;
      if (m.conflicts.includes(other.id) || (other.manifest.conflicts || []).includes(rec.id)) {
        // the one found later yields, so the result does not depend on chance
        if (this._rank(rec) > this._rank(other)) return `can't run together with "${other.id}"`;
      }
      const shared = m.provides.filter((/** @type {string} */ c) => (other.manifest.provides || []).includes(c));
      if (shared.length && this._rank(rec) > this._rank(other)) {
        return `"${other.id}" already provides ${shared.map((/** @type {string} */ s) => `"${s}"`).join(", ")}`;
      }
    }
    return null;
  }

  /** Built-in plugins win over user plugins, then alphabetical. @param {PluginRecord} rec */
  _rank(rec) {
    return [...this.records.keys()].indexOf(rec.id) + (rec.source === "builtin" ? 0 : 1e6);
  }

  /** Dependencies first. Cycles turn into errors. */
  _sort() {
    /** @type {string[]} */
    const order = [];
    const mark = new Map();
    const visit = (/** @type {PluginRecord} */ rec, /** @type {string[]} */ stack) => {
      if (mark.get(rec.id) === 2) return true;
      if (mark.get(rec.id) === 1) {
        rec.status = "error";
        rec.problems.push(`dependency loop: ${[...stack, rec.id].join(" -> ")}`);
        return false;
      }
      mark.set(rec.id, 1);
      for (const dep of Object.keys(rec.manifest.dependsOn)) {
        const other = this.records.get(dep);
        if (other && other.status === "pending" && !visit(other, [...stack, rec.id])) {
          rec.status = "error";
          rec.problems.push(`needs "${dep}", which can't run`);
          mark.set(rec.id, 2);
          return false;
        }
      }
      mark.set(rec.id, 2);
      if (rec.status === "pending") order.push(rec.id);
      return rec.status === "pending";
    };
    for (const rec of this.records.values()) if (rec.status === "pending") visit(rec, []);
    return order;
  }

  /** Start every plugin that may run, in order. */
  activateAll() {
    for (const id of this.order) {
      const rec = /** @type {PluginRecord} */ (this.records.get(id));
      if (rec.status !== "pending") continue;
      const broken = Object.keys(rec.manifest.dependsOn).find((d) => this.records.get(d)?.status !== "active");
      if (broken) {
        rec.status = "error";
        rec.problems.push(`needs "${broken}", which failed to start`);
        continue;
      }
      this._activate(rec);
    }
    return this.list();
  }

  /** @param {PluginRecord} rec */
  _activate(rec) {
    try {
      const ctx = this.createContext(rec);
      if (rec.manifest.main) {
        const file = path.join(rec.dir, rec.manifest.main);
        delete require.cache[require.resolve(file)];
        const mod = require(file);
        const activate = typeof mod === "function" ? mod : mod && mod.activate;
        if (activate) rec.instance = activate(ctx) || mod || null;
        else rec.instance = mod;
      }
      rec.status = "active";
      if (this.log) this.log.info(`plugin "${rec.id}" ${rec.manifest.version} started`);
    } catch (e) {
      rec.status = "error";
      rec.problems.push(`crashed while starting: ${/** @type {Error} */ (e).message}`);
      if (this.log) this.log.error(`plugin "${rec.id}" failed to start:`, e);
      this.disposeOwner(rec.id);
    }
  }

  /** Stop every active plugin, last started first. */
  deactivateAll() {
    for (const id of [...this.order].reverse()) {
      const rec = this.records.get(id);
      if (!rec || rec.status !== "active") continue;
      try {
        const inst = rec.instance;
        if (inst && typeof inst.deactivate === "function") inst.deactivate();
        else if (inst && typeof inst.dispose === "function") inst.dispose();
      } catch (e) {
        if (this.log) this.log.error(`plugin "${id}" failed to stop:`, e);
      }
      this.disposeOwner(id);
      rec.status = "pending";
    }
  }

  /**
   * Turn a plugin on or off (after the next restart). What it needs comes with it: turning one on turns on the
   * plugins it needs, turning one off turns off the plugins that need it.
   * @param {string} id @param {boolean} on
   * @returns {{ alsoOn: string[], alsoOff: string[] }} the other plugins switched with it
   */
  setEnabled(id, on) {
    const rec = this.records.get(id);
    if (!rec) throw new Error(`unknown plugin "${id}"`);
    const data = this.state.load();
    data.enabled = data.enabled || {};
    const touched = new Set([id]);
    const alsoOn = [];
    const alsoOff = [];
    const set = (/** @type {PluginRecord} */ r, /** @type {boolean} */ v) => {
      data.enabled[r.id] = v;
      r.enabled = v;
    };
    set(rec, !!on);
    const queue = [rec];
    while (queue.length) {
      const cur = queue.shift();
      if (!cur || !cur.manifest) continue;
      if (on) {
        for (const dep of Object.keys(cur.manifest.dependsOn || {})) {
          const other = this.records.get(dep);
          if (!other || !other.manifest || touched.has(dep)) continue;
          touched.add(dep);
          if (!other.enabled) {
            set(other, true);
            alsoOn.push(dep);
          }
          queue.push(other);
        }
      } else {
        for (const other of this.records.values()) {
          if (touched.has(other.id) || !other.manifest || !(cur.id in (other.manifest.dependsOn || {}))) continue;
          touched.add(other.id);
          if (other.enabled) {
            set(other, false);
            alsoOff.push(other.id);
          }
          queue.push(other);
        }
      }
    }
    this.state.save();
    this.restartNeeded = true;
    return { alsoOn, alsoOff };
  }

  /** a plugin was put into the folder (or replaced): it runs from the next start on @param {string} id */
  installed(id) {
    const data = this.state.load();
    data.enabled = data.enabled || {};
    data.enabled[id] = true;
    this.state.save();
    const rec = this.records.get(id);
    if (rec) {
      rec.enabled = true;
      rec.removed = false;
    }
    this.fresh.add(id);
    this.restartNeeded = true;
  }

  /**
   * A plugin's folder was taken away: it still runs until the next start.
   * @param {string} id
   * @returns {string[]} the plugins that cannot run without it
   */
  removed(id) {
    const rec = this.records.get(id);
    if (!rec) return [];
    const data = this.state.load();
    data.enabled = data.enabled || {};
    delete data.enabled[id]; // the same plugin put there again starts like a new one
    this.state.save();
    rec.enabled = false;
    rec.removed = true;
    this.fresh.delete(id);
    this.restartNeeded = true;
    return [...this.records.values()].filter((r) => r.enabled && r.manifest && id in (r.manifest.dependsOn || {})).map((r) => r.id);
  }

  /** @param {string} id */
  get(id) {
    return this.records.get(id) || null;
  }

  active() {
    return this.order.map((id) => this.records.get(id)).filter((r) => r && r.status === "active");
  }

  /** A plain description for the UI. */
  list() {
    return [...this.records.values()].map((r) => ({
      id: r.id,
      name: r.manifest?.name || r.id,
      title: r.manifest?.title || null,
      version: r.manifest?.version || "?",
      description: r.manifest?.description || "",
      author: r.manifest?.author || "",
      license: r.manifest?.license || "",
      homepage: r.manifest?.homepage || "",
      source: r.source,
      status: r.status,
      enabled: r.enabled,
      removed: !!r.removed,
      problems: r.problems,
      warnings: r.warnings,
      provides: r.manifest?.provides || [],
      dependsOn: r.manifest?.dependsOn || {},
      careers: r.manifest?.careers || [],
      features: r.manifest?.features || [],
      settings: (r.manifest?.settings || []).length,
      parts: { game: !!r.manifest?.main, window: (r.manifest?.renderer || []).length > 0 },
    }));
  }
}

/** @param {string} dir */
function folderName(dir) {
  return path.basename(dir);
}

module.exports = { PluginManager };
