// @ts-check
"use strict";

/**
 * My Plugin (game logic). Keeps a small per-career record and shares it with the window.
 *
 * It does not keep its own list of teams or its own "history": it reads the career (state.teams) and writes notes
 * into the shared career memory (ctx.career.remember), so other plugins (Y posts, rivals, the career history)
 * can see them too. Build on ctx.career instead of duplicating what the career already knows.
 *
 * @param {import("../../types/boosthub").MainContext} ctx
 */
module.exports = function activate(ctx) {
  const store = ctx.store.define({
    version: 1,
    defaults: () => ({ matches: 0, days: 0, watched: /** @type {number[]} */ ([]) }),
  });

  ctx.events.on("game:day-advanced", ({ state }) => {
    store.get(state).days++;
  });

  ctx.events.on("game:match-finished", ({ state, ok }) => {
    if (!ok || !state) return;
    const data = store.get(state);
    data.matches++;
    const goal = ctx.settings.get("goal", state);
    if (data.matches === goal) {
      // one entry in the shared timeline, and one mail in the game's inbox
      ctx.career.remember({ type: "my-plugin.goal", text: `Reached ${goal} matches`, data: { goal } });
      // texts written into the save are plain strings: write them in the game's language (German with "ss")
      const de = ctx.game.language() === "de";
      ctx.career.mail({
        title: de ? `Ziel erreicht: ${goal} Matches` : `Goal reached: ${goal} matches`,
        body: de ? "Weiter so." : "Keep going.",
      });
    }
  });

  /** a team as the window needs it: plain and small */
  const teamView = (/** @type {any} */ t, /** @type {number[]} */ watched) => ({
    id: t.id,
    name: String(t.name || t.shortName || `#${t.id}`),
    watched: watched.includes(t.id),
  });

  ctx.ui.snapshot((state) => {
    const data = store.get(state);
    const own = state.userTeamId;
    return {
      matches: data.matches,
      days: data.days,
      goal: ctx.settings.get("goal", state),
      // at most 40 teams: the snapshot goes to the window often, keep it light
      teams: (Array.isArray(state.teams) ? state.teams : [])
        .filter((/** @type {any} */ t) => t && t.id !== own)
        .slice(0, 40)
        .map((/** @type {any} */ t) => teamView(t, data.watched)),
    };
  });

  // the window asks for the detail of one team (bigger data goes through actions, not the snapshot)
  ctx.actions.register("team", (/** @type {{ id: number }} */ p) => {
    const state = ctx.game.state();
    const team = ctx.career.team(state, p && p.id);
    if (!team) return null;
    const players = (state.players || []).filter((/** @type {any} */ x) => x.teamId === team.id && !x.retired);
    return {
      ...teamView(team, store.get(state).watched),
      players: players.map((/** @type {any} */ x) => ({ id: x.id, name: String(x.name || ""), rating: Number(x.rating) || 0 })),
      notes: ctx.career.memory({ type: "my-plugin.note", team: team.id, limit: 5 }).map((e) => ({ date: e.date, text: e.text })),
    };
  });

  ctx.actions.register("watch", (/** @type {{ id: number, on: boolean }} */ p) => {
    const state = ctx.game.state();
    const data = store.get(state);
    data.watched = data.watched.filter((id) => id !== p.id);
    if (p.on) {
      data.watched.push(p.id);
      ctx.career.remember({ type: "my-plugin.note", text: "Started watching this team", teams: [p.id] });
    }
    return true;
  });
};
