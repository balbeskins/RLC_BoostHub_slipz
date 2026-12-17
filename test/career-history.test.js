"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { GameAdapter } = require("../core/game/adapter");

const PLUGINS = path.join(__dirname, "..", "core", "plugins");
const logic = require(path.join(PLUGINS, "career-history", "logic.js"));

// ---------------------------------------------------------------- made-up careers

function teams() {
  const out = [];
  for (let i = 0; i < 8; i++) out.push({ id: i, name: `Club ${i}`, region: i < 4 ? "eu" : "na", playerIds: [i * 3 + 1, i * 3 + 2, i * 3 + 3], logo: null });
  return out;
}
function players() {
  const out = [];
  for (let i = 0; i < 8; i++) for (let k = 1; k <= 3; k++) out.push({ id: i * 3 + k, name: `P${i * 3 + k}`, teamId: i, rating: 60 + i * 2 + k, season: { games: 10, goals: i + k, assists: 1, saves: 2, shots: 9, mvps: 1, wins: 6, losses: 4 } });
  return out;
}
const ranking = (over = {}) => ({ 0: 50, 1: 40, 2: 30, 3: 20, 4: 45, 5: 35, 6: 25, 7: 15, ...over });

function managerCareer(over = {}) {
  return {
    mode: "manager",
    season: 3,
    startDate: "2025-10-01",
    currentDate: "2027-11-20",
    userTeamId: 5,
    userRegion: "na",
    regions: [
      { id: "eu", name: "Europe" },
      { id: "na", name: "North America" },
    ],
    teams: teams(),
    players: players(),
    ranking: ranking(),
    events: [],
    seasonHistory: [
      { season: 1, endDate: "2026-09-10", userTeamId: 2, teams: teams(), players: [], ranking: ranking({ 2: 60 }), events: [{ kind: "open", name: "Open 2", stage: "done", startDate: "2026-02-01", endDate: "2026-02-08", standings: [{ teamId: 2, placement: 1 }, { teamId: 0, placement: 2 }] }] },
      { season: 2, endDate: "2027-09-10", userTeamId: 0, teams: teams(), players: [], ranking: ranking(), events: [{ kind: "major", name: "Major 1", stage: "done", startDate: "2027-03-01", endDate: "2027-03-08", standings: [{ teamId: 0, placement: 1 }] }] },
    ],
    ...over,
  };
}

// ---------------------------------------------------------------- logic

test("career-history: a manager's clubs from the season history, reasons from the old addon", () => {
  const state = managerCareer({
    rlcJobs: { history: [{ date: "2027-01-12", season: 2, from: "Club 2", to: "Club 0", fromId: 2, toId: 0, sacked: false }] },
  });
  const before = JSON.stringify(state);
  const data = logic.defaults();
  const move = logic.track(state, data);
  assert.equal(move, null, "seeding is not a move");
  assert.equal(JSON.stringify(state), before, "the save is not changed");
  assert.deepEqual(
    data.moves.map((m) => [m.fromId, m.toId, m.reason, m.season]),
    [
      [2, 0, "offer", 2],
      [0, 5, "left", 2],
    ]
  );
  assert.equal(data.startClubId, 2);
  const sum = logic.summarize(state, data);
  assert.equal(sum.type, "manager");
  assert.equal(sum.clubs, 3);
  assert.equal(sum.titles, 2);
  assert.deepEqual(sum.stints.map((s) => [s.name, s.reason]), [["Club 5", "current"], ["Club 0", "left"], ["Club 2", "offer"]]);
  const club2 = sum.stints[2];
  assert.deepEqual(club2.titles.map((t) => t.name), ["Open 2"]);
  assert.deepEqual(club2.best.open, { place: 1, times: 1, played: 1 });
  assert.equal(club2.seasons[0].world, 1, "Club 2 led the world ranking in season 1");
  assert.equal(club2.seasons[0].region, 1);
  // Opens can be left out of the titles
  assert.equal(logic.summarize(state, data, { countOpens: false }).titles, 1);
  // seasons newest first, with the live one
  assert.deepEqual(sum.seasons.map((r) => [r.season, r.clubId, r.done]), [[3, 5, false], [2, 0, true], [1, 2, true]]);
});

