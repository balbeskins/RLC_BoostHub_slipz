"use strict";
// car-presets: which Rocket League picture package belongs to an item (names only), and the PNG writer.

const test = require("node:test");
const assert = require("node:assert/strict");
const zlib = require("zlib");
const T = require("../core/plugins/car-presets/thumbs");

const FILES = [
  "Wheel_8Ball_T_SF.upk",
  "Wheel_8Ball_SF.upk",
  "WHEEL_Crypt_T_SF.upk",
  "Boost_AlienLiquid_T_SF.upk",
  "Hat_AlarmClock_T_SF.upk",
  "Body_MuscleCar_T_SF.upk",
  "Body_Octane_T_SF.upk",
  "Skin_Octane_FaZeClan_Away_T_SF.upk",
  "skin_octane_fazeclan_T_SF.upk",
  "skin_musclecar_fazeclan_T_SF.upk",
  "skin_musclecar_fazeclan_away_T_SF.upk",
  "skin_musclecar_flames_T_SF.upk",
  "skin_musclecar_stripes_T_SF.upk",
  "skin_octane_flames_T_SF.upk",
  "skin_octane_stripes_T_SF.upk",
  "skin_octane_wings_T_SF.upk",
  "skin_grain_shared_T_SF.upk",
  "skin_octane_shared_T_SF.upk",
  "skin_universal_starburst_T_SF.upk",
  "skin_octane_comet_T_SF.upk",
  "skin_musclecar_hotrod_T_SF.upk",
  "skin_musclecar_bolts_T_SF.upk",
];
const DECALS = [
  [1, "FaZe Clan (Away)", 23],
  [2, "FaZe Clan (Home)", 403],
  [3, "Flames", 403],
  [4, "Stripes", 403],
  [5, "Flames", 23],
  [6, "Stripes", 23],
  [7, "Wings", 23],
  [8, "Shared", 0],
  [9, "Starburst", 0],
  [10, "Nowhere", 23],
  // names under one body's code only: these teach the code names
  [12, "Comet", 23],
  [13, "Hot Rod", 403],
  [14, "Bolts", 403],
];

test("thumbs: plain items match their picture by name, prefix and case do not matter", () => {
  const idx = T.indexFiles(FILES);
  assert.equal(T.fileFor(idx, "wheels", [1, "8-Ball"]), "Wheel_8Ball_T_SF.upk");
  assert.equal(T.fileFor(idx, "wheels", [2, "Crypt"]), "WHEEL_Crypt_T_SF.upk");
  assert.equal(T.fileFor(idx, "boost", [3, "Alien Liquid"]), "Boost_AlienLiquid_T_SF.upk");
  assert.equal(T.fileFor(idx, "topper", [4, "Alarm Clock"]), "Hat_AlarmClock_T_SF.upk");
  assert.equal(T.fileFor(idx, "topper", [5, "(Alpha Reward) Alarm Clock"]), "Hat_AlarmClock_T_SF.upk", "a reward label in front is left out");
  assert.equal(T.fileFor(idx, "boost", [6, "Crypt"]), null, "only the list's own kind of file");
  assert.equal(T.fileFor(idx, "antenna", [7, "Something Else"]), null);
});

test("thumbs: decals learn each body's code name and pick that body's picture", () => {
  const idx = T.indexFiles(FILES);
  idx.codes = T.learnCodes(idx, DECALS);
  assert.equal(idx.codes.get(23), "octane");
  assert.equal(idx.codes.get(403), "musclecar");
  assert.equal(T.fileFor(idx, "decal", DECALS[0]), "Skin_Octane_FaZeClan_Away_T_SF.upk");
  assert.equal(T.fileFor(idx, "decal", DECALS[1]), "skin_musclecar_fazeclan_T_SF.upk", "home is the plain one");
  assert.equal(T.fileFor(idx, "decal", DECALS[2]), "skin_musclecar_flames_T_SF.upk");
  assert.equal(T.fileFor(idx, "decal", DECALS[4]), "skin_octane_flames_T_SF.upk");
  assert.equal(T.fileFor(idx, "decal", DECALS[7]), "skin_octane_shared_T_SF.upk", "a decal for every car: the Octane's");
  assert.equal(T.fileFor(idx, "decal", DECALS[8]), "skin_universal_starburst_T_SF.upk");
  assert.equal(T.fileFor(idx, "decal", DECALS[9]), null);
  // a body never learnt gets no picture rather than another body's
  assert.equal(T.fileFor(idx, "decal", [11, "Flames", 999]), null);
  // the body's own picture through its decal code name
  assert.equal(T.fileFor(idx, "body", [403, "Dominus"]), "Body_MuscleCar_T_SF.upk");
  assert.equal(T.fileFor(idx, "body", [23, "Octane"]), "Body_Octane_T_SF.upk");
});

test("thumbs: a code seen once, or shared evenly, is not trusted", () => {
  const idx = T.indexFiles(["skin_octane_flames_T_SF.upk", "skin_grain_wings_T_SF.upk", "skin_octane_wings_T_SF.upk"]);
  const codes = T.learnCodes(idx, [
    [1, "Flames", 50],
    [2, "Wings", 60],
  ]);
  assert.equal(codes.has(50), false, "one decal is not enough");
  assert.equal(codes.has(60), false, "a name under two codes says nothing");
});

test("thumbs: the PNG writer makes a valid picture", () => {
  const rgba = Buffer.alloc(2 * 2 * 4, 255);
  const png = T.png(2, 2, rgba);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(png.readUInt32BE(16), 2);
  assert.equal(png.readUInt32BE(20), 2);
  const idat = png.indexOf("IDAT");
  const len = png.readUInt32BE(idat - 4);
  const raw = zlib.inflateSync(png.subarray(idat + 4, idat + 4 + len));
  assert.equal(raw.length, (2 * 4 + 1) * 2);
});
