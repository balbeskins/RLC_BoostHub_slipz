"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const asar = require("../installer/asar");
const { patchArchive, modState, MARK } = require("../installer/patch");
const { buildRendererBundle, coreRendererModules, topLevelNames } = require("../core/kernel/bundle");

/** Write a small asar the way Electron lays it out. */
function makeAsar(file, files) {
  const header = { files: {} };
  const bufs = [];
  let offset = 0;
  for (const [name, text] of Object.entries(files)) {
    const parts = name.split("/");
    let node = header;
    for (const p of parts.slice(0, -1)) node = node.files[p] = node.files[p] || { files: {} };
    const buf = Buffer.from(text);
    node.files[parts[parts.length - 1]] = { size: buf.length, offset: String(offset) };
    offset += buf.length;
    bufs.push(buf);
  }
  const json = Buffer.from(JSON.stringify(header));
  const pad = (4 - (json.length % 4)) % 4;
  const hp = Buffer.alloc(8 + json.length + pad);
  hp.writeUInt32LE(4 + json.length + pad, 0);
  hp.writeUInt32LE(json.length, 4);
  json.copy(hp, 8);
  const sp = Buffer.alloc(8);
  sp.writeUInt32LE(4, 0);
  sp.writeUInt32LE(hp.length, 4);
  fs.writeFileSync(file, Buffer.concat([sp, hp, ...bufs]));
}

test("patcher: adds the two lines, keeps every other file byte for byte", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-asar-"));
  const clean = path.join(dir, "app.asar.original");
  const out = path.join(dir, "app.asar");
  makeAsar(clean, {
    "package.json": JSON.stringify({ version: "0.2.0-beta.38" }),
    "main.js": "'use strict';let state={a:1};",
    "engine/league.js": "'use strict';function advance(){}",
    "renderer/app.js": "x".repeat(5000),
  });
  assert.equal(modState(asar.readArchive(clean)), "clean");
  const { version } = patchArchive(clean, out);
  assert.equal(version, "0.2.0-beta.38");
  const a = asar.readArchive(out);
  assert.equal(modState(a), "core");
  assert.ok(asar.readFile(a, "main.js").toString().includes(MARK));
  assert.ok(asar.readFile(a, "engine/league.js").toString().includes("__rlcCoreScopes"));
  assert.equal(asar.readFile(a, "renderer/app.js").toString(), "x".repeat(5000));
  assert.ok(asar.entry(a, "main.js").integrity.hash);
  assert.throws(() => patchArchive(out, path.join(dir, "again.asar")), /not original/);
});

test("patcher: the main.js line really reaches the file's own variables", () => {
  const { APPENDS } = require("../installer/patch");
  // run main.js + appended line with a fake core boot that reads `state` through the scope
  let seen = null;
  const fakeRequire = (p) => (p === "path" ? path : { boot: ({ scope }) => { seen = scope("state.a"); scope("state = __v", { a: 2 }); } });
  const code = `'use strict';let state={a:1};` + APPENDS["main.js"] + `;result = state.a;`;
  const sandbox = { require: fakeRequire, process: { resourcesPath: "/x/game/resources" }, console, result: 0 };
  vm.runInNewContext(code, sandbox);
  assert.equal(seen, 1);
  assert.equal(sandbox.result, 2);
});

test("bundle: the window script compiles and exposes game globals", () => {
  const coreDir = path.join(__dirname, "..", "core");
  const code = buildRendererBundle({
    modules: coreRendererModules(coreDir),
    entry: "renderer/main",
    boot: { version: "0.1.0", language: "de", settings: [] },
    globals: ["S", "render", "homeHtml"],
    plugins: [{ id: "p", info: { name: "P" }, styles: [], files: [{ name: "ui.js", code: "module.exports = function (ctx) {}" }] }],
  });
  assert.doesNotThrow(() => new vm.Script(code, { filename: "bundle.js" }));
  assert.ok(code.includes(`"homeHtml": { get: function () { return typeof homeHtml`));
});

test("bundle: top-level names of minified code", () => {
  const names = topLevelNames("'use strict';const _0xabc=1;function homeHtml(){}let S=null;var x=2,y;async function go(){}");
  assert.deepEqual(names.sort(), ["S", "go", "homeHtml", "x", "y"].sort());
  // every name of a statement, also after values with commas inside
  assert.deepEqual(topLevelNames("let S=null,tab=f(1,2),o={a:1,b:[2,3]},s='a,b',drillScreen=null;").sort(), ["S", "drillScreen", "o", "s", "tab"].sort());
});

test("the game's hook: a boot that fails says so in a message box (not the plain game as if nothing was wrong)", () => {
  const fs = require("fs");
  const os = require("os");
  const path = require("path");
  const { APPENDS } = require("../installer/patch");
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-fail-"));
  fs.mkdirSync(path.join(root, "game", "resources"), { recursive: true });
  fs.mkdirSync(path.join(root, "core", "boot"), { recursive: true });
  fs.writeFileSync(path.join(root, "core", "package.json"), JSON.stringify({ name: "x", version: "1.0.0" }));
  fs.writeFileSync(path.join(root, "core", "boot", "main.js"), "throw new Error('broken core')");
  for (const [locale, words] of [["de-CH", "BoostHub konnte nicht starten"], ["en-US", "BoostHub could not start"]]) {
    let shown = null;
    const electron = { app: { whenReady: () => ({ then: (f) => f() }), getLocale: () => locale }, dialog: { showErrorBox: (t, m) => (shown = [t, m]) } };
    const err = console.error;
    console.error = () => {};
    try {
      new Function("require", "process", APPENDS["main.js"])((m) => (m === "electron" ? electron : require(m)), { resourcesPath: path.join(root, "game", "resources") });
    } finally {
      console.error = err;
    }
    assert.ok(shown, locale);
    assert.equal(shown[0], "RLC BoostHub");
    assert.ok(shown[1].includes(words) && shown[1].includes("Repair or update RLC BoostHub.bat") && shown[1].includes(root) && shown[1].includes("broken core"), shown[1]);
  }
  fs.rmSync(root, { recursive: true, force: true });
});

test("the game's hook starts BoostHub with a damaged core\\package.json (zero bytes after a PC went off): a plain one goes in, the boot runs", () => {
  const fs = require("fs");
  const os = require("os");
  const path = require("path");
  const { APPENDS } = require("../installer/patch");
  for (const damaged of [true, false]) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-hook-"));
    const res = path.join(root, "game", "resources");
    fs.mkdirSync(res, { recursive: true });
    fs.mkdirSync(path.join(root, "core", "boot"), { recursive: true });
    fs.writeFileSync(path.join(root, "core", "boot", "main.js"), "exports.boot = (h) => { globalThis.__rlcHookBooted = typeof h.scope; };");
    fs.writeFileSync(path.join(root, "core", "package.json"), damaged ? Buffer.alloc(300) : JSON.stringify({ name: "x", version: "9.9.9" }));
    globalThis.__rlcHookBooted = null;
    new Function("require", "process", APPENDS["main.js"])(require, { resourcesPath: res });
    assert.equal(globalThis.__rlcHookBooted, "function", damaged ? "booted after the repair" : "booted");
    const v = JSON.parse(fs.readFileSync(path.join(root, "core", "package.json"), "utf8")).version;
    assert.equal(v, damaged ? "0.0.0" : "9.9.9", damaged ? "0.0.0: the updater brings the right one back" : "a fine one is never touched");
    fs.rmSync(root, { recursive: true, force: true });
  }
});
