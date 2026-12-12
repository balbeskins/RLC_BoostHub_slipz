"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

const logic = require(path.join(__dirname, "..", "core", "plugins", "club-offers", "logic.js"));
const texts = require(path.join(__dirname, "..", "core", "plugins", "club-offers", "texts.js"));
/** RLC.ui.money / number as the core builds them, on this test's game functions */
const realFormat = (get) => { const f = require("../core/renderer/format").createFormat(get); return { money: f.money, number: f.number }; };

// ---------------------------------------------------------------- a made-up manager career

/**
 * 24 clubs in two regions (12 each); within a region club k is stronger than club k-1.
 * The user manages club 2 (weak) and leads the region in ranking points.
 */
function world(over = {}) {
  const regions = [
    { id: "eu", name: "Europe" },
    { id: "na", name: "North America" },
  ];
  const teams = [];
  const players = [];
  let pid = 1;
  for (let i = 0; i < 24; i++) {
    const ids = [];
    for (let k = 0; k < 4; k++) {
      players.push({ id: pid, name: `Player ${pid}`, teamId: i, rating: 50 + (i % 12) * 3 + k, followers: 1000 * (i + 1) });
      ids.push(pid++);
    }
    teams.push({ id: i, name: `Club ${i}`, region: i < 12 ? "eu" : "na", playerIds: ids, budget: 400000 + i * 50000, wageBudget: 50000 + i * 1000, followers: 5000 * (i + 1) });
  }
  const ranking = {};
  for (const t of teams) ranking[t.id] = (t.id % 12) * 10;
  ranking[2] = 200;
  const fixtures = [];
  for (let i = 0; i < 10; i++) fixtures.push({ id: i + 1, homeId: 2, awayId: 3 + (i % 5), date: `2025-11-${String(10 + i).padStart(2, "0")}`, played: i < 5, games: [] });
  const events = [
    { id: 1, kind: "open", name: "Open 1", stage: "done", championId: 2, field: [2, 3, 4], startDate: "2025-11-01", endDate: "2025-11-09", standings: [{ teamId: 2, placement: 1 }] },
    { id: 2, kind: "major", name: "Major 1", stage: "done", championId: 11, field: [2, 11, 23], startDate: "2025-12-01", endDate: "2025-12-07", standings: [{ teamId: 11, placement: 1 }] },
  ];
  return {
    mode: "manager",
    season: 1,
    currentDate: "2026-01-05",
    startDate: "2025-10-01",
    userTeamId: 2,
    userRegion: "eu",
    userPlayerId: null,
    regions,
    teams,
    players,
    ranking,
    fixtures,
    events,
    boardTarget: 8,
    strikes: 2,
    boardPressure: 3,
    trust: 20,
    sacked: false,
    sackedReason: "",
    negotiations: { 5: {} },
    pendingDeals: [{ id: 1 }],
    offersOut: [{ id: 1, status: "pending" }, { id: 2, status: "done" }],
    offersIn: [{ id: 3, status: "countered" }],
    training: { slots: [{ pid: 7 }, { pid: 8 }] },
    inbox: [],
    ...over,
  };
}

/** the game's side, faked: what main.js passes in */
function fakeGame(state, win) {
  const mails = [];
  const moves = [];
  const g = {
    strength: (s, t) => t.playerIds.map((id) => s.players.find((p) => p.id === id).rating).reduce((a, b) => a + b, 0) / t.playerIds.length,
    lineup: (s, t) => t.playerIds.slice(0, 3),
    rating: (p) => p.rating,
    transferWindow: () => win.value,
    boardTarget: () => 6,
    boardExpect: () => ({ place: 6 }),
    transfer(s, p, from, to) {
      if (from) from.playerIds = from.playerIds.filter((id) => id !== p.id);
      if (to) to.playerIds.push(p.id);
      p.teamId = to ? to.id : -1;
      moves.push({ id: p.id, to: to ? to.id : null });
    },
    moveRegion(s, region) {
      s.userRegion = region;
    },
    ROSTER_MAX: 4,
    TRUST_START: 60,
    money: (v) => "$" + v,
    mail: (s, kind, vars) => mails.push({ kind, vars }),
  };
  return { g, mails, moves };
}

