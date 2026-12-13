"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { objectTarget } = require("../core/kernel/hooks");

function makePlugin(root, id, manifest, mainCode) {
  const dir = path.join(root, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "plugin.json"), JSON.stringify({ id, name: id, version: "1.0.0", ...manifest }));
  if (mainCode) fs.writeFileSync(path.join(dir, "main.js"), mainCode);
}

function makeKernel(build) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-k-"));
  const user = path.join(base, "plugins");
  const builtin = path.join(base, "builtin");
  fs.mkdirSync(user);
  fs.mkdirSync(builtin);
  build({ user, builtin });
  const kernel = new Kernel({
    coreVersion: "0.1.0",
    gameVersion: "0.2.0-beta.38",
    dataDir: path.join(base, "data"),
    logger: new Logger({ console: false }),
    pluginDirs: [
      { path: builtin, source: "builtin" },
      { path: user, source: "user" },
    ],
  });
  return kernel;
}

const status = (kernel) => Object.fromEntries(kernel.plugins.list().map((p) => [p.id, p.status]));

test("plugins: dependencies start first, missing ones are reported", () => {
  const order = [];
  global.__order = order;
  const kernel = makeKernel(({ user }) => {
    makePlugin(user, "b-needs-a", { main: "main.js", dependsOn: { "a-base": "^1.0.0" } }, "module.exports = () => global.__order.push('b')");
    makePlugin(user, "a-base", { main: "main.js" }, "module.exports = () => global.__order.push('a')");
    makePlugin(user, "c-needs-x", { main: "main.js", dependsOn: { x: "*" } }, "module.exports = () => global.__order.push('c')");
  });
  kernel.start();
  assert.deepEqual(order, ["a", "b"]);
  const s = status(kernel);
  assert.equal(s["a-base"], "active");
  assert.equal(s["b-needs-a"], "active");
  assert.equal(s["c-needs-x"], "error");
  assert.match(kernel.plugins.get("c-needs-x").problems[0], /not installed/);
});

test("plugins: only one provider per capability, built-in wins", () => {
  const kernel = makeKernel(({ user, builtin }) => {
    makePlugin(user, "user-ratings", { main: "main.js", provides: ["ratings"] }, "module.exports = (ctx) => ctx.services.provide('ratings', { who: 'user' })");
    makePlugin(builtin, "core-ratings", { main: "main.js", provides: ["ratings"] }, "module.exports = (ctx) => ctx.services.provide('ratings', { who: 'core' })");
  });
  kernel.start();
  const s = status(kernel);
  assert.equal(s["core-ratings"], "active");
  assert.equal(s["user-ratings"], "error");
  assert.equal(kernel.services.get("ratings").who, "core");
});

test("plugins: conflicts, bad manifest, crash on start, turned off", () => {
  const kernel = makeKernel(({ user }) => {
    makePlugin(user, "aa", { main: "main.js", conflicts: ["bb"] }, "module.exports = () => {}");
    makePlugin(user, "bb", { main: "main.js" }, "module.exports = () => {}");
    makePlugin(user, "crash", { main: "main.js" }, "module.exports = () => { throw new Error('nope') }");
    makePlugin(user, "bad", { version: "one" });
    makePlugin(user, "off", { main: "main.js", defaultEnabled: false }, "module.exports = () => {}");
  });
  kernel.start();
  const s = status(kernel);
  assert.equal(s.aa, "active");
  assert.equal(s.bb, "error");
  assert.equal(s.crash, "error");
  assert.equal(s.bad, "error");
  assert.equal(s.off, "disabled");
  kernel.plugins.setEnabled("off", true);
  assert.equal(kernel.plugins.restartNeeded, true);
  assert.equal(kernel.plugins.list().find((p) => p.id === "off").enabled, true, "the list shows the new choice");
  kernel.plugins.setEnabled("aa", false);
  assert.equal(kernel.plugins.list().find((p) => p.id === "aa").enabled, false);
  assert.equal(kernel.plugins.list().find((p) => p.id === "aa").status, "active", "keeps running until the restart");
});

test("plugins: what a plugin needs comes with it; built-in version slips are no problem", () => {
  const kernel = makeKernel(({ user, builtin }) => {
    makePlugin(user, "base", { main: "main.js", defaultEnabled: false }, "module.exports = () => {}");
    makePlugin(user, "top", { main: "main.js", dependsOn: { base: "*" } }, "module.exports = () => {}");
    makePlugin(builtin, "staffish", { main: "main.js", version: "0.2.0" }, "module.exports = () => {}");
    makePlugin(builtin, "academy", { main: "main.js", dependsOn: { staffish: "^0.1.0" } }, "module.exports = () => {}");
  });
  kernel.start();
  const s = status(kernel);
  assert.equal(s.base, "active", "a needed plugin that is off by default is turned on");
  assert.equal(s.top, "active");
  assert.match(kernel.plugins.get("base").warnings.join(" "), /needs it/);
  assert.equal(s.academy, "active", "built in with built in: a lagging range is only a warning");
  assert.match(kernel.plugins.get("academy").warnings.join(" "), /built in is 0\.2\.0/);
  // turning one off turns off what needs it; turning that on again brings its needs back
  assert.deepEqual(kernel.plugins.setEnabled("base", false), { alsoOn: [], alsoOff: ["top"] });
  assert.equal(kernel.plugins.list().find((p) => p.id === "top").enabled, false);
  assert.deepEqual(kernel.plugins.setEnabled("top", true), { alsoOn: ["base"], alsoOff: [] });
  assert.equal(kernel.plugins.list().find((p) => p.id === "base").enabled, true);
});

test("plugins: context gives settings, save data, actions and hooks; stop removes them", async () => {
  const engine = { advance: (state) => { state.day = (state.day || 0) + 1; return state.day; } };
  const kernel = makeKernel(({ user }) => {
    makePlugin(
      user,
      "counter",
      {
        main: "main.js",
        settings: [{ key: "step", type: "number", default: 2, min: 1, max: 10 }],
      },
      `module.exports = (ctx) => {
        ctx.hooks.after("engine:advance", (r, [state]) => { ctx.store.get(state).n = (ctx.store.get(state).n || 0) + ctx.settings.get("step"); });
        ctx.actions.register("count", () => ctx.store.get(ctx.game.state()).n);
      }`
    );
    makePlugin(
      user,
      "manager-only",
      { main: "main.js", careers: ["manager"] },
      `module.exports = (ctx) => { ctx.hooks.after("engine:advance", (r, [state]) => { state.managerTouched = true; }); }`
    );
  });
  let state = { mode: "player" };
  kernel.game = { state: () => state, careerType: (s) => (s ? (s.mode === "player" ? "player" : "manager") : null), status: () => ({}) };
  kernel.addHookResolver("engine", (name) => (typeof engine[name] === "function" ? objectTarget(engine, name) : null));
  kernel.start();

  engine.advance(state);
  engine.advance(state);
  assert.equal(state.day, 2);
  assert.equal(await kernel.invoke("counter", "count"), 4);
  assert.equal(state.managerTouched, undefined, "a manager-only plugin must not touch a player career");

  state = { mode: "manager" };
  engine.advance(state);
  assert.equal(state.managerTouched, true);

  kernel.stop();
  const before = state.day;
  engine.advance(state);
  assert.equal(state.day, before + 1);
  assert.equal(engine.advance.__rlcHook, undefined, "the original function is back after stop");
});
