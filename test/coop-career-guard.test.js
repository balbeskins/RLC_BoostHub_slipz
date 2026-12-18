"use strict";
// A co-op friend's player is guarded from the game's AI (core/plugins/coop/career-guard.js).

const test = require("node:test");
const assert = require("node:assert/strict");
const G = require("../core/plugins/coop/career-guard");

/** a stand-in of the game: its functions go through the hooks, as the kernel's do */
function game() {
  const hooks = new Map();
  const ctx = { hooks: { has: () => true, around: (id, fn) => hooks.set(id, fn) } };
  const call = (name, base) => (...args) => {
    const h = hooks.get(`league:${name}`);
    return h ? h(base, ...args) : base(...args);
  };
  const seen = { aged: [], wages: 0 };
  const L = {};
  // ageing: the game's own path for its user differs (it must not be taken for the friend)
  L.agePlayer = call("agePlayer", (s, p) => {
    seen.aged.push([p.name, !!p.isUser]);
    p.age++;
  });
  L.teamWages = call("teamWages", (s, t) => s.players.filter((p) => p.teamId === t && !p.isUser).reduce((a, p) => a + p.wage, 0));
  // the season's turn: ageing, retirement and the end of contracts skip users (as the game's)
  L.startNextSeason = call("startNextSeason", (s) => {
    for (const p of s.players) L.agePlayer(s, p);
    seen.wages = L.teamWages(s, 10);
    for (const p of s.players) if (!p.isUser && p.age >= 30) p.retired = true;
    for (const p of s.players) {
      p.contractSeasons = Math.max(0, p.contractSeasons - 1);
      if (p.contractSeasons === 0 && !p.isUser) p.teamId = -1;
      else if (p.contractSeasons === 0 && p.isUser && p.id !== s.userPlayerId) p.contractSeasons = 1;
    }
  });
  L.maybeAiTransfer = call("maybeAiTransfer", (s) => {
    const pick = s.players.find((p) => p.teamId === 10 && !p.isUser && p.id !== s.userPlayerId);
    if (pick) pick.teamId = 11;
  });
  L.boom = call("startNextSeason", () => {
    throw new Error("boom");
  });
  return { ctx, L, seen };
}
const log = { info() {}, warn() {} };
const careerState = () => ({
  userPlayerId: 1,
  players: [
    { id: 1, name: "host", teamId: 10, age: 22, contractSeasons: 3, wage: 100, isUser: true },
    { id: 7, name: "friend", teamId: 10, age: 31, contractSeasons: 1, wage: 50, rlcCoop: "f1" },
    { id: 8, name: "ai", teamId: 10, age: 31, contractSeasons: 1, wage: 40 },
  ],
});

test("co-op guard: at the season's turn the friend's player neither retires nor leaves on a free, but ages and is paid as before", () => {
  const { ctx, L, seen } = game();
  G.guard({ ctx, log });
  const s = careerState();
  L.startNextSeason(s);
  const friend = s.players[1];
  const ai = s.players[2];
  assert.equal(friend.retired, undefined, "not retired");
  assert.equal(friend.teamId, 10, "still in the club");
  assert.equal(friend.contractSeasons, 1, "renewed for a season, as the game does for its user");
  assert.equal(friend.isUser, undefined, "no mark left behind");
  assert.equal(ai.retired, true, "an AI player of that age still retires");
  // ageing and wages saw the friend as an ordinary player
  assert.deepEqual(seen.aged.find(([n]) => n === "friend"), ["friend", false]);
  assert.equal(friend.age, 32);
  assert.equal(seen.wages, 50 + 40, "the friend's wage is in the club's bill (the host's is not, as before)");
});

test("co-op guard: no AI sale of the friend's player; the marks come off when the game's function throws", () => {
  const { ctx, L } = game();
  G.guard({ ctx, log });
  const s = careerState();
  s.players[2].teamId = 12; // no AI player to sell: only the friend would be left
  L.maybeAiTransfer(s);
  assert.equal(s.players[1].teamId, 10);
  assert.throws(() => L.boom(s), /boom/);
  assert.equal(s.players[1].isUser, undefined);
  assert.equal(s.players[0].isUser, true, "the game's own user keeps their flag");
});

test("co-op guard: without co-op players nothing changes; the guard's own rules", () => {
  const g = G.makeGuard();
  const s = { players: [{ id: 1, isUser: true }, { id: 2 }] };
  let inside = null;
  g.asUsers(s, () => (inside = s.players.map((p) => !!p.isUser)));
  assert.deepEqual(inside, [true, false]);
  const t = { players: [{ id: 2, rlcCoop: "x" }, { id: 3, rlcCoop: "y", retired: true }] };
  g.asUsers(t, () => {
    assert.equal(t.players[0].isUser, true);
    assert.equal(t.players[1].isUser, undefined, "a retired one is left alone");
    g.plain(() => assert.equal(t.players[0].isUser, undefined));
    assert.equal(t.players[0].isUser, true, "back on after the plain call");
    g.asUsers(t, () => assert.equal(t.players[0].isUser, true)); // nested: as it is
  });
  assert.equal(t.players[0].isUser, undefined);
  assert.ok(G.GUARDED.includes("startNextSeason") && G.UNMARKED.includes("agePlayer"));
});
