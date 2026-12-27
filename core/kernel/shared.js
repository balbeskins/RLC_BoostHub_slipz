"use strict";

/**
 * ctx.plugins: what one plugin offers another (sdk/docs/together.md). The same in the main part and in the window.
 *
 *   ctx.plugins.share({ rating: (id) => ... });            // the one that has it
 *   const x = ctx.plugins.get("their-plugin");             // the one that wants it: null when it is not there
 *
 * Look it up when it is needed, not while starting: plugins start in any order.
 */
class Shared {
  /** @param {{ info: (id: string) => { version: string, active: boolean } | null, changed?: (id: string) => void }} opts */
  constructor(opts) {
    this.opts = opts;
    /** @type {Map<string, any>} */
    this.map = new Map();
  }

  /** @param {string} owner */
  remove(owner) {
    if (this.map.delete(owner) && this.opts.changed) this.opts.changed(owner);
  }

  /** @param {string} owner */
  forPlugin(owner) {
    const running = (/** @type {string} */ id) => {
      const x = this.opts.info(id);
      return x && x.active ? x : null;
    };
    return {
      /** is that plugin running? */
      has: (/** @type {string} */ id) => !!running(id),
      /** its version, or null when it is not running */
      version: (/** @type {string} */ id) => (running(id) || { version: null }).version,
      /** what it shares, or null */
      get: (/** @type {string} */ id) => (this.map.has(id) ? this.map.get(id) : null),
      /** offer something to the others; a second call replaces the first */
      share: (/** @type {any} */ api) => {
        this.map.set(owner, api);
        if (this.opts.changed) this.opts.changed(owner);
        return () => {
          if (this.map.get(owner) === api) this.remove(owner);
        };
      },
    };
  }
}

module.exports = { Shared };