test("career-history: a new club is a move; sacked, released and transfer reasons", () => {
  const state = managerCareer({ seasonHistory: [] });
  const data = logic.defaults();
  logic.track(state, data);
  assert.equal(data.clubId, 5);
  state.userTeamId = 1;
  state.rlcJobs = { history: [{ toId: 1, sacked: true }] };
  const move = logic.track(state, data);
  assert.deepEqual([move.fromId, move.toId, move.reason, move.from, move.to], [5, 1, "sacked", "Club 5", "Club 1"]);
  assert.equal(logic.track(state, data), null, "noted once");

  // a player: released first, a new club later
  const p = managerCareer({ mode: "player", userPlayerId: 4, userTeamId: 1, seasonHistory: [], currentDate: "2026-01-10" });
  const pd = logic.defaults();
  logic.track(p, pd);
  p.freeAgency = { from: 1, on: "2026-01-12", offers: [] };
  p.userTeamId = -1;
  p.currentDate = "2026-01-12";
  logic.track(p, pd);
  assert.equal(pd.moves.length, 0, "a free agent has no new club yet");
  delete p.freeAgency;
  p.userTeamId = 6;
  p.currentDate = "2026-01-20";
  const m = logic.track(p, pd);
  assert.deepEqual([m.fromId, m.toId, m.reason, m.left, m.date], [1, 6, "released", "2026-01-12", "2026-01-20"]);

  const t = managerCareer({ mode: "player", userPlayerId: 4, userTeamId: 1, seasonHistory: [] });
  const td = logic.defaults();
  logic.track(t, td);
  t.userTeamId = 3;
  t.careerMove = { offers: [{ id: 1, clubId: 3, fee: 25000, status: "done", date: "2027-11-19" }] };
  const tm = logic.track(t, td);
  assert.deepEqual([tm.reason, tm.fee], ["transfer", 25000]);
  const sum = logic.summarize(t, td);
  assert.equal(sum.type, "player");
  assert.ok(sum.seasons[0].stats && sum.seasons[0].stats.games === 10, "a player's season has stats");
});

test("career-history: a move told by the club offers plugin is written once, with its reason", () => {
  const state = managerCareer({ seasonHistory: [] });
  const data = logic.defaults();
  logic.track(state, data);
  const m = { date: state.currentDate, season: 3, fromId: 5, from: "Club 5", toId: 2, to: "Club 2", reason: "offer" };
  state.userTeamId = 2;
  assert.equal(logic.recordMove(state, data, m).reason, "offer");
  assert.equal(logic.recordMove(state, data, m), null);
  assert.equal(logic.track(state, data), null, "the daily check sees nothing new");
  assert.equal(data.moves.length, 1);
});

test("career-history: the save takes the new club's name unless it was named by the player", () => {
  const data = { moves: [{ from: "Club 2", to: "Club 0" }], autoName: null };
  const move = { from: "Club 0", to: "Club 5" };
  assert.equal(logic.renameTarget("Club 0", data, move, "Club 2"), "Club 5");
  assert.equal(logic.renameTarget("Club 2", data, move, "Club 2"), "Club 5", "still the name of the first club");
  assert.equal(logic.renameTarget("My dynasty", data, move, "Club 2"), null);
  assert.equal(logic.renameTarget("Club 5", data, move, "Club 2"), null);
  assert.equal(logic.renameTarget("Auto", { ...data, autoName: "Auto" }, move, "Club 2"), "Club 5");
  assert.equal(logic.renameTarget("Club 0", data, { from: "Club 0", to: "X".repeat(60) }, "Club 2").length, 40);
  assert.equal(logic.renameTarget(null, data, move, "Club 2"), null);
});

test("career-history: places in the world and the region", () => {
  const t = teams();
  assert.deepEqual(logic.placeIn(ranking(), t, 4), { world: 2, region: 1, points: 45 });
  assert.deepEqual(logic.placeIn(ranking(), t, 7), { world: 8, region: 4, points: 15 });
  assert.deepEqual(logic.placeIn({}, t, 1), { world: null, region: null, points: 0 }, "no ranking yet");
});

// ---------------------------------------------------------------- the player save (a copy)

const SAVE = path.join(os.homedir(), "Documents", "RL Career Core", "data", "saves", "team-vitality.json");

