"use strict";

// player-photos: which picture a player gets (own, game, pack), the own pictures (picked and from the folder),
// and the pack builder's list of players (scripts/player-photos.js), without the network.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const M = require("../core/plugins/player-photos/model");
const activate = require("../core/plugins/player-photos/main");
const builder = require("../scripts/player-photos");

const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

test("player photos: the game's name key", () => {
  assert.equal(M.keyOf("Hyderr"), "hyderr");
  assert.equal(M.keyOf(".pyyros"), "pyyros");
  assert.equal(M.keyOf("Dark(?)"), "dark");
  assert.equal(M.keyOf(""), "");
});

test("player photos: own picture, then the game's photo, then the pack (real players only)", () => {
  const src = {
    own: { hyderr: PNG },
    pack: { gramma: { file: "photos/gramma.jpg" }, jyzz: { file: "photos/jyzz.jpg" } },
    ownOn: true,
    packOn: true,
    url: (/** @type {string} */ f) => "file:///plugin/" + f,
  };
  const none = () => null;
  const game = () => ({ file: "Hyderr.jpg", x: 40, y: 30 });
  assert.deepEqual(M.photoFor({ name: "Hyderr", real: true }, src, game), { src: PNG, x: 50, y: 50, own: true }, "own first, before the game's");
  assert.deepEqual(M.photoFor({ name: "Hyderr", real: true }, { ...src, ownOn: false }, game), { file: "Hyderr.jpg", x: 40, y: 30 });
  assert.deepEqual(M.photoFor({ name: "Gramma", real: true }, src, none), { src: "file:///plugin/photos/gramma.jpg", x: 50, y: 30 });
  assert.equal(M.photoFor({ name: "Gramma", real: true }, { ...src, packOn: false }, none), null);
  assert.equal(M.photoFor({ name: "Jyzz" }, src, none), null, "a made-up player with a real player's name gets no pack photo");
  assert.equal(M.photoFor({ name: "tms", real: true }, src, none), null);
});

test("player photos: only small pictures are kept", () => {
  assert.equal(M.isPicture(PNG), true);
  assert.equal(M.isPicture("data:image/svg+xml;base64,PHN2Zz4="), false);
  assert.equal(M.isPicture("https://example.com/a.jpg"), false);
  assert.equal(M.isPicture("data:image/jpeg;base64," + "A".repeat(M.MAX_PICTURE)), false);
});

test("player photos: the main part keeps picked pictures and reads the folder", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "pp-"));
  const files = path.join(tmp, "files");
  fs.mkdirSync(files);
  fs.writeFileSync(path.join(files, "Hyderr.JPG"), "x");
  fs.writeFileSync(path.join(files, "notes.txt"), "x");
  const dir = path.join(tmp, "plugin");
  fs.mkdirSync(dir);
  fs.writeFileSync(path.join(dir, "photos.json"), JSON.stringify({ players: { gramma: { file: "photos/g.jpg", licence: "CC-BY-SA" } } }));
  const store = {};
  let saved = 0;
  const actions = {};
  activate({
    dir,
    filesDir: files,
    log: { warn() {}, info() {} },
    data: { get: () => store, saveNow: () => saved++ },
    actions: { register: (name, fn) => (actions[name] = fn) },
  });
  let list = await actions.list();
  assert.deepEqual(list.pack, { gramma: { file: "photos/g.jpg" } });
  assert.deepEqual(Object.keys(list.own), ["hyderr"], "the folder's picture, by name key");
  assert.match(list.own.hyderr, /^file:.*Hyderr\.JPG\?v=\d+$/);

  await actions.setPicture({ name: "Hyderr", src: PNG });
  list = await actions.list();
  assert.equal(list.own.hyderr, PNG, "a picked picture comes before the folder's");
  assert.equal(saved, 1);
  assert.throws(() => actions.setPicture({ name: "Hyderr", src: "javascript:alert(1)" }));
  await actions.clearPicture({ name: "Hyderr" });
  list = await actions.list();
  assert.match(list.own.hyderr, /^file:/, "back to the folder's picture");
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("player photos: the pack builder asks for the hub's world, minus the game's own photos", () => {
  const data = {
    "data/rlcs-2027.json": { regions: [{ teams: [{ players: [{ name: "Vatira", photo: "vatira.png" }, { name: "Hyderr" }] }] }] },
    "data/rlcs.json": { regions: [{ teams: [{ players: [{ name: "Hyderr", page: "Hyderr" }] }] }] },
    "data/free-agents-2027.json": { players: [{ handle: "Kaydop", page: "Kaydop", image: "Kaydop.jpg" }] },
    "data/comebacks.json": { players: [{ handle: "Turbopolsa", page: "Turbopolsa" }] },
  };
  const wanted = builder.collectPlayers({
    json: (/** @type {string} */ rel) => data[rel] || null,
    photoKeys: new Set(["vatira"]),
    saves: [{ players: [{ name: "Gramma", real: true }, { name: "Jyzz" }, { name: "ikwy", real: true, isUser: true }] }],
  });
  assert.deepEqual([...wanted.keys()].sort(), ["gramma", "hyderr", "kaydop", "turbopolsa"], "no game photo, no made-up player, not the user");
  assert.equal(wanted.get("hyderr").page, "Hyderr", "a later source fills in the page");
  assert.equal(wanted.get("kaydop").image, "Kaydop.jpg");

  const md = builder.creditsMd([{ name: "Kaydop", file: "photos/kaydop.jpg", author: "A | B", licence: "CC-BY-SA-4.0", source: "https://liquipedia.net/x" }]);
  assert.match(md, /\| Kaydop \| photos\/kaydop\.jpg \| A \/ B \| CC-BY-SA-4\.0 \| https:\/\/liquipedia\.net\/x \|/);
});
