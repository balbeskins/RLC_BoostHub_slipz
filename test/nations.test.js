"use strict";

// National teams: real players of nations the game lacks join every career once, as free agents with their nation;
// the nation's team is registered the game's way.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { validateManifest } = require("../core/kernel/manifest");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { objectTarget } = require("../core/kernel/hooks");
const N = require("../core/plugins/nations/logic");

const PLUGIN_DIR = path.join(__dirname, "..", "core", "plugins", "nations");

test("nations: the list is valid; Czech Republic with its real players", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "plugin.json"), "utf8"));
  assert.deepEqual(validateManifest(raw).errors, []);
  const d = N.read(require("../core/plugins/nations/nations.json"));
  assert.deepEqual(d.warnings, []);
  assert.deepEqual(d.nations, ["Czech Republic"]);
  assert.ok(["syracks", "Lauty", "Nalmon", "šedou", "Aiipa"].every((n) => d.players.some((p) => p.name === n)));
  assert.ok(d.players.length >= 3, "enough for a team of three");
  // nobody twice: a player with the same name (any case) or the mark counts as there
  assert.deepEqual(N.missing([{ name: "SYRACKS" }, { name: "renamed", rlcNation: "lauty" }], d.players).map((p) => p.name).slice(0, 2), ["Nalmon", "šedou"]);
});

test("nations: they join a career once, as free agents of their nation; the nation's team is registered", () => {
  const state = { mode: "player", season: 1, currentDate: "2026-01-10", userPlayerId: 1, teams: [], intl: { nations: [] }, players: [{ id: 1, name: "ikwy", isUser: true, teamId: 10, rating: 74 }] };
  const league = {
    makePlayer: (rand, used, o) => ({ id: o.id, name: o.name + "?", teamId: o.teamId, age: o.age, rating: o.rating, nation: "Somewhere", potential: o.rating - 3, followers: 10 }),
    usedNamesSet: (s) => new Set(s.players.map((p) => p.name)),
    nationTeamFor: (s, nation) => s.intl.nations.find((n) => n.nation === nation) || (s.intl.nations.push({ id: 90000 + s.intl.nations.length, national: true, nation, name: nation }), s.intl.nations[s.intl.nations.length - 1]),
  };
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-nations-"));
  fs.cpSync(PLUGIN_DIR, path.join(base, "builtin", "nations"), { recursive: true });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger: new Logger({ console: false }), pluginDirs: [{ path: path.join(base, "builtin"), source: "builtin" }] });
  kernel.game = { state: () => state, careerType: () => "player", save: () => true, scopeGet: (sc, n) => (sc === "league" ? league[n] : undefined), scopeSet: () => {}, scopes: { league } };
  kernel.addHookResolver("league", (n) => (typeof league[n] === "function" ? objectTarget(league, n) : null));
  kernel.start();
  assert.equal(kernel.plugins.get("nations").status, "active", kernel.plugins.get("nations").problems.join("; "));
  kernel.events.emit("game:career-loaded", { state, type: "player" });
  const cz = state.players.filter((p) => p.nation === "Czech Republic");
  assert.equal(cz.length, N.read(require("../core/plugins/nations/nations.json")).players.length);
  const s = cz.find((p) => p.name === "syracks");
  assert.ok(s, "their own names, never the game's made-up ones");
  assert.equal(s.teamId, -1);
  assert.equal(s.rating, 76);
  assert.ok(s.potential >= 76 && s.followers >= 12000);
  assert.deepEqual(state.intl.nations.map((n) => n.nation), ["Czech Republic"]);
  // again: nobody added twice, the team not twice
  kernel.events.emit("game:day-advanced", { state });
  assert.equal(state.players.filter((p) => p.nation === "Czech Republic").length, cz.length);
  assert.equal(state.intl.nations.length, 1);
  // one retired and gone from the list stays gone
  state.players = state.players.filter((p) => p.name !== "Elko");
  kernel.events.emit("game:day-advanced", { state });
  assert.ok(!state.players.some((p) => p.name === "Elko"), "added once only");
  kernel.stop();
});
