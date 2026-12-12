"use strict";
// The plugin SDK: the public APIs it documents (ctx.ui.snapshot, ctx.data, the UI kit), the templates and example,
// the scaffold and check scripts, the testing helper, and the release ZIP writer.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { windowCodeError } = require("../core/boot/window.js");
const { checkPlugin } = require("../scripts/check-plugin.js");
const { newPlugin } = require("../scripts/new-plugin.js");
const { crc32, writeZip } = require("../scripts/make-release.js");
const { loadMain, loadWindow, byKey, text } = require("../sdk/testing");
const { install } = require("../sdk/testing/fake-dom");
const { createKit } = require("../core/renderer/kit.js");

const SDK = path.join(__dirname, "..", "sdk");
const FOLDERS = [path.join(SDK, "templates", "basic-plugin"), path.join(SDK, "templates", "section-plugin"), path.join(SDK, "examples", "hello-world")];
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), "rlc-sdk-"));

test("sdk: templates and the example pass the plugin check and their window code compiles", () => {
  for (const dir of FOLDERS) {
    const r = checkPlugin(dir);
    assert.deepEqual(r.errors, [], dir);
    const m = r.manifest;
    const files = m.renderer.map((/** @type {string} */ f) => ({ name: f, code: fs.readFileSync(path.join(dir, f), "utf8") }));
    assert.equal(windowCodeError(files), "", dir);
  }
});

test("sdk: the check finds the sharp s, native dialogs, bad ids and missing files", () => {
  const dir = path.join(tmp(), "bad-plugin");
  fs.mkdirSync(dir);
  fs.writeFileSync(
    path.join(dir, "plugin.json"),
    JSON.stringify({ id: "bad-plugin", name: "Bad", version: "1.0.0", main: "main.js", renderer: ["ui.js", "gone.js"], description: { de: "Grüße" } })
  );
  fs.writeFileSync(path.join(dir, "main.js"), "module.exports = () => { fetch('https://example.com'); };");
  fs.writeFileSync(path.join(dir, "ui.js"), "module.exports = (ctx) => { if (confirm('x')) ctx.ui.addTab({ id: \"other.tab\", section: 'career', title: 'x', render() {} }); ctx.ui.kit.confirm({ title: 'fine' }); };");
  const r = checkPlugin(dir);
  const all = [...r.errors, ...r.warnings].join("\n");
  assert.match(r.errors.join("\n"), /"ss", never "ß"/);
  assert.match(r.errors.join("\n"), /alert\/confirm\/prompt/);
  assert.match(r.errors.join("\n"), /"gone\.js" is named in plugin\.json but missing/);
  assert.match(all, /network access/);
  assert.match(all, /should start with "bad-plugin\."/);
  assert.match(all, /needs both "de" and "en"/);
  // kit.confirm is fine: only the one native confirm is reported
  assert.equal(r.errors.filter((e) => /confirm/.test(e)).length, 1);
});

test("sdk: new-plugin makes a ready folder from both templates", () => {
  const out = tmp();
  for (const template of ["basic", "section"]) {
    const id = `my-${template}-test`;
    const dir = newPlugin({ id, template, name: "Test Thing", author: "tester", out });
    const m = JSON.parse(fs.readFileSync(path.join(dir, "plugin.json"), "utf8"));
    assert.equal(m.id, id);
    assert.equal(m.name, "Test Thing");
    assert.equal(m.author, "tester");
    assert.ok(fs.existsSync(path.join(dir, "types", "boosthub.d.ts")));
    const ui = fs.readFileSync(path.join(dir, "ui.js"), "utf8");
    assert.ok(!ui.includes("my-plugin"), "every id carries the new plugin id");
    assert.ok(ui.includes('import("./types/boosthub")'), "the typings path points into the new folder");
    assert.deepEqual(checkPlugin(dir).errors, [], template);
  }
  assert.throws(() => newPlugin({ id: "Bad Id", out }), /not a valid id/);
  assert.throws(() => newPlugin({ id: "my-basic-test", out }), /already exists/);
});

test("kernel: ctx.ui.snapshot adds a plugin's data to the snapshot, only in its careers; ctx.data load/saveNow", () => {
  const base = tmp();
  const builtin = path.join(base, "builtin");
  const dir = path.join(builtin, "snap");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify({ id: "snap", name: "snap", version: "1.0.0", main: "main.js", careers: ["player"] }));
  fs.writeFileSync(
    path.join(dir, "main.js"),
    "module.exports = (ctx) => { global.__snapCtx = ctx; ctx.ui.snapshot((state) => ({ day: state.currentDate })); ctx.ui.snapshot(() => { throw new Error('boom'); }); };"
  );
  const kernel = new Kernel({ coreVersion: "0.1.0", dataDir: path.join(base, "data"), logger: new Logger({ console: false }), pluginDirs: [{ path: builtin, source: "builtin" }] });
  let current = null;
  kernel.game = { state: () => current, careerType: (s) => (s ? (s.mode === "player" ? "player" : "manager") : null), matchRunning: () => false, status: () => ({}) };
  kernel.start();
  const player = { mode: "player", currentDate: "2026-02-03" };
  current = player;
  const core = { plugins: {} };
  kernel.events.emit("game:snapshot", { state: player, snapshot: {}, core });
  assert.deepEqual(core.plugins.snap, { day: "2026-02-03" }, "a throwing provider does not stop the other one");
  const manager = { mode: "manager", currentDate: "2026-02-04" };
  current = manager;
  const core2 = { plugins: {} };
  kernel.events.emit("game:snapshot", { state: manager, snapshot: {}, core: core2 });
  assert.equal(core2.plugins.snap, undefined, "not in a manager career");

  const ctx = global.__snapCtx;
  const d = ctx.data.load();
  d.count = 3;
  assert.equal(ctx.data.get().count, 3);
  ctx.data.saveNow();
  assert.equal(JSON.parse(fs.readFileSync(path.join(base, "data", "plugins", "snap.json"), "utf8")).count, 3);
  delete global.__snapCtx;
  kernel.stop();
});

