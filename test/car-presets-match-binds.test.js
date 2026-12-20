"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const mb = require("../core/plugins/car-presets/match-binds");
const manifest = require("../core/plugins/car-presets/plugin.json");

test("match binds: the setting becomes the plugin's config (own keys 5-8 by default, 1-4 stay Quick Chat's; unknown keys dropped)", () => {
  assert.deepEqual(mb.config(() => undefined), { mode: "own", keys: { tacticUp: "Five", tacticDown: "Six", kickoffLeft: "Seven", kickoffRight: "Eight" } });
  const s = { matchBinds: "own", bindTacticUp: "XboxTypeS_LeftThumbStick", bindTacticDown: "F5; quit", bindKickoffLeft: "", bindKickoffRight: "Right" };
  assert.deepEqual(mb.config((k) => s[k]), { mode: "own", keys: { tacticUp: "XboxTypeS_LeftThumbStick", tacticDown: "", kickoffLeft: "", kickoffRight: "Right" } });
  assert.equal(mb.config((k) => (k === "matchBinds" ? "weird" : undefined)).mode, "own");
  assert.equal(mb.config((k) => (k === "matchBinds" ? "off" : undefined)).mode, "off");
});

test("match binds: warnings for keys Rocket League uses, the hub's own keys and two buttons on one key", () => {
  const w = mb.warnings({ mode: "own", keys: { tacticUp: "XboxTypeS_RightThumbStick", tacticDown: "One", kickoffLeft: "F5", kickoffRight: "F5" } });
  assert.deepEqual(
    w.map((x) => [x.action, x.why]),
    [
      ["tacticUp", "rl"],
      ["tacticDown", "rl"],
      ["tacticDown", "hub"],
      ["kickoffRight", "twice"],
    ]
  );
  assert.equal(w[0].what.de, "Rückansicht");
  assert.deepEqual(mb.warnings({ mode: "hub", keys: { tacticUp: "One" } }), []);
  assert.deepEqual(mb.warnings({ mode: "own", keys: { tacticUp: "Five", tacticDown: "", kickoffLeft: "XboxTypeS_LeftThumbStick", kickoffRight: "F8" } }), []);
});

test("match binds: the manifest's settings match the module (German without the sharp s)", () => {
  const byKey = Object.fromEntries(manifest.settings.map((s) => [s.key, s]));
  assert.deepEqual(byKey.matchBinds.options.map((o) => o.value), mb.MODES);
  assert.equal(byKey.matchBinds.default, "own");
  for (const a of mb.ACTIONS) {
    const s = byKey[mb.SETTING[a]];
    assert.ok(s, a);
    assert.equal(s.default, mb.DEFAULT_KEYS[a]);
    assert.deepEqual(s.options, mb.keyOptions());
    assert.ok(s.options.some((o) => o.value === ""));
  }
  const text = JSON.stringify(manifest.settings.filter((s) => s.section === "car-presets.binds"));
  assert.ok(!text.includes("ß"));
  // key names are what the plugin accepts: letters, digits and "_"
  for (const k of mb.KEYS) assert.match(k.value, /^[A-Za-z0-9_]{1,40}$/);
});