test("career-history: the player career of the save copy", { skip: !fs.existsSync(SAVE) && "no player save on this machine" }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-ch-"));
  const copy = path.join(dir, "save.json");
  fs.copyFileSync(SAVE, copy); // read only from a copy
  const state = JSON.parse(fs.readFileSync(copy, "utf8")).state;
  const before = JSON.stringify(state);
  const data = logic.defaults();
  logic.track(state, data);
  const sum = logic.summarize(state, data);
  assert.equal(JSON.stringify(state), before, "the save is not changed");

  assert.equal(sum.type, "player");
  assert.equal(sum.stints.length, data.moves.length + 1);
  assert.equal(sum.stints[0].clubId, state.userTeamId);
  assert.equal(sum.stints[0].reason, state.sacked ? "sacked-now" : "current");
  for (let i = 1; i < data.moves.length; i++) assert.equal(data.moves[i].fromId, data.moves[i - 1].toId, "the chain is linked");
  if (data.moves.length) assert.equal(data.moves[data.moves.length - 1].toId, state.userTeamId);
  const live = sum.seasons[0];
  assert.equal(live.season, state.season);
  assert.ok(live.stats && typeof live.stats.games === "number");
  assert.ok(JSON.stringify(data).length < 20000, "small");

  // the transfer this save started with (Team Vitality -> another club in October 2025), when it is still there
  const signing = (state.news || []).find((n) => n && n.playerId === state.userPlayerId && n.category === "transfer" && n.data && n.data.kind === "signing" && n.fromTeamId === 0);
  if (signing) {
    const m = data.moves.find((x) => x.toId === signing.teamId && x.date === signing.date);
    assert.ok(m, "the signing is in the history");
    assert.equal(m.fromId, 0);
    assert.equal(m.reason, "transfer");
    assert.equal(m.fee, signing.data.fee || 0);
  }
  fs.rmSync(dir, { recursive: true, force: true });
});

// ---------------------------------------------------------------- in a (fake) game, together with club offers

function scope(globals) {
  const sandbox = vm.createContext(globals);
  return (code, value) => {
    sandbox.__v = value;
    return vm.runInContext(code, sandbox);
  };
}

function startGame(state, name) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-ch-k-"));
  const builtin = path.join(base, "builtin");
  for (const id of ["career-history", "club-offers"]) fs.cpSync(path.join(PLUGINS, id), path.join(builtin, id), { recursive: true });
  const main = { state, saveName: name, saved: 0, I18N: { getLanguage: () => "de" } };
  main.saveState = () => main.saved++;
  main.snapshot = () => ({ career: state });
  const rating = (s, id) => (s.players.find((p) => p.id === id) || {}).rating || 0;
  const league = {
    ROSTER_MAX: 5,
    TRUST_START: 50,
    transferWindow: () => ({ open: false, kind: "closed", closesOn: null, nextOpens: "2028-05-01" }),
    pushInbox: (s, m) => (s.inbox = s.inbox || []).push(m),
    completeTransfer: () => {},
    teamStrength: (s, lineup) => lineup.reduce((n, id) => n + rating(s, id), 0) / Math.max(1, lineup.length),
    autoLineup: (s, t) => t.playerIds.slice(0, 3),
    fmtMoney: (v) => "$" + v,
  };
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger, pluginDirs: [{ path: builtin, source: "builtin" }] });
  const runMain = scope(main);
  new GameAdapter({ kernel, scopes: { main: runMain, league: scope(league) }, engine: { advance: () => ({}) }, logger: logger.child("game") }).attach();
  kernel.start();
  return { kernel, main, snapshot: () => runMain("snapshot()") };
}

