// @ts-check
"use strict";
// Presses given while a save loads (a double or triple click on the save, Enter once more because the load takes
// long) piled up and arrived on the career's first screen: the next match opened ("Sim match"), or the calendar.
// The core's input guard leaves them out: while a plugin holds input for a new screen, for a moment after the
// screen switches, and every press that began before the switch.
const test = require("node:test");
const assert = require("node:assert");
const { InputGuard, install, screenOf } = require("../core/renderer/input-guard");
const { Input } = require("../core/renderer/input");

/** a window stand-in: Node's EventTarget, events with the fields the guard reads */
function setup(opts) {
  const win = new EventTarget();
  let clock = 0;
  let screen = /** @type {string|null} */ (null);
  const guard = new InputGuard({ quietMs: 700, holdMs: 8000 });
  const logs = [];
  const watch = install(win, guard, { now: () => clock, screenKey: () => screen, log: { info: (m) => logs.push(m) }, ...(opts || {}) });
  // what the game and the core would do with what gets through
  const reached = [];
  for (const type of ["pointerdown", "mousedown", "click", "keydown", "keyup"]) win.addEventListener(type, (e) => reached.push(type + (/** @type {any} */ (e).key ? ":" + /** @type {any} */ (e).key : "")), true);
  /** @param {string} type @param {any} [fields] */
  const fire = (type, fields) => {
    const e = new Event(type, { cancelable: true });
    const f = { isTrusted: true, timeStamp: clock, detail: type === "click" ? 1 : 0, ...(fields || {}) };
    for (const [k, v] of Object.entries(f)) Object.defineProperty(e, k, { value: v });
    win.dispatchEvent(e);
    return !e.defaultPrevented;
  };
  const click = (fields) => {
    fire("pointerdown", fields);
    fire("mousedown", fields);
    return fire("click", fields);
  };
  return {
    guard,
    watch,
    reached,
    logs,
    fire,
    click,
    at: (/** @type {number} */ t) => (clock = t),
    switchTo: (/** @type {string|null} */ s) => {
      screen = s;
      return watch.check();
    },
  };
}

test("input guard: the screen comes from the game's snapshot (start menu, career by save, Kick Off)", () => {
  assert.strictEqual(screenOf(null), null);
  assert.strictEqual(screenOf({ saveId: null }), null);
  assert.strictEqual(screenOf({ saveId: "team-vitality", career: { teams: [] } }), "career:team-vitality");
  assert.strictEqual(screenOf({ saveId: null, career: { kickoff: { kits: {} } } }), "kickoff");
});

test("input guard: clicks are free until a screen switch", () => {
  const s = setup();
  s.at(5000);
  assert.strictEqual(s.click(), true);
  assert.strictEqual(s.switchTo(null), false, "no switch: same screen");
});

test("input guard: clicks that piled up during the load are left out on the new screen (double and triple click)", () => {
  const s = setup();
  s.at(10000);
  // the click that loads goes through; career-ui then holds input for the load
  assert.strictEqual(s.click(), true);
  s.guard.hold(10010);
  // more clicks on the save while it loads
  s.at(10300);
  assert.strictEqual(s.click(), false);
  s.at(10450);
  assert.strictEqual(s.click(), false);
  // the career shows; the queued clicks arrive right after (as seen live: four within 5 ms, their buttons went
  // down before the switch)
  s.at(11000);
  assert.strictEqual(s.switchTo("career:team-vitality"), true);
  for (const t of [11001, 11002, 11004]) {
    s.at(t);
    assert.strictEqual(s.fire("click", { detail: 2 }), false, "a queued click");
  }
  assert.deepStrictEqual(s.reached.filter((r) => r === "click"), ["click"], "only the click that loaded reached the game");
  assert.ok(s.logs.length >= 1, "the core notes it once");
});

test("input guard: a press that began before the switch is left out, also after the quiet moment", () => {
  const s = setup();
  s.at(1000);
  s.fire("pointerdown");
  s.fire("mousedown");
  s.at(1500);
  s.switchTo("career:x");
  s.at(3000);
  assert.strictEqual(s.fire("click"), false, "its button went down on the old screen");
  // a new click after the quiet moment acts
  s.at(3100);
  assert.strictEqual(s.click(), true);
});

test("input guard: the quiet moment after a switch, then everything acts again", () => {
  const s = setup();
  s.at(1000);
  s.switchTo("kickoff");
  s.at(1500);
  assert.strictEqual(s.click(), false, "a fresh click 0.5 s after the switch");
  s.at(1701);
  assert.strictEqual(s.click(), true);
});

test("input guard: Enter, also held down (repeats) since before the switch", () => {
  const s = setup();
  s.at(1000);
  assert.strictEqual(s.fire("keydown", { key: "Enter" }), true);
  s.at(1100);
  s.switchTo("career:x");
  // the key is still held: its repeats belong to the press on the old screen
  s.at(2500);
  assert.strictEqual(s.fire("keydown", { key: "Enter", repeat: true }), false);
  assert.strictEqual(s.fire("keyup", { key: "Enter" }), false);
  // a new press acts
  s.at(2600);
  assert.strictEqual(s.fire("keydown", { key: "Enter" }), true);
  // other keys (arrows) are never held back
  s.at(1150);
  s.switchTo(null);
  assert.strictEqual(s.fire("keydown", { key: "ArrowDown" }), true);
});

test("input guard: a hold ends when the screen shows, or after holdMs when it never does", () => {
  const s = setup();
  s.guard.hold(0);
  s.at(5000);
  assert.strictEqual(s.click(), false);
  s.at(8001);
  assert.strictEqual(s.click(), true, "a load that failed gives the mouse back");
});

test("input guard: our own presses (untrusted clicks, a focused button's Enter click) are not judged as mouse", () => {
  const s = setup();
  s.at(1000);
  s.switchTo("career:x");
  s.at(1100);
  assert.strictEqual(s.fire("click", { isTrusted: false, detail: 0 }), true);
  assert.strictEqual(s.fire("click", { detail: 0 }), true);
});

test("input guard: the controller's press buttons wait right after a switch, moving does not", () => {
  const input = new Input({ logger: { info() {}, warn() {}, error() {} } });
  const guard = new InputGuard({ quietMs: 700 });
  input.guard = guard;
  const got = [];
  input.onAction((a) => (got.push(a), true));
  const pad = (/** @type {number[]} */ down) => ({ index: 0, id: "DualSense", mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) });
  const realNow = performance.now;
  let clock = 1000;
  // @ts-ignore
  performance.now = () => clock;
  try {
    guard.shown(1000);
    clock = 1200;
    input.readPad(pad([0])); // ✕ right after the switch
    input.readPad(pad([])); // let go
    input.readPad(pad([13])); // d-pad down
    input.readPad(pad([]));
    assert.deepStrictEqual(got, ["down"]);
    clock = 1800;
    input.readPad(pad([0]));
    assert.deepStrictEqual(got, ["down", "confirm"]);
  } finally {
    performance.now = realNow;
  }
});
