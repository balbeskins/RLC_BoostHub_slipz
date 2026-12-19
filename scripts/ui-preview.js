"use strict";

/**
 * Runs the core's window UI in a normal browser, without the game: for building and testing menus fast.
 *
 *   node scripts/ui-preview.js            -> http://localhost:5178
 *
 * A real Kernel runs here with the built-in plugins and the examples folder as user plugins.
 * The page gets a stand-in for window.RLCBridge that talks to this server. Reload the page to see code changes.
 * Data goes to dist/preview (never to a real install).
 */

const http = require("http");
const path = require("path");
const fs = require("fs");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { buildRendererBundle, coreRendererModules } = require("../core/kernel/bundle");

const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT) || 5178;
const OUT = path.join(ROOT, "dist", "preview");
fs.mkdirSync(OUT, { recursive: true });

const logger = new Logger({ file: path.join(OUT, "core.log"), level: "debug", console: true });
const kernel = new Kernel({
  coreVersion: JSON.parse(fs.readFileSync(path.join(ROOT, "core", "package.json"), "utf8")).version,
  gameVersion: "preview",
  dataDir: path.join(OUT, "data"),
  logger,
  pluginDirs: [
    { path: path.join(ROOT, "core", "plugins"), source: "builtin" },
    { path: path.join(ROOT, "examples"), source: "user" },
  ],
});

// a pretend career, so per-career settings and plugin data work
const state = { mode: "player", date: "2026-01-17", season: 1 };
kernel.game = {
  state: () => state,
  careerType: (s) => (s ? (s.mode === "player" ? "player" : "manager") : null),
  save: () => true,
  // the game's own modules are not here: nothing to read or change in them
  scopeGet: () => undefined,
  scopeSet: () => false,
  status: () => ({
    probes: [
      { id: "engine:advance", required: true, what: "calendar advance", ok: false },
      { id: "main:snapshot", required: true, what: "state sent to the window", ok: false },
    ],
    scopes: [],
    engine: false,
    career: "player",
  }),
};
kernel.registerAction("core", "app.restart", () => logger.info("(preview) restart requested"));
kernel.registerAction("core", "openFolder", (p) => logger.info(`(preview) open folder ${p && p.which}`));
kernel.registerAction("core", "update.check", () => ({ current: "preview", available: null }));
kernel.start();

