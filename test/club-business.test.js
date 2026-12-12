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

const PLUGIN = path.join(__dirname, "..", "core", "plugins", "club-business");
const logic = require(path.join(PLUGIN, "logic.js"));
const texts = require(path.join(PLUGIN, "texts.js"));
/** RLC.ui.money / number as the core builds them, on this test's game functions */
const realFormat = (get) => { const f = require("../core/renderer/format").createFormat(get); return { money: f.money, number: f.number }; };

// ---------------------------------------------------------------- a made-up manager career

/** 24 clubs (12 in Europe, 12 in North America); the user manages club 2 in Europe. A Major starts on 1 March. */
function world(over = {}) {
  const teams = [];
  const players = [];
  let pid = 1;
  for (let i = 0; i < 24; i++) {
    const ids = [];
    for (let k = 0; k < 3; k++) {
      players.push({ id: pid, name: `Player ${pid}`, teamId: i, followers: 10000 });
      ids.push(pid++);
    }
    teams.push({ id: i, name: `Club ${i}`, region: i < 12 ? "eu" : "na", playerIds: ids, budget: 1000000, followers: 15000 });
  }
  const ranking = {};
  for (const t of teams) ranking[t.id] = 100 - (t.id % 12) * 8; // club 0 leads each region
  return {
    mode: "manager",
    season: 1,
    currentDate: "2026-02-01",
    userTeamId: 2,
    teams,
    players,
    ranking,
    fixtures: [],
    events: [
      { id: 1, kind: "open", name: "Open 3", startDate: "2026-02-10", field: [2, 3] },
      { id: 5, kind: "major", name: "Major 1", startDate: "2026-03-01", field: [2, 5, 7, 14, 20] },
      { id: 9, kind: "worlds", name: "World Championship", startDate: "2026-06-20", field: [] },
    ],
    inbox: [],
    ...over,
  };
}

function fakeGame() {
  const out = { ledger: [], mails: [], closed: [], scale: 1 };
  out.g = {
    moneyScale: () => out.scale,
    ledger: (s, team, kind, amount, note) => out.ledger.push({ team: team.id, kind, amount, note }),
    text: (key, vars) => key + (vars && vars.club ? `:${vars.club}` : ""),
    money: (v) => "$" + v,
    date: (iso) => iso,
    mail: (s, kind, vars, id) => out.mails.push({ kind, vars, id }),
    closeMail: (s, id) => out.closed.push(id),
  };
  return out;
}

function days(state, data, g, n, opts) {
  for (let i = 0; i < n; i++) {
    state.currentDate = logic.addDays(state.currentDate, 1);
    logic.tick(state, data, g, opts);
  }
}

// ---------------------------------------------------------------- buying

test("club-business: building costs money once, goes into the ledger and sends a mail", () => {
  const state = world();
  const data = logic.defaults();
  const game = fakeGame();
  assert.deepEqual(logic.buy(world({ mode: "player" }), data, game.g, "store"), { ok: false, error: "manager-only" });
  assert.equal(logic.buy(state, data, game.g, "casino").error, "unknown");
  state.teams[2].budget = 1000;
  assert.deepEqual(logic.buy(state, data, game.g, "store"), { ok: false, error: "money", cost: 200000 });
  state.teams[2].budget = 1000000;

  assert.deepEqual(logic.buy(state, data, game.g, "store"), { ok: true, key: "store", cost: 200000 });
  assert.equal(state.teams[2].budget, 800000);
  assert.deepEqual(game.ledger, [{ team: 2, kind: "facility", amount: -200000, note: "name-store" }]);
  assert.deepEqual(game.mails.map((m) => m.kind), ["built-store"]);
  assert.equal(logic.buy(state, data, game.g, "store").error, "owned");
  assert.ok(data.clubs["2"].store.since);

  // an older career without real money: prices on the game's facility scale
  game.scale = 35;
  assert.deepEqual(logic.buy(state, data, game.g, "studio"), { ok: false, error: "money", cost: 140000 * 35 });
  assert.equal(logic.view(state, data, game.g).buildings.find((b) => b.key === "studio").price, 140000 * 35);
});

