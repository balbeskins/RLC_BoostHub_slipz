"use strict";

/**
 * ctx.ingame: how a plugin builds into the menu inside Rocket League (sdk/docs/ingame.md).
 *
 * The menu itself is the built-in plugin "ingame"; plugins start in any order, and in the hub's own window that menu
 * is not there at all. So everything a plugin adds is noted here first. When the menu is up it takes the notes
 * (connect) and hears of every later one; without it nothing of them ever runs.
 *
 * What a plugin gives as `make` is a function of the menu's building blocks (ui): it is called once, inside Rocket
 * League only.
 *
 * @typedef {{ kind: string, id: string, owner: string, log: any, make: any, def: any }} Note
 */

const KINDS = ["page", "over", "extend", "decorate", "entry", "place", "style", "ready"];

/** @param {{ active: boolean, log: any }} opts active: this window is the one inside Rocket League */
function createIngameApi({ active, log }) {
  /** @type {Set<Note>} */
  const notes = new Set();
  /** @type {any} the menu, once it is up: { ui, add(note), remove(note), changed(), open, show, home, back, shot } */
  let host = null;

  const tell = (/** @type {"add"|"remove"} */ what, /** @type {Note} */ note) => {
    try {
      host[what](note);
    } catch (e) {
      (note.log || log).error(`in-game ${note.kind} "${note.id}" failed:`, e);
    }
  };
  /** @param {Note} note @returns {() => void} takes it away again */
  const put = (note) => {
    notes.add(note);
    if (host) tell("add", note);
    return () => {
      if (!notes.delete(note)) return;
      if (host) tell("remove", note);
    };
  };

  const id = (/** @type {any} */ x, /** @type {string} */ what) => {
    if (typeof x !== "string" || !x.trim()) throw new Error(`ctx.ingame.${what}: "id" is required`);
    return x;
  };
  /** a function of the building blocks, or the finished thing */
  const maker = (/** @type {any} */ x, /** @type {string} */ what) => {
    if (typeof x !== "function" && (!x || typeof x !== "object")) throw new Error(`ctx.ingame.${what} needs a function (ui) => ({ ... })`);
    return x;
  };

  return {
    /** what plugins added so far, one kind of it (tests, the plugins page) @param {string} [kind] */
    notes: (kind) => [...notes].filter((n) => !kind || n.kind === kind),

    /** the menu is up: it gets everything there is, and from now on every new thing @param {any} h */
    connect(h) {
      host = h;
      // pages and places before what leans on them
      for (const kind of KINDS) for (const n of [...notes]) if (n.kind === kind) tell("add", n);
      return () => {
        if (host === h) host = null;
      };
    },

    /** ctx.ingame of one plugin @param {string} owner @param {any} [plog] */
    forPlugin(owner, plog) {
      const base = { owner, log: plog || log };
      const call = (/** @type {string} */ name, /** @type {any[]} */ ...a) => (host && typeof host[name] === "function" ? host[name](...a) : undefined);
      return {
        /** is this window the menu inside Rocket League? */
        get active() {
          return active;
        },
        /** the building blocks, or null while the menu is not up */
        get ui() {
          return host ? host.ui : null;
        },
        page: (/** @type {string} */ tab, /** @type {any} */ make) => put({ ...base, kind: "page", id: id(tab, "page"), make: maker(make, "page"), def: null }),
        over(/** @type {string} */ name, /** @type {any} */ make) {
          const off = put({ ...base, kind: "over", id: id(name, "over"), make: maker(make, "over"), def: null });
          return Object.assign(off, { show: () => !!call("show", name) });
        },
        extend: (/** @type {string} */ page, /** @type {any} */ make) => put({ ...base, kind: "extend", id: id(page, "extend"), make: maker(make, "extend"), def: null }),
        decorate: (/** @type {string} */ screen, /** @type {any} */ make) => put({ ...base, kind: "decorate", id: id(screen, "decorate"), make: maker(make, "decorate"), def: null }),
        addEntry(/** @type {any} */ def) {
          const x = def || {};
          id(x.id, "addEntry");
          if (typeof x.run !== "function" && typeof x.page !== "string") throw new Error(`ctx.ingame.addEntry "${x.id}" needs run() or page`);
          return put({ ...base, kind: "entry", id: x.id, make: null, def: { menu: "root", order: 100, ...x } });
        },
        addPlace(/** @type {string} */ name, /** @type {any} */ place) {
          if (!place || typeof place !== "object") throw new Error(`ctx.ingame.addPlace "${name}" needs a place { at, to, ... }`);
          return put({ ...base, kind: "place", id: id(name, "addPlace"), make: null, def: place });
        },
        addStyle: (/** @type {string} */ css) => put({ ...base, kind: "style", id: owner, make: null, def: String(css) }),
        /** fn(ui) once the menu is up: for what has no call of its own here */
        ready(/** @type {(ui: any) => void} */ fn) {
          if (typeof fn !== "function") throw new Error("ctx.ingame.ready needs a function");
          return put({ ...base, kind: "ready", id: owner, make: fn, def: null });
        },
        open: (/** @type {string} */ tab, /** @type {string} */ part) => !!call("open", tab, part),
        show: (/** @type {string} */ name) => !!call("show", name),
        home: (/** @type {string} */ menu) => !!call("home", menu),
        back: () => !!call("back"),
        shot: (/** @type {string} */ name) => !!call("shot", name),
        /** something changed that an entry or a page shows: look again now, not at the next beat */
        update: () => void call("changed"),
      };
    },
  };
}

module.exports = { createIngameApi };