test("career-history: a manager takes a job after the sacking; the save is renamed, the history knows why", async () => {
  const state = managerCareer({ sacked: true, sackedReason: "Last again.", seasonHistory: [], inbox: [] });
  const { kernel, main, snapshot } = startGame(state, "Club 5");
  assert.equal(kernel.plugins.get("career-history").status, "active");
  assert.equal(kernel.plugins.get("club-offers").status, "active");

  const snap = snapshot();
  const view = snap.rlcCore.plugins["club-offers"];
  assert.equal(view.sacked, true);
  assert.equal(view.offers.length, 3, "new-start offers as soon as the window asks");
  assert.equal(state.inbox.length, 1);

  const offer = view.offers[0];
  const res = await kernel.invoke("club-offers", "accept", offer.id);
  assert.equal(res.ok, true);
  assert.equal(state.userTeamId, offer.clubId);
  assert.equal(main.saveName, offer.name, "the save is called after the new club");
  assert.ok(main.saved >= 1, "the game saved");

  const sum = await kernel.invoke("career-history", "summary");
  assert.deepEqual(sum.stints.map((s) => [s.clubId, s.reason]), [[offer.clubId, "current"], [5, "sacked"]]);
  kernel.stop();
});

test("career-history: a save with its own name, or the setting off, keeps its name", async () => {
  const a = managerCareer({ sacked: true, seasonHistory: [], inbox: [] });
  const one = startGame(a, "My dynasty");
  const o1 = one.snapshot().rlcCore.plugins["club-offers"].offers[0];
  await one.kernel.invoke("club-offers", "accept", o1.id);
  assert.equal(one.main.saveName, "My dynasty");
  one.kernel.stop();

  const b = managerCareer({ sacked: true, seasonHistory: [], inbox: [] });
  const two = startGame(b, "Club 5");
  two.kernel.settings.set("career-history", "renameSave", false, b);
  const o2 = two.snapshot().rlcCore.plugins["club-offers"].offers[0];
  await two.kernel.invoke("club-offers", "accept", o2.id);
  assert.equal(two.main.saveName, "Club 5");
  two.kernel.stop();
});

// ---------------------------------------------------------------- the page, in a tiny fake window

/** just enough of a DOM for core/renderer/dom.js: elements, text, attributes, listeners */
function fakeWindow() {
  class Node {
    get textContent() {
      return (this.children || []).map((c) => c.textContent).join("");
    }
  }
  class Text extends Node {
    constructor(s) {
      super();
      this.text = String(s);
    }
    get textContent() {
      return this.text;
    }
  }
  class El extends Node {
    constructor(tag) {
      super();
      Object.assign(this, { tag, children: [], attrs: {}, style: {}, dataset: {}, className: "", on: {}, scrollTop: 0 });
      this.classList = {
        toggle: (c, on) => {
          const set = new Set(this.className.split(" ").filter(Boolean));
          if (on === undefined ? !set.has(c) : on) set.add(c);
          else set.delete(c);
          this.className = [...set].join(" ");
        },
      };
    }
    setAttribute(k, v) {
      this.attrs[k] = v;
      if (k.startsWith("data-")) this.dataset[k.slice(5).replace(/-(\w)/g, (m, c) => c.toUpperCase())] = v;
    }
    getAttribute(k) {
      return this.attrs[k];
    }
    addEventListener(type, fn) {
      (this.on[type] = this.on[type] || []).push(fn);
    }
    appendChild(c) {
      this.children.push(c);
      return c;
    }
    append(...cs) {
      for (const c of cs) this.appendChild(c instanceof Node ? c : new Text(c));
    }
    get firstChild() {
      return this.children[0] || null;
    }
    set textContent(v) {
      this.children = v ? [new Text(v)] : [];
    }
    get textContent() {
      return this.children.map((c) => c.textContent).join("");
    }
    /** every element below with this data-focus-key prefix */
    find(prefix) {
      const out = [];
      const walk = (e) => {
        for (const c of e.children || []) {
          if (c instanceof El) {
            if (String(c.attrs["data-focus-key"] || "").startsWith(prefix)) out.push(c);
            walk(c);
          }
        }
      };
      walk(this);
      return out;
    }
    fire(type) {
      for (const fn of this.on[type] || []) fn({ target: this });
    }
  }
  const listeners = [];
  const document = { createElement: (t) => new El(t), createTextNode: (s) => new Text(s), addEventListener: (type, fn) => listeners.push({ type, fn }) };
  return { document, Node, El, listeners };
}

