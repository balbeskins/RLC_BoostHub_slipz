"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { validateManifest } = require("../core/kernel/manifest");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { objectTarget } = require("../core/kernel/hooks");
const logic = require("../core/plugins/play-as-pro/logic");

const PLUGIN_DIR = path.join(__dirname, "..", "core", "plugins", "play-as-pro");
const SAVE = process.env.RLC_TEST_SAVE || path.join(os.homedir(), "Documents", "RL Career Core", "data", "saves", "team-vitality.json");

/** a copy of the player career save, read from a temp folder (the original is never touched) */
function saveCopy() {
  if (!fs.existsSync(SAVE)) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-pap-"));
  const file = path.join(dir, "save.json");
  fs.copyFileSync(SAVE, file);
  return JSON.parse(fs.readFileSync(file, "utf8")).state;
}

/** a new player career the way the game makes it: three pros and you, the made-up player, on the bench */
function newCareer() {
  return {
    mode: "player",
    currentDate: "2025-10-01",
    userTeamId: 1,
    userPlayerId: 9,
    teams: [
      { id: 1, name: "Team Vitality", playerIds: [1, 2, 3, 9], lineup: [1, 2, 3] },
      { id: 2, name: "Karmine Corp", playerIds: [4, 5, 6], lineup: [4, 5, 6] },
    ],
    players: [
      { id: 1, name: "zen", teamId: 1, rating: 88, age: 19, nation: "France", wage: 4200, contractSeasons: 2, followers: 210000, real: true },
      { id: 2, name: "ExoTiiK", teamId: 1, rating: 85, age: 23, nation: "France", wage: 3800, contractSeasons: 1, followers: 115000, real: true, econ: "real" },
      { id: 3, name: "stizzy", teamId: 1, rating: 84, age: 19, nation: "Spain", wage: 3000, contractSeasons: 3, followers: 60000, real: true },
      { id: 4, name: "Vatira", teamId: 2, rating: 89, age: 20, nation: "France", real: true },
      { id: 5, name: "Atow.", teamId: 2, rating: 84, age: 22, nation: "Belgium", real: true },
      { id: 6, name: "Rise.", teamId: 2, rating: 83, age: 21, nation: "England", real: true },
      { id: 9, name: "ExoTiiK", teamId: 1, rating: 60, age: 23, isUser: true, econ: "real", wage: 1300, strengthProgress: 0 },
    ],
    headlines: [
      { id: 1, kind: "debut", playerId: 9, teamId: 1, headline: "Team Vitality hand a first professional deal to ExoTiiK" },
      { id: 2, kind: "worldcup", teamId: 90004, headline: "World Cup 2026: the draw is made" },
    ],
    inbox: [{ type: "welcome", title: "Welcome to Team Vitality", body: "You start on the bench." }],
  };
}

test("play-as-pro: plugin.json is valid, for player careers, on by default", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "plugin.json"), "utf8"));
  const { manifest, errors } = validateManifest(raw);
  assert.deepEqual(errors, []);
  assert.deepEqual(manifest.careers, ["player"]);
  assert.equal(manifest.defaultEnabled, true);
  for (const s of manifest.settings) assert.ok(s.label.de && s.label.en);
});

test("play-as-pro: names are compared without case, accents and punctuation", () => {
  assert.equal(logic.fold("M0nkey M00n"), "m0nkeym00n");
  assert.equal(logic.fold("Atow."), "atow");
  assert.equal(logic.fold("Ståle"), "stale");
  assert.ok(logic.sameName("ExoTiiK", "exotiik"));
  assert.ok(logic.sameName("Team Vitality", "team-vitality"));
  assert.ok(!logic.sameName("", ""));
  assert.ok(!logic.sameName("zen", "zenn"));
});

test("play-as-pro: the pro becomes you, the made-up player leaves", () => {
  const st = newCareer();
  const r = logic.becomePro(st, "exotiik");
  assert.equal(r.ok, true);
  assert.equal(r.madeId, 9);
  assert.equal(st.userPlayerId, 2);
  const me = st.players.find((p) => p.id === 2);
  // everything of the pro stays his
  assert.deepEqual(
    { name: me.name, rating: me.rating, age: me.age, nation: me.nation, wage: me.wage, contractSeasons: me.contractSeasons, followers: me.followers, real: me.real },
    { name: "ExoTiiK", rating: 85, age: 23, nation: "France", wage: 3800, contractSeasons: 1, followers: 115000, real: true }
  );
  assert.equal(me.isUser, true);
  assert.equal(me.strengthProgress, 0);
  assert.equal(st.players.filter((p) => p.isUser).length, 1);
  assert.ok(!st.players.some((p) => p.id === 9));
  assert.deepEqual(st.teams[0].playerIds, [1, 2, 3]);
  assert.deepEqual(st.teams[0].lineup, [1, 2, 3]);
  assert.deepEqual(st.headlines.map((x) => x.id), [2], "the news of the made-up player's first deal is gone");
  assert.deepEqual(st.teams[1].playerIds, [4, 5, 6], "other clubs are not touched");
});