/** @type {Set<http.ServerResponse>} */
const clients = new Set();
const send = (name, data) => {
  const line = `data: ${JSON.stringify({ name, data })}\n\n`;
  for (const c of clients) c.write(line);
};
kernel.events.on("ui:push", ({ name, data }) => send(name, data));
kernel.events.on("settings:changed", (d) => send("settings:changed", d));

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>BoostHub – UI preview</title>
<style>body{margin:0;font:14px system-ui;background:#0b0d14;color:#ccd;height:100vh;display:grid;place-items:center}
.fake{opacity:.5;text-align:center}</style></head><body>
<div class="fake"><h1>RL Career Hub (stand-in)</h1><p>F10 or the BoostHub button opens the BoostHub menu.</p></div>
<script>let S = { state: { mode: "player" } }; function render() { console.log("game render()"); }</script>
<script src="/career.js"></script><script src="/bridge.js"></script><script src="/bundle.js"></script></body></html>`;

// http://localhost:5178/?career : a stand-in career home (player career, Wed 25 Feb 2026) with the game's advance card
// and a day step (advanceStep) that moves the date: a new week's drill on Mon 2 Mar, a match on Sat 7 Mar.
// Enough for the career home, its Advance and "To next event" buttons; nothing else of the game is there.
const CAREER = `(function () {
  if (!/[?&]career\\b/.test(location.search)) return;
  var MATCH = "2026-03-07";
  var DOW = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  var MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
  var d = function (s) { return new Date(s + "T12:00:00Z"); };
  var iso = function (x) { return x.toISOString().slice(0, 10); };
  var add = function (s, n) { var x = d(s); x.setUTCDate(x.getUTCDate() + n); return iso(x); };
  var monday = function (s) { return add(s, -((d(s).getUTCDay() + 6) % 7)); };
  var weekDone = { "2026-02-23": true };
  function snap(date, stopped) {
    var key = monday(date);
    return {
      career: { mode: "player", currentDate: date, season: 1, teams: [{ id: 1, name: "Team Vitality" }], players: [{ id: 7, name: "Preview Player", teamId: 1 }], userTeamId: 1, userPlayerId: 7, inbox: [] },
      player: { week: { key: key, done: !!weekDone[key], daysLeft: 0 } },
      advance: stopped ? { stopped: stopped } : undefined,
    };
  }
  S = snap("2026-02-25");
  window.autoAdvance = false;
  window.stopAutoAdvance = function () { var was = window.autoAdvance; window.autoAdvance = false; return was; };
  window.decisionIds = function () { return []; };
  window.advanceStep = function () {
    return new Promise(function (res) {
      setTimeout(function () {
        var date = add(S.career.currentDate, 1);
        S = snap(date, date === MATCH ? "matchday" : "day");
        draw();
        res();
      }, 60);
    });
  };
  render = function () { draw(); };
  function draw() {
    var date = S.career.currentDate, x = d(date);
    var label = DOW[x.getUTCDay()] + " " + x.getUTCDate() + " " + MON[x.getUTCMonth()] + " " + x.getUTCFullYear();
    var days = "";
    for (var i = 0; i < 5; i++) {
      var s = add(date, i), y = d(s);
      days += '<div class="adv-day' + (i === 0 ? " today" : "") + (s === MATCH ? " match" : "") + '"><span class="adv-dow">' + DOW[y.getUTCDay()] + '</span><span class="adv-num">' + y.getUTCDate() + "</span>" + (s === MATCH ? '<span class="adv-ev">MATCH</span>' : "") + "</div>";
    }
    var app = document.getElementById("app") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "app" }));
    app.innerHTML = '<div class="topbar"><div class="ident"><span class="ident-name">Preview Player</span><span class="ident-club">Team Vitality</span></div>' +
      "<div>Date " + label + "</div></div>" +
      '<div class="navrow"><div class="nav"><button data-action="tab" data-tab="home" class="active">Home</button></div></div>' +
      '<div class="grid-home"><div class="card" data-action="advance-day"><div class="card-meta">' + MON[x.getUTCMonth()] + " " + x.getUTCFullYear() + "</div>" + days + "</div></div>";
  }
  document.addEventListener("DOMContentLoaded", draw);
})();`;

const BRIDGE = `window.RLCBridge = {
  version: 1,
  invoke: function (target, action, payload) {
    return fetch("/invoke", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ target: target, action: action, payload: payload }) }).then(function (r) { return r.json(); });
  },
  subscribe: function (fn) {
    var es = new EventSource("/events");
    es.onmessage = function (e) { fn(JSON.parse(e.data)); };
    return function () { es.close(); };
  }
};`;

function bundle() {
  const plugins = kernel.plugins.active().map((r) => ({
    id: r.id,
    info: { name: r.manifest.name, version: r.manifest.version, careers: r.manifest.careers },
    files: r.manifest.renderer.map((f) => ({ name: f, code: fs.readFileSync(path.join(r.dir, f), "utf8") })),
    styles: r.manifest.styles.map((f) => fs.readFileSync(path.join(r.dir, f), "utf8")),
  }));
  // read the window modules fresh, so a page reload shows changes
  for (const k of Object.keys(require.cache)) if (k.includes(`${path.sep}core${path.sep}renderer${path.sep}`)) delete require.cache[k];
  return buildRendererBundle({
    modules: coreRendererModules(path.join(ROOT, "core")),
    entry: "renderer/main",
    boot: { version: kernel.version, gameVersion: kernel.gameVersion, language: process.env.LANG_UI || "de", settings: kernel.settings.describe() },
    globals: ["S", "render", "advanceStep", "decisionIds", "stopAutoAdvance", "autoAdvance"],
    plugins,
  });
}

http
  .createServer(async (req, res) => {
    try {
      if (req.url === "/") return reply(res, 200, "text/html", PAGE);
      if (req.url === "/bridge.js") return reply(res, 200, "text/javascript", BRIDGE);
      if (req.url === "/career.js") return reply(res, 200, "text/javascript", CAREER);
      if (req.url.startsWith("/?")) return reply(res, 200, "text/html", PAGE);
      if (req.url === "/bundle.js") return reply(res, 200, "text/javascript", bundle());
      if (req.url === "/events") {
        res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
        res.write(": hi\n\n");
        clients.add(res);
        req.on("close", () => clients.delete(res));
        return;
      }
      if (req.url === "/invoke" && req.method === "POST") {
        let body = "";
        for await (const chunk of req) body += chunk;
        const { target, action, payload } = JSON.parse(body);
        try {
          const result = await kernel.invoke(target, action, payload);
          return reply(res, 200, "application/json", JSON.stringify({ ok: true, result: result === undefined ? null : result }));
        } catch (e) {
          return reply(res, 200, "application/json", JSON.stringify({ ok: false, error: e.message }));
        }
      }
      reply(res, 404, "text/plain", "not found");
    } catch (e) {
      reply(res, 500, "text/plain", String(e && e.stack));
    }
  })
  .listen(PORT, () => console.log(`UI preview: http://localhost:${PORT}`));

function reply(res, code, type, body) {
  res.writeHead(code, { "content-type": type + "; charset=utf-8", "cache-control": "no-store" });
  res.end(body);
}
