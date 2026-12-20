"use strict";

const logic = require("./logic");
const texts = require("./texts");

/**
 * Club business (main process, manager careers only): weekly income of the buildings, bootcamp requests,
 * buying and answering for the window.
 */
module.exports = function activate(ctx) {
  const store = ctx.store.define({ version: 1, defaults: logic.defaults });
  const isManager = (state) => !!state && Array.isArray(state.teams) && ctx.game.careerType(state) === "manager";
  const fn = (scope, name) => {
    const f = ctx.game.get(scope, name);
    return typeof f === "function" ? f : null;
  };

  let warned = false;
  function ready() {
    const missing = ["pushInbox", "ledgerMine"].filter((n) => !fn("league", n));
    if (missing.length && !warned) {
      warned = true;
      ctx.log.warn(`game parts missing (${missing.join(", ")}): no mails or ledger lines`);
    }
    return true; // the buildings work without them, only quieter
  }
  // ctx.t in the game's language (the same I18N the kernel follows; named here so tests without a window get it too)
  const tr = typeof ctx.t === "function" ? (x, vars) => ctx.t(x, vars, lang()) : null;
  function lang() {
    try {
      const i18n = ctx.game.get("main", "I18N");
      return String((i18n && typeof i18n.getLanguage === "function" && i18n.getLanguage()) || "en").slice(0, 2);
    } catch (e) {
      return "en";
    }
  }

  const g = {
    moneyScale(state) {
      const real = fn("league", "realMoney");
      if (real ? real(state) : state.economy === "real") return 1;
      const scale = ctx.game.get("league", "FACILITY_LEGACY_SCALE"); // the game's own factor for facility prices
      return typeof scale === "number" && scale > 0 ? scale : 1;
    },
    ledger(state, team, kind, amount, note) {
      const f = fn("league", "ledgerMine");
      if (f) f(state, team, kind, amount, note);
    },
    text: (key, vars) => texts.text(key, vars, lang(), tr),
    money(v) {
      const f = fn("league", "fmtMoney");
      return f ? f(v) : "$" + Math.round(v);
    },
    date(iso) {
      const f = fn("league", "pressDate");
      try {
        return f ? f(iso) : iso;
      } catch (e) {
        return iso;
      }
    },
    mail(state, kind, vars, offerId) {
      const m = texts.mail(kind, vars, lang(), tr);
      const push = fn("league", "pushInbox");
      if (!m || !push) return;
      push(state, { type: "board", title: m.title, body: m.body, data: { clubBusiness: offerId != null ? { offer: offerId } : { kind } } });
    },
    closeMail(state, id) {
      for (const m of state.inbox || []) {
        if (m && m.data && m.data.clubBusiness && m.data.clubBusiness.offer === id) {
          m.resolved = true;
          m.unread = false;
        }
      }
    },
  };

  const opts = (state) => ({
    incomeScale: ctx.settings.get("incomeScale", state) || 100,
    studioFollowers: ctx.settings.get("studioFollowers", state) !== false,
    bootcampPerSeason: ctx.settings.get("bootcampPerSeason", state) ?? 3,
    mails: ctx.settings.get("rentMails", state) !== false,
  });

  function dataOf(state) {
    const data = store.get(state);
    if (!data.imported) {
      data.imported = true;
      const n = logic.importOld(state, data);
      if (n) ctx.log.info(`took over ${n} building(s) of the old club business addon`);
    }
    return data;
  }

  ctx.events.on("game:day-advanced", ({ state }) => {
    if (!isManager(state) || !ready()) return;
    if (!store.has(state) && !state.rlcBiz) return; // nothing built yet
    try {
      logic.tick(state, dataOf(state), g, opts(state));
    } catch (e) {
      ctx.log.error("club business failed for this day:", e);
    }
  });
  ctx.events.on("game:snapshot", ({ state, core }) => {
    if (!isManager(state) || !core) return;
    try {
      // only careers that use it get a box in the save
      if (!store.has(state) && !state.rlcBiz) {
        core.plugins[ctx.id] = logic.view(state, logic.defaults(), g, opts(state));
        return;
      }
      core.plugins[ctx.id] = logic.view(state, dataOf(state), g, opts(state));
    } catch (e) {
      ctx.log.error("club business view failed:", e);
    }
  });

  ctx.actions.register("buy", (key) => {
    const state = ctx.game.state();
    if (!isManager(state)) return { ok: false, error: "manager-only" };
    const res = logic.buy(state, dataOf(state), g, String(key || ""));
    if (res.ok) ctx.game.save();
    return res;
  });
  ctx.actions.register("answer", (p) => {
    const state = ctx.game.state();
    if (!isManager(state)) return { ok: false, error: "manager-only" };
    const res = logic.answer(state, dataOf(state), g, p && p.id, !!(p && p.yes), opts(state));
    if (res.ok) ctx.game.save();
    return res;
  });
};
