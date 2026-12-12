"use strict";

/**
 * Awards plugin: winner selection on a copy of the real player save, plus the main part in a kernel with a
 * stand-in game (season over -> ceremony -> seen -> titles, prize, posts, news, mail).
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const logic = require("../core/plugins/awards/logic");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");

const SAVE = path.join(os.homedir(), "Documents", "RL Career Core", "data", "saves", "team-vitality.json");
const PLUGIN_DIR = path.join(__dirname, "..", "core", "plugins", "awards");

/** a private copy of the player save (never the original), or null when it is not on this machine */
function saveCopy() {
  if (!fs.existsSync(SAVE)) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-awards-"));
  const file = path.join(dir, "save.json");
  fs.copyFileSync(SAVE, file);
  return JSON.parse(fs.readFileSync(file, "utf8")).state;
}
const saved = saveCopy();
const needSave = { skip: saved ? false : "player save not found" };
// as the game saved it before BoostHub touched it: the live save may already carry the core's data
const freshState = () => {
  const s = JSON.parse(JSON.stringify(saved));
  delete s.rlcCore;
  return s;
};

const cat = (cer, key) => cer.cats.find((c) => c.key === key);
const eligible = (state) => {
  const teams = new Set(state.teams.filter((t) => t && t.region && !t.national).map((t) => t.id));
  const pool = state.players.filter((p) => p && !p.retired && teams.has(p.teamId) && p.season && p.season.games > 0);
  const max = Math.max(...pool.map((p) => p.season.games));
  return { pool, world: pool.filter((p) => p.season.games >= 0.55 * max) };
};

test("awards: events are classified by kind and team size", () => {
  assert.equal(logic.eventClass({ kind: "worlds", name: "World Championship" }), "worlds");
  assert.equal(logic.eventClass({ kind: "major", name: "Boston Major" }), "major");
  assert.equal(logic.eventClass({ kind: "open", name: "Open 3" }), "regional");
  assert.equal(logic.eventClass({ kind: "lcq", name: "Last Chance Qualifier" }), null);
  assert.equal(logic.eventClass({ kind: "worlds", mode: "2v2", name: "2v2 Worlds" }), "worlds2");
  assert.equal(logic.eventClass({ kind: "major", teamSize: 1 }), "major1");
  assert.equal(logic.eventClass({ kind: "ewc", name: "Esports World Cup" }), "ewc");
});

test("awards: winners from the season stats of the player save", needSave, () => {
  const state = freshState();
  const { ceremony, awards, scores } = logic.computeSeason(state, {}, {});
  const { pool, world } = eligible(state);
  assert.ok(pool.length > 0, "the save has players with games");
  assert.equal(ceremony.season, state.season);
  assert.equal(ceremony.year, 2026);

  // the rate awards: the best per game among the players with enough games
  for (const [key, stat] of [["striker", "goals"], ["playmaker", "assists"], ["savior", "saves"]]) {
    const best = Math.max(...world.map((p) => p.season[stat] / p.season.games));
    const w = cat(ceremony, key).nominees[0];
    assert.ok(Math.abs(w.r - best) < 0.006, `${key}: ${w.r} vs ${best}`);
    assert.ok(world.some((p) => p.id === w.p), `${key} winner has enough games`);
    const rates = cat(ceremony, key).nominees.map((n) => n.r);
    assert.deepEqual(rates, rates.slice().sort((a, b) => b - a), `${key} nominees in order`);
  }

  // Wheel d'Or: the highest world score, and the scores kept for next season agree
  const wheel = cat(ceremony, "wheel").nominees;
  assert.equal(wheel.length, Math.min(3, world.length));
  assert.ok(wheel[0].v >= wheel[1].v && wheel[1].v >= wheel[2].v);
  const top = Math.max(...world.map((p) => scores[p.id]));
  assert.equal(wheel[0].v, top);

  // nobody below the games limit is nominated
  for (const c of ceremony.cats.filter((x) => x.nominees && x.key !== "squad")) {
    for (const n of c.nominees) assert.ok(world.some((p) => p.id === n.p), `${c.key}: ${n.n} is eligible`);
  }

  // Squad of the Year: the most results points
  const squad = cat(ceremony, "squad").nominees;
  assert.ok(squad.length > 0);
  assert.ok(squad.every((s, i) => i === 0 || squad[i - 1].v >= s.v));
  assert.ok(Array.isArray(squad[0].ps) && squad[0].ps.length > 0);

  // first season of the career: no Golden Ascent yet, Rookie = young players
  assert.equal(cat(ceremony, "ascent").needsHistory, 1);
  for (const n of cat(ceremony, "rookie").nominees) assert.ok(state.players.find((p) => p.id === n.p).age <= 21);

  // one regional MVP per region that has players
  const regional = cat(ceremony, "regional").regions;
  assert.ok(regional.length >= 1);
  for (const r of regional) {
    const team = state.teams.find((t) => t.id === r.nominees[0].t);
    assert.equal(team.region, r.id);
  }

  // the awards list: one winner per category (and region), the player marked as the user
  const keys = awards.map((a) => a.c);
  for (const k of ["squad", "savior", "playmaker", "striker", "wheel"]) assert.equal(keys.filter((x) => x === k).length, 1, k);
  assert.equal(keys.filter((x) => x === "regional").length, regional.length);
  assert.ok(!keys.includes("superwheel"), "no Super Wheel d'Or in season 1");
  const me = state.players.find((p) => p.isUser);
  for (const a of awards) if (a.p === me.id) assert.equal(a.u, 1);

  // the same state gives the same result, and the save itself is not changed
  const again = logic.computeSeason(state, {}, {});
  assert.deepEqual(again.ceremony, ceremony);
  assert.equal(JSON.stringify(state), JSON.stringify(freshState()));

  // small enough to keep many seasons in the save
  assert.ok(JSON.stringify(ceremony).length < 12000);
});

