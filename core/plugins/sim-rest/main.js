// @ts-check
"use strict";

/**
 * Sim the rest (main process).
 *
 * While a career game is live in Rocket League, the match screen can hand the rest of it to the game's own match
 * model:
 *   1. the score, the clock and everyone's scoreboard are read from the match (read_live.py, see there);
 *   2. the rest is played with the game's model (league: simModel.rates, simCars, poisson - the same rates the
 *      game uses for a whole simulated game), scaled to the time left; level at the end goes to overtime;
 *   3. the career plugin in Rocket League is told to stop capturing (rlcareer_disarm), the match is left
 *      (unreal_command "disconnect"), and the result goes through the game's own result path
 *      (tryApplyResultFile, which reads readMatchResult: we answer that read once with our result).
 * The series then carries on, or ends, exactly as after a game played to the end.
 *
 * The pause menu of our BakkesMod plugin offers the same without leaving Rocket League ("match-result" events, bm.js):
 * "Sim the rest" sends the match as it stands, so nothing has to be read, and "Set result" a score and everybody's
 * goals, assists and saves entered by hand. Both go the way above; the plugin gets a short answer.
 */

const path = require("path");
const fs = require("fs");
const logic = require("./logic");
const reader = require("./reader");


/** @param {string} code */
const fail = (code) => new Error("simrest:" + code);