// ---------------------------------------------------------------- weekly income

test("club-business: the store and the studio pay every week, the studio brings followers", () => {
  const state = world();
  const data = logic.defaults();
  const game = fakeGame();
  logic.buy(state, data, game.g, "store");
  logic.buy(state, data, game.g, "studio");
  const budget = state.teams[2].budget;
  const followers = state.teams[2].followers;
  const pf = state.players[6].followers; // a player of club 2
  game.ledger.length = 0;
  days(state, data, game.g, 6, {});
  assert.equal(game.ledger.length, 0, "nothing before the first week is over");
  days(state, data, game.g, 15, {});
  assert.deepEqual(game.ledger.map((l) => l.kind), ["sponsor", "media", "sponsor", "media", "sponsor", "media"]);
  const earned = game.ledger.reduce((n, l) => n + l.amount, 0);
  assert.ok(earned > 0);
  assert.equal(state.teams[2].budget, budget + earned);
  assert.equal(data.clubs["2"].store.weeks, 3);
  assert.equal(data.clubs["2"].studio.weeks, 3);
  assert.equal(data.clubs["2"].store.earned + data.clubs["2"].studio.earned, earned);
  assert.ok(state.teams[2].followers > followers);
  assert.ok(state.players[6].followers > pf);
  assert.equal(data.clubs["2"].studio.followers, state.teams[2].followers - followers);

  // days skipped at once are paid all the same
  const s2 = world();
  const d2 = logic.defaults();
  const g2 = fakeGame();
  logic.buy(s2, d2, g2.g, "store");
  s2.currentDate = logic.addDays(s2.currentDate, 21);
  logic.tick(s2, d2, g2.g, {});
  assert.equal(d2.clubs["2"].store.weeks, 3);
  // a player career, a sacked manager: nothing happens
  const s3 = world({ sacked: true });
  logic.tick(s3, d2, g2.g, {});
  assert.equal(d2.clubs["2"].store.weeks, 3);
});

test("club-business: wins sell, matches stream, the setting scales; nothing on weeks away", () => {
  const state = world();
  const g = fakeGame().g;
  const team = state.teams[2];
  const store0 = logic.weekly(state, g, "store", team, { played: 0, won: 0 });
  const store2 = logic.weekly(state, g, "store", team, { played: 2, won: 2 });
  assert.ok(store2.money > store0.money);
  const st0 = logic.weekly(state, g, "studio", team, { played: 0, won: 0 });
  const st2 = logic.weekly(state, g, "studio", team, { played: 2, won: 0 });
  assert.ok(st2.money > st0.money && st2.club > st0.club && st2.player > st0.player);
  const double = logic.weekly(state, g, "store", team, { played: 0, won: 0 }, { incomeScale: 200 });
  assert.ok(Math.abs(double.money - 2 * store0.money) <= 100);
  assert.equal(logic.weekly(state, g, "studio", team, { played: 1 }, { studioFollowers: false }).club, 0);
  // a club with far more followers than the median sells more, within limits
  assert.ok(logic.fanFactor(state, { followers: 15000 }) === 1);
  assert.ok(logic.fanFactor(state, { followers: 1500000 }) === 1.3);
  assert.ok(logic.fanFactor(state, { followers: 10 }) === 0.75);

  // series of the week: played and won
  state.fixtures = [
    { homeId: 2, awayId: 3, date: "2026-02-03", played: true, games: [{ homeGoals: 2, awayGoals: 1 }, { homeGoals: 3, awayGoals: 0 }] },
    { homeId: 4, awayId: 2, date: "2026-02-04", played: true, games: [{ homeGoals: 2, awayGoals: 1 }, { homeGoals: 3, awayGoals: 0 }] },
    { homeId: 2, awayId: 5, date: "2026-02-09", played: true, games: [] },
  ];
  assert.deepEqual(logic.seriesIn(state, "2026-02-01", "2026-02-08"), { played: 2, won: 1 });

  // the buildings belong to the club: a manager who left gets nothing, and comes back without back pay
  const data = logic.defaults();
  const game = fakeGame();
  logic.buy(state, data, game.g, "store");
  game.ledger.length = 0;
  state.userTeamId = 7;
  days(state, data, game.g, 100, {});
  assert.equal(game.ledger.length, 0);
  assert.equal(logic.view(state, data, game.g).buildings[0].owned, false, "the new club has no store");
  state.userTeamId = 2;
  days(state, data, game.g, 1, {});
  assert.ok(game.ledger.length <= 1, "the weeks away are not paid");
  days(state, data, game.g, 14, {});
  assert.equal(game.ledger.filter((l) => l.kind === "sponsor").length, game.ledger.length);
});