test("awards: Golden Ascent and Rookie use the history of earlier seasons", needSave, () => {
  const state = freshState();
  state.season = 2;
  const first = logic.computeSeason(freshState(), {}, {});
  // last season: everyone a bit worse than now, one player much worse
  const prev = {};
  for (const [pid, v] of Object.entries(first.scores)) prev[pid] = v - 5;
  const riser = first.ceremony.cats.find((c) => c.key === "savior").nominees[0].p;
  prev[riser] = 1;
  const out = logic.computeSeason(state, {}, { scores: { 1: prev } });
  const ascent = cat(out.ceremony, "ascent");
  assert.ok(!ascent.needsHistory);
  assert.equal(ascent.nominees[0].p, riser);
  assert.equal(ascent.nominees[0].from, 1);
  // everyone has a score from season 1 now: no rookies
  assert.equal(cat(out.ceremony, "rookie").nominees.length, 0);
});

test("awards: the Super Wheel d'Or goes to the most honours of the decade", () => {
  const history = [];
  const add = (s, c, p, n) => history.push({ s, y: 2025 + s, c, p, n, t: 1, tm: "AAA" });
  for (let s = 1; s <= 9; s++) add(s, "striker", 7, "Seven"); // 9 x 5 = 45
  add(3, "wheel", 8, "Eight");
  add(4, "wheel", 8, "Eight"); // 20
  const state = {
    season: 10,
    currentDate: "2035-09-30",
    regions: [{ id: "eu", name: "Europe" }],
    teams: [{ id: 1, name: "Alpha", abbrev: "AAA", region: "eu", playerIds: [7, 8] }],
    players: [
      { id: 7, name: "Seven", teamId: 1, age: 27, season: { games: 10, goals: 30, assists: 5, saves: 10, mvps: 3, wins: 5, losses: 1 } },
      { id: 8, name: "Eight", teamId: 1, age: 25, season: { games: 10, goals: 5, assists: 5, saves: 30, mvps: 1, wins: 5, losses: 1 } },
    ],
    events: [],
  };
  const out = logic.computeSeason(state, {}, { awards: history, scores: { 9: { 7: 10, 8: 10 } } });
  const sw = cat(out.ceremony, "superwheel");
  assert.ok(sw, "there is a Super Wheel d'Or in season 10");
  assert.equal(sw.nominees[0].p, 7);
  assert.equal(sw.nominees[0].from, 1);
  assert.ok(out.awards.some((a) => a.c === "superwheel" && a.p === 7));

  const r = logic.rankings(history.concat(out.awards), 10);
  assert.equal(r.allTime[0].p, 7);
  assert.equal(r.decade.start, 1);
  assert.equal(r.decade.end, 10);
  assert.equal(out.awards.find((a) => a.c === "wheel").p, 7);
  assert.equal(r.records.wheel.p, 8, "two Wheel d'Or beat one");
  // the trimmed copy keeps the winners only
  const trimmed = logic.trimCeremony(out.ceremony);
  assert.ok(trimmed.cats.every((c) => (c.nominees || []).length <= 1));
});

// ------------------------------------------------------------------ the main part, in a kernel with a stand-in game

