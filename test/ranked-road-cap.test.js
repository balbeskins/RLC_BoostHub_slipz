"use strict";

/** Road to Pro's ranked games per day: a limit of its own, with its own message, set per career (M8 Poulet). */

const test = require("node:test");
const assert = require("node:assert/strict");
const Lab = require("./fixtures/road-lab");

const simOne = async (lab, mode = 2) => {
  const q = await lab.ranked("queue", { mode, how: "sim" });
  assert.equal(q.ok, true, JSON.stringify(q));
  const r = await lab.ranked("play", { how: "sim" });
  assert.equal(r.ok, true, JSON.stringify(r));
};

test("ranked in Road to Pro: the daily limit says what it is, also with 30 quick sims a day", async (t) => {
  const lab = await Lab.start();
  t.after(() => lab.stop());
  lab.kernel.settings.set("ranked", "quickSims", 30);
  let v = await lab.ranked("view");
  assert.deepEqual([v.road, v.simsLeft], [{ of: 6, left: 6 }, 6], "never more sims than Road to Pro leaves");
  for (let i = 0; i < 6; i++) await simOne(lab);
  v = await lab.ranked("view");
  assert.deepEqual([v.road, v.simsLeft], [{ of: 6, left: 0 }, 0]);
  for (const how of ["sim", "rl"]) {
    const r = await lab.ranked("queue", { mode: 2, how });
    assert.deepEqual([r.ok, r.error, r.of], [false, "roadCap", 6], how);
  }
  lab.advance();
  assert.deepEqual((await lab.ranked("view")).road, { of: 6, left: 6 }, "a new day");
});

test("ranked in Road to Pro: the limit is a setting of the career, from its rules too", async (t) => {
  const lab = await Lab.start();
  t.after(() => lab.stop());
  lab.kernel.settings.set("ranked", "quickSims", 30);
  for (let i = 0; i < 6; i++) await simOne(lab);
  assert.equal((await lab.act("settings", { type: "rankedCap", value: 8 })).ok, true);
  assert.equal(lab.kernel.settings.get("road-to-pro", "rankedCap", lab.state()), 8);
  assert.equal((await lab.view()).scene.rankedCap.of, 8);
  assert.deepEqual((await lab.ranked("view")).road, { of: 8, left: 2 }, "counts at once, today's games stay counted");
  await simOne(lab);
  await simOne(lab);
  assert.equal((await lab.ranked("queue", { mode: 2, how: "sim" })).error, "roadCap");
  // lower than what was played: nothing left, never below zero
  lab.kernel.settings.set("road-to-pro", "rankedCap", 3, lab.state());
  assert.deepEqual((await lab.ranked("view")).road, { of: 3, left: 0 });
  for (const value of [0, 31, "x", null]) assert.equal((await lab.act("settings", { type: "rankedCap", value })).ok, false, String(value));
  assert.equal((await lab.act("settings", { type: "unlock" })).ok, true);
  const v = await lab.ranked("view");
  assert.deepEqual([v.road, v.simsLeft], [null, 22], "the fast pace has no limit: only the quick sims count");
});

test("ranked in Road to Pro: used-up quick sims keep their own message", async (t) => {
  const lab = await Lab.start();
  t.after(() => lab.stop());
  lab.kernel.settings.set("ranked", "quickSims", 2);
  await simOne(lab);
  await simOne(lab);
  assert.equal((await lab.ranked("queue", { mode: 2, how: "sim" })).error, "simCap");
  assert.equal((await lab.ranked("view")).road.left, 4, "in Rocket League four more");
});