test("play-as-pro: the pro gets what the game set up for the new player", () => {
  const st = newCareer();
  delete st.players.find((p) => p.id === 1).econ;
  assert.equal(logic.becomePro(st, "zen").ok, true);
  assert.equal(st.players.find((p) => p.id === 1).econ, "real");
});

test("play-as-pro: the line-up is filled again when the made-up player was in it", () => {
  const st = newCareer();
  st.teams[0].lineup = [9, 1, 2];
  assert.equal(logic.becomePro(st, "stizzy").ok, true);
  assert.deepEqual(st.teams[0].lineup, [1, 2, 3]);
});

test("play-as-pro: nothing changes when the pick does not fit", () => {
  for (const [name, change] of [
    ["Vatira", null], // a pro of another club
    ["nobody", null],
    ["zen", (st) => (st.mode = undefined)], // a manager career
    ["zen", (st) => (st.players.find((p) => p.id === 1).retired = true)],
  ]) {
    const st = newCareer();
    if (change) change(st);
    const before = JSON.stringify(st);
    const r = logic.becomePro(st, name);
    assert.equal(r.ok, false, name);
    assert.ok(r.why);
    assert.equal(JSON.stringify(st), before, `${name}: the career is unchanged`);
  }
  // the made-up player is never "the pro", even with the pro's name
  const st = newCareer();
  assert.equal(logic.findPro(st, "ExoTiiK").id, 2);
});

test("play-as-pro: pro → player on the real save", (t) => {
  const st = saveCopy();
  if (!st) return t.skip("no player save at " + SAVE);
  const team = st.teams.find((x) => x.id === st.userTeamId);
  const madeId = st.userPlayerId;
  const pro = team.playerIds.map((id) => st.players.find((p) => p.id === id)).find((p) => p && p.id !== madeId && !p.retired);
  const keep = JSON.parse(JSON.stringify(pro));
  const others = st.players.length;
  const r = logic.becomePro(st, pro.name.toUpperCase());
  assert.equal(r.ok, true);
  assert.equal(st.userPlayerId, pro.id);
  assert.equal(st.players.length, others - 1);
  assert.equal(st.players.filter((p) => p.isUser).length, 1);
  const me = st.players.find((p) => p.id === pro.id);
  for (const k of ["name", "rating", "age", "nation", "wage", "contractSeasons", "followers", "titles"]) assert.deepEqual(me[k], keep[k], k);
  assert.ok(!team.playerIds.includes(madeId));
  assert.ok(!team.lineup.includes(madeId));
  assert.ok(team.lineup.length <= 3 && team.lineup.length >= Math.min(3, team.playerIds.length));
  assert.ok(!(st.headlines || []).some((x) => x && x.playerId === madeId));
});

/** the plugin in a kernel, on a stand-in game: { league, engine } are the hookable parts */
function boot(t, { league, engine }) {
  const scopes = { league };
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-pap-k-"));
  fs.cpSync(PLUGIN_DIR, path.join(base, "builtin", "play-as-pro"), { recursive: true });
  const kernel = new Kernel({
    coreVersion: "0.1.0",
    gameVersion: "0.2.0-beta.38",
    dataDir: path.join(base, "data"),
    logger: new Logger({ console: false }),
    pluginDirs: [{ path: path.join(base, "builtin"), source: "builtin" }],
  });
  const game = { state: null };
  kernel.game = {
    state: () => game.state, // null: the main menu, no career loaded
    careerType: (s) => (s ? (s.mode === "player" ? "player" : "manager") : null),
    save: () => true,
    scopeGet: (sc, n) => scopes[sc] && scopes[sc][n],
    scopeSet: (sc, n, v) => (scopes[sc][n] = v),
    scopes,
  };
  kernel.addHookResolver("league", (n) => (typeof league[n] === "function" ? objectTarget(league, n) : null));
  kernel.addHookResolver("engine", (n) => (typeof engine[n] === "function" ? objectTarget(engine, n) : null));
  kernel.start();
  t.after(() => kernel.stop());
  assert.equal(kernel.plugins.get("play-as-pro").status, "active");
  return { kernel, game };
}