function kernelWith(state, fakes) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-awards-k-"));
  const builtin = path.join(base, "builtin");
  fs.mkdirSync(path.join(builtin, "awards"), { recursive: true });
  for (const f of fs.readdirSync(PLUGIN_DIR)) fs.copyFileSync(path.join(PLUGIN_DIR, f), path.join(builtin, "awards", f));
  const kernel = new Kernel({
    coreVersion: "0.1.0",
    gameVersion: "0.2.0-beta.38",
    dataDir: path.join(base, "data"),
    logger: new Logger({ console: false }),
    pluginDirs: [{ path: builtin, source: "builtin" }],
  });
  kernel.game = {
    scopes: {},
    state: () => state,
    careerType: (s) => (s && s.mode === "player" ? "player" : "manager"),
    scopeGet: (scope, name) => (fakes[scope] || {})[name],
    scopeSet: () => {},
    save: () => true,
  };
  kernel.start();
  return kernel;
}

test("awards: season over -> ceremony -> seen -> titles, prize, posts, news and mail", needSave, async () => {
  const state = freshState();
  const posts = [];
  const news = [];
  const headlines = [];
  const inbox = [];
  let over = false;
  const KINDS = { worlds_champion: { id: () => "GOLD", text: "RLCS {year} World Champion" } };
  const TIER = { worlds_champion: 14 };
  const fakes = {
    league: {
      seasonComplete: () => over,
      playerById: (s, id) => s.players.find((p) => p.id === id) || null,
      teamById: (s, id) => s.teams.find((t) => t.id === id) || null,
      pushPost: (s, rng, p) => posts.push(p),
      pushNews: (s, rng, n) => news.push(n),
      pushHeadline: (s, n) => headlines.push(n),
      pushInbox: (s, m) => inbox.push(m),
      handleFor: (name) => String(name).toLowerCase(),
    },
    titles: { KINDS, TIER },
    main: { languageInfo: () => ({ lang: "de" }) },
  };
  const kernel = kernelWith(state, fakes);
  assert.equal(kernel.plugins.get("awards").status, "active", kernel.plugins.get("awards").problems.join("; "));
  assert.ok(KINDS.awards_wheel && KINDS.awards_wheel.id() === "GOLD", "golden titles registered");
  assert.equal(TIER.awards_wheel, logic.TITLES.awards_wheel.tier);

  const pushed = [];
  kernel.events.on("ui:push", (m) => pushed.push(m.name));

  // the season is not over: nothing happens
  kernel.events.emit("game:day-advanced", { state });
  const box = () => state.rlcCore.plugins.awards.data;
  assert.equal(Object.keys(box().ceremonies).length, 0);

  // Worlds done: the winners are picked once, the ceremony waits
  over = true;
  kernel.events.emit("game:day-advanced", { state });
  kernel.events.emit("game:match-finished", { state });
  assert.ok(box().ceremonies[state.season]);
  assert.equal(box().pending, state.season);
  assert.deepEqual(pushed, ["awards:ready"]);
  assert.equal(posts.length, 0, "nothing is published before the ceremony");

  // the window sees it in the snapshot
  const core = { plugins: {} };
  kernel.events.emit("game:snapshot", { snapshot: { lang: "de" }, state, core });
  assert.equal(core.plugins.awards.pending, state.season);
  assert.equal(core.plugins.awards.auto, true);

  const overview = await kernel.invoke("awards", "overview", {});
  assert.equal(overview.seasons.length, 1);
  assert.ok(overview.rankings.allTime.length > 0);
  const cer = await kernel.invoke("awards", "ceremony", { season: state.season });
  assert.ok(cer.ceremony.cats.length >= 8);

  // seen: everything is handed out, once
  const wallet = state.wallet.balance;
  const me = state.players.find((p) => p.isUser);
  const mine = box().awards.filter((a) => a.s === state.season && (a.p === me.id || (a.c === "squad" && a.t === state.userTeamId)));
  const r1 = await kernel.invoke("awards", "seen", { season: state.season });
  const r2 = await kernel.invoke("awards", "seen", { season: state.season });
  assert.equal(r1.changed, true);
  assert.equal(r2.changed, false);
  assert.equal(box().pending, null);
  const prize = mine.reduce((n, a) => n + Math.round((logic.CAT[a.c].prize * 0.2) / 500) * 500, 0); // a fifth in a player career
  assert.equal(state.wallet.balance, wallet + prize);
  if (mine.length) {
    assert.equal(inbox.length, 1);
    assert.match(inbox[0].title, /RLC Awards 2026/);
  }
  const wheel = box().awards.find((a) => a.c === "wheel");
  const wheelPlayer = state.players.find((p) => p.id === wheel.p);
  assert.ok(wheelPlayer.titles.some((t) => t.k === "awards_wheel" && t.y === 2026), "Wheel d'Or title given");
  assert.ok(posts.length >= 6, "posts of the awards account");
  assert.ok(posts.every((p) => typeof p.text === "string" && p.text.length > 10));
  assert.ok(!posts.some((p) => p.authorId === me.id), "no post in the player's own name");
  assert.ok(news.length >= 2 && headlines.length >= 1);
  assert.match(news[0].headline, /RLC Awards 2026/);
  assert.ok(!/ß/.test(JSON.stringify([posts, news, inbox])), "Swiss German: no ß");

  // a new day does not build it again
  kernel.events.emit("game:day-advanced", { state });
  assert.equal(pushed.length, 1);

  kernel.stop();
  assert.ok(!KINDS.awards_wheel, "titles removed when the plugin stops");
});