// ---------------------------------------------------------------- bootcamp

test("club-business: clubs of the region ask for the bootcamp before a LAN; yes pays, the mail is done", () => {
  const state = world();
  const data = logic.defaults();
  const game = fakeGame();
  logic.buy(state, data, game.g, "bootcamp");
  game.mails.length = 0;
  days(state, data, game.g, 14, {}); // to 15 February
  assert.equal(data.clubs["2"].bootcamp.offers.length, 0, "not before the day");
  days(state, data, game.g, 1, {}); // 16 February: 13 days before the Major
  const offers = data.clubs["2"].bootcamp.offers;
  assert.equal(offers.length, 1, "no request for an Open");
  const o = offers[0];
  assert.ok([5, 7].includes(o.teamId), "a club of your region that plays the Major");
  assert.deepEqual([o.lan, o.from, o.to, o.status], ["Major 1", "2026-02-21", "2026-02-27", "open"]);
  assert.ok(o.price >= 12000 && o.price <= 45000);
  assert.deepEqual(game.mails.map((m) => [m.kind, m.id]), [["rent", o.id]]);
  days(state, data, game.g, 3, {});
  assert.equal(offers.length, 1, "one request per LAN");
  assert.deepEqual(logic.view(state, data, game.g).requests.map((r) => r.id), [o.id]);

  const budget = state.teams[2].budget;
  const res = logic.answer(state, data, game.g, o.id, true, {});
  assert.deepEqual(res, { ok: true, price: o.price });
  assert.equal(state.teams[2].budget, budget + o.price);
  assert.deepEqual(game.ledger[game.ledger.length - 1], { team: 2, kind: "facility", amount: o.price, note: `ledger-rent:${o.team}` });
  assert.deepEqual(game.closed, [o.id]);
  assert.equal(data.clubs["2"].bootcamp.rentals.length, 1);
  assert.equal(logic.answer(state, data, game.g, o.id, true, {}).error, "closed");
  assert.equal(logic.view(state, data, game.g).buildings[2].used, 1);
});

