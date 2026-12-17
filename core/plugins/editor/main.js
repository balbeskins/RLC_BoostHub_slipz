"use strict";

const E = require("./logic");

/**
 * Editor (main process): the window asks for teams and players and changes one value at a time; every change is
 * saved at once. The game's own data is changed in place, the way the game keeps it (logic.applyPlayer).
 */
/** the reason the relations keep for a change in the editor (wellbeing shows it in plain words) */
const WHY_CHEM = "editor: set by hand";

module.exports = function activate(ctx) {
  const on = (state) => !!state && Array.isArray(state.players) && Array.isArray(state.teams) && ctx.game.runsFor(state) && ctx.settings.get("enabled") !== false;
  const current = () => {
    const state = ctx.game.state();
    if (!on(state)) throw new Error("editor:career");
    return state;
  };
  const isManager = (state) => ctx.game.careerType(state) === "manager";
  const saved = (r) => {
    if (r && r.ok && !ctx.game.matchRunning()) {
      try {
        ctx.game.save();
      } catch (e) {
        ctx.log.warn("could not save: " + e.message);
      }
    }
    return r;
  };
  const playerOut = (p) => ({
    id: p.id,
    name: p.name,
    teamId: p.teamId,
    isUser: !!p.isUser,
    retired: !!p.retired,
    rating: Number(p.rating) || 0,
    potential: Number(p.potential) || 0,
    age: Number(p.age) || 0,
    form: Number(p.form) || 0,
    morale: Math.round(Number(p.morale) || 0),
    followers: Math.round(Number(p.followers) || 0),
  });
  /** the user's team-mates with their chemistry with him (the relations both ways in ctx.career, -100..100) */
  const matesOut = (state) => {
    if (isManager(state)) return [];
    const uid = state.userPlayerId;
    return E.matesOf(state)
      .map((p) => ({ id: p.id, name: p.name, rating: Number(p.rating) || 0, chem: E.chemistry(ctx.career.score(uid, p.id), ctx.career.score(p.id, uid)) }))
      .sort((a, b) => b.rating - a.rating || a.name.localeCompare(b.name));
  };
  const teamOut = (t) => ({ id: t.id, name: t.name, abbrev: t.abbrev || null, budget: Math.round(Number(t.budget) || 0), followers: Math.round(Number(t.followers) || 0), players: (t.playerIds || []).length });

  ctx.actions.register("teams", () => {
    const state = current();
    const user = state.players.find((p) => p.id === state.userPlayerId);
    const teams = state.teams.filter((t) => t && !t.national && !t.duelSide).map(teamOut).sort((a, b) => a.name.localeCompare(b.name));
    return {
      ok: true,
      teams,
      own: user ? user.teamId : state.userTeamId,
      free: state.players.filter((p) => p && p.teamId === -1 && !p.retired).length,
      manager: isManager(state),
      wallet: state.wallet && typeof state.wallet.balance === "number" ? Math.round(state.wallet.balance) : null,
      user: user ? playerOut(user) : null,
      mates: matesOut(state),
      // "World plus" runs: its "My world" (your own orgs and staff) opens from here
      worldPlus: !!ctx.services.get("world-plus"),
    };
  });
  // ranked (player careers): your MMR per mode, set by hand (ranked's service does it, its data stays its own)
  const rankedSvc = () => (ctx.services.has("ranked") ? ctx.services.get("ranked") : null);
  ctx.actions.register("ranked", () => {
    const r = rankedSvc();
    return r && typeof r.userMmrs === "function" ? r.userMmrs() : null;
  });
  ctx.actions.register("rankedSet", (q) => {
    const r = rankedSvc();
    if (!r || typeof r.setUserMmr !== "function") return { ok: false };
    const out = r.setUserMmr(Number(q && q.mode), Number(q && q.mmr));
    return out ? { ok: true, ...out } : { ok: false };
  });
  ctx.actions.register("rankedRule", (q) => {
    const r = rankedSvc();
    if (!r || typeof r.setRule !== "function") return { ok: false };
    const v = r.setRule(String((q && q.key) || ""), Number(q && q.value));
    return v == null ? { ok: false } : { ok: true, value: v };
  });
  ctx.actions.register("players", (q) => {
    const state = current();
    const id = Number(q && q.teamId);
    const list = state.players.filter((p) => p && !p.retired && p.teamId === id).map(playerOut);
    return { ok: true, players: list.sort((a, b) => Number(b.isUser) - Number(a.isUser) || b.rating - a.rating || a.name.localeCompare(b.name)).slice(0, 200) };
  });
  /** players of every team (and free agents) by name: { players: [...with team] } */
  ctx.actions.register("search", (q) => {
    const state = current();
    const teamName = (id) => {
      const t = state.teams.find((x) => x && x.id === id);
      return t ? t.abbrev || t.name : null;
    };
    return { ok: true, players: E.search(state.players, String((q && q.q) || ""), 40).map((p) => Object.assign(playerOut(p), { team: p.teamId === -1 ? null : teamName(p.teamId) })) };
  });
  ctx.actions.register("set", (q) => {
    const state = current();
    const kind = q && q.kind;
    const field = String((q && q.field) || "");
    const v = E.valueFor(kind, field, q && q.value, { manager: isManager(state) });
    if (v == null) return { ok: false, error: "field" };
    if (kind === "player") {
      const p = state.players.find((x) => x && x.id === Number(q.id));
      if (!p) return { ok: false, error: "player" };
      E.applyPlayer(p, field, v);
      ctx.log.info(`editor: ${p.name} ${field} = ${v}`);
      return saved({ ok: true, player: playerOut(p) });
    }
    if (kind === "team") {
      const t = state.teams.find((x) => x && x.id === Number(q.id));
      if (!t) return { ok: false, error: "team" };
      t[field] = v;
      ctx.log.info(`editor: ${t.name} ${field} = ${v}`);
      return saved({ ok: true, team: teamOut(t) });
    }
    if (kind === "chem") {
      // both relations move (what the user thinks of the mate and the other way), so the average is the new value
      const mate = isManager(state) ? null : E.matesOf(state).find((x) => x.id === Number(q.id));
      if (!mate) return { ok: false, error: "mate" };
      const uid = state.userPlayerId;
      const a = ctx.career.score(uid, mate.id);
      const b = ctx.career.score(mate.id, uid);
      const [na, nb] = E.chemSplit(a, b, v);
      const step = (x) => Math.round(x * 10) / 10; // the relations keep one decimal
      ctx.career.relate(uid, mate.id, step(na - a), WHY_CHEM);
      ctx.career.relate(mate.id, uid, step(nb - b), WHY_CHEM);
      const chem = E.chemistry(ctx.career.score(uid, mate.id), ctx.career.score(mate.id, uid));
      ctx.log.info(`editor: chemistry with ${mate.name} = ${chem}`);
      return saved({ ok: true, mate: matesOut(state).find((x) => x.id === mate.id) || null });
    }
    if (kind === "wallet") {
      if (!state.wallet || typeof state.wallet !== "object") return { ok: false, error: "wallet" };
      state.wallet.balance = v;
      ctx.log.info(`editor: wallet = ${v}`);
      return saved({ ok: true, wallet: v });
    }
    return { ok: false, error: "kind" };
  });

  ctx.log.info("Editor ready");
};