test("awards: with the ceremony off, the season is settled right away; settings switch the parts off", needSave, () => {
  const state = freshState();
  const posts = [];
  const fakes = {
    league: { seasonComplete: () => true, pushPost: (s, r, p) => posts.push(p), pushNews: () => {}, pushHeadline: () => {}, pushInbox: () => {} },
    titles: { KINDS: { worlds_champion: { id: () => "GOLD", text: "x" } }, TIER: {} },
  };
  const kernel = kernelWith(state, fakes);
  kernel.settings.set("awards", "ceremony", false);
  kernel.settings.set("awards", "posts", false, state);
  kernel.settings.set("awards", "titles", false, state);
  kernel.settings.set("awards", "prizes", false, state);
  const wallet = state.wallet.balance;
  kernel.events.emit("game:day-advanced", { state });
  const d = state.rlcCore.plugins.awards.data;
  assert.ok(d.ceremonies[state.season]);
  assert.equal(d.pending, null);
  assert.ok(d.settled[state.season]);
  assert.equal(posts.length, 0);
  assert.equal(state.wallet.balance, wallet);
  assert.ok(!state.players.some((p) => (p.titles || []).some((t) => String(t.k).startsWith("awards_"))));
  kernel.stop();
});

test("awards: data of the old First Touch Awards add-on is imported once, read only", needSave, () => {
  const state = freshState();
  const me = state.players.find((p) => p.isUser);
  state.season = 2;
  const old = {
    done: { 1: true },
    ceremonies: {
      1: {
        season: 1,
        year: 2026,
        date: "2026-09-30",
        cats: [
          { key: "squad", kind: "team", nominees: [{ tid: me.teamId, score: 20, stat: 100, pids: [{ pid: me.id, name: me.name }] }] },
          { key: "wheel", kind: "player", nominees: [{ pid: me.id, name: me.name, tid: me.teamId, score: 90, gp: 20, g: 30, a: 10, s: 12, m: 8 }] },
          { key: "regional", kind: "region", regions: [{ id: "eu", name: "Europe", nominees: [{ pid: me.id, name: me.name, tid: me.teamId, score: 80 }] }] },
        ],
        superWheel: null,
        teamNames: {},
      },
    },
    awards: [
      { season: 1, year: 2026, cat: "squad", pid: me.id, tid: me.teamId, name: me.name },
      { season: 1, year: 2026, cat: "squad", pid: 999, tid: me.teamId, name: "Mate" },
      { season: 1, year: 2026, cat: "wheel", pid: me.id, tid: me.teamId, name: me.name },
      { season: 1, year: 2026, cat: "regional", pid: me.id, tid: me.teamId, region: "eu", name: me.name },
    ],
    scores: {},
  };
  state.hubPlusData = { ...(state.hubPlusData || {}), "first-touch-awards": old };
  const before = JSON.stringify(old);
  const kernel = kernelWith(state, { league: { seasonComplete: () => false } });
  kernel.events.emit("game:career-loaded", { state, type: "player" });
  const d = state.rlcCore.plugins.awards.data;
  assert.equal(JSON.stringify(state.hubPlusData["first-touch-awards"]), before, "the old data is untouched");
  assert.ok(d.imported);
  assert.equal(d.ceremonies[1].imported, 1);
  assert.ok(d.settled[1], "imported seasons are not paid again");
  assert.equal(d.awards.filter((a) => a.c === "squad").length, 1, "one squad award per season");
  assert.equal(d.awards.find((a) => a.c === "wheel").u, 1);
  assert.equal(cat(d.ceremonies[1], "regional").regions[0].nominees[0].p, me.id);
  // a second load does not import again
  kernel.events.emit("game:career-loaded", { state, type: "player" });
  assert.equal(d.awards.length, 3);
  kernel.stop();
});
