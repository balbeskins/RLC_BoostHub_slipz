"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const FX = require("../core/plugins/titles/fx");

const key = Buffer.from("k".repeat(32));
const report = (o) => ({ hub: true, online: false, team: 0, score: [3, 1], overtime: false, players: [{ name: "ikwy", you: true, goals: 1 }], goals: [], ...o });

test("title effects: challenges from matches in Rocket League (hub matches only)", () => {
  const rec = FX.blank();
  assert.deepEqual(FX.fromReport(rec, report({ hub: false, players: [{ you: true, goals: 5 }] })), [], "a match of one's own: nothing");
  assert.deepEqual(FX.fromReport(rec, report({ online: true })), []);
  assert.deepEqual(FX.fromReport(rec, report({ players: [{ you: true, goals: 3 }] })), ["fire"], "a hat-trick");
  assert.equal(rec.progress.typewriter, 1, "every hub match counts for the chronicler");
  // three wins without conceding
  for (let i = 0; i < 2; i++) assert.deepEqual(FX.fromReport(rec, report({ score: [2, 0] })), []);
  assert.deepEqual(FX.fromReport(rec, report({ score: [1, 0] })), ["frost"]);
  // overtime wins (the loss does not count)
  FX.fromReport(rec, report({ score: [3, 4], overtime: true }));
  assert.equal(rec.progress.electric, 0);
  // a comeback from two down, as orange
  const goals = [{ team: 0 }, { team: 0 }, { team: 1 }, { team: 1 }, { team: 1 }];
  assert.equal(FX.deepestDeficit(goals, 1), 2);
  assert.deepEqual(FX.fromReport(rec, report({ team: 1, score: [2, 3], goals })), ["glitch"]);
  assert.equal(FX.deepestDeficit([{ team: 0 }, { team: 1 }], 0), 0);
});

test("title effects: ranked streaks, an upset, Grand Champion, a Major; the rainbow for all", () => {
  const rec = FX.blank();
  assert.deepEqual(FX.fromRanked(rec, { won: true, streak: 4, delta: 9, tier: 10 }, 19), []);
  assert.deepEqual(FX.fromRanked(rec, { won: true, streak: 5, delta: 16, tier: 19 }, 19), ["pulse", "void", "eternal"]);
  assert.deepEqual(FX.fromTitle(FX.blank(), "major_champion"), ["eternal"]);
  assert.deepEqual(FX.fromTitle(FX.blank(), "regional_champion"), []);
  for (const id of ["fire", "frost", "electric", "glitch", "typewriter"]) FX.bump(rec, id, { add: 99 });
  assert.ok(rec.unlocked.includes("rainbow"), "every other one: the rainbow");
  assert.equal(FX.view(rec, "de").find((e) => e.id === "rainbow").unlocked, true);
});

test("title effects: the record is signed: written into the file by hand it starts over", () => {
  const rec = FX.blank();
  FX.bump(rec, "fire", { add: 1 });
  FX.seal(rec, key);
  const stored = JSON.parse(JSON.stringify(rec));
  assert.deepEqual(FX.load(stored, key).rec.unlocked, ["fire"]);
  const cheat = { ...stored, unlocked: ["fire", "eternal", "rainbow"] };
  const r = FX.load(cheat, key);
  assert.equal(r.tampered, true);
  assert.deepEqual(r.rec.unlocked, []);
  assert.equal(FX.load({ ...stored, progress: { ...stored.progress, typewriter: 49 } }, key).tampered, true, "progress too");
  assert.equal(FX.load(stored, Buffer.from("x".repeat(32))).tampered, true, "another machine's key");
  assert.equal(FX.load(null, key).tampered, false);
  assert.equal(FX.load({ progress: {}, unlocked: [] }, key).tampered, false, "nothing yet: nothing to check");
});

test("title effects: each effect is an earned title of its own (kept with its effect)", () => {
  const t = FX.titleOf("fire", "de");
  assert.equal(t.code, "fx:fire");
  assert.equal(t.fx, "fire");
  assert.equal(t.text, "ON FIRE");
  assert.equal(FX.titleOf("frost", "de").text, "EISKALT");
  assert.equal(FX.titleOf("frost", "en").text, "ICE COLD");
  assert.equal(FX.titleOf("nope", "de"), null);
  const R = require("../core/plugins/titles/rewards");
  const list = R.addTo([], t, "2026-03-29");
  assert.equal(list[0].fx, "fire", "the stored title keeps its effect");
  assert.equal(R.addTo([], { code: "rs:1:gc", text: "S1 GC", look: "red", rank: 40 }, null)[0].fx, undefined);
  const v = FX.view(FX.blank(), "en");
  assert.ok(v.every((e) => !e.task.endsWith(".")), "the Objectives page's rows have no full stop");
});