const OPEN = { open: true, kind: "mid-season", closesOn: "2026-02-01", nextOpens: null };
const CLOSED = { open: false, kind: "closed", closesOn: null, nextOpens: "2026-05-01" };

/** play days: tick once per day */
function days(state, data, g, n, opts) {
  for (let i = 0; i < n; i++) {
    state.currentDate = logic.addDays(state.currentDate, 1);
    logic.tick(state, data, g, opts);
  }
}

// ---------------------------------------------------------------- tests

test("club-offers: levels and the strength table", () => {
  assert.deepEqual([0, 0.19, 0.2, 0.5, 0.7, 0.89, 0.9, 1].map(logic.levelOf), [0, 0, 1, 2, 3, 3, 4, 4]);
  const state = world();
  const { g } = fakeGame(state, { value: OPEN });
  const table = logic.strengthTable(state, g);
  assert.equal(table.length, 24);
  assert.equal(table[0].pct, 0);
  assert.equal(table[23].pct, 1);
  for (let i = 1; i < table.length; i++) assert.ok(table[i].s >= table[i - 1].s);
  // a club whose strength cannot be measured is left out, nothing throws
  const broken = { ...g, strength: (s, t) => (t.id === 5 ? NaN : g.strength(s, t)) };
  assert.equal(logic.strengthTable(state, broken).length, 23);
});

test("club-offers: no offers in the window before the first game", () => {
  const state = world({ fixtures: world().fixtures.map((f) => ({ ...f, played: false })), events: [] });
  const data = logic.defaults();
  const { g, mails } = fakeGame(state, { value: OPEN });
  days(state, data, g, 20, {});
  assert.deepEqual(data.plan.dates, []);
  assert.equal(data.offers.length, 0);
  assert.equal(mails.length, 0);
});

test("club-offers: a good season brings offers one by one, by mail, within the caps", () => {
  const state = world();
  const data = logic.defaults();
  const win = { value: OPEN };
  const { g, mails } = fakeGame(state, win);
  logic.tick(state, data, g, {});
  assert.equal(data.window, "1:mid-season");
  assert.ok(data.plan.dates.length >= 1, "a club leading its region gets at least one call");
  assert.ok(data.plan.dates.every((d) => d > state.currentDate && d <= OPEN.closesOn));
  const seen = [];
  for (let i = 0; i < 26; i++) {
    days(state, data, g, 1, { offerDays: 30 });
    for (const o of data.offers) if (!seen.some((x) => x.id === o.id)) seen.push(o);
  }
  assert.equal(seen.length, data.plan.dates.length, "every planned offer arrived");
  assert.equal(mails.filter((m) => m.kind === "offer").length, seen.length, "one mail per offer");
  const table = logic.strengthTable(state, g);
  const mine = table.find((r) => r.id === 2);
  for (const o of seen) {
    assert.notEqual(o.clubId, 2, "not your own club");
    assert.notEqual(o.clubId, 11, "a fresh Major champion does not look for a manager");
    assert.ok(o.level <= logic.levelOf(mine.pct) + 1, "at most one level above your club");
    assert.ok(o.level <= 3, "world-class clubs want a big title first");
    assert.ok(["step-up", "noticed", "project"].includes(o.why));
    assert.ok(o.expires <= OPEN.closesOn);
    assert.equal(o.lineup.length, 3);
  }
  assert.equal(new Set(seen.map((o) => o.clubId)).size, seen.length, "no club calls twice in a window");
  // the same day and club give the same plan (loading a save again changes nothing)
  const again = logic.defaults();
  const copy = world();
  logic.tick(copy, again, fakeGame(copy, win).g, {});
  assert.deepEqual(again.plan.dates, data.plan.dates);
});

test("club-offers: offers expire, a closed window clears them, turned off means none", () => {
  const state = world();
  const data = logic.defaults();
  const win = { value: OPEN };
  const { g } = fakeGame(state, win);
  logic.tick(state, data, g, { offerDays: 3, amount: "many" });
  days(state, data, g, 26, { offerDays: 3, amount: "many" });
  for (const o of data.offers) assert.ok(o.expires >= state.currentDate, "nothing past its date is kept");
  const live = logic.defaults();
  const s2 = world();
  logic.tick(s2, live, fakeGame(s2, win).g, { amount: "many", offerDays: 30 });
  days(s2, live, fakeGame(s2, win).g, 20, { amount: "many", offerDays: 30 });
  assert.ok(live.offers.length > 0);
  win.value = CLOSED;
  days(s2, live, fakeGame(s2, win).g, 1, {});
  assert.equal(live.offers.length, 0);
  assert.equal(live.window, null);

  const off = logic.defaults();
  const s3 = world();
  win.value = OPEN;
  days(s3, off, fakeGame(s3, win).g, 25, { enabled: false });
  assert.equal(off.offers.length, 0);
  assert.equal(off.plan, null);
});

