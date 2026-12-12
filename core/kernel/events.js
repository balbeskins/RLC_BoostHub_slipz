// @ts-check
"use strict";

/**
 * The event bus every part of the system talks through.
 *
 * - Listeners are owned (core, or a plugin id) so a plugin's listeners can be removed in one go.
 * - One failing listener never stops the others: its error is logged and the next one runs.
 * - "*" listens to every event (used to forward events to the UI).
 */
class EventBus {
  /** @param {{ logger?: any }} [opts] */
  constructor(opts = {}) {
    this.log = opts.logger || null;
    /** @type {Map<string, { fn: Function, owner: string, once: boolean }[]>} */
    this.map = new Map();
  }

  /**
   * @param {string} name
   * @param {(payload: any, name: string) => any} fn
   * @param {{ owner?: string, once?: boolean }} [opts]
   * @returns {() => void} call to stop listening
   */
  on(name, fn, opts = {}) {
    if (typeof fn !== "function") throw new TypeError("listener must be a function");
    const entry = { fn, owner: opts.owner || "core", once: !!opts.once };
    const list = this.map.get(name) || [];
    list.push(entry);
    this.map.set(name, list);
    return () => this._remove(name, entry);
  }

  /**
   * @param {string} name
   * @param {(payload: any, name: string) => any} fn
   * @param {{ owner?: string }} [opts]
   */
  once(name, fn, opts = {}) {
    return this.on(name, fn, { ...opts, once: true });
  }

  /** @param {string} name @param {any} entry */
  _remove(name, entry) {
    const list = this.map.get(name);
    if (!list) return;
    const i = list.indexOf(entry);
    if (i >= 0) list.splice(i, 1);
    if (!list.length) this.map.delete(name);
  }

  /** Remove every listener of one owner (used when a plugin is turned off). @param {string} owner */
  offOwner(owner) {
    for (const [name, list] of [...this.map]) {
      const kept = list.filter((e) => e.owner !== owner);
      if (kept.length) this.map.set(name, kept);
      else this.map.delete(name);
    }
  }

  /**
   * Run every listener of `name` (then the "*" listeners) synchronously.
   * @param {string} name
   * @param {any} [payload]
   * @returns {any[]} what the listeners returned
   */
  emit(name, payload) {
    const out = [];
    for (const key of name === "*" ? ["*"] : [name, "*"]) {
      const list = this.map.get(key);
      if (!list) continue;
      for (const entry of [...list]) {
        if (entry.once) this._remove(key, entry);
        try {
          out.push(entry.fn(payload, name));
        } catch (e) {
          if (this.log) this.log.error(`listener of "${name}" (${entry.owner}) failed:`, e);
        }
      }
    }
    return out;
  }

  /**
   * Like emit, but waits for async listeners. Failures are logged, never thrown.
   * @param {string} name
   * @param {any} [payload]
   */
  async emitAsync(name, payload) {
    const results = this.emit(name, payload);
    const settled = await Promise.allSettled(results.map((r) => Promise.resolve(r)));
    for (const s of settled) {
      if (s.status === "rejected" && this.log) this.log.error(`async listener of "${name}" failed:`, s.reason);
    }
    return settled.map((s) => (s.status === "fulfilled" ? s.value : undefined));
  }

  /** @param {string} name */
  count(name) {
    return (this.map.get(name) || []).length;
  }
}

module.exports = { EventBus };
