"use strict";

const D = require("./duo");

/**
 * RLCS 1v1 / 2v2 for managers (main process). The game runs these events itself (draw, groups, playoffs,
 * prizes, titles); this plugin only enters the club when the manager forgot to, and lets the board judge them.
 */
module.exports = function activate(ctx) {
  const store = ctx.store.define({ version: 1, defaults: D.newData });
  const L = (name) => ctx.game.get("league", name);
  const fn = (name) => (typeof L(name) === "function" ? L(name) : null);
  const g = {
    effRating: fn("effRating"),
    boardExpect: fn("boardExpect"),
    OPEN_TARGET: (() => {
      const t = L("OPEN_TARGET");
      return t && typeof t === "object" ? t : null;
    })(),
  };
  const isManager = (state) => !!state && ctx.game.careerType(state) === "manager";

  const lang = () => {
    try {
      const i18n = ctx.game.get("main", "I18N");
      return (i18n && i18n.getLanguage && i18n.getLanguage()) || "en";
    } catch (e) {
      return "en";
    }
  };
  const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
  function say(text, vars) {
    if (typeof ctx.t === "function") return ctx.t(text, vars, lang()); // the game's language, as the kernel's
    if (lang() === "de") return fill(text.de, vars);
    const tl = fn("tl");
    try {
      if (tl) return tl(text.en, vars || {});
    } catch (e) {
      /* below */
    }
    return fill(text.en, vars);
  }
  function mail(state, title, body) {
    const push = fn("pushInbox");
    if (!push) return;
    try {
      push(state, { type: "duels", title, body });
    } catch (e) {
      ctx.log.warn("inbox:", e);
    }
  }
  const place = (n) => {
    if (lang() === "de") return `${n}.`;
    try {
      return fn("ordinal") ? fn("ordinal")(n) : String(n);
    } catch (e) {
      return String(n);
    }
  };
  const names = (state, ids) =>
    ids
      .map((id) => ((state.players || []).find((p) => p && p.id === id) || {}).name || "?")
      .join(say({ de: " und ", en: " and " }));

  // entries: before the game draws an Open of the club's region
  if (ctx.hooks.has("league:drawDuelOpen")) {
    ctx.hooks.before("league:drawDuelOpen", (state, event) => {
      if (!isManager(state) || ctx.settings.get("autoEnter", state) === false) return;
      try {
        const ids = D.autoEnter(state, store.get(state), event, g);
        if (ids) {
          ctx.log.info(`${event.name}: the staff entered ${ids.join(", ")}`);
          mail(state, say(D.TEXT.enteredTitle, { event: event.name }), say(D.TEXT.enteredBody, { event: event.name, names: names(state, ids) }));
        }
      } catch (e) {
        ctx.log.error("auto entry failed:", e);
      }
    });
  } else ctx.log.warn("game function drawDuelOpen not found: no automatic 1v1/2v2 entries");

  // the board: after the game's daily 1v1/2v2 pass
  if (ctx.hooks.has("league:progressDuels")) {
    ctx.hooks.after("league:progressDuels", (_r, args) => {
      const state = args[0];
      if (!isManager(state) || ctx.settings.get("board", state) === false) return;
      try {
        for (const j of D.judge(state, store.get(state), g)) {
          const delta = D.PRESSURE[j.kind];
          state.boardPressure = Math.max(0, (Number(state.boardPressure) || 0) + delta);
          const vars = { event: j.event.name, target: j.target, place: place(j.place) };
          const t = j.kind === "met" ? [D.TEXT.metTitle, D.TEXT.metBody] : j.kind === "missed" ? [D.TEXT.missedTitle, D.TEXT.missedBody] : [D.TEXT.worldsTitle, D.TEXT.worldsBody];
          mail(state, say(t[0], vars), say(t[1], vars));
        }
      } catch (e) {
        ctx.log.error("board judgement failed:", e);
      }
    });
  } else ctx.log.warn("game function progressDuels not found: the board does not judge the 1v1/2v2");

  if (ctx.hooks.has("engine:boardDetail")) {
    ctx.hooks.after("engine:boardDetail", (d, args) => {
      const state = args[0];
      if (!d || !d.continental || !Array.isArray(d.continental.events) || !isManager(state) || ctx.settings.get("board", state) === false) return d;
      try {
        for (const row of D.boardRows(state, store.get(state), g)) d.continental.events.push(row);
      } catch (e) {
        ctx.log.warn("board rows:", e);
      }
      return d;
    });
  }
};
