"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { GameAdapter } = require("../core/game/adapter");

const PLUGIN = path.join(__dirname, "..", "core", "plugins", "keep-rl-open");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
// the hub comes back at once here (in the game it waits for the celebration and the scoreboard)
process.env.RLC_KEEP_HUB_DELAY_MS = "0";

/** a fake main.js scope: top-level names the plugin reaches, and a caller that uses them by name like the game */
function fakeGame() {
  const watchers = [];
  const watchMod = {
    watchGame(onUpdate, onError) {
      const handle = { closed: false, close() { handle.closed = true; } };
      watchers.push({ onUpdate, onError, handle });
      return handle;
    },
  };
  const boardsMod = {
    cleaned: [],
    cleanup(reason) {
      boardsMod.cleaned.push(reason);
      return { removed: 2, stuck: 0 };
    },
  };
  const sandbox = vm.createContext({
    require: (p) => (p === "./setup/drill-game-watch" ? watchMod : p === "./boards" ? boardsMod : null),
    boards: boardsMod,
  });
  vm.runInContext(
    `var state = { mode: "player", pendingMatch: null };
     var calls = [];
     var drills = null;
     async function closeGameAfterSeries() { calls.push("exit"); }
     function lowerCurtain() { calls.push("curtain"); }
     function hubBack() { calls.push("hub"); }
     function seriesOver() { boards.cleanup("series over"); return closeGameAfterSeries(); }
     function snapshot() { return {}; }`,
    sandbox
  );
  const run = (code, value) => {
    sandbox.__v = value;
    return vm.runInContext(code, sandbox);
  };
  return { sandbox, run, watchMod, watchers, boardsMod };
}

function start(game) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-krl-"));
  const builtin = path.join(base, "builtin");
  fs.cpSync(PLUGIN, path.join(builtin, "keep-rl-open"), { recursive: true });
  const logger = new Logger({ console: false });
  const kernel = new Kernel({
    coreVersion: "0.1.0",
    gameVersion: "0.2.0-beta.38",
    dataDir: path.join(base, "data"),
    logger,
    pluginDirs: [{ path: builtin, source: "builtin" }],
  });
  new GameAdapter({ kernel, scopes: { main: game.run }, engine: {}, logger: logger.child("game") }).attach();
  kernel.start();
  return kernel;
}

test("keep-rl-open: starts and declares its settings", () => {
  const game = fakeGame();
  const kernel = start(game);
  assert.equal(kernel.plugins.get("keep-rl-open").status, "active");
  assert.equal(kernel.settings.get("keep-rl-open", "enabled"), true);
  assert.equal(kernel.settings.get("keep-rl-open", "afterSeries"), true);
  assert.equal(kernel.settings.get("keep-rl-open", "afterTraining"), true);
  kernel.stop();
});

test("keep-rl-open: after a series the game stays open, the curtain still goes down", async () => {
  const game = fakeGame();
  const kernel = start(game);
  await game.run("seriesOver()");
  assert.deepEqual([...game.sandbox.calls], ["curtain", "hub"]);

  // while a series is still going nothing happens (the game's own guard)
  game.run("calls.length = 0; state.pendingMatch = 12");
  await game.run("seriesOver()");
  assert.deepEqual([...game.sandbox.calls], []);

  // switched off: the game's own close runs
  game.run("calls.length = 0; state.pendingMatch = null");
  kernel.settings.set("keep-rl-open", "afterSeries", false);
  await game.run("seriesOver()");
  assert.deepEqual([...game.sandbox.calls], ["exit"]);

  game.run("calls.length = 0");
  kernel.settings.set("keep-rl-open", "afterSeries", true);
  kernel.settings.set("keep-rl-open", "enabled", false);
  await game.run("seriesOver()");
  assert.deepEqual([...game.sandbox.calls], ["exit"]);
  kernel.stop();
});

test("keep-rl-open: event posters stay up after a series, other cleanups still run, kept ones go on quit", async () => {
  const game = fakeGame();
  const kernel = start(game);
  await game.run("seriesOver()");
  assert.deepEqual(game.boardsMod.cleaned, [], "the series-over cleanup is skipped");
  game.run("boards.cleanup('game closed')");
  assert.deepEqual(game.boardsMod.cleaned, ["game closed"]);

  // kept again, then the hub quits: the plugin takes them down
  game.boardsMod.cleaned.length = 0;
  await game.run("seriesOver()");
  kernel.stop();
  assert.equal(game.boardsMod.cleaned.length, 1);
  assert.match(game.boardsMod.cleaned[0], /hub closing/);

  // switched off: the game's own series-over cleanup runs
  const g2 = fakeGame();
  const k2 = start(g2);
  k2.settings.set("keep-rl-open", "afterSeries", false);
  await g2.run("seriesOver()");
  assert.deepEqual(g2.boardsMod.cleaned, ["series over"]);
  k2.stop();
});

