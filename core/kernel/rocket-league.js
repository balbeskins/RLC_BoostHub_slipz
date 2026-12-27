// @ts-check
"use strict";

/**
 * ctx.rl: what a plugin can do in Rocket League itself while a match runs (sdk/docs/rocket-league.md): panels of its
 * own on the screen, short notices, and the moments of the match as they happen. The drawing is done by our plugin for
 * BakkesMod (bakkesmod/src/panels*.cpp), which gets every panel there is in one "panels" command; the plugin
 * car-presets carries it there ("bm-plugin"). Without it, or while Rocket League is closed, nothing happens and nothing
 * breaks: the panels are kept and show as soon as there is a game to show them in.
 */

const POSITIONS = ["top-left", "top-center", "top-right", "middle-left", "middle-right", "bottom-left", "bottom-center", "bottom-right"];
const SIZES = ["small", "medium", "large"];
const WHERE = ["all", "matches"];
/** the moments of a match, by the name a plugin listens to; what each brings is in sdk/docs/rocket-league.md */
const MOMENTS = ["kickoff", "goal", "save", "epic-save", "demo", "clock", "overtime", "end"];
const MAX = { panelsPerPlugin: 4, panels: 12, lines: 12, title: 60, text: 120, value: 40, notices: 3 };
/** the plugin takes a panel down when it hears nothing for 20 s (the hub was closed): said again well before */
const AGAIN_MS = 5000;
/** a panel that changes with every tick is sent this often at most */
const GAP_MS = 150;

const color = (/** @type {any} */ c) => (/^#[0-9a-f]{6}$/i.test(String(c || "")) ? String(c).toLowerCase() : "");
const clamp = (/** @type {any} */ v, /** @type {number} */ lo, /** @type {number} */ hi, /** @type {number} */ def) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.max(lo, Math.min(hi, Number(v))) : def);
/** a text cut to n characters, without line breaks @param {any} s @param {number} n */
const short = (s, n) => {
  const x = [...String(s == null ? "" : s).replace(/\s+/g, " ").trim()];
  return x.length > n ? x.slice(0, n - 1).join("") + "…" : x.join("");
};

/**
 * A panel as the plugin in Rocket League reads it, held inside its limits.
 * @param {string} id @param {any} def @param {(text: any) => string} t
 */
function panelOf(id, def, t) {
  const d = def || {};
  const lines = (Array.isArray(d.lines) ? d.lines : d.lines ? [d.lines] : []).filter((/** @type {any} */ x) => x != null && x !== false).slice(0, MAX.lines).map((/** @type {any} */ x) => {
    // a text on its own: "Boost 34", or { de, en }
    const l = typeof x === "object" && ("text" in x || "value" in x || "bar" in x) ? x : { text: x };
    return {
      text: short(t(l.text), MAX.text),
      value: short(t(l.value), MAX.value),
      color: color(l.color),
      size: SIZES.includes(l.size) ? l.size : "medium",
      ...(l.bar == null ? {} : { bar: Math.round(clamp(l.bar, 0, 1, 0) * 1000) / 1000 }),
    };
  });
  return {
    id,
    title: short(t(d.title), MAX.title),
    color: color(d.color),
    position: POSITIONS.includes(d.position) ? d.position : "top-right",
    x: Math.round(clamp(d.x, -50, 50, 0)),
    y: Math.round(clamp(d.y, -50, 50, 0)),
    size: SIZES.includes(d.size) ? d.size : "medium",
    where: WHERE.includes(d.where) ? d.where : "all",
    box: d.box !== false,
    lines,
  };
}

class RocketLeague {
  /** @param {any} kernel */
  constructor(kernel) {
    this.kernel = kernel;
    /** every panel there is, by "<plugin>/<id>" @type {Map<string, any>} */
    this.panels = new Map();
    /** who wants to hear the moments of the match @type {Map<string, number>} */
    this.ears = new Map();
    /** @type {Map<string, NodeJS.Timeout>} */
    this.ends = new Map();
    /** @type {NodeJS.Timeout|null} */ this.beat = null;
    /** @type {NodeJS.Timeout|null} */ this.soon = null;
    this.sentAt = 0;
    /** the plugin in Rocket League has panels of ours */
    this.shown = false;
    this.count = 0;
  }

  link() {
    const bm = this.kernel.services.get("bm-plugin");
    return bm && typeof bm.send === "function" && typeof bm.status === "function" ? bm : null;
  }

  /** what our plugin in Rocket League says about itself; { alive: false } without it */
  status() {
    try {
      const bm = this.link();
      return (bm && bm.status()) || { alive: false };
    } catch (e) {
      return { alive: false };
    }
  }

  wanted() {
    return this.panels.size > 0 || this.ears.size > 0;
  }

  /** something changed: tell Rocket League in a moment, once for many changes */
  changed() {
    if (this.wanted() && !this.beat) {
      this.beat = setInterval(() => this.send(), AGAIN_MS);
      if (this.beat.unref) this.beat.unref();
    }
    if (this.soon) return;
    this.soon = setTimeout(() => {
      this.soon = null;
      this.send();
    }, Math.max(10, GAP_MS - (Date.now() - this.sentAt)));
    if (this.soon.unref) this.soon.unref();
  }