test("club-business: unanswered requests lapse; no, a season limit and zero mean what they say", () => {
  const state = world();
  const data = logic.defaults();
  const game = fakeGame();
  logic.buy(state, data, game.g, "bootcamp");
  days(state, data, game.g, 15, {});
  const o = data.clubs["2"].bootcamp.offers[0];
  days(state, data, game.g, 5, {}); // 21 February: the stay begins
  assert.equal(o.status, "expired");
  assert.deepEqual(game.closed, [o.id]);
  assert.equal(logic.answer(state, data, game.g, o.id, true, {}).error, "closed");

  const s2 = world();
  const d2 = logic.defaults();
  const g2 = fakeGame();
  logic.buy(s2, d2, g2.g, "bootcamp");
  days(s2, d2, g2.g, 15, {});
  const o2 = d2.clubs["2"].bootcamp.offers[0];
  assert.deepEqual(logic.answer(s2, d2, g2.g, o2.id, false, {}), { ok: true, declined: true });
  assert.equal(o2.status, "declined");
  assert.equal(s2.teams[2].budget, 1000000 - 320000);

  // one a season: after the Major, the Worlds bring no request
  const s3 = world();
  const d3 = logic.defaults();
  const g3 = fakeGame();
  logic.buy(s3, d3, g3.g, "bootcamp");
  days(s3, d3, g3.g, 15, { bootcampPerSeason: 1 });
  logic.answer(s3, d3, g3.g, d3.clubs["2"].bootcamp.offers[0].id, true, { bootcampPerSeason: 1 });
  days(s3, d3, g3.g, 130, { bootcampPerSeason: 1 });
  assert.equal(d3.clubs["2"].bootcamp.offers.length, 1);
  // without the limit the Worlds (no field yet) bring a request from the best clubs of the region
  const s4 = world();
  const d4 = logic.defaults();
  const g4 = fakeGame();
  logic.buy(s4, d4, g4.g, "bootcamp");
  days(s4, d4, g4.g, 140, {});
  const worlds = d4.clubs["2"].bootcamp.offers.find((x) => x.lan === "World Championship");
  assert.ok(worlds && s4.teams[worlds.teamId].region === "eu" && worlds.teamId !== 2);

  const s5 = world();
  const d5 = logic.defaults();
  const g5 = fakeGame();
  logic.buy(s5, d5, g5.g, "bootcamp");
  days(s5, d5, g5.g, 140, { bootcampPerSeason: 0 });
  assert.equal(d5.clubs["2"].bootcamp.offers.length, 0);
  assert.deepEqual(g5.mails.map((m) => m.kind), ["built-bootcamp"]);
  // requests without mails
  const s6 = world();
  const d6 = logic.defaults();
  const g6 = fakeGame();
  logic.buy(s6, d6, g6.g, "bootcamp");
  days(s6, d6, g6.g, 15, { mails: false });
  assert.equal(d6.clubs["2"].bootcamp.offers.length, 1);
  assert.deepEqual(g6.mails.map((m) => m.kind), ["built-bootcamp"]);
});

test("club-business: a club higher in the ranking pays more", () => {
  const state = world();
  const g = fakeGame().g;
  const top = logic.rentPrice(state, g, 0);
  const mid = logic.rentPrice(state, g, 5);
  const low = logic.rentPrice(state, g, 11);
  assert.equal(top, 45000);
  assert.ok(top > mid && mid > low && low >= 12000);
  assert.equal(logic.rentPrice(state, g, 0, { incomeScale: 50 }), 22500);
  assert.deepEqual(logic.renters(state, { event: { field: [2, 5, 14] } }), [5]);
  assert.deepEqual(logic.renters(state, { event: { field: [] } }), [0, 1, 3, 4, 5], "no field yet: the best ranked of the region");
});

// ---------------------------------------------------------------- page data, old addon

test("club-business: the page data", () => {
  const state = world();
  const data = logic.defaults();
  const game = fakeGame();
  const empty = logic.view(state, data, game.g);
  assert.equal(empty.club, "Club 2");
  assert.equal(empty.week, 0);
  assert.deepEqual(empty.buildings.map((b) => [b.key, b.owned, b.affordable]), [["store", false, true], ["studio", false, true], ["bootcamp", false, true]]);
  assert.ok(empty.buildings[0].est.money > 0 && empty.buildings[0].est.moneyBusy > empty.buildings[0].est.money);
  assert.ok(empty.buildings[1].est.club > 0);
  assert.equal(empty.buildings[2].best.team, "Club 0");
  assert.equal(empty.buildings[2].next.name, "Major 1");
  logic.buy(state, data, game.g, "store");
  const v = logic.view(state, data, game.g);
  assert.equal(v.week, v.buildings[0].est.money);
  assert.equal(logic.view(world({ mode: "player" }), data, game.g), null);
  assert.ok(JSON.stringify(data).length < 2000, "small");
});

