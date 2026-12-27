"use strict";

/**
 * What other plugins build into this menu (ctx.ingame, sdk/docs/ingame.md): pages of their own, parts and panels on
 * pages that are there, entries in every menu, places for the car, and drawing on any screen. The core notes it
 * (core/renderer/ingame-api.js); here it becomes part of the menu.
 *
 * A mistake in a plugin stays on its own page: it is written to the log under that plugin's name, and the rest of the
 * menu goes on.
 */
module.exports = function activate(ctx) {
  const ig = ctx.ig;
  const api = RLC.ingameApi;
  if (!ig || !ig.own || !api) return;
  const { h, L, t } = ig;

  // ------------------------------------------------------------------ the building blocks, under names that stay

  /** a name in ig, looked up when it is used: some blocks are made by files that load later */
  const SAME = ["h", "L", "t", "text", "facts", "career", "team", "logo", "crest", "date", "when", "rank", "rated", "keys", "sec", "card", "tag", "stats", "track", "row", "tile", "grid", "table", "kv", "panel", "inset", "line", "big", "meter", "empty", "photo", "scroll", "listDetail", "act", "press", "car", "shot", "openPage", "home", "seasonName"];
  /** @type {any} */
  const ui = {};
  for (const name of SAME) Object.defineProperty(ui, name, { enumerable: true, get: () => ig[name] });
  Object.assign(ui, {
    icon: ctx.icon,
    /** button(key, title, run, icon?) */
    button: (/** @type {string} */ key, /** @type {any} */ title, /** @type {any} */ run, /** @type {string} */ icon) => ig.btn2(key, icon || "", title, run),
    /** buttons side by side, below a panel */
    buttons: (/** @type {any[]} */ ...list) => h("div", { class: "g-btns mv" }, list),
    /** a list of values to change with left and right: what a view() returns, { left, right } */
    form: (/** @type {string} */ id, /** @type {any[]} */ values, /** @type {any} */ o) => ig.tools.values(id, values, o),
    /** a page with a form passes its buttons on: action: ui.formAction */
    formAction: (/** @type {string} */ a, /** @type {any} */ page) => ig.tools.turn(a, page),
    /** ask for one text or number */
    ask: (/** @type {any} */ value) => ig.tools.write(value),
    toast: (/** @type {string} */ msg, /** @type {string} */ kind) => ctx.ui.toast(msg, kind),
    choice: (/** @type {any} */ def) => ctx.ui.choice(def),
    /** the player chose "Performance mode": nothing should move */
    get lite() {
      return ig.lite;
    },
  });

  const made = (/** @type {any} */ note) => (typeof note.make === "function" ? note.make(ui) : note.make) || {};
  /** fn() with its error in the plugin's own log; `other` then @param {any} note @param {() => any} fn @param {any} [other] */
  const guard = (note, fn, other) => {
    try {
      return fn();
    } catch (e) {
      // the same error with every beat would fill the log
      const text = String((e && e.message) || e);
      if (note.said !== text) note.log.error(`in-game ${note.kind} "${note.id}":`, e);
      note.said = text;
      return typeof other === "function" ? other(e) : other;
    }
  };
  const each = (/** @type {any} */ x) => [x].flat(4).filter((n) => n != null && n !== false && n !== "");

  // ------------------------------------------------------------------ pages

  /** the screens of one key: the menu's own at the bottom, what plugins put over it on top @type {Map<string, { base: any, list: any[] }>} */
  const stacks = new Map();
  const open = (/** @type {any} */ s) => !s.when || !!guard(s.note || { log: ctx.log, kind: "page", id: "" }, s.when, false);
  /** one screen that is always the newest of them that has something to show @param {{ base: any, list: any[] }} st */
  function screenOf(st) {
    const now = () => [...st.list].reverse().find(open) || st.base || st.list[st.list.length - 1];
    /** @type {any} */
    const out = { when: () => st.list.some(open) || !!(st.base && open(st.base)), draw: (/** @type {any} */ el) => now().draw(el), sig: () => (st.list.indexOf(now()) + 1) + "/" + (now().sig ? now().sig() : "") };
    for (const k of ["page", "shot", "mid", "alone", "cls", "bare", "action", "back", "hints", "holdAux"]) Object.defineProperty(out, k, { enumerable: true, get: () => now()[k] });
    return out;
  }
  function restack(/** @type {string} */ key) {
    const st = stacks.get(key);
    if (!st) return;
    if (st.list.length) return void ig.screens.set(key, screenOf(st));
    stacks.delete(key);
    if (st.base) ig.screens.set(key, st.base);
    else ig.screens.delete(key);
  }

  function addPage(/** @type {any} */ note) {
    const over = note.kind === "over";
    const def = made(note);
    if (typeof def.view !== "function") throw new Error("view(v, part, page) is missing");
    const key = "tab/" + note.id;
    const st = stacks.get(key) || { base: ig.screens.get(key) || null, list: [] };
    const failed = (/** @type {any} */ e) => ({ left: { nodes: [ig.empty("info", L("Diese Seite hat einen Fehler", "This page has an error"), `${note.owner}: ${(e && e.message) || e}`)] } });
    /** @type {any} */
    const safe = { ...def, over, view: (/** @type {any[]} */ ...a) => guard(note, () => def.view(...a), failed) };
    for (const k of ["parts", "title", "sub", "place", "sig", "hints", "mates"]) if (typeof def[k] === "function") safe[k] = (/** @type {any[]} */ ...a) => guard(note, () => def[k](...a), k === "parts" || k === "hints" ? [] : k === "place" ? "page" : "");
    for (const k of ["action", "back"]) if (typeof def[k] === "function") safe[k] = (/** @type {any[]} */ ...a) => guard(note, () => def[k](...a), false);
    const page = ig.own(note.id, safe);
    const screen = ig.screens.get(key);
    screen.note = note;
    note.off = () => {
      st.list = st.list.filter((x) => x !== screen);
      restack(key);
    };
    note.page = page;
    st.list.push(screen);
    stacks.set(key, st);
    restack(key);
  }

  // ------------------------------------------------------------------ parts, panels and buttons on a page that is there

  /** @type {Map<string, any[]>} */
  const extras = new Map();
  /**
   * What plugins add to a page, for own.js.
   * @param {string} id
   */
  ig.extrasOf = (id) =>
    (extras.get(id) || []).filter((x) => !x.def.when || guard(x.note, () => x.def.when(), false)).map((x) => {
      const { def, note } = x;
      const ask = (/** @type {string} */ k, /** @type {any[]} */ ...a) => each(guard(note, () => (typeof def[k] === "function" ? def[k](...a) : def[k]), null));
      return {
        parts: (/** @type {any} */ v) =>
          ask("parts", v).map((p) => ({
            ...p,
            id: `${note.owner}/${p.id}`,
            view: (/** @type {any} */ val, /** @type {any} */ page) => guard(note, () => p.view(val, page), (/** @type {any} */ e) => ({ left: { nodes: [ig.empty("info", L("Dieser Bereich hat einen Fehler", "This section has an error"), `${note.owner}: ${(e && e.message) || e}`)] } })),
          })),
        left: (/** @type {any[]} */ ...a) => ask("left", ...a),
        right: (/** @type {any[]} */ ...a) => ask("right", ...a),
        buttons: (/** @type {any[]} */ ...a) => ask("buttons", ...a),
        sig: (/** @type {any[]} */ ...a) => guard(note, () => (def.sig ? def.sig(...a) : 0), 0),
      };
    });

  // ------------------------------------------------------------------ drawing on any screen

  /** @type {Map<string, any[]>} */
  const paint = new Map();
  const painters = (/** @type {string} */ screen) => [...(paint.get(screen) || []), ...(paint.get("*") || [])];
  /** after a screen was drawn, for frame.js @param {string} screen @param {any} el */
  ig.decorated = (screen, el) => {
    for (const x of painters(screen)) guard(x.note, () => el.append(...each(x.def.draw(el, screen))));
  };
  /** what makes a screen draw again because of a plugin @param {string} screen */
  ig.decoratedSig = (screen) => painters(screen).map((x) => guard(x.note, () => (x.def.sig ? x.def.sig(screen) : 0), 0));

  // ------------------------------------------------------------------ entries of the menus

  /** @type {any[]} */
  let entries = [];
  const val = (/** @type {any} */ note, /** @type {string} */ k) => (typeof note.def[k] === "function" ? guard(note, note.def[k], null) : note.def[k]);
  /**
   * The plugins' entries of one menu ("root", "play", "system" or a group of pages), as they stand now.
   * @param {string} menu
   * @returns {{ id: string, title: any, sub: any, icon: string, badge: any, order: number, run: () => void }[]}
   */
  ig.entriesOf = (menu) =>
    entries
      .filter((n) => n.def.menu === menu && (!n.def.visible || guard(n, n.def.visible, false)))
      .map((n) => ({
        id: "plugin/" + n.id,
        title: val(n, "title") || n.id,
        sub: val(n, "sub") || null,
        icon: n.def.icon || "plug",
        badge: val(n, "badge") || 0,
        order: Number(n.def.order) || 0,
        run: () => (n.def.run ? guard(n, n.def.run) : host.open(n.def.page) || host.show(n.def.page)),
      }));
  /** what makes a menu draw again because of them @param {string} menu */
  ig.entriesSig = (menu) => ig.entriesOf(menu).map((/** @type {any} */ x) => [x.id, t(x.title), x.sub ? t(x.sub) : "", x.badge]);
  /**
   * The menu's own entries with the plugins' between them: its own stand at 10, 20, 30 ...
   * @template T
   * @param {string} menu @param {T[]} own @param {(x: any) => T} make
   * @returns {T[]}
   */
  ig.withEntries = (menu, own, make) => {
    const list = ig.entriesOf(menu);
    if (!list.length) return own;
    return [...own.map((x, i) => ({ x, at: (i + 1) * 10 })), ...list.map((/** @type {any} */ e) => ({ x: make(e), at: e.order }))].sort((a, b) => a.at - b.at).map((y) => y.x);
  };

  // ------------------------------------------------------------------ the menu's side of ctx.ingame

  /** @type {Map<string, any>} */
  const places = new Map();
  /** a place a plugin brought, for the camera (base.js) @param {string} name */
  ig.ownPlace = (name) => places.get(name) || null;

  const listed = (/** @type {Map<string, any[]>} */ map, /** @type {any} */ note, /** @type {any} */ x) => {
    map.set(note.id, [...(map.get(note.id) || []), x]);
    note.off = () => map.set(note.id, (map.get(note.id) || []).filter((y) => y !== x));
  };
  const add = {
    page: addPage,
    over: addPage,
    extend: (/** @type {any} */ note) => listed(extras, note, { note, def: made(note) }),
    decorate(/** @type {any} */ note) {
      const x = made(note);
      const def = x && x.nodeType ? null : x;
      if (!def || typeof def.draw !== "function") throw new Error("draw(el, screen) is missing");
      listed(paint, note, { note, def });
    },
    entry(/** @type {any} */ note) {
      entries = [...entries, note];
      note.off = () => (entries = entries.filter((x) => x !== note));
    },
    place(/** @type {any} */ note) {
      places.set(note.id, note.def);
      note.off = () => places.delete(note.id);
    },
    style(/** @type {any} */ note) {
      const el = h("style", { "data-ingame-plugin": note.owner }, note.def);
      document.head.append(el);
      note.off = () => el.remove();
    },
    ready: (/** @type {any} */ note) => void note.make(ui),
  };

  let queued = false;
  /** draw what changed, once for many changes in a row */
  const changed = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      ig.sync();
    });
  };
  const host = {
    ui,
    add(/** @type {any} */ note) {
      add[/** @type {keyof typeof add} */ (note.kind)](note);
      changed();
    },
    remove(/** @type {any} */ note) {
      if (note.off) note.off();
      note.off = null;
      changed();
    },
    changed,
    open(/** @type {string} */ id, /** @type {string} */ part) {
      const tab = RLC.shell.tabs.get(id);
      if (!tab || !ig.career() || (tab.visible && !guard({ log: ctx.log, kind: "page", id }, tab.visible, false))) return false;
      ig.openPage(id, part);
      return true;
    },
    show(/** @type {string} */ id) {
      const s = ig.screens.get("tab/" + id);
      if (!s || !s.page || !stacks.has("tab/" + id) || !stacks.get("tab/" + id)?.list.some((x) => x.note.kind === "over")) return false;
      s.page.show();
      return true;
    },
    home: (/** @type {string} */ menu) => !!ig.career() && (ig.home(menu), true),
    back: () => (ig.goBack(), true),
    shot: (/** @type {string} */ name) => (ig.shot(name), true),
  };
  api.connect(host);
};