  send() {
    this.sentAt = Date.now();
    const wanted = this.wanted();
    if (!wanted && this.beat) {
      clearInterval(this.beat);
      this.beat = null;
    }
    if (!wanted && !this.shown) return false;
    const st = this.status();
    // an older plugin does not know the command: nothing for it, or its inbox fills up
    if (!st.alive || st.panels !== true) {
      this.shown = false;
      return false;
    }
    try {
      const bm = this.link();
      const ok = !!(bm && bm.send("panels", { panels: [...this.panels.values()], feed: this.ears.size > 0 }));
      this.shown = ok && wanted;
      return ok;
    } catch (e) {
      this.kernel.log.warn("panels for Rocket League:", e);
      return false;
    }
  }

  /** @param {string} key */
  drop(key) {
    const end = this.ends.get(key);
    if (end) clearTimeout(end);
    this.ends.delete(key);
    if (this.panels.delete(key)) this.changed();
  }

  /** everything of one plugin goes @param {string} owner */
  removeOwner(owner) {
    for (const key of [...this.panels.keys()]) if (key.startsWith(owner + "/")) this.drop(key);
    if (this.ears.delete(owner)) this.changed();
  }

  /** the hub closes: Rocket League stays open, our panels must not */
  stop() {
    for (const key of [...this.panels.keys()]) this.drop(key);
    this.ears.clear();
    this.send();
    if (this.soon) clearTimeout(this.soon);
    if (this.beat) clearInterval(this.beat);
    this.soon = this.beat = null;
  }

  /** ctx.rl of one plugin @param {string} owner @param {any} log */
  forPlugin(owner, log) {
    const rl = this; // (the getters below have a "this" of their own)
    const t = (/** @type {any} */ x) => (x == null ? "" : this.kernel.t(x));
    const mine = () => [...this.panels.keys()].filter((k) => k.startsWith(owner + "/"));
    const put = (/** @type {string} */ id, /** @type {any} */ def, /** @type {number} */ seconds) => {
      const key = `${owner}/${id}`;
      if (!this.panels.has(key)) {
        const own = mine();
        const notice = id.startsWith("notice:");
        const same = own.filter((k) => k.startsWith(owner + "/notice:") === notice);
        // the oldest notice makes room for a new one; a panel too many is a mistake to be told about
        if (notice && same.length >= MAX.notices) this.drop(same[0]);
        else if (!notice && same.length >= MAX.panelsPerPlugin) throw new Error(`ctx.rl.panel "${id}": a plugin has at most ${MAX.panelsPerPlugin} panels`);
        if (this.panels.size >= MAX.panels) {
          log.warn(`Rocket League shows at most ${MAX.panels} panels: "${id}" is left out`);
          return false;
        }
      }
      const next = panelOf(key, def, t);
      const end = this.ends.get(key);
      if (end) clearTimeout(end);
      this.ends.delete(key);
      if (seconds > 0) {
        const timer = setTimeout(() => this.drop(key), seconds * 1000);
        if (timer.unref) timer.unref();
        this.ends.set(key, timer);
      }
      if (JSON.stringify(this.panels.get(key)) === JSON.stringify(next)) return true;
      this.panels.set(key, next);
      this.changed();
      return true;
    };
    return {
      /** Rocket League runs with our plugin in it */
      get running() {
        return !!rl.status().alive;
      },
      /** it can show panels and send moments (an older plugin for BakkesMod cannot) */
      get ready() {
        const s = rl.status();
        return !!s.alive && s.panels === true;
      },
      /** where the player is: "menu", "freeplay", "training", "offline-match", "online", "replay" or "" */
      get where() {
        const s = rl.status();
        return s.alive ? String(s.where || "") : "";
      },
      /** show a panel, or change the one with this id; null takes it away */
      panel(/** @type {string} */ id, /** @type {any} */ def) {
        if (typeof id !== "string" || !/^[\w.-]{1,40}$/.test(id)) throw new Error('ctx.rl.panel: the id is 1-40 letters, digits, ".", "_" or "-"');
        if (def === null) return rl.drop(`${owner}/${id}`), true;
        return put(id, def, clamp(def && def.seconds, 0, 3600, 0));
      },
      /** a short word on the screen that goes by itself */
      notice(/** @type {any} */ def) {
        const d = def && typeof def === "object" && ("title" in def || "text" in def) ? def : { title: def };
        return put(`notice:${++rl.count}`, { position: "top-center", ...d, lines: d.text == null ? [] : [{ text: d.text }], box: false }, clamp(d.seconds, 1, 30, 4));
      },
      /**
       * fn(moment) as it happens in the hub's matches: "goal", "save", "demo", "end" ... ("*": all of them);
       * "report": everybody's numbers at the end of any match
       */
      on(/** @type {string} */ name, /** @type {(moment: any) => void} */ fn) {
        if (name === "report") return rl.kernel.events.on("bm:match-report", fn, { owner });
        if (name !== "*" && !MOMENTS.includes(name)) throw new Error(`ctx.rl.on: unknown moment "${name}" (${MOMENTS.join(", ")}, report or *)`);
        const off = rl.kernel.events.on("bm:match-event", (/** @type {any} */ e) => (e && (name === "*" || e.type === name) ? fn(e) : undefined), { owner });
        rl.ears.set(owner, (rl.ears.get(owner) || 0) + 1);
        rl.changed();
        let on = true;
        return () => {
          if (!on) return;
          on = false;
          off();
          const n = (rl.ears.get(owner) || 1) - 1;
          if (n > 0) rl.ears.set(owner, n);
          else rl.ears.delete(owner);
          rl.changed();
        };
      },
    };
  }
}
module.exports = { RocketLeague, panelOf, POSITIONS, MOMENTS, MAX };
