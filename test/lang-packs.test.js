"use strict";
// The built-in language packs (core/plugins/lang-*): valid manifests, every line keeps its English text's
// {placeholders}, tags and line breaks, and the text finder sees BoostHub's screens.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const { validateManifest } = require("../core/kernel/manifest");
const { fits } = require("../scripts/lang-merge");
const { coreTexts, literal } = require("../scripts/lang-texts");

const PLUGINS = path.join(__dirname, "..", "core", "plugins");
const packs = fs.readdirSync(PLUGINS).filter((d) => /^lang-[a-z]{2,3}(-[a-z0-9]+)?$/.test(d));

test("language packs: ru, pl and pt are there, each a valid plugin with its file", () => {
  for (const id of ["lang-ru", "lang-pl", "lang-pt"]) assert.ok(packs.includes(id), id);
  for (const id of packs) {
    const m = JSON.parse(fs.readFileSync(path.join(PLUGINS, id, "plugin.json"), "utf8"));
    const r = validateManifest(m);
    assert.deepEqual(r.errors || [], [], id);
    assert.equal(m.languages.length, 1, id);
    assert.ok(fs.existsSync(path.join(PLUGINS, id, m.languages[0].file)), id);
  }
});

test("language packs: every line keeps the English text's placeholders, tags and line breaks", () => {
  for (const id of packs) {
    const m = JSON.parse(fs.readFileSync(path.join(PLUGINS, id, "plugin.json"), "utf8"));
    const pack = JSON.parse(fs.readFileSync(path.join(PLUGINS, id, m.languages[0].file), "utf8"));
    for (const part of ["game", "core"]) {
      const bad = Object.entries(pack[part] || {}).filter(([en, tr]) => !fits(en, tr));
      assert.deepEqual(bad.slice(0, 5), [], `${id} ${part}`);
    }
  }
});

test("language texts: the finder reads L(), t() and { de, en } texts, not built ones", () => {
  assert.equal(literal('"a \\"b\\""'), 'a "b"');
  assert.equal(literal("'it\\'s'"), "it's");
  assert.equal(literal("`x ${y}`"), null);
  const all = coreTexts();
  assert.ok(all.length > 3000, `${all.length} texts`);
  assert.ok(all.includes("Open the music folder"), "a plugin screen's button");
  assert.ok(all.includes("First kickoff waits for you"), "a setting's label");
});

test("main process: ctx.t picks the game's language, else the pack's line by the English text, else English", () => {
  const os = require("os");
  const { Kernel } = require("../core/kernel/kernel");
  const { Logger } = require("../core/kernel/logger");
  const k = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: fs.mkdtempSync(path.join(os.tmpdir(), "rlc-t-")), logger: new Logger({ console: false }), pluginDirs: [] });
  const text = { de: "Zurück", en: "Back" };
  assert.equal(k.t(text), "Back", "English until the boot says otherwise");
  let lang = "de";
  k.language = () => lang;
  assert.equal(k.t(text), "Zurück");
  lang = "pl";
  assert.equal(k.t(text), "Back", "no pack: English");
  k.lookup = (en, code) => (code === "pl" && en === "Back" ? "Wstecz" : null);
  assert.equal(k.t(text), "Wstecz", "a pack's line by the English text");
  assert.equal(k.t({ de: "{n} Tore", en: "{n} goals" }, { n: 3 }), "3 goals", "placeholders filled");
  assert.equal(k.t(text, null, "de"), "Zurück", "another language on request");
  assert.equal(k.t("plain"), "plain");
});