test("club-offers: a player career is left alone", () => {
  const state = world({ mode: "player" });
  const data = logic.defaults();
  const { g, mails } = fakeGame(state, { value: OPEN });
  days(state, data, g, 25, {});
  assert.deepEqual(data, logic.defaults());
  assert.equal(mails.length, 0);
  assert.deepEqual(logic.accept(state, data, g, 1), { ok: false, error: "manager-only" });
});

test("club-offers: big clubs call after a big title; champions are not on the list", () => {
  const state = world();
  const data = logic.defaults();
  const { g } = fakeGame(state, { value: OPEN });
  logic.updateRep(state, data, g, true);
  assert.deepEqual(data.rep.champs, [{ id: 11, s: 1 }]);
  const table = logic.strengthTable(state, g);
  // as if the user's club were strong: level 3, so world-class is next
  const strong = table.find((r) => r.id === 22);
  let rows = logic.candidates(state, data, table, strong, {});
  assert.ok(rows.every((r) => logic.levelOf(r.pct) <= 3));
  assert.ok(!rows.some((r) => r.id === 11));
  data.rep.bigWin = 1;
  rows = logic.candidates(state, data, table, strong, {});
  assert.ok(rows.some((r) => logic.levelOf(r.pct) === 4), "after a Major title world-class clubs may call");
  rows = logic.candidates(state, { ...data, rep: { ...data.rep, bigWin: null } }, table, strong, { bigClubsNeedTitle: false });
  assert.ok(rows.some((r) => logic.levelOf(r.pct) === 4), "the setting lifts the rule");
});

test("club-offers: sacked, three clubs near the bottom offer a new start, once", () => {
  const state = world({ sacked: true, sackedReason: "Finished last." });
  const data = logic.defaults();
  const { g, mails } = fakeGame(state, { value: CLOSED });
  logic.tick(state, data, g, {});
  assert.equal(data.offers.length, 3);
  assert.equal(data.sackDone, true);
  const table = logic.strengthTable(state, g);
  for (const o of data.offers) {
    assert.equal(o.why, "restart");
    assert.equal(o.expires, null);
    assert.notEqual(o.clubId, 2);
    assert.ok(table.find((r) => r.id === o.clubId).pct <= 0.3);
  }
  assert.equal(new Set(data.offers.map((o) => o.region)).size, 2, "from both regions where possible");
  assert.deepEqual(mails.map((m) => m.kind), ["sacked"]);
  logic.tick(state, data, g, {});
  assert.equal(mails.length, 1, "only once");
  assert.equal(logic.view(state, data, g).sacked, true);
  assert.equal(logic.tick(state, data, g, { sackOffers: false }), undefined);

  const off = logic.defaults();
  logic.tick(world({ sacked: true }), off, g, { sackOffers: false });
  assert.equal(off.offers.length, 0);
});

