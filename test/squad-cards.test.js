"use strict";

/**
 * Squad cards: the tier rules (core/plugins/squad-cards/model.js) alone, then the main part in a kernel with a
 * small stand-in game: what the window gets with the snapshot (tiers, chemistry, the match strength).
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const M = require("../core/plugins/squad-cards/model");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { GameAdapter } = require("../core/game/adapter");

const PLUGIN_DIR = path.join(__dirname, "..", "core", "plugins", "squad-cards");

// ------------------------------------------------------------------ the rules

const when = { year: 2026, season: 1 };
const played = { games: 10 };

test("squad cards: PRO by default, ELITE from form +3", () => {
  assert.equal(M.tierOf({ form: 0, season: played }, when).tier, "pro");
  assert.equal(M.tierOf({ form: 2, season: played }, when).tier, "pro");
  assert.deepEqual(M.tierOf({ form: 3, season: played }, when), { tier: "elite", why: "form" });
  assert.equal(M.tierOf({ form: -5, season: played }, when).tier, "pro");
});

test("squad cards: SIGNATURE for an award or a big title of this season, not for a regional title", () => {
  // the whole squad gets the regional title, the bench too: it does not make a signature card
  assert.equal(M.tierOf({ form: 0, season: played, titles: [{ k: "regional_champion", y: 2026 }] }, when).tier, "pro");
  assert.deepEqual(M.tierOf({ form: 0, season: played, titles: [{ k: "major_champion", y: 2026 }] }, when), { tier: "signature", why: "major_champion" });
  // last season's title, imported history (with an id) and a title without games of his own do not count
  assert.equal(M.tierOf({ form: 0, season: played, titles: [{ k: "major_champion", y: 2025 }] }, when).tier, "pro");
  assert.equal(M.tierOf({ form: 0, season: played, titles: [{ k: "worlds_champion", y: 2026, id: "RLCS_2026_Worlds" }] }, when).tier, "pro");
  assert.equal(M.tierOf({ form: 0, season: { games: 0 }, titles: [{ k: "major_champion", y: 2026 }] }, when).tier, "pro");
  // an award of this season (the game's event MVP) beats form
  assert.deepEqual(M.tierOf({ form: 5, season: played, awards: [{ kind: "mvp", season: 1 }] }, when), { tier: "signature", why: "award:mvp" });
  assert.equal(M.tierOf({ form: 0, season: played, awards: [{ kind: "mvp", season: 0 }] }, when).tier, "pro");
});

test("squad cards: the game's morale step, chemistry and the gauges", () => {
  assert.deepEqual([90, 80, 79, 65, 64, 45, 44, 30, 29, 0].map(M.moraleMod), [2, 2, 1, 1, 0, 0, -2, -2, -4, -4]);
  assert.equal(M.chemistry(13, 28.5), 20.8);
  assert.equal(M.chemTier(20.8), "good");
  assert.equal(M.pairKey(42, 3), "3-42");
  assert.equal(M.pairKey(3, 42), "3-42");
  assert.equal(M.formFill(-5), 0);
  assert.equal(M.formFill(5), 1);
  assert.equal(M.moraleFill(72), 0.72);
  assert.equal(M.partKey("fatigue"), "condition");
  assert.equal(M.partKey("team mood"), "teamMood");
  assert.equal(M.partKey("chemistry"), "chemistry");
  assert.equal(M.isPro({ contractSeasons: 2 }, { id: 1 }), true);
  assert.equal(M.isPro({ contractSeasons: 0 }, { id: 1 }), false);
  assert.equal(M.isPro({ contractSeasons: 2, freeAgent: true }, { id: 1 }), false);
  assert.equal(M.isPro({ isUser: true }, { id: 1 }), true);
  assert.equal(M.seasonYearOf({ events: [{ kind: "worlds", endDate: "2026-09-10" }], currentDate: "2025-11-01" }), 2026);
});

// ------------------------------------------------------------------ in a kernel with a stand-in game

function fakeGame(state) {
  const sandbox = vm.createContext({});
  vm.runInContext(
    `
    var state = null;
    function moraleMod(p) { var m = p.morale; return m >= 80 ? 2 : m >= 65 ? 1 : m >= 45 ? 0 : m >= 30 ? -2 : -4; }
    function matchRating(p) { return Math.max(40, Math.min(99, p.rating + (p.form || 0) + moraleMod(p))); }
    function lineupFor(s, team, fx) { return team.lineup; }
    function seasonYear(s) { return 2026; }
  `,
    sandbox
  );
  const run = (code, v) => {
    sandbox.__v = v;
    return vm.runInContext(code, sandbox);
  };
  run("state = JSON.parse(__v)", JSON.stringify(state));
  return { run, state: () => sandbox.state };
}

function boot(game) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-squad-cards-"));
  const builtin = path.join(base, "builtin");
  fs.cpSync(PLUGIN_DIR, path.join(builtin, "squad-cards"), { recursive: true });
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger, pluginDirs: [{ path: builtin, source: "builtin" }] });
  new GameAdapter({ kernel, scopes: { main: game.run, league: game.run, titles: game.run }, engine: {}, logger: logger.child("game") }).attach();
  kernel.start();
  const p = kernel.plugins.get("squad-cards");
  assert.equal(p.status, "active", p.problems.join("; "));
  kernel.events.emit("game:career-loaded", { state: game.state(), type: "player" });
  return kernel;
}

function snapshotOf(kernel, state) {
  const core = { plugins: {} };
  kernel.events.emit("game:snapshot", { state, snapshot: {}, core });
  return core.plugins["squad-cards"];
}

function playerCareer() {
  return {
    mode: "player",
    season: 1,
    currentDate: "2026-02-20",
    userTeamId: 10,
    userPlayerId: 3,
    teams: [
      { id: 10, name: "GHT", abbrev: "GHT", playerIds: [40, 41, 42, 43, 3], lineup: [3, 41, 42] },
      { id: 0, name: "Team Vitality", abbrev: "VIT", playerIds: [50, 51, 52], lineup: [50, 51, 52] },
    ],
    players: [
      { id: 3, name: "ikwy", teamId: 10, rating: 74, form: 5, morale: 72, isUser: true, contractSeasons: 3, season: { games: 41 }, awards: [{ kind: "mvp", season: 1 }] },
      { id: 40, name: "tms", teamId: 10, rating: 70, form: 0, morale: 26, contractSeasons: 2, season: { games: 0 }, titles: [{ k: "regional_champion", y: 2026 }] },
      { id: 41, name: "Hyderr", teamId: 10, rating: 74, form: 5, morale: 94, contractSeasons: 2, season: { games: 41 } },
      { id: 42, name: "Gramma", teamId: 10, rating: 74, form: 5, morale: 94, contractSeasons: 2, season: { games: 41 } },
      { id: 43, name: "Jyzz", teamId: 10, rating: 58, form: 0, morale: 26, contractSeasons: 1, season: { games: 0 } },
      { id: 50, name: "A", teamId: 0, rating: 84, form: 1, morale: 70 },
      { id: 51, name: "B", teamId: 0, rating: 84, form: 1, morale: 70 },
      { id: 52, name: "C", teamId: 0, rating: 84, form: 1, morale: 70 },
    ],
    fixtures: [
      { id: 2, homeId: 0, awayId: 10, date: "2026-02-23", played: false, bestOf: 5 },
      { id: 1, homeId: 10, awayId: 0, date: "2026-02-10", played: true, bestOf: 5 },
    ],
  };
}

test("squad cards: the window gets tiers, chemistry and the match strength", () => {
  const game = fakeGame(playerCareer());
  const kernel = boot(game);
  const state = game.state();
  kernel.career.relate(3, 41, 13, "test");
  kernel.career.relate(41, 3, 28.5, "test");
  kernel.career.relate(41, 42, 60, "test");
  kernel.career.relate(42, 41, 40, "test");

  const v = snapshotOf(kernel, state);
  assert.equal(v.on, true);
  assert.equal(v.userId, 3);
  assert.equal(v.players[3].tier, "signature", "the user's event MVP");
  assert.equal(v.players[41].tier, "elite");
  assert.equal(v.players[40].tier, "pro", "the regional title alone is no signature");
  assert.equal(v.players[41].chem, 20.8);
  assert.equal(v.players[3].chem, null, "no chemistry with himself");
  assert.equal(v.players[41].pro, true);
  assert.deepEqual(v.players[41].cond, { fitness: 100, mind: 70, fatigue: 0 });
  assert.equal(v.pairs["41-42"], 50);
  assert.equal(v.pairs["3-41"], 20.8);
  assert.equal(Object.keys(v.pairs).length, 10, "every pair of five");

  // the next series (not the played one), both line-ups through the game's matchRating
  assert.equal(v.match.date, "2026-02-23");
  assert.equal(v.match.opp.abbrev, "VIT");
  assert.deepEqual(Array.from(v.match.us.ids), [3, 41, 42]);
  assert.equal(v.match.us.rating, 74);
  assert.equal(v.match.us.total, Math.round(((74 + 5 + 1 + (74 + 5 + 2) * 2) / 3) * 10) / 10);
  assert.equal(v.match.us.parts.form, 5);
  assert.equal(v.match.them.total, 86);

  // switched off: nothing for the window
  kernel.settings.set("squad-cards", "enabled", false);
  assert.equal(snapshotOf(kernel, state).on, false);
  kernel.stop();
});
