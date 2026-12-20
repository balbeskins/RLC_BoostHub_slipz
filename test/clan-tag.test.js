"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { loadWindow, byKey, text } = require("../sdk/testing");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");

function boot(t, mode = "player", seed = false) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bh-clan-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const id of ["clan-tag", "social"])
    fs.cpSync(path.join(__dirname, "../core/plugins", id), path.join(root, "plugins", id), { recursive: true });
  const k = new Kernel({
    coreVersion: "0.2.0-beta.68",
    gameVersion: "0.2.0-beta.68",
    dataDir: path.join(root, "data"),
    logger: new Logger({ console: false }),
    pluginDirs: [{ path: path.join(root, "plugins"), source: "builtin" }],
  });
  const s = {
    mode,
    currentDate: "2026-03-01",
    userPlayerId: mode === "player" ? 1 : null,
    userTeamId: 10,
    teams: [
      { id: 10, name: "Gentle Mates", playerIds: [1, 2, 3, 4] },
      { id: 20, name: "Team Orange", playerIds: [5, 6] },
    ],
    players: Array.from({ length: 25 }, (_, i) => ({ id: i + 1, name: "P" + (i + 1), rating: 70, teamId: i < 4 ? 10 : i < 6 ? 20 : -1 })),
    fixtures: [],
    social: { posts: [], follows: [] },
  };
  k.game = { state: () => s, careerType: () => mode, save: () => true, scopeGet: () => undefined, scopeSet: () => {}, scopes: {} };
  k.language = () => "en";
  k.career.rand = (key) => () => (key.startsWith("clan:team:") ? (seed ? 0.1 : 0.9) : key.startsWith("clan:fan:") ? 0.9 : 0);
  k.start();
  assert.equal(k.plugins.get("clan-tag").status, "active", k.plugins.get("clan-tag").problems.join());
  const load = () => k.events.emit("game:career-loaded", { state: s, type: mode });
  load();
  const view = () => k.invoke("clan-tag", "view", {});
  const change = (op, args = {}) => k.invoke("clan-tag", "change", { op, ...args });
  const match = (mates = [], opps = [5]) => {
    const row = (id) => ({ id, kind: "p", name: "P" + id });
    return k.services.get("clan-tag").match(s, { id: 5, mode: mates.length + 1, mates: mates.map(row), opps: opps.map(row) });
  };
  return { s, k, view, change, match, load };
}
test("clan: migration, personal membership, limits, visibility and shared results", async (t) => {
  const { s, k, view, change, match, load } = boot(t);
  assert.ok(!(await view()).c);
  for (const tag of ["ЯЯ", "a", "12345", "A!"]) assert.ok(!(await change("create", { tag, name: "Testing" })).ok);
  assert.ok((await change("create", { tag: "ggg", name: "Good Game Gamers" })).ok);
  assert.ok(!(await change("create", { tag: "AA", name: "Second" })).ok);
  assert.equal(match().blue.name, "Good Game Gamers");
  assert.equal(match().blue.names[0], "[GGG] P1");
  assert.equal(s.players[0].name, "P1");
  await change("invite", { id: 2 });
  assert.equal(match([2]).blue.tag, "GGG");
  assert.equal(match([2, 3]).blue.name, null);
  k.events.emit("ranked:game", { clanMates: [2], won: true });
  load();
  assert.equal((await view()).c.wins, 1);
  assert.equal((await view()).best, "P2");
  await change("show");
  assert.equal(match([2]).blue.name, null);
  assert.equal(match().blue.names[0], "P1");
  for (let id = 3; id <= 20; id++) assert.ok((await change("invite", { id })).ok);
  assert.ok(!(await change("invite", { id: 21 })).ok);
  assert.equal((await view()).c.members.length, 20);
});
test("clan: team roster, substitute, transfers and free agency", async (t) => {
  const { s, view, change } = boot(t);
  assert.ok((await change("create", { team: true, tag: "GM" })).ok);
  assert.deepEqual((await view()).c.members, [1, 2, 3, 4]);
  assert.ok(!(await change("invite", { id: 5 })).ok);
  s.players[3].teamId = -1;
  s.teams[0].playerIds[3] = 7;
  s.players[6].teamId = 10;
  assert.deepEqual((await view()).c.members, [1, 2, 3, 7]);
  s.freeAgency = { from: 10 };
  assert.ok(!(await view()).c);
  s.players[0].teamId = -1;
  assert.ok(!(await view()).c);
  assert.ok(!(await change("create", { team: true, tag: "GM" })).ok);
});
test("clan: Garage renders creation, keyboard and member views", async (t) => {
  const { k, change } = boot(t);
  const win = loadWindow(path.join(__dirname, "../core/plugins/clan-tag"), {
    language: "en",
    invoke: (a, q) => k.invoke("clan-tag", a, q),
  });
  t.after(() => win.restore());
  const render = async () => {
    const page = win.render("clan-tag.garage");
    await new Promise((resolve) => setImmediate(resolve));
    return page;
  };
  const page = await render();
  assert.match(text(page), /Create clan/);
  win.click(byKey(page, "clan/pad/Tag")[0]);
  assert.equal(byKey(win.overlays[0].body, "clan/key/").length, 36);
  await change("create", { tag: "GG", name: "Good Game" });
  assert.match(text(await render()), /\[GG\] P1/);
});
test("clan: declines respect cooldowns and switching settings preserves membership", async (t) => {
  const { s, k, change, view, match } = boot(t);
  await change("create", { name: "Players", tag: "GG" });
  k.career.rand = () => () => 0.99;
  const no = await change("invite", { id: 2 });
  assert.equal(no.days, 14);
  assert.ok(no.reason);
  k.career.rand = () => () => 0;
  assert.ok(!(await change("invite", { id: 2 })).ok);
  s.currentDate = "2026-03-15";
  assert.ok((await change("invite", { id: 2 })).ok);
  k.settings.set("clan-tag", "rename", false);
  assert.equal(match([2]).blue.name, null);
  assert.equal(match([2]).blue.names[1], "[GG] P2");
  k.settings.set("clan-tag", "npc", false);
  assert.equal(match([2]).blue.names[1], "P2");
  assert.deepEqual((await view()).c.members, [1, 2]);
});