test("club-business: buildings of the old addon are taken over, read only", () => {
  const state = world({
    rlcBiz: {
      store: { teamId: 2, since: "2025-11-01", paidTo: "2026-01-31", paid: 300000, earned: 50000, weeks: 13 },
      studio: null,
      bootcamp: { teamId: 2, since: "2025-12-01", paidTo: "2025-12-01", rentals: [{ season: 1, teamId: 5, team: "Club 5", lan: "Major 1", from: "a", to: "b", price: 20000 }], seen: { x: true }, offers: [{ id: 1, status: "open" }], nextId: 2 },
    },
  });
  const before = JSON.stringify(state.rlcBiz);
  const data = logic.defaults();
  assert.equal(logic.importOld(state, data), 2);
  assert.equal(JSON.stringify(state.rlcBiz), before);
  assert.equal(data.clubs["2"].store.weeks, 13);
  assert.equal(data.clubs["2"].bootcamp.rentals.length, 1);
  assert.deepEqual(data.clubs["2"].bootcamp.offers, []);
  assert.equal(data.clubs["2"].studio, null);
  const game = fakeGame();
  days(state, data, game.g, 7, {});
  assert.equal(game.ledger.length, 1, "pays on from where the addon stopped");
  assert.equal(logic.importOld(world(), logic.defaults()), 0);
});

test("club-business: mails and ledger lines in German and English", () => {
  for (const lang of ["de", "en"]) {
    for (const kind of Object.keys(texts.MAILS)) {
      const m = texts.mail(kind, { club: "Club 5", from: "a", to: "b", event: "Major 1", money: "$1" }, lang);
      assert.doesNotMatch(m.title + m.body, /\{\w+\}|ß/);
    }
    for (const key of Object.keys(texts.TEXTS)) assert.doesNotMatch(texts.text(key, { club: "X" }, lang), /\{\w+\}|ß/);
  }
});

// ---------------------------------------------------------------- in a (fake) game

function scope(globals) {
  const sandbox = vm.createContext(globals);
  return (code, value) => {
    sandbox.__v = value;
    return vm.runInContext(code, sandbox);
  };
}

test("club-business: in the game: buy by action, income on game days, the view in the snapshot", async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-cb-"));
  const builtin = path.join(base, "builtin");
  fs.cpSync(PLUGIN, path.join(builtin, "club-business"), { recursive: true });
  const state = world();
  const main = { state, saved: 0, I18N: { getLanguage: () => "de" } };
  main.saveState = () => main.saved++;
  main.snapshot = () => ({ career: main.state });
  const ledger = [];
  const league = {
    pushInbox: (s, m) => s.inbox.push(m),
    ledgerMine: (s, team, kind, amount, note) => ledger.push({ kind, amount, note }),
    fmtMoney: (v) => "$" + v,
    realMoney: () => true,
    pressDate: (iso) => "am " + iso,
  };
  const engine = { advance: (s) => ((s.currentDate = logic.addDays(s.currentDate, 1)), {}) };
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger, pluginDirs: [{ path: builtin, source: "builtin" }] });
  const runMain = scope(main);
  new GameAdapter({ kernel, scopes: { main: runMain, league: scope(league) }, engine, logger: logger.child("game") }).attach();
  kernel.start();
  assert.equal(kernel.plugins.get("club-business").status, "active");

  let snap = runMain("snapshot()");
  assert.equal(snap.rlcCore.plugins["club-business"].buildings.length, 3);
  assert.equal(state.rlcCore, undefined, "looking does not write into the save");

  const res = await kernel.invoke("club-business", "buy", "bootcamp");
  assert.equal(res.ok, true);
  assert.equal(main.saved, 1);
  assert.equal(state.inbox[0].title, "Das Bootcamp steht");
  for (let i = 0; i < 15; i++) engine.advance(state);
  const mail = state.inbox[state.inbox.length - 1];
  assert.match(mail.title, /möchte dein Bootcamp mieten/);
  assert.match(mail.body, /am 2026-02-21/);
  assert.equal(mail.type, "board");
  snap = runMain("snapshot()");
  const req = snap.rlcCore.plugins["club-business"].requests[0];
  assert.equal(mail.data.clubBusiness.offer, req.id);
  const yes = await kernel.invoke("club-business", "answer", { id: req.id, yes: true });
  assert.equal(yes.ok, true);
  assert.equal(mail.resolved, true);
  assert.deepEqual(ledger.map((l) => l.kind), ["facility", "facility"]);
  assert.match(ledger[1].note, /Bootcamp an Club \d+ vermietet/);

  // a player career: nothing to see, nothing to buy
  main.state = world({ mode: "player" });
  snap = runMain("snapshot()");
  assert.equal(snap.rlcCore.plugins["club-business"], undefined);
  assert.equal((await kernel.invoke("club-business", "buy", "store")).error, "manager-only");
  kernel.stop();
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
    ui: { addTab: (tab) => tabs.push(tab), addStyle() {}, refresh() {}, update() {}, toast: (m) => toasts.push(m), ...realFormat((n) => globals[n]) },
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

