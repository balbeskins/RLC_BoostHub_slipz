"use strict";

// squad-cards in the game's match preview and Kick Off's preview: the window part's hooks, called with a small
// stand-in game (no DOM needed: the cards come from the game's playerCardHtml, here a stub).

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");

const UI = path.join(__dirname, "..", "core", "plugins", "squad-cards", "ui.js");

function world() {
  const teams = [
    { id: 10, name: "GHT", abbrev: "GHT", colors: ["#14b87a", "#101010"], playerIds: [3, 41, 42, 40, 43], lineup: [41, 42, 40] },
    { id: 1, name: "Team Vitality", abbrev: "VIT", colors: ["#ffe100", "#000000"], playerIds: [101, 102, 103, 104], lineup: [101, 102, 103] },
  ];
  const players = [
    { id: 3, name: "ikwy", teamId: 10, rating: 74, age: 22, isUser: true, form: 5, morale: 72, season: { games: 41, goals: 88, shots: 211, assists: 20, saves: 51 } },
    { id: 41, name: "Hyderr", teamId: 10, rating: 74, age: 22, real: true, contractSeasons: 1, form: 5, morale: 93, season: { games: 41, goals: 28, shots: 78, assists: 16, saves: 42 } },
    { id: 42, name: "Gramma", teamId: 10, rating: 74, age: 22, real: true, contractSeasons: 1, form: 0, morale: 60, season: { games: 41 } },
    { id: 40, name: "tms", teamId: 10, rating: 70, age: 18, real: true, contractSeasons: 2, form: 0, morale: 26, season: { games: 0 } },
    { id: 101, name: "zen", teamId: 1, rating: 91, age: 19, real: true, contractSeasons: 2, form: 1, morale: 80, season: { games: 42 } },
    { id: 102, name: "ExoTiiK", teamId: 1, rating: 85, age: 23, real: true, contractSeasons: 2, form: 0, morale: 70, season: { games: 40 } },
    { id: 103, name: "stizzy", teamId: 1, rating: 85, age: 20, real: true, contractSeasons: 1, form: -1, morale: 50, season: { games: 40 } },
  ];
  return { teams, players, userTeamId: 10, userPlayerId: 3, currentDate: "2026-02-23", season: 1 };
}

/** load ui.js with a stand-in game; returns its hooks by id */
function load(opts = {}) {
  const c = world();
  const fx = Object.assign({ id: 7, homeId: 1, awayId: 10, bestOf: 5 }, opts.fx || {});
  const game = {
    C: () => c,
    playerById: (id) => c.players.find((p) => p.id === id) || null,
    teamById: (id) => c.teams.find((t) => t.id === id) || null,
    previewFixture: () => fx,
    sideOf: () => 10,
    mySideTeam: () => c.teams[0],
    squadStartingIds: (t) => t.lineup.slice(0, 3),
    previewSide: opts.side || "ours",
    playerCardHtml: (pid, cls) => `<div class="pcard ${cls}" data-pid="${pid}" data-action="player-detail">card ${pid}</div>`,
    crest: (t) => `<img alt="${t.abbrev}">`,
    faceHtml: (name, pid) => (pid === 101 ? `<div class="chat-face has-photo"><img src="players/zen.jpg" alt="" style="object-position:50% 30%"></div>` : `<div class="chat-face">${name.slice(0, 2)}</div>`),
    initials: (n) => String(n).slice(0, 2).toUpperCase(),
    flagHtml: (n) => `<i class="flag">${n}</i>`,
    playstyleName: (k) => k,
    tl: (s) => s,
  };
  const hooks = {};
  const settings = Object.assign({}, opts.settings || {});
  const ctx = {
    id: "squad-cards",
    t: (x, v) => {
      let s = typeof x === "object" ? x.en : String(x);
      for (const k of Object.keys(v || {})) s = s.split(`{${k}}`).join(String(v[k]));
      return s;
    },
    log: { warn() {}, info() {}, error() {}, debug() {} },
    asset: (f) => "file:///plugin/" + f,
    snapshot: () => opts.snap || null,
    settings: { get: (k) => settings[k] },
    events: { on() {} },
    game: { has: (n) => n in game, get: (n) => game[n], snapshot: () => ({}), render() {} },
    hooks: { around: (id, fn) => (hooks[id] = fn) },
  };
  const before = global.document;
  global.document = { documentElement: { style: { setProperty() {} } }, querySelector: () => null };
  delete require.cache[require.resolve(UI)];
  try {
    require(UI)(ctx);
  } finally {
    global.document = before;
  }
  return { hooks, game, c };
}

const passThrough = (tag) => (...args) => `${tag}:${JSON.stringify(args)}`;

