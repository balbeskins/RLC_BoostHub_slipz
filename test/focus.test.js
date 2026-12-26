"use strict";

/**
 * Controller and arrow keys (core/renderer/focus.js): where a press goes, on the home screen as it is drawn at
 * 1920×1080 (the positions read from the hub). Only what really lies in the pressed direction counts.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const { distance } = require("../core/renderer/focus");

const R = (left, top, w, h) => ({ left, top, width: w, height: h, right: left + w, bottom: top + h });
const HOME = {
  advance: R(56, 353, 206, 54),
  "next-event": R(276, 353, 242, 54),
  "q/wellbeing": R(1556, 449, 52, 52),
  "q/ranked": R(1812, 449, 52, 52),
  "today-card": R(56, 519, 588, 294),
  "today-next": R(292, 722, 273, 37),
  season: R(666, 519, 588, 294),
  table: R(1276, 519, 588, 294),
  training: R(56, 839, 588, 156),
  inbox: R(666, 839, 588, 156),
  news: R(1276, 839, 588, 156),
};
/** where a press from `from` goes (the nearest that lies that way), or null */
function go(from, dir, layout = HOME) {
  let best = null;
  let score = Infinity;
  for (const [k, r] of Object.entries(layout)) {
    if (k === from) continue;
    const s = distance(layout[from], r, dir);
    if (s < score) {
      score = s;
      best = k;
    }
  }
  return best;
}

test("focus: left and right stay in the row, nothing beside or behind counts", () => {
  assert.equal(go("today-card", "right"), "season");
  assert.equal(go("season", "right"), "table");
  assert.equal(go("table", "right"), null, "the last card: no jump up to the small icons");
  assert.equal(go("news", "right"), null, "the last tile: no jump up to the small icons");
  assert.equal(go("training", "right"), "inbox");
  assert.equal(go("inbox", "left"), "training");
  assert.equal(go("q/wellbeing", "right"), "q/ranked");
  assert.equal(go("next-event", "right"), null, "the hero's last button: no jump down to a card");
  assert.equal(go("q/wellbeing", "left"), null, "the small icons: no jump down to a card");
  assert.equal(go("today-next", "left"), null, "the button in the Today card: no jump up to the hero");
});

test("focus: up and down go to what lies above and below", () => {
  assert.equal(go("today-card", "up"), "next-event", "from the Today card up to the hero's buttons");
  assert.equal(go("today-card", "down"), "training");
  assert.equal(go("season", "down"), "inbox");
  assert.equal(go("season", "up"), "next-event", "the hero, not the header (the header only when nothing is above)");
  assert.equal(go("table", "up"), "q/wellbeing");
  assert.equal(go("news", "up"), "table");
  assert.equal(go("training", "down"), null);
});

test("focus: a few pixels of overlap still count (cards that touch)", () => {
  const L = { a: R(0, 0, 100, 50), b: R(97, 0, 100, 50) };
  assert.equal(go("a", "right", L), "b");
  const M = { a: R(0, 0, 100, 50), b: R(90, 0, 100, 50) };
  assert.equal(go("a", "right", M), null, "10 px under it is beside it, not to the right");
});

test("focus: a page does not start in its search field (the keys for the next section would be typed into it)", () => {
  const { FocusNav } = require("../core/renderer/focus");
  const el = (tagName, top, type) => ({ tagName, type, classList: { contains: () => false }, matches: () => false, closest: () => null, getBoundingClientRect: () => ({ top, left: 0 }) });
  const search = el("INPUT", 10, "search");
  const button = el("BUTTON", 90);
  const self = { shell: { chromeEl: { contains: () => false } }, starts: [] };
  assert.equal(FocusNav.prototype.firstIn.call(self, [search, button]), button);
  assert.equal(FocusNav.prototype.firstIn.call(self, [search]), search, "unless there is nothing else");
});

// ---------------------------------------------------------------- a long window: its text scrolls, its buttons stay

/**
 * A window with a list that scrolls: `items` are [name, where it lies in the list, height]; "close" sticks to the
 * bottom edge. The numbers are those of a club's window at 1280x720.
 */
function longWindow(t, items, { height = 617, max = 2891 } = {}) {
  const { FocusNav } = require("../core/renderer/focus");
  const before = global.getComputedStyle;
  const doc = global.document;
  t.after(() => Object.assign(global, { getComputedStyle: before, document: doc }));
  global.document = /** @type {any} */ ({ documentElement: null });
  global.getComputedStyle = (x) => x.style;
  const log = [];
  const list = { nodeType: 1, style: { overflowY: "auto", position: "static" }, scrollTop: 0, scrollHeight: height + max, clientHeight: height, parentElement: null };
  list.getBoundingClientRect = () => R(360, 79, 560, height);
  list.contains = (x) => x === list || x.parentElement === list || (x.parentElement && x.parentElement.parentElement === list);
  list.scrollBy = ({ top }) => (list.scrollTop = Math.max(0, Math.min(max, list.scrollTop + top)));
  const el = (name, parent, rect) => ({ name, nodeType: 1, style: { overflowY: "visible", position: "static" }, scrollHeight: 0, clientHeight: 0, parentElement: parent, isConnected: true, dataset: {}, classList: { add() {}, remove() {} }, contains: (x) => x === null, getBoundingClientRect: rect, getRootNode: () => ({}), getAttribute: () => null, className: "", tagName: "BUTTON", textContent: name, matches: () => true, focus() {}, scrollIntoView: () => log.push(name) });
  const foot = el("foot", list, () => R(360, 79 + height - 79, 560, 79));
  foot.style.position = "sticky";
  const close = el("close", foot, () => R(595, 79 + height - 67, 80, 43));
  const all = [...items.map(([name, top, h]) => el(name, list, () => R(384, 79 + top - list.scrollTop, 500, h))), close];
  const nav = Object.assign(Object.create(FocusNav.prototype), { shell: { chromeEl: { contains: () => false } }, current: null, candidates: () => all, modalNow: () => null });
  global.ShadowRoot = global.ShadowRoot || class {};
  nav.current = close;
  return { nav, list, log, go: (dir) => (nav.move(dir), nav.current.name) };
}

test("focus: what lies far below is reached step by step, not jumped to over a list nobody has read", (t) => {
  const w = longWindow(t, [["row 1", 3300, 40], ["row 2", 3340, 40]]);
  const seen = [];
  for (let i = 0; i < 20 && w.nav.current.name === "close"; i++) {
    const at = w.list.scrollTop;
    w.go("down");
    seen.push(w.list.scrollTop - at);
  }
  assert.equal(w.nav.current.name, "row 1");
  assert.ok(seen.length > 6 && seen.every((d) => d < w.list.clientHeight * 0.75), "each press shows what comes next: " + seen);
});

test("focus: a thing close by is selected at once, as ever", (t) => {
  const w = longWindow(t, [["row 1", 700, 40], ["row 2", 740, 40]]);
  assert.equal(w.go("down"), "row 1");
  assert.equal(w.list.scrollTop, 0);
  assert.deepEqual(w.log, ["row 1"], "and brought into the picture");
});

test("focus: a button that sticks to the edge of a window scrolls nothing when it is selected", (t) => {
  const w = longWindow(t, [["row 1", 100, 40]]);
  w.nav.current = w.nav.candidates()[0];
  assert.equal(w.go("down"), "close");
  assert.deepEqual(w.log, []);
});