test("club-business ui: manager only, three buildings, requests on the page and in the mail", async () => {
  const state = world();
  const data = logic.defaults();
  const game = fakeGame();
  logic.buy(state, data, game.g, "studio");
  logic.buy(state, data, game.g, "bootcamp");
  days(state, data, game.g, 15, {});
  const view = logic.view(state, data, game.g);
  const req = view.requests[0];
  let snap = { career: state, rlcCore: { plugins: { "club-business": view } } };
  const calls = [];
  const ui = loadUi(path.join(PLUGIN, "ui.js"), {
    id: "club-business",
    snapshot: () => snap,
    invoke: (name, p) => (calls.push([name, p]), { ok: true, price: 1 }),
    globals: { fmtMoney: (v) => "$" + v, fmtFollowers: (n) => String(n) },
  });
  try {
    const tab = ui.tabs[0];
    assert.equal(tab.id, "club-business.main");
    assert.equal(tab.visible(), true);
    assert.equal(tab.badge(), 1);
    const el = await ui.page(tab);
    assert.deepEqual(el.find("cb/").filter((b) => /^cb\/(store|studio|bootcamp)$/.test(b.attrs["data-focus-key"])).map((b) => b.attrs["data-focus-key"]), ["cb/store", "cb/studio", "cb/bootcamp"]);
    assert.match(el.textContent, /Fanshop/);
    el.find("cb/build/store")[0].fire("click");
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(calls[0], ["buy", "store"]);
    el.find("cb/bootcamp")[0].fire("focus");
    assert.match(el.textContent, /Anfragen/);
    assert.equal(el.find("cb/yes/").length, 1);
    el.find("cb/no/")[0].fire("click");
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(calls[1], ["answer", { id: req.id, yes: false }]);
    el.find("cb/studio")[0].fire("focus");
    assert.match(el.textContent, /Club-Follower pro Woche/);
    assert.doesNotMatch(el.textContent, /undefined|NaN|\[object/);

    // the request mail in the game's inbox gets answer buttons; other mails stay as they are
    const mail = { type: "board", data: { clubBusiness: { offer: req.id } } };
    assert.equal(ui.hooks["hub:msgNeedsYou"](false, [mail]), true);
    assert.equal(ui.hooks["hub:msgNeedsYou"](false, [{ type: "board", data: {} }]), false);
    const html = ui.hooks["hub:msgActionsHtml"](() => "GAME", mail);
    assert.equal((html.match(/data-action="club-business-answer"/g) || []).length, 2);
    assert.equal(ui.hooks["hub:msgActionsHtml"](() => "GAME", { type: "board", data: {} }), "GAME");
    assert.equal(ui.hooks["hub:msgActionsHtml"](() => "GAME", { ...mail, resolved: true }), "GAME");
    const click = ui.win.listeners.find((l) => l.type === "click");
    const btn = { getAttribute: (k) => (k === "data-id" ? String(req.id) : "1") };
    click.fn({ target: { closest: () => btn }, preventDefault() {}, stopPropagation() {} });
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(calls[calls.length - 1], ["answer", { id: req.id, yes: true }]);

    snap = { career: world({ mode: "player" }) };
    assert.equal(tab.visible(), false, "hidden in a player career");
    assert.equal(ui.hooks["hub:msgNeedsYou"](false, [mail]), false);
  } finally {
    ui.restore();
  }
});