/** @param {any} ctx */
module.exports = function activate(ctx) {
  const store = ctx.store.define({ version: 1, defaults: () => ({ count: 0, last: null }) });
  const main = (/** @type {string} */ name) => ctx.game.get("main", name);
  const league = (/** @type {string} */ name) => ctx.game.get("league", name);
  const enabled = () => {
    try {
      return ctx.settings.get("enabled") !== false;
    } catch (e) {
      return true;
    }
  };
  const undo = [];

  // ---- the result reader: answers the game's result read once, with our result ----
  /** @type {any} */
  let handOver = null;
  if (typeof main("readMatchResult") === "function") {
    ctx.hooks.around("main:readMatchResult", (/** @type {Function} */ next, /** @type {any[]} */ ...args) =>
      handOver ? handOver : next(...args)
    );
  } else {
    ctx.log.warn("readMatchResult not found: the rest of a game can't be simulated in this game version");
  }

  // The game locks window calls during a match. The core lets its own channel through and checks each
  // action: the three below are made for a running match ({ duringMatch: true }).

  /** The live career game, or an error code. */
  function liveFixture() {
    const state = ctx.game.state();
    if (!state || state.pendingMatch == null) throw fail("not-live");
    const status = main("matchStatus");
    if (!state.liveGame || !status || status.phase !== "inmatch") throw fail("not-started");
    const fixtureById = league("fixtureById");
    const fixture = typeof fixtureById === "function" ? fixtureById(state, state.pendingMatch) : null;
    if (!fixture || fixture.played) throw fail("not-live");
    if (fixture.spectating) throw fail("spectating");
    return { state, fixture };
  }

  /** Our side's and their side's goals per full game, from the game's own model. */
  function ratesFor(/** @type {any} */ state, /** @type {any} */ fixture) {
    const simModel = league("simModel");
    const simCars = league("simCars");
    const userSideId = league("userSideId");
    const sideLineup = league("sideLineup");
    const lineupFor = league("lineupFor");
    const teamById = league("teamById");
    if (!simModel || typeof simModel.rates !== "function" || ![simCars, userSideId, sideLineup, lineupFor, teamById].every((f) => typeof f === "function")) {
      throw fail("no-model");
    }
    const side = userSideId(state, fixture);
    if (side == null) throw fail("not-live");
    const home = fixture.homeId === side;
    // the line-ups the game itself uses for this game (applyUserResult builds them the same way)
    const ours = sideLineup(state, fixture).slice();
    if (!ours.includes(state.userPlayerId)) ours[0] = state.userPlayerId;
    const theirs = lineupFor(state, teamById(state, home ? fixture.awayId : fixture.homeId), fixture);
    const r = simModel.rates(simCars(state, home ? ours : theirs, fixture), simCars(state, home ? theirs : ours, fixture));
    const assisted = simModel.model && simModel.model.stats && Number(simModel.model.stats.assisted);
    return {
      ours: home ? r.home : r.away,
      theirs: home ? r.away : r.home,
      otShare: home ? r.share : 1 - r.share,
      assistRate: Number.isFinite(assisted) && assisted > 0 && assisted < 1 ? assisted : undefined,
    };
  }

  /** read_live.py with the game's own Python (it has RLBot's library) */
  const readLive = () => reader.readLive({ exe: pythonExe(), script: path.join(ctx.dir, "read_live.py"), log: ctx.log });

  function pythonExe() {
    const machine = main("machine");
    const candidates = [
      machine && machine.python && machine.python.exe,
      process.resourcesPath ? path.join(process.resourcesPath, "python", "python.exe") : null,
    ];
    return candidates.find((p) => typeof p === "string" && p && fs.existsSync(p)) || null;
  }

  const DURING_MATCH = { duringMatch: true };

  // What the game stands at now: shown before the player confirms.
  ctx.actions.register("peek", async () => {
    if (!enabled()) throw fail("off");
    liveFixture();
    const live = logic.readingFrom(await readLive());
    return { us: live.us, them: live.them, secondsLeft: live.secondsLeft, overtime: live.overtime };
  }, DURING_MATCH);

  let busy = false;
  /** a match with friends runs (or its series): its result is the co-op's alone */
  const withFriends = () => {
    try {
      const c = ctx.services.has("coop") ? ctx.services.get("coop") : null;
      return !!(c && ((typeof c.running === "function" && c.running()) || (typeof c.careerMatch === "function" && c.careerMatch())));
    } catch (e) {
      return false;
    }
  };
  /**
   * Ends the match in Rocket League with a result of ours. work(state, fixture) gives it: { result, players }.
   * @param {(state: any, fixture: any) => any} work @param {boolean} [entered] by hand, not simulated
   */
  async function submit(work, entered) {
    if (!enabled()) throw fail("off");
    if (busy) throw fail("busy");
    if (withFriends()) throw fail("coop");
    const { state, fixture } = liveFixture();
    const rconSend = main("rconSend");
    const apply = main("tryApplyResultFile");
    if (typeof rconSend !== "function" || typeof apply !== "function" || typeof main("readMatchResult") !== "function") throw fail("unsupported");
    busy = true;
    try {
      const { result, players } = await work(state, fixture);
      if (ctx.game.state() !== state || state.pendingMatch == null || String(state.pendingMatch) !== String(fixture.id)) throw fail("not-live");
      const gameNo = (fixture.games || []).length + 1;
      const file = logic.resultFile({
        matchId: state.pendingMatch,
        seqFloor: Math.max(state.matchResultAfter || 0, state.lastResultSeq || 0),
        now: Date.now(),
        result,
        players,
        entered,
      });

      // 1. the career plugin stops capturing, so leaving the match is not taken as quitting it
      try {
        await rconSend(["rcon_refresh_allowed", "rlcareer_disarm"], 2500);
      } catch (e) {
        throw fail("plugin-silent");
      }
      // 2. leave the match: the next game of the series loads from the menu, like after a finished game
      try {
        await rconSend(["rcon_refresh_allowed", 'unreal_command "disconnect"'], 2500);
      } catch (e) {
        ctx.log.warn("could not leave the match in Rocket League (the next game loads over it):", e);
      }
      // 3. the game's own result path
      let taken = false;
      handOver = file;
      try {
        taken = apply() === true;
      } finally {
        handOver = null;
      }
      if (!taken) throw fail("rejected");

      const data = store.get(state);
      data.count = (data.count || 0) + 1;
      data.last = { fixtureId: fixture.id, gameNo, from: result.from, final: [result.teamGoals, result.oppGoals], ot: result.overtime };
      ctx.log.info(
        (entered ? `game ${gameNo} entered by hand: ` : `game ${gameNo} simulated: ${result.from.us}-${result.from.them} with ${result.from.secondsLeft}s left -> `) +
          `${result.teamGoals}-${result.oppGoals}${result.overtime ? " (OT)" : ""}, ${players.length} scoreboard lines`
      );
      const snap = main("snapshot");
      let snapshot = null;
      try {
        snapshot = typeof snap === "function" ? snap() : null;
      } catch (e) {
        snapshot = null;
      }
      return { fixtureId: fixture.id, gameNo, from: result.from, final: [result.teamGoals, result.oppGoals], overtime: result.overtime, snapshot };
    } finally {
      busy = false;
    }
  }

  /** the rest of a match that stands at `live`, played with the game's model @param {any} state @param {any} fixture @param {any} live */
  function playOn(state, fixture, live) {
    const poisson = league("poisson");
    if (typeof poisson !== "function") throw fail("no-model");
    const gameRand = main("rand");
    const rand = typeof gameRand === "function" ? gameRand : Math.random;
    const rk = fixture.rlcRanked && ctx.services.has("ranked") ? ctx.services.get("ranked") : null;
    const rates = logic.ratesBy(ratesFor(state, fixture), rk && typeof rk.chanceNow === "function" ? rk.chanceNow(state, fixture) : null);
    const result = logic.playRest(live, rates, poisson, rand);
    return { result, players: logic.scoreboardAfter(live.players, live.myTeam, { ours: result.teamGoals - live.us, theirs: result.oppGoals - live.them }, rand, rates.assistRate) };
  }

  ctx.actions.register("finish", () => submit(async (state, fixture) => {
    ratesFor(state, fixture); // before anything is read: this version of the game has the model
    // read again: what is simulated is what is on the pitch now
    return playOn(state, fixture, logic.readingFrom(await readLive()));
  }), DURING_MATCH);

  // ---- from the pause menu inside Rocket League
  /** the plugin's answer: taken, or why not */
  function answer(/** @type {any} */ match, /** @type {string} */ why) {
    const bm = ctx.services.has("bm-plugin") ? ctx.services.get("bm-plugin") : null;
    if (bm && typeof bm.send === "function") bm.send("match-result", { match, ok: !why, ...(why ? { why } : null) });
  }
  ctx.events.on("bm:match-result", async (/** @type {any} */ ev) => {
    if (!ev) return;
    try {
      const state = ctx.game.state();
      // an answer to another match (the menu stood open while the next one loaded) must not end this one
      if (!state || state.pendingMatch == null || String(state.pendingMatch) !== String(ev.match)) throw fail("not-live");
      const r = await submit((s, fixture) => (ev.action === "set" ? logic.enteredResult(ev) : playOn(s, fixture, logic.readingOf(ev))), ev.action === "set");
      answer(ev.match, "");
      ctx.ui.push("done", { how: ev.action, final: r.final, overtime: r.overtime, fixtureId: r.fixtureId });
    } catch (e) {
      const why = (/^simrest:([\w-]+)$/.exec(String(e && e.message)) || [])[1] || "failed";
      if (why === "failed") ctx.log.error("a result from the pause menu:", e);
      else ctx.log.info(`a result from the pause menu was not taken: ${why}`);
      answer(ev.match, why);
    }
  });

  ctx.services.provide("sim-rest", {
    /** what the pause menu may offer for this match: only one the player plays alone against bots, for the career */
    offers: (/** @type {any} */ state, /** @type {any} */ fixture) => {
      const ok = enabled() && !withFriends() && !!state && !!fixture && !fixture.played && !fixture.spectating && typeof main("readMatchResult") === "function" && typeof main("tryApplyResultFile") === "function";
      return { set: ok, sim: ok };
    },
  });

  // the last simulated game of the running series, for the match screen
  ctx.actions.register("last", () => {
    const state = ctx.game.state();
    if (!state || !ctx.store.has(state)) return null;
    const last = store.get(state).last;
    return last && state.pendingMatch != null && String(last.fixtureId) === String(state.pendingMatch) ? last : null;
  }, DURING_MATCH);

  return {
    deactivate() {
      for (const fn of undo.splice(0)) {
        try {
          fn();
        } catch (e) {
          /* best effort */
        }
      }
    },
  };
};
