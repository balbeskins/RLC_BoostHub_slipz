"use strict";

// Buttons with a second meaning when held: L2 (quick navigation) and △ (the side panel). A short press keeps the
// button's own action; held long enough, the other one fires, and the ring in the header follows ("hold" events).

const test = require("node:test");
const assert = require("node:assert/strict");
const { Input, HOLDS } = require("../core/renderer/input");

function input() {
  const i = new Input({ logger: { info() {}, warn() {}, error() {} } });
  const actions = [];
  const holds = [];
  i.onAction((a, source) => void actions.push(`${a}:${source}`));
  i.onHold((e) => holds.push(`${e.action}:${e.phase}`));
  return { i, actions, holds };
}

test("holds: a short press is the button's own action, a long one its second meaning; the ring follows", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { i, actions, holds } = input();
  // L2: short = one tab back, held = quick navigation
  i.holdStart("prevTab", "pad");
  t.mock.timers.tick(HOLDS.prevTab.ms - 50);
  i.holdEnd("prevTab", "pad");
  assert.deepEqual(actions, ["prevTab:gamepad"]);
  assert.deepEqual(holds, ["prevTab:start", "prevTab:end"]);
  i.holdStart("prevTab", "key");
  t.mock.timers.tick(HOLDS.prevTab.ms + 10);
  i.holdEnd("prevTab", "key");
  assert.deepEqual(actions, ["prevTab:gamepad", "quick:keyboard"], "held: only the quick navigation");
  assert.deepEqual(holds.slice(2), ["prevTab:start", "prevTab:fire"]);
  // △: short = its own action (a context hint, the game's), held = the side panel
  actions.length = 0;
  holds.length = 0;
  i.holdStart("aux2", "pad");
  t.mock.timers.tick(100);
  i.holdEnd("aux2", "pad");
  i.holdStart("aux2", "pad");
  t.mock.timers.tick(HOLDS.aux2.ms);
  i.holdEnd("aux2", "pad");
  assert.deepEqual(actions, ["aux2:gamepad", "social:gamepad"]);
  assert.deepEqual(holds, ["aux2:start", "aux2:end", "aux2:start", "aux2:fire"]);
  assert.ok(HOLDS.aux2.ms >= HOLDS.prevTab.ms, "△ waits a little longer: its short press must stay easy");
});

test("holds: △ only has its second meaning when the core says so; a short △ waits like every press after a screen change", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { i, actions } = input();
  assert.equal(i.canHold("aux2"), false, "no side panel: △ is a plain button");
  assert.equal(i.canHold("prevTab"), true);
  // the input guard (a save just loaded) holds the short press back
  i.guard = { allows: () => false };
  i.holdStart("aux2", "pad");
  t.mock.timers.tick(50);
  i.holdEnd("aux2", "pad");
  assert.deepEqual(actions, [], "swallowed while the new screen settles");
  // the window lost its focus while held: forgotten, nothing fires
  i.guard = null;
  i.holdStart("aux2", "pad");
  i.holdCancel("aux2");
  t.mock.timers.tick(HOLDS.aux2.ms * 2);
  assert.deepEqual(actions, []);
});
