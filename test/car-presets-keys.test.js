"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../core/plugins/car-presets/rl-keys");
const manifest = require("../core/plugins/car-presets/plugin.json");

test("keys in Rocket League: the defaults are the keys from before, the hints name them", () => {
  const c = K.config(() => undefined);
  assert.equal(c.pad.search, "XboxTypeS_X");
  assert.equal(c.kb.search, "F");
  assert.equal(c.pad.searchFree, "XboxTypeS_Back");
  assert.equal(c.kb.searchFree, "Tab");
  assert.equal(c.label.en.search, "Square (X) or F");
  assert.equal(c.label.de.searchFree, "Touchpad/View oder Tab");
  assert.deepEqual(K.ACTIONS, ["search", "searchFree", "forfeit"], "the quick replies went with Quick Chat (1-4 and the D-pad are its keys)");
});

test("keys in Rocket League: a choice is taken, a key not in the lists falls back to its default", () => {
  const set = { keySearchPad: "XboxTypeS_Y", keySearchKb: "G", keyForfeitKb: "not a key", keySearchFreePad: "XboxTypeS_DPad_Up" };
  const c = K.config((k) => set[k]);
  assert.equal(c.pad.search, "XboxTypeS_Y");
  assert.equal(c.label.en.search, "Triangle (Y) or G");
  assert.equal(c.label.de.search, "Dreieck (Y) oder G");
  assert.equal(c.kb.forfeit, "F");
  assert.deepEqual(K.clashes(c), [{ a: "searchFree", b: "quickChat", kind: "pad", key: "XboxTypeS_DPad_Up" }], "a hold on a Quick Chat key is named");
});

test("keys in Rocket League: every setting in the manifest, with the lists' options and the defaults", () => {
  for (const a of K.ACTIONS) {
    for (const kind of ["pad", "kb"]) {
      const s = manifest.settings.find((x) => x.key === K.SETTING[a][kind]);
      assert.ok(s, `${K.SETTING[a][kind]} in plugin.json`);
      assert.equal(s.type, "select");
      assert.equal(s.default, K.DEFAULT[a][kind]);
      assert.deepEqual(s.options, K.options(kind));
      assert.ok(s.label.de && s.label.en && !/ß/.test(s.label.de + (s.description ? s.description.de : "")));
    }
  }
});

test("the queue bar's spot: a known one or with the notices; the setting offers them all", () => {
  assert.equal(K.queueSpot("tracker"), "tracker");
  assert.equal(K.queueSpot("top-right"), "top-right");
  assert.equal(K.queueSpot("somewhere"), "");
  assert.equal(K.queueSpot(undefined), "");
  const s = manifest.settings.find((x) => x.key === "queuePosition");
  assert.deepEqual(s.options.map((o) => o.value), K.QUEUE_SPOTS);
  assert.equal(s.default, "");
});
