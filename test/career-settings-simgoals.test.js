"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../core/plugins/career-settings/simgoals");

const pmf = (l, n = 30) => {
  const p = [Math.exp(-l)];
  for (let k = 1; k <= n; k++) p.push((p[k - 1] * l) / k);
  return p;
};
const atLeast = (l, k) => 1 - pmf(l).slice(0, k).reduce((a, b) => a + b, 0);

test("sim goals: even games like the RLCS (about 2.5 a team), who wins unchanged", () => {
  const even = { home: G.GAME_EVEN_TOTAL / 2, away: G.GAME_EVEN_TOTAL / 2, share: 0.5, gap: 0 };
  const r = G.scale(even, "real");
  assert.ok(Math.abs(r.home - 2.5) < 1e-9 && Math.abs(r.away - 2.5) < 1e-9);
  assert.equal(r.share, 0.5, "the share of goals stays: who wins is as likely as before");
  // the players' complaint, before and after
  const both3Before = atLeast(even.home, 3) ** 2;
  const both3After = atLeast(r.home, 3) ** 2;
  const shutoutBefore = 1 - (1 - Math.exp(-even.home)) ** 2;
  const shutoutAfter = 1 - (1 - Math.exp(-r.home)) ** 2;
  assert.ok(both3Before > 0.35 && both3After < 0.22, `both teams 3+: ${both3Before.toFixed(2)} -> ${both3After.toFixed(2)}`);
  assert.ok(shutoutBefore < 0.09 && shutoutAfter > 0.15, `a shutout: ${shutoutBefore.toFixed(2)} -> ${shutoutAfter.toFixed(2)}`);
  // a clear favourite still wins clearly: the same factor on both sides
  const lop = G.scale({ home: 5, away: 1, share: 5 / 6, gap: 2 }, "real");
  assert.ok(Math.abs(lop.home / lop.away - 5) < 1e-9);
});

test("sim goals: 'game' and anything odd leave the model alone", () => {
  const r = { home: 3, away: 3, share: 0.5 };
  assert.equal(G.scale(r, "game"), r);
  assert.equal(G.scale(null, "real"), null);
  const bad = { home: NaN, away: 1 };
  assert.equal(G.scale(bad, "real"), bad);
  assert.deepEqual(G.MODES, ["real", "game"]);
});
