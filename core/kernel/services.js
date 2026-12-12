// @ts-check
"use strict";

/**
 * Capabilities: the rule that stops two plugins from doing the same job.
 *
 * A plugin that owns a game system says so in its manifest, e.g. `"provides": ["ratings"]`.
 * Only ONE active plugin may provide a capability. Others use it instead of building their own:
 *
 *   ctx.services.provide("ratings", { ratingOf(player) {...} });   // the owner
 *   const ratings = ctx.services.get("ratings");                    // everyone else
 *
 * That is how "two rating systems at once" becomes impossible by design.
 */
class ServiceRegistry {
  /** @param {{ events?: import("./events").EventBus }} [opts] */
  constructor(opts = {}) {
    this.events = opts.events || null;
    /** @type {Map<string, { owner: string, impl: any }>} */
    this.map = new Map();
  }

  /** @param {string} name @param {string} owner @param {any} impl */
  provide(name, owner, impl) {
    const current = this.map.get(name);
    if (current && current.owner !== owner) {
      throw new Error(`"${name}" is already provided by "${current.owner}"`);
    }
    this.map.set(name, { owner, impl });
    if (this.events) this.events.emit("services:provided", { name, owner });
  }

  /** @param {string} name */
  get(name) {
    return this.map.get(name)?.impl ?? null;
  }

  /** @param {string} name */
  ownerOf(name) {
    return this.map.get(name)?.owner ?? null;
  }

  /** @param {string} name */
  has(name) {
    return this.map.has(name);
  }

  /** @param {string} owner */
  removeOwner(owner) {
    for (const [name, s] of [...this.map]) if (s.owner === owner) this.map.delete(name);
  }

  list() {
    return [...this.map].map(([name, s]) => ({ name, owner: s.owner }));
  }
}

module.exports = { ServiceRegistry };
