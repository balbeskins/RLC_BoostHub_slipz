"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const P = require("../core/renderer/page-settings.js");

test("settings by topic: every built-in plugin has one topic, the core first, unknown plugins under More", () => {
  const dir = path.join(__dirname, "..", "core", "plugins");
  const plugins = fs.readdirSync(dir).filter((d) => fs.existsSync(path.join(dir, d, "plugin.json")));
  const listed = P.CATEGORIES.flatMap((c) => c.plugins);
  for (const p of plugins) assert.ok(listed.includes(p), `${p} has a topic`);
  assert.equal(new Set(listed).size, listed.length, "no plugin in two topics");
  for (const c of P.CATEGORIES) assert.ok(c.title.de && c.title.en, `${c.id}: both languages`);
  assert.ok(!JSON.stringify(P.CATEGORIES).includes("ß"), "German with ss");

  const g = (owner) => ({ owner, settings: [{ key: "x" }] });
  const cats = P.byCategory([g("ranked"), g("core"), g("someone-elses"), g("car-presets")]);
  assert.deepEqual(cats.map((c) => c.id), ["boosthub", "rl", "online", "more"], "in the topics' order, empty ones left out");
  assert.deepEqual(cats[3].groups.map((x) => x.owner), ["someone-elses"]);
});
