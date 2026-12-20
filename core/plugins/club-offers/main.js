"use strict";

const logic = require("./logic");
const texts = require("./texts");

/**
 * Club offers (main process, manager careers only).
 * Runs after every game day; the window asks for the offers through the snapshot and answers with actions.
 */
module.exports = function activate(ctx) {
  const store = ctx.store.define({ version: 1, defaults: logic.defaults });
  const isManager = (state) => !!state && Array.isArray(state.teams) && ctx.game.careerType(state) === "manager";

  // ---- the game's functions this plugin uses (engine/league.js and main.js) ---------------------
  const league = (name) => ctx.game.get("league", name);
  const fn = (scope, name) => {
    const f = ctx.game.get(scope, name);
    return typeof f === "function" ? f : null;
  };
  const NEEDED = ["transferWindow", "pushInbox", "completeTransfer", "teamStrength", "autoLineup"];
  let missing = null;
  function ready() {
    if (missing === null) {
      missing = NEEDED.filter((n) => !fn("league", n));
      if (missing.length) ctx.log.warn(`game parts missing, club offers are off: ${missing.join(", ")}`);
    }
    return missing.length === 0;
  }
  function lang() {
    try {
      const i18n = ctx.game.get("main", "I18N");
      const l = i18n && typeof i18n.getLanguage === "function" ? i18n.getLanguage() : "en";
      return String(l || "en").slice(0, 2);
    } catch (e) {
      return "en";
    }
  }

  const g = {
    strength(state, team) {
      const ts = fn("league", "teamStrength");
      const al = fn("league", "autoLineup");
      if (ts && al) return ts(state, al(state, team));
      const r = team.playerIds.map((id) => (state.players || []).find((p) => p.id === id)).filter(Boolean).map((p) => p.rating || 0).sort((a, b) => b - a).slice(0, 3);
      return r.length ? r.reduce((a, b) => a + b, 0) / r.length : 0;
    },
    lineup(state, team) {
      const al = fn("league", "autoLineup");
      return al ? al(state, team) : team.playerIds.slice(0, 3);
    },
    rating(p) {
      const er = fn("league", "effRating");
      return er ? er(p) : p.rating || 0;
    },
    transferWindow(state) {
      const tw = fn("league", "transferWindow");
      return tw ? tw(state) : null;
    },
    isUserFixture(state, f) {
      const u = fn("league", "isUserFixture");
      return u ? u(state, f) : f.homeId === state.userTeamId || f.awayId === state.userTeamId;
    },
    boardTarget(state) {
      const b = fn("league", "boardTargetFor");
      return b ? b(state) : state.boardTarget;
    },
    boardExpect(state) {
      const b = fn("league", "computeBoardExpect");
      if (!b) return state.boardExpect;
      let real = null;
      try {
        const realOf = fn("main", "realOf");
        real = realOf ? realOf(state) : null;
      } catch (e) {
        real = null;
      }
      return b(state, real);
    },
    transfer(state, player, from, to) {
      fn("league", "completeTransfer")(state, player, from, to, 0, null, null, null);
    },
    moveRegion(state, region) {
      const move = fn("league", "moveCareerRegion");
      if (!move) return;
      const had = "careerMove" in state;
      move(state, region); // the game's own region switch: Opens not started yet are drawn again
      if (!had) delete state.careerMove; // (a player-career field it creates on the way)
    },
    get ROSTER_MAX() {
      return league("ROSTER_MAX");
    },
    get TRUST_START() {
      return league("TRUST_START");
    },
    money(v) {
      const f = fn("league", "fmtMoney");
      return f ? f(v) : "$" + Math.round(v);
    },
    mail(state, kind, vars) {
      const m = texts.mail(kind, vars, lang(), typeof ctx.t === "function" ? (x, v) => ctx.t(x, v, lang()) : null);
      const push = fn("league", "pushInbox");
      if (m && push) push(state, { type: "board", title: m.title, body: m.body, data: { clubOffers: kind } });
    },
  };

  const opts = (state) => ({
    enabled: ctx.settings.get("enabled", state) !== false,
    sackOffers: ctx.settings.get("sackOffers", state) !== false,
    amount: ctx.settings.get("amount", state) || "normal",
    offerDays: ctx.settings.get("offerDays", state) || 8,
    bigClubsNeedTitle: ctx.settings.get("bigClubsNeedTitle", state) !== false,
  });

  function dataOf(state) {
    const data = store.get(state);
    if (!data.imported) {
      data.imported = true;
      if (logic.importOld(state, data)) ctx.log.info("took over the reputation and history of the old club offers addon");
    }
    return data;
  }

  function tick(state) {
    if (!isManager(state) || !ready()) return;
    try {
      logic.tick(state, dataOf(state), g, opts(state));
    } catch (e) {
      ctx.log.error("club offers failed for this day:", e);
    }
  }

  ctx.events.on("game:day-advanced", ({ state }) => tick(state));
  ctx.events.on("game:career-loaded", ({ state }) => tick(state));
  ctx.events.on("game:snapshot", ({ state, core }) => {
    if (!isManager(state) || !core) return;
    try {
      const data = dataOf(state);
      // sacked: the calendar stops, so the new-start offers are made as soon as the window asks
      if (state.sacked && !data.sackDone && ready()) logic.tick(state, data, g, opts(state));
      core.plugins[ctx.id] = logic.view(state, data, g);
    } catch (e) {
      ctx.log.error("club offers view failed:", e);
    }
  });

  ctx.actions.register("accept", (id) => {
    const state = ctx.game.state();
    if (!isManager(state)) return { ok: false, error: "manager-only" };
    if (!ready()) return { ok: false, error: "game" };
    const res = logic.accept(state, dataOf(state), g, id);
    if (res.ok) {
      ctx.log.info(`new club: ${res.move.from} -> ${res.move.to} (${res.move.reason})`);
      ctx.events.emit("club-offers:moved", { state, ...res.move });
      ctx.game.save();
    }
    return { ok: res.ok, error: res.error || null, club: res.club || null };
  });
  ctx.actions.register("decline", (id) => {
    const state = ctx.game.state();
    if (!isManager(state)) return { ok: false, error: "manager-only" };
    const res = logic.decline(state, dataOf(state), id == null ? null : id);
    ctx.game.save();
    return res;
  });
  ctx.actions.register("view", () => {
    const state = ctx.game.state();
    return isManager(state) ? logic.view(state, dataOf(state), g) : null;
  });
};