/** run a plugin's ui.js against a fake window ctx; returns what it registered */
function loadUi(file, { id, snapshot, invoke, globals = {} }) {
  const win = fakeWindow();
  const prev = { document: global.document, Node: global.Node };
  global.document = win.document;
  global.Node = win.Node;
  const tabs = [];
  const hooks = {};
  const toasts = [];
  const fill = (s, v) => (v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? String(v[k]) : m)) : s);
  const ctx = {
    id,
    dom: require("../core/renderer/dom.js"),
    t: (x, v) => fill(typeof x === "object" ? x.de : String(x), v),
    icon: (name) => win.document.createElement("svg:" + name),
    i18n: { add() {} },
    invoke: async (name, p) => invoke(name, p),
    game: { snapshot, get: (n) => globals[n], set() {}, render() {} },
    // asset/picture: the core's pictures (core/assets) are not there in a test, as when their folder is missing
    ui: { addTab: (tab) => tabs.push(tab), addStyle() {}, refresh() {}, update() {}, toast: (m) => toasts.push(m), asset: () => "", picture: () => null },
    hooks: { after: (h, fn) => (hooks[h] = fn), around: (h, fn) => (hooks[h] = fn) },
    log: { info() {}, warn() {}, error() {} },
  };
  require(file)(ctx);
  const restore = () => Object.assign(global, prev);
  const page = async (tab) => {
    const el = win.document.createElement("main");
    tab.render(el, {});
    await new Promise((r) => setTimeout(r, 0));
    return el;
  };
  return { tabs, hooks, toasts, win, page, restore };
}

test("career-history ui: the list of clubs and the details of the one selected", async () => {
  const state = managerCareer({ rlcJobs: { history: [{ date: "2027-01-12", season: 2, from: "Club 2", to: "Club 0", fromId: 2, toId: 0, sacked: false }] } });
  const data = logic.defaults();
  logic.track(state, data);
  let snap = { career: state };
  const asked = [];
  const ui = loadUi(path.join(PLUGINS, "career-history", "ui.js"), {
    id: "career-history",
    snapshot: () => snap,
    invoke: (name) => (asked.push(name), logic.summarize(state, data)),
    globals: { fmtMoney: (v) => "$" + v },
  });
  try {
    const tab = ui.tabs[0];
    assert.equal(tab.id, "career-history.main");
    assert.equal(tab.section, "stats", "the career path sits in Stats, next to the overview");
    assert.equal(tab.visible(), true);
    const el = await ui.page(tab);
    assert.deepEqual(asked, ["summary"]);
    const items = el.find("ch/");
    assert.deepEqual(items.map((b) => b.attrs["data-focus-key"]), ["ch/overview", "ch/c0", "ch/c1", "ch/c2"]);
    assert.ok(items.every((b) => b.tag === "button"));
    assert.match(el.textContent, /Saison für Saison/);
    items[3].fire("focus"); // moving the selection shows the club right away
    assert.match(el.textContent, /Club 2/);
    assert.match(el.textContent, /Open 2/);
    assert.doesNotMatch(el.textContent, /undefined|NaN|\[object/);
    snap = {};
    assert.equal(tab.visible(), false, "no career, no tab");
  } finally {
    ui.restore();
  }
});

test("career path: tournament wins (the circuit, your own) are titles too", () => {
  const logic = require("../core/plugins/career-history/logic");
  const state = { season: 1, startDate: "2025-10-01", currentDate: "2026-03-20", userTeamId: 10, teams: [{ id: 10, name: "GHT", region: "eu" }], players: [], events: [], ranking: {}, regions: [{ id: "eu", name: "Europe" }] };
  const data = logic.defaults();
  const tours = [
    { name: "Spring Clash 2026", season: 1, tier: "region", endDate: "2026-03-10", placings: [{ teamId: 10, place: 1 }, { teamId: 20, place: 2 }] },
    { name: "RLCS Kick-Off Copenhagen", season: 1, tier: "rlcs-top", endDate: "2025-12-07", placings: [{ teamId: 20, place: 1 }, { teamId: 10, place: 2 }] },
  ];
  const all = logic.summarize(state, data, { tours });
  assert.equal(all.titles, 1);
  assert.equal(all.stints[0].titles[0].name, "Spring Clash 2026");
  assert.equal(all.stints[0].best["rlcs-top"].place, 2, "the Kick-Off is in the club's best placings");
  const bigOnly = logic.summarize(state, data, { tours, countOpens: false });
  assert.equal(bigOnly.titles, 0, "with only the big titles a regional cup does not count");
});