test("play-as-pro: a new career started with a pick", async (t) => {
  // the game, reduced to what the plugin uses: generateLeague builds a career, startPlayerCareer sets up the player
  const league = {
    startPlayerCareer: (st) => {
      st.mode = "player";
      st.inbox = [{ type: "welcome", title: "Welcome", body: "" }];
    },
    welcomeBody: (st, starter) => (starter ? "straight into my three" : "on the bench"),
    managerPick: (st) => st.teams.find((x) => x.id === st.userTeamId).lineup,
  };
  const engine = {
    generateLeague: (opts) => {
      const st = newCareer();
      st.players.find((p) => p.id === 9).name = opts.playerName;
      league.startPlayerCareer(st, opts);
      st.inbox[0].body = league.welcomeBody(st, league.managerPick(st).includes(st.userPlayerId));
      return st;
    },
  };
  const { kernel, game } = boot(t, { league, engine });

  await kernel.invoke("play-as-pro", "pick", { club: "Team Vitality", name: "zen" });
  const st = engine.generateLeague({ mode: "player", teamName: "team vitality", playerName: "zen" });
  assert.equal(st.userPlayerId, 1);
  assert.equal(st.inbox[0].body, "straight into my three", "the coach writes to the pro, who starts");
  assert.deepEqual(st.rlcCore.plugins["play-as-pro"].data.pro, { id: 1, name: "zen", since: "2025-10-01", avatar: false });

  // the window learns that the pro's photo is still to be put on the profile
  game.state = st;
  const core = { plugins: {} };
  kernel.events.emit("game:snapshot", { snapshot: {}, state: st, core });
  assert.deepEqual(core.plugins["play-as-pro"], { name: "zen", avatarPending: true });
  await kernel.invoke("play-as-pro", "avatar-done");
  kernel.events.emit("game:snapshot", { snapshot: {}, state: st, core });
  assert.equal(core.plugins["play-as-pro"].avatarPending, false);
  game.state = null;

  // a pick is used once; a pick for another club or a manager career does nothing
  assert.equal(engine.generateLeague({ mode: "player", teamName: "Team Vitality", playerName: "Me" }).userPlayerId, 9);
  await kernel.invoke("play-as-pro", "pick", { club: "Karmine Corp", name: "zen" });
  assert.equal(engine.generateLeague({ mode: "player", teamName: "Team Vitality", playerName: "Me" }).userPlayerId, 9);
  await kernel.invoke("play-as-pro", "pick", { club: "Team Vitality", name: "zen" });
  assert.equal(engine.generateLeague({ teamName: "Team Vitality", playerName: "Me" }).userPlayerId, 9);
  // "New player" picked again
  await kernel.invoke("play-as-pro", "pick", { club: "Team Vitality", name: "zen" });
  await kernel.invoke("play-as-pro", "pick", null);
  assert.equal(engine.generateLeague({ mode: "player", teamName: "Team Vitality", playerName: "Me" }).userPlayerId, 9);
});

test("play-as-pro: without startPlayerCareer the pro still becomes you, with the coach's welcome written again", async (t) => {
  const league = {
    welcomeBody: (st, starter) => (starter ? "straight into my three" : "on the bench"),
    managerPick: (st) => st.teams.find((x) => x.id === st.userTeamId).lineup,
  };
  const engine = {
    generateLeague: (opts) => {
      const st = newCareer();
      st.inbox[0].body = "on the bench";
      st.players.find((p) => p.id === 9).name = opts.playerName;
      return st;
    },
  };
  const { kernel } = boot(t, { league, engine });
  await kernel.invoke("play-as-pro", "pick", { club: "Team Vitality", name: "stizzy" });
  const st = engine.generateLeague({ mode: "player", teamName: "Team Vitality", playerName: "stizzy" });
  assert.equal(st.userPlayerId, 3);
  assert.equal(st.inbox[0].body, "straight into my three");
});

test("play-as-pro: a career of an older \"play as a pro\" mod keeps its picture", async (t) => {
  const league = {};
  const engine = { generateLeague: () => newCareer() };
  const { kernel } = boot(t, { league, engine });
  const st = newCareer();
  logic.becomePro(st, "zen");
  st.hubPlusData = { "play-as-pro": { pro: { name: "zen", since: "2025-10-01", avatar: true } } };
  kernel.events.emit("game:career-loaded", { state: st, type: "player" });
  assert.deepEqual(st.rlcCore.plugins["play-as-pro"].data.pro, { id: 1, name: "zen", since: "2025-10-01", avatar: true });
  assert.deepEqual(st.hubPlusData["play-as-pro"].pro.name, "zen", "the old data stays");
  // a career without it gets no data of ours
  const plain = newCareer();
  kernel.events.emit("game:career-loaded", { state: plain, type: "player" });
  assert.equal(plain.rlcCore, undefined);
});