test("keep-rl-open: the hub is not pulled forward once a new match is pending", async () => {
  const game = fakeGame();
  const kernel = start(game);
  kernel.settings.set("keep-rl-open", "hubToFront", false);
  await game.run("seriesOver()");
  assert.deepEqual([...game.sandbox.calls], ["curtain"]);
  kernel.settings.set("keep-rl-open", "hubToFront", true);
  game.run("calls.length = 0");
  await game.run("seriesOver()");
  game.run("state.pendingMatch = 7");
  await wait(1600);
  assert.deepEqual([...game.sandbox.calls], ["curtain", "hub"], "the later tries see the pending match");
  kernel.stop();
});

test("keep-rl-open: when the plugin stops, the game's close comes back", async () => {
  const game = fakeGame();
  const kernel = start(game);
  kernel.stop();
  await game.run("seriesOver()");
  assert.deepEqual([...game.sandbox.calls], ["exit"]);
});

test("keep-rl-open: a drill heading back is told the game is gone, before it closes Rocket League", async () => {
  const game = fakeGame();
  const original = game.watchMod.watchGame;
  const kernel = start(game);
  assert.notEqual(game.watchMod.watchGame, original, "the watcher is wrapped");

  let phase = "ready";
  game.sandbox.drills = { status: () => ({ phase }) };
  const seen = [];
  // what drills.js does when a drill starts
  const handle = game.watchMod.watchGame((info) => seen.push(info), () => {});
  const inner = game.watchers[0];
  inner.onUpdate({ running: true, bounds: { x: 0, y: 0, width: 10, height: 10 } });
  await wait(250);
  assert.equal(seen.length, 1, "nothing is said while the drill runs");

  phase = "closing";
  await wait(250);
  assert.equal(seen.length, 2);
  assert.deepEqual(seen[1], { running: false, bounds: null });
  inner.onUpdate({ running: true, bounds: null });
  assert.equal(seen.length, 2, "later window reports no longer reach the finished drill");

  handle.close();
  assert.equal(inner.handle.closed, true);
  kernel.stop();
  assert.equal(game.watchMod.watchGame, original, "the game's watcher is back after the plugin stops");
});

test("keep-rl-open: after training switched off, the drill closes the game as usual", async () => {
  const game = fakeGame();
  const kernel = start(game);
  kernel.settings.set("keep-rl-open", "afterTraining", false);
  game.sandbox.drills = { status: () => ({ phase: "closing" }) };
  const seen = [];
  const handle = game.watchMod.watchGame((info) => seen.push(info), () => {});
  await wait(250);
  assert.equal(seen.length, 0);
  handle.close();
  kernel.stop();
});

test("keep-rl-open: missing game parts are logged, not thrown", () => {
  const sandbox = vm.createContext({});
  vm.runInContext(`var state = null;`, sandbox);
  const run = (code, value) => {
    sandbox.__v = value;
    return vm.runInContext(code, sandbox);
  };
  const kernel = start({ run });
  assert.equal(kernel.plugins.get("keep-rl-open").status, "active");
  kernel.stop();
});

test("keep-rl-open: wrapWatchGame on its own", async () => {
  const { wrapWatchGame } = require(path.join(PLUGIN, "main.js"));
  let closing = false;
  let kept = 0;
  const inner = [];
  const w = wrapWatchGame((cb) => {
    inner.push(cb);
    return { close() {} };
  }, { keep: () => true, isClosing: () => closing, onKept: () => kept++, pollMs: 10 });
  const seen = [];
  const h = w((i) => seen.push(i));
  closing = true;
  await wait(60);
  assert.equal(kept, 1);
  assert.deepEqual(seen, [{ running: false, bounds: null }]);
  h.close();
  // a watcher without a callback is passed through untouched
  const plain = w(null);
  assert.equal(typeof plain.close, "function");
  assert.equal(inner[inner.length - 1], null);
});