test("club-offers: accepting takes over the new club, its region and a fresh board", () => {
  const state = world({ sacked: true, userPlayerId: 9, pendingMatch: null });
  const data = logic.defaults();
  const { g, mails, moves } = fakeGame(state, { value: CLOSED });
  logic.tick(state, data, g, {});
  const offer = data.offers.find((o) => o.region === "na") || data.offers[0];
  const neu = state.teams.find((t) => t.id === offer.clubId);
  const beforeIds = neu.playerIds.slice();

  assert.deepEqual(logic.accept(state, data, g, 999), { ok: false, error: "gone" });
  assert.deepEqual(logic.accept({ ...state, pendingMatch: 4 }, data, g, offer.id), { ok: false, error: "match" });

  const res = logic.accept(state, data, g, offer.id);
  assert.equal(res.ok, true);
  assert.equal(res.club, neu.name);
  assert.equal(state.userTeamId, neu.id);
  assert.equal(state.userRegion, neu.region);
  assert.equal(state.sacked, false);
  assert.equal(state.sackedReason, "");
  assert.equal(state.strikes, 0);
  assert.equal(state.boardPressure, 0);
  assert.equal(state.trust, 60);
  assert.equal(state.boardTarget, 6);
  assert.deepEqual(state.boardExpect, { place: 6 });
  assert.deepEqual(state.seasonStart, { budget: neu.budget, followers: neu.followers });
  assert.deepEqual(state.negotiations, {});
  assert.deepEqual(state.pendingDeals, []);
  assert.deepEqual(state.offersOut.map((o) => o.status), ["withdrawn", "done"]);
  assert.deepEqual(state.offersIn.map((o) => o.status), ["withdrawn"]);
  assert.deepEqual(state.training.slots, [{ pid: 0 }, { pid: 0 }]);
  // the squad was full: the weakest player outside the lineup made room, then the user's player came along
  assert.equal(moves.length, 2);
  assert.deepEqual(moves[0], { id: beforeIds[3], to: null });
  assert.deepEqual(moves[1], { id: 9, to: neu.id });
  assert.ok(neu.playerIds.includes(9));
  assert.equal(state.players.find((p) => p.id === 9).teamId, neu.id);
  assert.equal(data.offers.length, 0);
  assert.deepEqual(data.history.map((h) => [h.fromId, h.toId, h.reason, h.fromRegion, h.toRegion]), [[2, neu.id, "sacked", "eu", neu.region]]);
  assert.equal(mails[mails.length - 1].kind, "welcome");
  assert.equal(mails[mails.length - 1].vars.club, neu.name);
  assert.deepEqual(res.move, data.history[0]);
});

test("club-offers: decline one, or stay and hear nothing more this window", () => {
  const state = world();
  const data = logic.defaults();
  const win = { value: OPEN };
  const { g } = fakeGame(state, win);
  logic.tick(state, data, g, { amount: "many", offerDays: 30 });
  days(state, data, g, 25, { amount: "many", offerDays: 30 });
  const n = data.offers.length;
  assert.ok(n >= 2);
  logic.decline(state, data, data.offers[0].id);
  assert.equal(data.offers.length, n - 1);

  const fresh = logic.defaults();
  const s2 = world();
  logic.tick(s2, fresh, fakeGame(s2, win).g, { amount: "many", offerDays: 30 });
  days(s2, fresh, fakeGame(s2, win).g, 3, { amount: "many", offerDays: 30 });
  logic.decline(s2, fresh, null);
  assert.equal(fresh.offers.length, 0);
  days(s2, fresh, fakeGame(s2, win).g, 20, { amount: "many", offerDays: 30 });
  assert.equal(fresh.offers.length, 0, "no more calls after 'stay'");
});

test("club-offers: the reputation grows with the season and carries over", () => {
  const state = world();
  const data = logic.defaults();
  const { g } = fakeGame(state, { value: OPEN });
  logic.updateRep(state, data, g, true);
  const start = data.rep.value;
  assert.ok(data.rep.cur > start, "leading the region counts more than a weak squad");
  const live = logic.liveRep(state, data, g);
  assert.ok(live > start && live < data.rep.cur);
  state.season = 2;
  state.currentDate = "2026-10-01";
  logic.updateRep(state, data, g, true);
  assert.ok(data.rep.value > start, "the last season was folded in");
  assert.equal(data.rep.season, 2);
  const v = logic.view(state, data, g);
  assert.equal(v.rep.level, logic.levelOf(data.rep.value));
  assert.deepEqual(v.window, { open: true, kind: "mid-season", closesOn: "2026-02-01", nextOpens: null });
});

test("club-offers: the old addon's reputation and moves are taken over, read only", () => {
  const state = world({
    rlcJobs: {
      rep: { value: 0.66, season: 1, bigWin: 1, champs: [{ id: 11, s: 1 }] },
      history: [{ date: "2025-12-20", season: 1, from: "Club 9", to: "Club 2", fromId: 9, toId: 2, fromRegion: "eu", toRegion: "eu", sacked: true }],
      offers: [],
    },
  });
  const before = JSON.stringify(state.rlcJobs);
  const data = logic.defaults();
  assert.equal(logic.importOld(state, data), true);
  assert.equal(data.rep.value, 0.66);
  assert.equal(data.rep.bigWin, 1);
  assert.equal(data.history[0].reason, "sacked");
  assert.equal(JSON.stringify(state.rlcJobs), before, "the old data is not changed");
  assert.equal(logic.importOld(world(), logic.defaults()), false);
});

