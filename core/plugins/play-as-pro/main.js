"use strict";

/**
 * Play as a pro (main process): a new player career starts as one of the real pros of the chosen club.
 *
 * The new-career screen tells us the pick ("pick" action) before the career is made. Then:
 *   engine:generateLeague      the game makes the career; the pick is armed for exactly this call
 *   league:startPlayerCareer   right after the game set up the player career, the pro becomes you,
 *                              so the coach's welcome (in his three or on the bench) is written for the pro
 * Without startPlayerCareer the swap happens after generateLeague and the welcome is written again
 * (league:welcomeBody, league:managerPick).
 */
const logic = require("./logic");

module.exports = function activate(ctx) {
  const store = ctx.store.define({ version: 1, defaults: () => ({ pro: null }) });

  /** what the new-career screen picked: { club, name } or null */
  let pending = null;
  /** the pick of the career being made right now */
  let armed = null;

  ctx.actions.register("pick", (q) => {
    pending = q && q.name ? { club: String(q.club || ""), name: String(q.name) } : null;
    return { ok: true, pick: pending };
  });
  // another career opened (or this one is done): an old pick must never reach a later new career
  ctx.events.on("game:career-loaded", () => {
    pending = null;
  });

  function swap(state, late) {
    const pick = armed;
    armed = null;
    const r = logic.becomePro(state, pick.name);
    if (!r.ok) {
      ctx.log.warn(`could not start as ${pick.name}: ${r.why}. The career keeps the new player.`);
      return;
    }
    if (late) rewriteWelcome(state, r.pro);
    store.get(state).pro = { id: r.pro.id, name: r.pro.name, since: state.currentDate || null, avatar: false };
    ctx.log.info(`new career as ${r.pro.name} (${pick.club})`);
  }

  function rewriteWelcome(state, pro) {
    try {
      const body = ctx.game.get("league", "welcomeBody");
      const pickXI = ctx.game.get("league", "managerPick");
      const mail = (state.inbox || []).find((m) => m && m.type === "welcome");
      if (mail && typeof body === "function" && typeof pickXI === "function") mail.body = body(state, pickXI(state).includes(pro.id));
    } catch (e) {
      ctx.log.debug("welcome kept: " + e.message);
    }
  }

  if (!ctx.hooks.has("engine:generateLeague")) {
    ctx.log.warn("engine:generateLeague not found: careers start with a new player");
    return {};
  }
  ctx.hooks.around("engine:generateLeague", (next, opts, ...rest) => {
    const pick = pending;
    pending = null;
    armed = pick && opts && opts.mode === "player" && (!pick.club || logic.sameName(opts.teamName, pick.club)) ? pick : null;
    try {
      const state = next(opts, ...rest);
      if (armed && state) swap(state, true);
      return state;
    } finally {
      armed = null;
    }
    // a new career is made while the last one (maybe a manager career) is still loaded: no career check here,
    // the hook itself only acts on new player careers (opts.mode)
  }, { anyCareer: true });
  if (ctx.hooks.has("league:startPlayerCareer")) {
    ctx.hooks.after("league:startPlayerCareer", (_result, args) => {
      if (armed && args[0]) swap(args[0], false);
    }, { anyCareer: true });
  }

  // the game window puts the pro's photo on your profile once, then says so
  ctx.events.on("game:snapshot", ({ state, core }) => {
    if (!state || !core || !core.plugins || state.mode !== "player" || !store.has(state)) return;
    const pro = store.get(state).pro;
    if (pro) core.plugins[ctx.id] = { name: pro.name, avatarPending: !pro.avatar && ctx.settings.get("avatar") !== false };
  });
  ctx.actions.register("avatar-done", () => {
    const state = ctx.game.state();
    if (state && store.has(state) && store.get(state).pro) store.get(state).pro.avatar = true;
    return { ok: true };
  });

  // a career started with an older "play as a pro" mod: its profile picture was handled there
  ctx.events.on("game:career-loaded", ({ state }) => {
    const old = state && state.hubPlusData && state.hubPlusData["play-as-pro"] && state.hubPlusData["play-as-pro"].pro;
    if (!old || !old.name || store.has(state)) return;
    const me = (state.players || []).find((p) => p && p.id === state.userPlayerId);
    if (!me || !logic.sameName(me.name, old.name)) return;
    store.get(state).pro = { id: me.id, name: me.name, since: old.since || null, avatar: !!old.avatar };
  });

  return {};
};
