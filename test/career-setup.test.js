"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const plugin = require("../core/plugins/career-setup/main");
const { validateManifest } = require("../core/kernel/manifest");

test("career setup: manifest valid", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "career-setup", "plugin.json"), "utf8"));
  assert.deepEqual(validateManifest(raw).errors, []);
});

test("career setup: the choices are checked; unknown ones are left to the plugins' defaults", () => {
  assert.deepEqual(plugin.clean({ calendar: "advanced", money: "easy", startMoney: "100000", rosterLock: "true", matchLength: "4", humanBots: false }), {
    calendar: "advanced", money: "easy", startMoney: 100000, rosterLock: true, matchLength: 4, humanBots: false,
  });
  assert.deepEqual(plugin.clean({ calendar: "x", startMoney: 99, matchLength: 7 }), {});
  const team = plugin.teamInput({ name: " Nachtschicht ", tag: "ns", region: "EU", colors: ["#111111", "#222222", "#333333"], players: [{ name: "ikwy", rating: 120 }, { name: "" }, { name: "zen", rating: 10 }] });
  assert.equal(team.name, "Nachtschicht");
  assert.equal(team.region, "eu");
  assert.deepEqual(team.colors, ["#111111", "#222222"]);
  assert.deepEqual(team.roster.map((r) => [r.handle, r.rating]), [["ikwy", 99], ["zen", 40]]);
});

test("career setup: the choices go to their plugins once, when the game makes the new career", () => {
  const calls = [];
  const services = {
    tournaments: { configureNew: (s, o) => calls.push(["tournaments", o]) },
    "career-settings": { configureNew: (s, o) => calls.push(["career-settings", o]) },
    "bot-ranks": { setHumanBots: (on) => calls.push(["bots", on]), difficultyRanks: () => [], humanBots: () => true },
  };
  let around = null;
  const actions = {};
  const ctx = {
    log: { info() {}, warn() {} },
    services: { has: (n) => !!services[n], get: (n) => services[n] },
    hooks: { has: () => true, around: (id, fn) => (around = fn) },
    actions: { register: (n, fn) => (actions[n] = fn) },
  };
  plugin(ctx);
  const gen = () => around(() => ({ season: 1 }), {});
  gen();
  assert.equal(calls.length, 0, "a career made without the setup: nothing");
  actions.pending({ calendar: "advanced", rosterLock: "true", startMoney: "25000", humanBots: "false" });
  gen();
  assert.deepEqual(calls, [
    ["tournaments", { circuit: "advanced", money: undefined }],
    ["career-settings", { firstSplitLock: true, matchLength: undefined, startMoney: 25000 }],
    ["bots", false],
  ]);
  gen();
  assert.equal(calls.length, 3, "once");
});

// ---- Road to Pro as a mode of its own (ui.js reworks the game's new-career screens)

const setupUi = require(path.join(__dirname, "..", "core", "plugins", "career-setup", "ui.js"));
const MODE_HTML =
  '<div class="pm"><div class="pm-wrap"><div class="pm-crumb"></div><div class="pm-tiles">' +
  '<button class="pm-tile pm-manager" data-action="pre-mode" data-mode="manager"><span class="pm-art"></span></button>' +
  '<button class="pm-tile pm-player" data-action="pre-mode" data-mode="player"><span class="pm-art"></span></button>' +
  '</div><button type="button" class="pre-back" data-action="pre-career"></button></div></div>';
const CLUB_HTML =
  '<div class="pre pick"><div class="pick-left"><div class="pick-region"><button class="pick-arrow l" data-action="pre-region" data-step="-1"></button>' +
  '<div class="pick-region-k">Europe</div><div class="pick-region-map"></div></div>' +
  '<div class="pick-club"><div class="pick-club-name">Gentle Mates</div><button data-action="pre-club" data-step="1"></button><div class="pre-stars"><span class="pre-star on">*</span></div></div>' +
  '<div class="pick-league"><div class="pick-league-k">Europe Regional</div></div></div>' +
  '<div class="pick-mid"><div class="pick-h">What the club</div></div><div class="pick-right"><div class="pick-squad">Vatira</div></div>' +
  '<div class="pick-foot"><button type="button" class="pre-back" data-action="pre-new"></button><div class="pick-leagues"><button class="pick-league-chip on" data-action="pre-rosters" data-year="2027"></button></div>' +
  '<button class="btn primary" data-action="pre-pick">Join Gentle Mates as a sub</button></div></div>';

test("career setup: Road to Pro is a third tile on the mode step, in the game's own three-tile layout", () => {
  const tile = '<button class="pm-tile pm-player pm-rtp" data-action="pre-mode" data-mode="player" data-rlc-rtp="1"></button>';
  const out = setupUi.addRtpTile(MODE_HTML, tile);
  assert.equal((out.match(/class="pm-tile /g) || []).length, 3);
  assert.ok(out.includes('class="pm-wrap pm-three"') && out.includes('class="pm-tiles three"'));
  assert.ok(out.indexOf("data-rlc-rtp") > out.indexOf('data-mode="manager"') && out.indexOf("data-rlc-rtp") < out.indexOf("pre-back"), "inside the tiles, last");
  assert.equal(setupUi.addRtpTile(out, tile), out, "once");
  assert.equal(setupUi.addRtpTile("<div>other screen</div>", tile), "<div>other screen</div>");
});

test("career setup: in Road to Pro the club step is the region step (no club to pick, the road explained)", () => {
  const out = setupUi.regionStep(CLUB_HTML, '<div class="rlc-rtp-panel">road</div>', "Create your player");
  assert.ok(out.includes('class="pre pick rlc-rtp-pick"'));
  assert.ok(!out.includes("pick-club") && !out.includes("pre-club"), "no club card, no club arrows");
  assert.ok(!out.includes("pick-mid") && !out.includes("pick-squad"), "no club goals, no squad");
  assert.ok(out.includes('<div class="rlc-rtp-panel">road</div>'));
  assert.ok(out.includes('data-action="pre-region"') && out.includes("pick-league-k") && out.includes('data-action="pre-rosters"'), "region, league and rosters stay");
  assert.ok(out.includes('data-action="pre-pick">Create your player</button>'));
  // a $ in the label is text, not a replacement pattern
  assert.ok(setupUi.regionStep(CLUB_HTML, "", "Go $1").includes(">Go $1</button>"));
});

test("career setup: Road to Pro's career is made from the region's weakest club", () => {
  assert.equal(setupUi.weakestClub([{ strength: 93 }, { strength: 67 }, { strength: 70 }]), 1);
  assert.equal(setupUi.weakestClub([null, { strength: "x" }, { strength: 80 }]), 2);
  assert.equal(setupUi.weakestClub([]), -1);
});

test("career setup: Road to Pro reaches play-as-pro and the styles; the old start select is gone", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "career-setup", "ui.js"), "utf8");
  const pap = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "play-as-pro", "ui.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "career-setup", "setup.css"), "utf8");
  assert.ok(src.includes('setAttribute("data-rlc-road-to-pro"') && pap.includes('getAttribute("data-rlc-road-to-pro")'), "one flag, read by play-as-pro");
  assert.ok(!src.includes('select("roadToPro"'), "no Career start select any more: the tile decides");
  for (const sel of [".pm-rtp", ".rlc-rtp-pick", ".rlc-rtp-panel", ".rlc-rtp-banner"]) assert.ok(css.includes(sel), sel);
  for (const hook of ["hub:preModeHtml", "hub:preClubHtml", "hub:preRatingNote", "hub:preStartHtml"]) assert.ok(src.includes(`"${hook}"`), hook);
});