test("clan: declining costs no relationship and a teammate can request a fresh invitation",async t=>{
  const {k,view,change}=boot(t,"player",true);
  const a=(await view()).invites[0];
  const before=k.career.score(2,1);
  assert.ok((await change("answer",{id:a.id,yes:false})).ok);
  assert.equal((await view()).invites.length,0);
  assert.equal(k.career.score(2,1),before);
  await change("request");
  assert.equal((await view()).invites[0].id,a.id);
});

test("clan: SCORED setting changes game names without removing scoreboard tags", async t => {
  const { k, match } = boot(t, "player", true);
  const a = (await k.invoke("clan-tag","view",{})).invites[0];
  await k.invoke("clan-tag","change",{op:"answer",yes:true,id:a.id});
  const initial = match([2],[5,6]);
  assert.equal(initial.clanScored, false);
  assert.deepEqual(initial.blue.gameNames, ["P1", "P2"]);
  k.settings.set("clan-tag", "scored", true);
  const on = match([2],[5,6]);
  assert.equal(on.clanScored,true);
  assert.equal(on.clanChat,false);
  k.settings.set("clan-tag","chat",true);
  assert.equal(match([2],[5,6]).clanChat,true);
  assert.deepEqual(on.blue.gameNames,on.blue.names);
  k.settings.set("clan-tag","scored",false);
  const off = match([2],[5,6]);
  assert.equal(off.clanScored,false);
  assert.equal(off.clanChat,true);
  assert.deepEqual(off.blue.gameNames,["P1","P2"]);
  assert.deepEqual(off.orange.gameNames,["P5","P6"]);
  assert.deepEqual(off.clanNames,on.clanNames);
  assert.equal(off.clanNames.length,4);
  assert.deepEqual(off.orange.names,on.orange.names);
  assert.equal(off.blue.name,"Gentle Mates");
});

test("clan: manager edits only the team tag", async (t) => {
  const { change, view } = boot(t, "manager");
  assert.ok(!(await change("create", { tag: "GM", name: "Custom" })).ok);
  await change("create", { team: true, tag: "GM" });
  await change("edit", { tag: "new", name: "Other" });
  const { c } = await view();
  assert.equal(c.name, "Gentle Mates");
  assert.equal(c.tag, "NEW");
});
for (const yes of [true, false]) {
  test("clan: Garage refreshes the Social badge after " + (yes ? "accepting" : "declining"), async (t) => {
    const { k, s, view } = boot(t, "player", true);
    const badge = () => {
      const core = { plugins: {} };
      k.events.emit("game:snapshot", { state: s, snapshot: {}, core });
      return core.plugins.social.open;
    };
    const win = loadWindow(path.join(__dirname, "../core/plugins/clan-tag"), {
      language: "en", invoke: (a, q) => k.invoke("clan-tag", a, q),
    });
    t.after(() => win.restore());
    let shown = badge();
    assert.equal(shown, 1);
    win.ctx.game.refresh = async () => { shown = badge(); };
    const id = (await view()).invites[0].id;
    const page = win.render("clan-tag.garage");
    await new Promise(resolve => setImmediate(resolve));
    win.click(byKey(page, "clan/answer/" + id + yes)[0]);
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(shown, 0);
    assert.equal((await k.invoke("social", "view", {})).open.length, 0);
  });
}

test("clan: incoming invitation in Social, symmetric renaming, member permissions", async (t) => {
  const { k, view, match } = boot(t, "player", true);
  const a = (await view()).invites[0];
  const v = await k.invoke("social", "view", {});
  assert.equal(v.open.find((x) => x.kind === "clan").id, a.id);
  assert.ok((await k.invoke("social", "answer", { kind: "clan", yes: true, id: a.id })).ok);
  assert.equal(match([2], [5, 6]).orange.name, "Team Orange");
  assert.equal(match([2], [5, 6]).blue.name, "Gentle Mates");
  assert.ok(!(await view()).leader);
});
