"use strict";

/**
 * Menu music (core/plugins/menu-music): the player's own files from <RL Career Core>\music; BoostHub ships none.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const F = require("../core/plugins/menu-music/files");
const { validateManifest } = require("../core/kernel/manifest");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test("menu music: the folder's music files and one level of sub-folders, sorted, with plain titles", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-music-"));
  for (const f of ["b_song.mp3", "a song.OGG", "cover.jpg", "notes.txt", "sub/c.flac", "sub/deep/d.mp3", "e.wav"]) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), "x");
  }
  const list = F.list(dir);
  assert.deepEqual(list.map((x) => x.file), ["a song.OGG", "b_song.mp3", "e.wav", path.join("sub", "c.flac")]);
  assert.equal(list[1].title, "b song");
  assert.ok(list.every((x) => x.url.startsWith("file:///")));
  assert.deepEqual(F.list(path.join(dir, "missing")), [], "no folder, no music");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("menu music: the plugin ships no music, pauses while playing by default and has its L2 row", () => {
  const raw = JSON.parse(read("core/plugins/menu-music/plugin.json"));
  assert.deepEqual(validateManifest(raw).errors, []);
  const set = Object.fromEntries(raw.settings.map((s) => [s.key, s]));
  assert.equal(set.play.default, true);
  assert.equal(set.inMatch.default, false, "paused while playing unless switched on");
  assert.equal(set.background.default, false);
  assert.equal(set.volume.type, "number");
  assert.equal(set.openFolder.type, "action");
  const files = fs.readdirSync(path.join(ROOT, "core/plugins/menu-music"));
  assert.ok(files.every((f) => !F.EXT.has(path.extname(f).toLowerCase())), "no music files in the plugin");
  const ui = read("core/plugins/menu-music/ui.js");
  assert.match(ui, /addQuickFoot/);
  assert.doesNotMatch(ui, /innerHTML/);
  assert.match(read("core/renderer/shell.js"), /addQuickFoot\(def\)/);
  assert.match(read("core/renderer/main.js"), /addQuickFoot: \(def\) => shell\.addQuickFoot\(def\)/);
});