test("match preview: both teams on one pitch, the home side on the left, each in its formation", () => {
  const { hooks } = load();
  const html = hooks["hub:previewPitchHtml"](passThrough("game"), [41, 42, 40], 3);
  assert.match(html, /class="squad-pitch flat-pitch sc-squad sc-preview sc-match-pitch sc-m3"/);
  assert.equal((html.match(/class="sc-mp-slot"/g) || []).length, 6);
  // Vitality is at home (left), our GHT away (right): their starters first, then ours
  assert.deepEqual([...html.matchAll(/data-pid="(\d+)"/g)].map((m) => m[1]), ["101", "102", "103", "41", "42", "40"]);
  for (const pid of [101, 41]) assert.match(html, new RegExp(`data-pid="${pid}" data-action="player-detail">card ${pid}`), "the game's card element stays (click, keys, pad)");
  // 3v3: two up front towards the middle, one at the back; the away side mirrored
  assert.match(html, /left:34%;top:26%">[^]*?data-pid="101"/);
  assert.match(html, /left:12%;top:50%">[^]*?data-pid="103"/);
  assert.match(html, /left:66%;top:26%">[^]*?data-pid="41"/);
  assert.match(html, /left:88%;top:50%">[^]*?data-pid="40"/);
  // the two teams in their corners, ours marked
  assert.match(html, /class="sc-mp-team sc-left"><i class="sc-mp-crest"><img alt="VIT"><\/i><b>VIT<\/b>/);
  assert.match(html, /class="sc-mp-team sc-right sc-ours"><i class="sc-mp-crest"><img alt="GHT"><\/i><b>GHT<\/b>/);
  assert.match(html, /Ø 87\.0/, "Vitality's average rating");
  // "Their line-up" changes nothing: both are there
  assert.equal(load({ side: "theirs" }).hooks["hub:previewPitchHtml"](passThrough("game"), [101, 102, 103], 3), html);
});

test("match preview: our chemistry links as on the squad page; a duel shows one player each", () => {
  const snap = { on: true, userId: 3, teamId: 10, players: {}, pairs: { "40-41": 30, "40-42": -25, "41-42": 5 } };
  const html = load({ snap }).hooks["hub:previewPitchHtml"](passThrough("game"), [41, 42, 40], 3);
  assert.equal((html.match(/<line class="sc-link/g) || []).length, 3, "the three links of our side, none for theirs");
  assert.match(html, /class="sc-link sc-good" x1="66" y1="26" x2="88" y2="50"/);
  assert.match(html, /sc-link-tag sc-tense[^>]*>−25</);

  const duel = load({ fx: { duelId: 4 } }).hooks["hub:previewPitchHtml"](passThrough("game"), [3], 1);
  assert.match(duel, /sc-match-pitch sc-m1/);
  assert.deepEqual([...duel.matchAll(/data-pid="(\d+)"/g)].map((m) => m[1]), ["101", "3"], "each duel side: its first player");
  assert.match(duel, /left:30%;top:50%">[^]*?data-pid="101"/);
  assert.match(duel, /left:70%;top:50%">[^]*?data-pid="3"/);
});

test("match preview: switched off (or the cards off), the game's own pitch", () => {
  for (const settings of [{ preview: false }, { enabled: false }]) {
    const { hooks } = load({ settings });
    assert.equal(hooks["hub:previewPitchHtml"](passThrough("game"), [41, 42, 40], 3), 'game:[[41,42,40],3]');
    assert.match(hooks["hub:koPitchCardHtml"](passThrough("ko"), { name: "zen", rating: 91 }, null, false), /^ko:/);
  }
});

test("kick off preview: a card from Kick Off's own player, no form or morale", () => {
  const { hooks } = load();
  const ko = hooks["hub:koPitchCardHtml"];
  const zen = ko(passThrough("ko"), { id: 9001, name: "zen", rating: 91, nation: "France", club: "Team Vitality", style: { main: "technical", plus: true }, src: "players/zen.jpg", x: 50, y: 30 }, null, false);
  assert.match(zen, /class="pcard on-pitch sc-card sc-ko sc-pro"/);
  assert.match(zen, /<b>91<\/b><span class="sc-style">TEC\+<\/span>/);
  assert.match(zen, /<img src="players\/zen.jpg" alt="" style="object-position:50% 30%">/);
  assert.match(zen, /class="sc-check"/, "a club player: the check");
  assert.doesNotMatch(zen, /sc-gauge|sc-foot/, "Kick Off has no form, morale or season numbers");

  const me = ko(passThrough("ko"), { id: "me", name: "ikwy", rating: 74, nation: "Poland", me: true }, null, true);
  assert.match(me, /sc-me/);
  assert.match(me, /sc-style sc-you">YOU</);
  assert.match(me, /sc-avatar/);
  assert.match(me, /Your player/);

  const free = ko(passThrough("ko"), { id: 5, name: "Rookie", rating: 62, club: "Free agent", free: true }, null, false);
  assert.doesNotMatch(free, /sc-check/, "a free agent: no check");
  // an empty slot stays the game's
  assert.equal(ko(passThrough("ko"), null, "Add player", false), 'ko:[null,"Add player",false]');
});