test("club-offers: mails in German and English", () => {
  for (const lang of ["de", "en"]) {
    for (const kind of ["offer", "sacked", "welcome"]) {
      const m = texts.mail(kind, { club: "Club 5", old: "Club 2", region: "Europe", why: "step-up", budget: "$1", wage: "$2", n: 3, target: 4 }, lang);
      assert.ok(m && m.title && m.body, `${kind} ${lang}`);
      assert.doesNotMatch(m.title + m.body, /\{\w+\}/, "every placeholder is filled");
      assert.doesNotMatch(m.title + m.body, /ß/, "Swiss German: ss");
    }
  }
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
    ui: { addTab: (tab) => tabs.push(tab), addStyle() {}, refresh() {}, update() {}, toast: (m) => toasts.push(m), ...realFormat((n) => globals[n]), asset: () => "", picture: () => null },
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

test("club-offers ui: manager only, offers with a two-step accept, the sacked screen", async () => {
  const state = world({ sacked: true });
  const data = logic.defaults();
  const { g } = fakeGame(state, { value: CLOSED });
  logic.tick(state, data, g, {});
  const view = logic.view(state, data, g);
  let snap = { career: state, rlcCore: { plugins: { "club-offers": view } } };
  const calls = [];
  const ui = loadUi(path.join(__dirname, "..", "core", "plugins", "club-offers", "ui.js"), {
    id: "club-offers",
    snapshot: () => snap,
    invoke: (name, p) => (calls.push([name, p]), name === "accept" ? { ok: true, club: "X" } : { ok: true }),
    globals: { fmtMoney: (v) => "$" + v },
  });
  try {
    const tab = ui.tabs[0];
    assert.equal(tab.id, "club-offers.main");
    assert.equal(tab.visible(), true);
    assert.equal(tab.badge(), 0, "no badge on the sacked screen offers");
    let el = await ui.page(tab);
    const accept = el.find("co/accept/");
    assert.equal(accept.length, 3);
    assert.equal(el.find("co/decline/").length, 0, "after a sacking there is nothing to decline");
    assert.match(el.textContent, /Ein Neustart/);
    assert.doesNotMatch(el.textContent, /undefined|NaN|\[object/);
    accept[0].fire("click");
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(calls, [], "the first press only asks to confirm");
    el = await ui.page(tab);
    assert.match(el.textContent, /bestätigen/);
    el.find("co/accept/")[0].fire("click");
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(calls, [["accept", view.offers[0].id]]);

    // the game's "career over" screen gets the offers, before its own button
    const screen = '<div class="sacked"><button class="btn primary" data-action="reset-career-confirm">New career</button></div>';
    const out = ui.hooks["hub:sackedHtml"](screen);
    assert.equal((out.match(/data-action="club-offers-accept"/g) || []).length, 3);
    assert.ok(out.indexOf("club-offers-accept") < out.indexOf("reset-career-confirm"));
    const click = ui.win.listeners.find((l) => l.type === "click");
    const btn = { getAttribute: () => String(view.offers[1].id) };
    click.fn({ target: { closest: () => btn }, preventDefault() {}, stopPropagation() {} });
    click.fn({ target: { closest: () => btn }, preventDefault() {}, stopPropagation() {} });
    await new Promise((r) => setTimeout(r, 0));
    assert.deepEqual(calls[calls.length - 1], ["accept", view.offers[1].id]);

    // a running career: offers can be declined, the badge counts them
    snap = { career: world(), rlcCore: { plugins: { "club-offers": { ...view, sacked: false } } } };
    assert.equal(tab.badge(), 3);
    assert.equal(ui.hooks["hub:sackedHtml"](screen), screen);
    el = await ui.page(tab);
    assert.equal(el.find("co/decline/").length, 3);
    assert.equal(el.find("co/stay").length, 1);
    snap = { career: world({ mode: "player" }) };
    assert.equal(tab.visible(), false, "hidden in a player career");
  } finally {
    ui.restore();
  }
});
