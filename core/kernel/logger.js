// @ts-check
"use strict";

const fs = require("fs");
const path = require("path");

const LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const RING_SIZE = 500;

/**
 * One logger for the whole core. Every plugin gets a child with its own prefix.
 * Lines go to a file, to the console, and to a small in-memory ring the UI can show.
 */
class Logger {
  /**
   * @param {{ file?: string|null, level?: keyof LEVELS, console?: boolean }} [opts]
   */
  constructor(opts = {}) {
    this.file = opts.file || null;
    this.level = LEVELS[opts.level || "info"];
    this.toConsole = opts.console !== false;
    /** @type {{ t: string, level: string, scope: string, msg: string }[]} */
    this.ring = [];
    /** @type {Set<(entry: any) => void>} */
    this.listeners = new Set();
    if (this.file) this._prepareFile();
  }

  _prepareFile() {
    try {
      fs.mkdirSync(path.dirname(/** @type {string} */ (this.file)), { recursive: true });
      const st = fs.existsSync(/** @type {string} */ (this.file)) && fs.statSync(/** @type {string} */ (this.file));
      if (st && st.size > MAX_FILE_BYTES) fs.renameSync(/** @type {string} */ (this.file), this.file + ".old");
    } catch (e) {
      this.file = null;
    }
  }

  /** @param {string} scope */
  child(scope) {
    return new ScopedLogger(this, scope);
  }

  /** @param {(entry: any) => void} fn */
  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /**
   * @param {keyof LEVELS} level
   * @param {string} scope
   * @param {any[]} parts
   */
  write(level, scope, parts) {
    if (LEVELS[level] < this.level) return;
    const msg = parts.map(formatPart).join(" ");
    const entry = { t: new Date().toISOString(), level, scope, msg };
    this.ring.push(entry);
    if (this.ring.length > RING_SIZE) this.ring.shift();
    const line = `${entry.t} ${level.toUpperCase().padEnd(5)} [${scope}] ${msg}`;
    if (this.toConsole) (level === "error" ? console.error : console.log)("[rlc-core] " + line);
    if (this.file) {
      try {
        fs.appendFileSync(this.file, line + "\n");
      } catch (e) {
        /* a log line must never break the game */
      }
    }
    for (const fn of this.listeners) {
      try {
        fn(entry);
      } catch (e) {
        /* ignore */
      }
    }
  }

  /** @param {number} [n] */
  tail(n = 200) {
    return this.ring.slice(-n);
  }
}

class ScopedLogger {
  /** @param {Logger} root @param {string} scope */
  constructor(root, scope) {
    this.root = root;
    this.scope = scope;
  }
  /** @param {...any} p */ debug(...p) { this.root.write("debug", this.scope, p); }
  /** @param {...any} p */ info(...p) { this.root.write("info", this.scope, p); }
  /** @param {...any} p */ warn(...p) { this.root.write("warn", this.scope, p); }
  /** @param {...any} p */ error(...p) { this.root.write("error", this.scope, p); }
  /** @param {string} sub */
  child(sub) {
    return new ScopedLogger(this.root, this.scope + "/" + sub);
  }
}

/** @param {any} p */
function formatPart(p) {
  if (p instanceof Error) return p.stack || p.message;
  if (typeof p === "string") return p;
  try {
    return JSON.stringify(p);
  } catch (e) {
    return String(p);
  }
}

module.exports = { Logger, ScopedLogger };
