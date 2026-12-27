"use strict";

/**
 * What the player's team mates drive: a preset of yours for each of them, or one for the whole team (model.js "crew").
 *
 * On its way into a match a team mate's car passes the game's botCarFor (every kind of match does: career, series,
 * cups, ranked, matches with friends). There the preset goes over the car the game chose, and the car is locked so the
 * pro look the game draws just before the start does not take its place. What the match file cannot say (a topper, an
 * antenna, a decal of your own, exact colours) our plugin in Rocket League puts on by the player's name.
 */

const model = require("./model");

/** cars built longer apart than this belong to two matches */
const GAP_MS = 4000;

module.exports = function mates(ctx, api) {
  /** the looks of the match being built: name -> { name, also, code, wrap } */
  let looks = new Map();
  let last = 0;
  let timer = null;
  let told = 0; // how many looks the plugin has now

  const sideTeam = (state) => {
    try {
      const fx = (state.fixtures || []).find((f) => f && f.id === state.pendingMatch) || state.pendingMatch;
      const side = ctx.game.get("league", "userSideId");
      return fx && typeof fx === "object" && typeof side === "function" ? side(state, fx) : null;
    } catch (e) {
      return null;
    }
  };

  /** the preset a player drives in a match on the user's side, or null */
  function presetFor(state, player, club) {
    if (!api.isCareer(state) || !player || player.id == null || player.id === state.userPlayerId) return null;
    const data = api.dataOf(state);
    if (!data || !data.crew) return null;
    // somebody the ranked search put beside you is no team mate; a road to the top has mates without a club
    const mine = player.teamId != null && player.teamId === state.userTeamId;
    if (!mine && !(club && player.teamId == null && club.id !== state.userTeamId && club.id === sideTeam(state))) return null;
    return model.crewPreset(data, player.id);
  }

  function dress(car, args) {
    const [player, team, , club] = args;
    const state = ctx.game.state();
    const now = Date.now();
    if (now - last > GAP_MS) {
      looks = new Map();
      if (told) soon(); // nobody may be left who drives a preset: the plugin forgets the last match's
    }
    last = now;
    const preset = presetFor(state, player, club);
    if (!preset || !car || typeof car !== "object") return car;
    const cat = api.cat();
    if (!cat) return car;
    const side = Number(team) === 1 ? "orange" : "blue";
    const clubKit = ctx.settings.get("clubKit", state) === true;
    if (car.type === "rlbot") car.livery = model.crewLivery(car.livery, preset, { cat, side, clubKit, wrapFits: api.wrapFits });
    const { code, wrap } = api.crewCode(preset, clubKit ? car.livery : null, car.livery && car.livery.carId);
    looks.set(String(car.name || player.name), { name: String(car.name || ""), also: String(player.name || ""), code, wrap });
    soon();
    return car;
  }
  function soon() {
    clearTimeout(timer);
    timer = setTimeout(send, 250);
    if (timer.unref) timer.unref();
  }
  function send() {
    const list = [...looks.values()];
    told = list.length;
    const state = ctx.game.state();
    api.send({ list }, state && state.pendingMatch != null && typeof state.pendingMatch !== "object" ? state.pendingMatch : null);
    if (list.length) ctx.log.info(`your presets on ${list.length} team mate(s): ${list.map((x) => x.also || x.name).join(", ")}`);
  }

  if (ctx.hooks.has("main:botCarFor")) {
    // before every other plugin's: the bots' plugin copies the car it gets for its own bots
    ctx.hooks.after("main:botCarFor", (car, args) => {
      try {
        return dress(car, args);
      } catch (e) {
        ctx.log.warn("a team mate's car stays as it was:", e);
        return car;
      }
    }, { priority: -50 });
  } else ctx.log.warn("main:botCarFor not found: team mates drive their own cars");

  /** the squad for the window: everybody of the club but you */
  function squad(state) {
    const team = (state.teams || []).find((t) => t && t.id === state.userTeamId);
    const ids = new Set((team && team.playerIds) || []);
    return (state.players || [])
      .filter((p) => p && ids.has(p.id) && p.id !== state.userPlayerId)
      .map((p) => ({ id: p.id, name: String(p.name || "?"), starter: ((team && team.lineup) || []).includes(p.id) }))
      .sort((a, b) => Number(b.starter) - Number(a.starter) || a.name.localeCompare(b.name));
  }

  return { presetFor, squad, dress, send, looks: () => (Date.now() - last < 30 * 60 * 1000 ? [...looks.values()] : []) };
};
