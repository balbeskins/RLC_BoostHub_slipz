"use strict";

// Our pictures (core/assets): every picture the window code asks for by a key exists, and the page headers map
// to the right strip. A missing file would only show the old look (the picture removes itself), so this catches it.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const ASSETS = path.join(__dirname, "..", "core", "assets");
const has = (file) => fs.existsSync(path.join(ASSETS, file));
const { bannerKey, BANNER_KEYS } = require("../core/renderer/banners");

test("core assets: page header strips", () => {
  for (const key of BANNER_KEYS) assert.ok(has(`sections/${key}.jpg`), `sections/${key}.jpg`);
  const tab = (id, section, more) => Object.assign({ id, section }, more);
  assert.strictEqual(bannerKey(tab("wellbeing.main", "career")), "career");
  assert.strictEqual(bannerKey(tab("lifestyle.bets", "lifestyle")), "money");
  assert.strictEqual(bannerKey(tab("ranked.play", "ranked")), "ranked");
  assert.strictEqual(bannerKey(tab("tournaments.main", "competitions")), "competitions");
  assert.strictEqual(bannerKey(tab("staff.overview", "team")), "team");
  assert.strictEqual(bannerKey(tab("stats.me", "stats")), "stats");
  assert.strictEqual(bannerKey(tab("rivals.main", "career")), "rivals");
  assert.strictEqual(bannerKey(tab("titles.pick", "team")), "titles");
  assert.strictEqual(bannerKey(tab("archives.main", "stats")), "archive");
  assert.strictEqual(bannerKey(tab("records.main", "stats")), "archive");
  assert.strictEqual(bannerKey(tab("awards.history", "stats")), "awards");
  assert.strictEqual(bannerKey(tab("core.plugins", "settings")), "settings");
  // none: full pages, the game's own screens, pages with their own big picture, unknown sections, opt-out
  assert.strictEqual(bannerKey(tab("home.dashboard", "home", { full: true })), null);
  assert.strictEqual(bannerKey(tab("hub.squad", "team")), null);
  assert.strictEqual(bannerKey(tab("car-presets.editor", "career")), null);
  assert.strictEqual(bannerKey(tab("x.y", "nowhere")), null);
  assert.strictEqual(bannerKey(tab("x.y", "career", { banner: false })), null);
  assert.strictEqual(bannerKey(tab("x.y", "career", { banner: "awards" })), "awards");
  assert.strictEqual(bannerKey(tab("x.y", "career", { banner: "nope" })), null);
});

test("core assets: every keyed picture of our plugins exists", () => {
  const ls = require("../core/plugins/lifestyle/model");
  for (const id of Object.keys(ls.HOMES)) assert.ok(has(`lifestyle/home-${id}.png`), id);
  for (const id of Object.keys(ls.ROOMS)) assert.ok(has(`lifestyle/room-${id}.png`), id);
  for (const id of ls.PRODUCT_ORDER) assert.ok(has(`lifestyle/invest-${id}.png`), id);
  for (const id of Object.keys(ls.CARS)) assert.ok(has(`lifestyle/car-${id}.png`), id);
  for (const id of Object.keys(ls.WATCHES)) assert.ok(has(`lifestyle/watch-${id}.png`), id);
  for (const id of Object.keys(ls.TRIPS)) assert.ok(has(`lifestyle/trip-${id}.png`), id);
  for (const f of ["bets", "donation"]) assert.ok(has(`lifestyle/${f}.png`), f);
  for (const c of require("../core/plugins/awards/logic").CATEGORIES) assert.ok(has(`awards/${c.key}.png`), c.key);
  for (const k of ["rest", "physio", "psych", "holiday"]) assert.ok(has(`wellbeing/help-${k}.png`), k);
  assert.ok(has("wellbeing/burnout.png"));
  for (const f of ["empty", "org-placeholder", "player-silhouette", "trophy-regional", "trophy-major", "trophy-worlds", "trophy-worldcup"]) assert.ok(has(`misc/${f}.png`), f);
});

test("core assets: Rocket League's rank emblems, one per step", () => {
  const fams = ["bronze", "silver", "gold", "platinum", "diamond", "champion", "grand-champion"];
  const files = ["unranked", "supersonic-legend", ...fams.flatMap((f) => [1, 2, 3].map((n) => `${f}-${n}`))];
  assert.strictEqual(files.length, 23);
  for (const f of files) assert.ok(has(`ranks/rl/${f}.png`), `ranks/rl/${f}.png`);
  // our own emblems stay for the setting "BoostHub (our own)"
  for (const f of ["unranked", "bronze", "grand-champion", "supersonic-legend"]) assert.ok(has(`ranks/${f}.png`), `ranks/${f}.png`);
});