test("sdk testing: the section template end to end (snapshot, views, sub-pages, back, home card)", async () => {
  const dir = path.join(SDK, "templates", "section-plugin");
  const main = loadMain(dir);
  const state = main.newCareer();
  main.emit("game:day-advanced", { state });
  main.emit("game:match-finished", { state, ok: true });
  const snap = main.snapshot(state);
  assert.equal(snap.matches, 1);
  assert.equal(snap.days, 1);
  assert.equal(snap.goal, 10);
  assert.deepEqual(snap.teams.map((/** @type {any} */ t) => t.id), [2], "the user's own team is left out");
  const team = await main.invoke("team", { id: 2 });
  assert.equal(team.name, "Rivals");
  await main.invoke("watch", { id: 2, on: true });
  assert.equal(main.career.remember.length, 1, "watching writes into the shared career memory");

  const win = loadWindow(dir, { snapshot: main.snapshot(state), invoke: (a, p) => main.invoke(a, p) });
  try {
    assert.ok(win.sections.has("my-plugin"));
    assert.deepEqual([...win.tabs.keys()].sort(), ["my-plugin.overview", "my-plugin.teams"]);
    const overview = win.render("my-plugin.overview");
    const pills = byKey(overview, "my-plugin.overview/");
    assert.deepEqual(pills.map((p) => p.getAttribute("data-focus-key")), ["my-plugin.overview/progress", "my-plugin.overview/watched"]);
    assert.match(text(overview), /Fortschritt/);
    win.click(pills[1]);
    assert.match(text(overview), /Rivals/, "the watched view lists the watched team");

    let teams = win.render("my-plugin.teams");
    win.click(byKey(teams, "my-plugin/team/2")[0]);
    assert.equal(win.page, "my-plugin.teams");
    teams = win.render("my-plugin.teams");
    assert.match(text(teams), /Zurück/, "a sub-page has a back button");
    assert.match(text(teams), /Rivals/);
    assert.equal(win.back(), true, "back goes to the list first");
    teams = win.render("my-plugin.teams");
    assert.equal(byKey(teams, "my-plugin/team/").length, 1);
    assert.equal(win.back(), false, "on the list, back is left to the core");

    const card = win.renderCard("my-plugin.card");
    assert.equal(byKey(card, "home/my-plugin").length, 1);
  } finally {
    win.restore();
  }
});

test("kit: pills, views remember the choice, confirm uses the menu's own dialog", async () => {
  const dom = install();
  try {
    let asked = null;
    const kit = createKit({ t: (x) => (typeof x === "object" ? x.en : String(x)), choice: async (def) => ((asked = def), true) });
    const p = kit.pills({ items: [{ id: "a", title: "A" }, { id: "b", title: "B", badge: 3 }], value: "b", key: "k" });
    const [a, b] = byKey(/** @type {any} */ (p), "k/");
    assert.ok(!a.classList.contains("active"));
    assert.ok(b.classList.contains("active"));
    assert.match(text(b), /3/);

    const el = /** @type {any} */ (dom.document.createElement("div"));
    const drawn = [];
    const def = { id: "v", views: [{ id: "one", title: "One", render: (body) => (drawn.push("one"), body.append("1")) }, { id: "two", title: "Two", render: (body) => (drawn.push("two"), body.append("2")) }] };
    const v = kit.views(el, def);
    assert.equal(v.current, "one");
    v.select("two");
    assert.equal(v.current, "two");
    const again = kit.views(/** @type {any} */ (dom.document.createElement("div")), def);
    assert.equal(again.current, "two", "the choice is remembered");
    assert.deepEqual(drawn, ["one", "two", "two"]);

    assert.equal(await kit.confirm({ title: { de: "Sicher?", en: "Sure?" }, danger: true }), true);
    assert.equal(asked.options[0].kind, "danger");
    assert.equal(asked.options[1].value, false);
  } finally {
    dom.restore();
  }
});

test("release: the ZIP writer makes a valid archive", () => {
  assert.equal(crc32(Buffer.from("123456789")), 0xcbf43926);
  const dir = tmp();
  const src = path.join(dir, "a.txt");
  const content = "BoostHub ".repeat(200);
  fs.writeFileSync(src, content);
  const zip = path.join(dir, "out.zip");
  writeZip([[src, "BoostHub-v0.0.0/a.txt"]], zip);
  const buf = fs.readFileSync(zip);
  assert.equal(buf.readUInt32LE(0), 0x04034b50);
  const method = buf.readUInt16LE(8);
  const size = buf.readUInt32LE(18);
  const nameLen = buf.readUInt16LE(26);
  assert.equal(buf.slice(30, 30 + nameLen).toString("utf8"), "BoostHub-v0.0.0/a.txt");
  const body = buf.slice(30 + nameLen, 30 + nameLen + size);
  assert.equal((method === 8 ? zlib.inflateRawSync(body) : body).toString("utf8"), content);
  assert.equal(buf.readUInt32LE(buf.length - 22), 0x06054b50);
  assert.equal(buf.readUInt16LE(buf.length - 22 + 10), 1);
});
