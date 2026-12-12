"use strict";

const test = require("node:test");
const assert = require("node:assert");
const { createFormat, shortMoney, fullMoney } = require("../core/renderer/format");
const { createResolver, objectivePhrases } = require("../core/renderer/hub-texts");

test("money: the game's own short and exact style, with or without the game's functions", () => {
  assert.equal(shortMoney(950), "$950");
  assert.equal(shortMoney(1300), "$1.3K");
  assert.equal(shortMoney(15357), "$15K");
  assert.equal(shortMoney(1250000), "$1.3M");
  assert.equal(shortMoney(-15357), "-$15K");
  assert.equal(fullMoney(1300), "$1,300");
  assert.equal(fullMoney(-15357), "-$15,357");
  const own = createFormat(() => null);
  assert.equal(own.money(15357), "$15K");
  assert.equal(own.money(15357, { full: true }), "$15,357");
  assert.equal(own.number(1437), "1,437");
  // the game's functions win when they are there
  const game = createFormat((n) => (n === "fmtMoney" ? () => "G" : null));
  assert.equal(game.money(5), "G");
  assert.equal(game.money(5, { full: true }), "$5");
});

test("game texts: a finished English sentence is matched back to the pack's template", () => {
  const pack = {
    "Season-long": "Ganze Saison",
    "Score {n} goal||Score {n} goals": { one: "Erziele {n} Tor", other: "Erziele {n} Tore" },
    "Earn {n} point||Earn {n} points": { one: "{n} Punkt holen", other: "{n} Punkte holen" },
    "Win against {club}": "Sieg gegen {club}",
  };
  const r = createResolver(() => pack);
  assert.equal(r.translate("Season-long"), "Ganze Saison");
  assert.equal(r.translate("Score 1 goal"), "Erziele 1 Tor");
  assert.equal(r.translate("Score 3 goals"), "Erziele 3 Tore");
  assert.equal(r.translate("Earn 2,000 points"), "2,000 Punkte holen");
  assert.equal(r.translate("Win against Karmine Corp"), "Sieg gegen Karmine Corp");
  assert.equal(r.translate("Something else"), null);
  // English game: nothing to do
  assert.equal(createResolver(() => null).translate("Score 3 goals"), null);
  const S = { player: { objectives: { groups: [{ name: "Season-long", objectives: [{ text: "Score 3 goals" }, { text: "Score 3 goals" }] }] } } };
  assert.deepEqual(objectivePhrases(S), ["Season-long", "Score 3 goals"]);
});
