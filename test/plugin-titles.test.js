"use strict";

// Plugins' names in the window's language: "title" in plugin.json, the settings page's group headings.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { validateManifest } = require("../core/kernel/manifest");
const { groupName, settingText } = require("../core/renderer/page-settings");

const PLUGINS = path.join(__dirname, "..", "core", "plugins");

test("plugin titles: every built-in plugin has a German and an English name for the window", () => {
  for (const id of fs.readdirSync(PLUGINS)) {
    const f = path.join(PLUGINS, id, "plugin.json");
    if (!fs.existsSync(f)) continue;
    const { manifest, errors, warnings } = validateManifest(JSON.parse(fs.readFileSync(f, "utf8")));
    assert.deepEqual(errors, [], id);
    assert.ok(!warnings.some((w) => /"title"/.test(w)), `${id}: ${warnings.join("; ")}`);
    assert.ok(manifest.title && manifest.title.de && manifest.title.en, `${id} has no title { de, en }`);
    assert.ok(!/ß/.test(manifest.title.de), `${id}: Swiss spelling (ss)`);
  }
});

test("plugin titles: a bad title is dropped with a warning, the name stays", () => {
  const r = validateManifest({ id: "x-plugin", name: "X", version: "1.0.0", title: "Just text" });
  assert.deepEqual(r.errors, []);
  assert.equal(r.manifest.title, undefined);
  assert.ok(r.warnings.some((w) => /"title"/.test(w)));
  assert.equal(validateManifest({ id: "x-plugin", name: "X", version: "1.0.0", title: { de: "", en: "X" } }).manifest.title, undefined);
});

test("plugin titles: the settings page's heading follows the language, the search finds both", () => {
  const RLC = { t: (v) => (v && typeof v === "object" ? v.en : v) };
  const g = { owner: "tournaments", info: { name: "Turniere", title: { de: "Turniere", en: "Tournaments" } }, settings: [] };
  assert.equal(groupName(RLC, g), "Tournaments");
  assert.equal(groupName(RLC, { owner: "core", info: {} }), "BoostHub");
  assert.equal(groupName(RLC, { owner: "old", info: { name: "Alt" } }), "Alt");
  assert.equal(groupName(RLC, { owner: "bare" }), "bare");
  const text = settingText(RLC, g, { key: "k", label: { de: "A", en: "B" } });
  assert.ok(text.includes("Turniere") && text.includes("Tournaments"));
});
