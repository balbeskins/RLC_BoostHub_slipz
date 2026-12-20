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

test("menu music: volume in steps of 1, 5 by default", () => {
  const raw = JSON.parse(read("core/plugins/menu-music/plugin.json"));
  const vol = raw.settings.find((s) => s.key === "volume");
  assert.equal(vol.step, 1, "the settings slider moves by 1");
  assert.equal(vol.default, 5, "5 until the player sets a volume");
  const ui = read("core/plugins/menu-music/ui.js");
  assert.match(ui, /const DEFAULT_VOLUME = 5;/, "the window falls back to the same default");
  assert.doesNotMatch(ui, /step: "5"/);
});

/** runs the window part with the SDK's fake DOM and small stubs for what the fake has not (Audio, timers, window) */
async function runMusicWindow(opts) {
  const { install, text } = require("../sdk/testing/fake-dom");
  const { h } = require("../core/renderer/dom");
  const dom = install();
  const g = globalThis;
  const saved = { Audio: g.Audio, window: g.window, setInterval: g.setInterval };
  const intervals = [];
  g.setInterval = (fn) => (intervals.push(fn), 0);
  g.window = { innerWidth: 1280, addEventListener() {} };
  g.Audio = class {
    constructor() {
      this.paused = true;
      this.volume = 1;
      this.attrs = {};
    }
    getAttribute(k) {
      return k === "src" && this.src ? this.src : null;
    }
    addEventListener() {}
    play() {
      this.paused = false;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
  };
  dom.document.head = dom.document.createElement("head");
  dom.document.hidden = false;
  dom.document.hasFocus = () => true;
  const settings = { ...opts.settings };
  const foots = [];
  const ctx = {
    ui: { addStyle() {}, setNavNote() {}, addQuickFoot: (def) => foots.push(def) },
    t: (x, vars) => String(x.en).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m)),
    dom: { h },
    log: { warn() {} },
    settings: { get: (k) => settings[k], set: (k, v) => (settings[k] = v) },
    invoke: async (action) => (action === "list" ? { dir: "music", tracks: opts.tracks } : { match: false }),
  };
  delete require.cache[require.resolve("../core/plugins/menu-music/ui.js")];
  require("../core/plugins/menu-music/ui.js")(ctx);
  const flush = () => new Promise((r) => setImmediate(r));
  await flush();
  return {
    document: dom.document,
    settings,
    foots,
    text,
    flush,
    tick: async () => {
      for (const fn of intervals) await fn();
      await flush();
    },
    restore() {
      dom.restore();
      for (const [k, v] of Object.entries(saved)) {
        if (v === undefined) delete g[k];
        else g[k] = v;
      }
    },
  };
}

for (const [name, tracks] of [
  ["an empty music folder", []],
  ["a folder with a track", [{ file: "a.mp3", title: "Song A", url: "file:///music/a.mp3" }]],
]) {
  test(`menu music: the player card never shows "null" (${name}), also after a redraw`, async () => {
    const w = await runMusicWindow({ tracks, settings: {} });
    try {
      const speaker = w.document.body.querySelector("[data-mm-speaker]");
      assert.ok(speaker, "the speaker floats on the start screens");
      speaker.dispatchEvent({ type: "click", target: speaker, preventDefault() {}, stopPropagation() {} });
      const card = w.document.body.querySelector(".mm-card");
      assert.ok(card, "the speaker opens the card");
      assert.doesNotMatch(w.text(card), /null/);
      // something the card shows changes (music switched off): the card redraws in place
      w.settings.play = false;
      await w.tick();
      assert.match(w.text(card), /Music is off/, "the card was redrawn");
      assert.doesNotMatch(w.text(card), /null/, 'no "null" under the volume slider');
      const slider = card.querySelector('input[type="range"]');
      assert.equal(slider.getAttribute("step"), "1");
      assert.equal(slider.getAttribute("value"), "5", "the default volume");
      // the L2 foot draws the same controls
      const foot = w.document.createElement("div");
      w.foots[0].render(foot, { refresh() {} });
      assert.doesNotMatch(w.text(foot), /null/);
    } finally {
      w.restore();
    }
  });
}
