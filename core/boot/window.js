// @ts-check
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { buildRendererBundle, coreRendererModules, topLevelNames } = require("../kernel/bundle");
const { logoMarks } = require("./logos");

/**
 * Connects the core to the game window:
 *   - adds the bridge preload to the window's session,
 *   - answers the bridge's calls (ipc "rlccore:invoke"),
 *   - forwards "ui:push" events to the window,
 *   - runs the renderer bundle every time the game window finishes loading.
 */
/** @param {() => any} fn @param {any} fallback */
function safeCall(fn, fallback) {
  try {
    return fn();
  } catch (e) {
    return fallback;
  }
}

/** Page-level styles of the core itself (the core's own screens live in a shadow root). */
const BOOT_CSS = `
/* covered until the core UI is ready: the game's old menu never shows */
html:not(.rlc-ready) { background: #0b0d11 !important; }
html:not(.rlc-ready) body { visibility: hidden !important; }
/* The game fades the colours of the club in when a career opens: some twenty registered colours on the root, so for 0.8 s
   every picture works out the style of the whole page again. On a slow PC the browser crashed in exactly that moment
   (blink TransitionInterpolation, 2026-12-27: six of nine starts) and the menu stood there dead. The colours are there at once. */
html.theme-shift { transition: none !important; }
/* performance mode: no blur, no moving parts */
html.rlc-lite { background: #0b0d11 !important; }
html.rlc-lite body::before { display: none !important; }
html.rlc-lite *, html.rlc-lite *::before, html.rlc-lite *::after {
  backdrop-filter: none !important; transition: none !important; animation: none !important;
}
`;

class WindowLink {
  /**
   * @param {{ electron: any, kernel: import("../kernel/kernel").Kernel, coreDir: string, gameAppDir: string, logger: any, language: () => string }} opts
   */
  constructor(opts) {
    this.electron = opts.electron;
    this.kernel = opts.kernel;
    this.coreDir = opts.coreDir;
    this.gameAppDir = opts.gameAppDir;
    this.log = opts.logger;
    this.language = opts.language;
    // plugins' main parts ask the kernel (ctx.game.language())
    opts.kernel.language = () => safeCall(() => opts.language(), "en") || "en";
    this.preload = path.join(opts.coreDir, "boot", "preload.js");
    /** @type {Set<any>} */
    this.windows = new Set();
    /** @type {string[]|null} */
    this.globals = null;
    /** @type {Record<string, string>|null} the cut-out logos, made once */
    this.logos = null;
    /** @type {any} set by boot once the language packs are read */
    this.languages = null;
  }

  attach() {
    const { app, ipcMain } = this.electron;

    const addPreload = (/** @type {any} */ session) => {
      try {
        const list = session.getPreloads();
        if (!list.includes(this.preload)) session.setPreloads([...list, this.preload]);
      } catch (e) {
        this.log.error("could not add the bridge preload:", e);
      }
    };
    // The game creates its window right after it is ready: the preload must be in place first.
    if (app.isReady()) addPreload(this.electron.session.defaultSession);
    else app.once("ready", () => addPreload(this.electron.session.defaultSession));

    app.on("web-contents-created", (/** @type {any} */ _e, /** @type {any} */ wc) => {
      addPreload(wc.session);
      wc.on("did-finish-load", () => this._onLoad(wc));
      wc.on("destroyed", () => this.windows.delete(wc));
    });

    // the game's training loading window (drill-loading.html): the plugins' "drillStyles"
    ipcMain.on("rlccore:drill-style", (/** @type {any} */ event) => {
      try {
        event.returnValue = this.drillStyle();
      } catch (e) {
        this.log.error("could not build the training window styles:", e);
        event.returnValue = "";
      }
    });

    // asked once per page load by the preload, before the page draws anything
    ipcMain.on("rlccore:early-style", (/** @type {any} */ event) => {
      try {
        event.returnValue = this.earlyStyle();
      } catch (e) {
        this.log.error("could not build the early styles:", e);
        event.returnValue = {};
      }
    });

    ipcMain.handle("rlccore:invoke", async (/** @type {any} */ _event, /** @type {any} */ msg) => {
      const { target, action, payload } = msg || {};
      try {
        return { ok: true, result: await this.kernel.invoke(target, action, payload) };
      } catch (e) {
        return { ok: false, error: /** @type {Error} */ (e).message || String(e) };
      }
    });

    // the game blocks window calls during a match; the core's channel passes, Kernel.invoke checks each action
    if (this.kernel.game && typeof this.kernel.game.allowDuringMatch === "function") this.kernel.game.allowDuringMatch("rlccore:invoke");

    this.kernel.events.on("ui:push", (msg) => this.send(msg));
    // the UI hears about these without asking
    for (const name of ["settings:changed", "game:career-loaded", "game:career-closed", "game:day-advanced", "game:match-starting", "game:match-finished"]) {
      this.kernel.events.on(name, (payload) => this.send({ name, data: lite(payload) }));
    }
  }

  /** @param {{ name: string, data: any }} msg */
  send(msg) {
    for (const wc of this.windows) {
      try {
        if (!wc.isDestroyed()) wc.send("rlccore:push", msg);
      } catch (e) {
        /* window going away */
      }
    }
  }

  /** @param {any} wc */
  _onLoad(wc) {
    let url = "";
    try {
      url = wc.getURL();
    } catch (e) {
      return;
    }
    // only the hub's own main page, not the overlays, drill windows or web pages
    if (!/\/renderer\/index\.html(\?|#|$)/.test(url.replace(/\\/g, "/"))) return;
    this.windows.add(wc);
    let code;
    try {
      code = this.bundle();
    } catch (e) {
      this.log.error("could not build the window script:", e);
      return;
    }
    wc.executeJavaScript(code, true).then(
      () => this.log.info("core UI started in the game window"),
      (/** @type {any} */ e) => this.log.error("the core UI failed in the game window:", e)
    );
  }

  /** The styles the page gets before its first frame: the cover and every active plugin's styles. */
  earlyStyle() {
    const k = this.kernel;
    const styles = k.plugins.active().flatMap((rec) => {
      const r = /** @type {import("../kernel/plugins").PluginRecord} */ (rec);
      return this.filesOf(r, r.manifest.styles) || [];
    });
    return { css: [BOOT_CSS, ...styles].join("\n"), lite: k.settings.get("core", "lite") === true };
  }

  /**
   * The texts of some files of a plugin, null when one cannot be read: its folder was removed (or is just being
   * replaced) while it still runs. Then this plugin is left out of the window, and everything else goes on.
   * @param {import("../kernel/plugins").PluginRecord} r @param {string[]} files @returns {string[] | null}
   */
  filesOf(r, files) {
    try {
      return files.map((f) => readText(path.join(r.dir, f)));
    } catch (e) {
      this.log.warn(`plugin "${r.id}": left out of the window until the next start, its files are gone (${/** @type {Error} */ (e).message})`);
      return null;
    }
  }

  /** Every active plugin's styles for the game's training loading window. */
  drillStyle() {
    return this.kernel.plugins
      .active()
      .flatMap((rec) => {
        const r = /** @type {import("../kernel/plugins").PluginRecord} */ (rec);
        return this.filesOf(r, r.manifest.drillStyles || []) || [];
      })
      .join("\n");
  }

  /** Build the renderer script (rebuilt on every load, so a window reload picks up changes). */
  bundle() {
    const k = this.kernel;
    const plugins = k.plugins
      .active()
      // installed anew since the start: its main part is still the old one, so the new window code waits for the restart
      .filter((/** @type {any} */ rec) => !(k.plugins.fresh && k.plugins.fresh.has(rec.id)))
      .map((rec) => {
        const r = /** @type {import("../kernel/plugins").PluginRecord} */ (rec);
        const code = this.filesOf(r, r.manifest.renderer);
        const styles = code && this.filesOf(r, r.manifest.styles);
        if (!code || !styles) return null;
        return {
          id: r.id,
          // base: the plugin folder as a file URL, for its own pictures (window ctx.asset)
          info: { name: r.manifest.name, version: r.manifest.version, careers: r.manifest.careers, base: safeCall(() => require("url").pathToFileURL(r.dir).href, "") },
          files: r.manifest.renderer.map((/** @type {string} */ f, /** @type {number} */ i) => ({ name: f, code: code[i] })),
          styles,
        };
      })
      .filter((p) => p !== null)
      // everything runs as one script: a syntax error in one plugin's window code would stop the whole core UI
      // (the game's own screens would show instead), so such a plugin is left out of the window and logged
      .filter((p) => {
        const bad = windowCodeError(p.files);
        if (bad) this.log.error(`plugin "${p.id}": its window code does not compile, so it is left out of the window (${bad})`);
        return !bad;
      });
    return buildRendererBundle({
      modules: coreRendererModules(this.coreDir),
      entry: "renderer/main",
      boot: {
        version: k.version,
        gameVersion: k.gameVersion,
        language: this.language(),
        // our own pictures (core/assets): the game window loads file URLs
        assets: require("url").pathToFileURL(path.join(this.coreDir, "assets")).href,
        emotes: require("./emotes").listEmotes(this.coreDir, k.dataDir, (m) => this.log.info(m)),
        languages: this.languages ? safeCall(() => this.languages.forWindow(), null) : null,
        settings: k.settings.describe(),
        // logos that are a cut-out of a wider picture (renderer/logos.js)
        logos: this.logos || (this.logos = logoMarks({ appDir: this.gameAppDir, nativeImage: this.electron.nativeImage, log: this.log })),
      },
      globals: this.gameGlobals(),
      plugins,
    });
  }

  /** Names of the game window's own functions and variables (read once from the game files). */
  gameGlobals() {
    if (this.globals) return this.globals;
    const names = new Set(["S", "render", "tl", "esc", "showToast"]);
    // every script the game window loads (index.html) whose names plugins may need
    for (const f of ["renderer/app.js", "renderer/i18n.js", "renderer/kickoff.js", "renderer/season-history.js", "renderer/car3d.js"]) {
      try {
        for (const n of topLevelNames(fs.readFileSync(path.join(this.gameAppDir, f), "utf8"))) names.add(n);
      } catch (e) {
        this.log.warn(`could not read ${f}:`, /** @type {Error} */ (e).message);
      }
    }
    this.globals = [...names];
    this.log.info(`game window: ${this.globals.length} game functions available to plugins`);
    return this.globals;
  }
}

/**
 * Does a plugin's window code compile, wrapped the way the bundle wraps it? Returns the first error ("file: message")
 * or "" when it is fine. Only compiles, runs nothing.
 * @param {{ name: string, code: string }[]} files
 */
function windowCodeError(files) {
  for (const f of files) {
    try {
      new vm.Script(`(function (module, exports, ctx, RLC) {\n"use strict";\n${f.code}\n})`, { filename: f.name });
    } catch (e) {
      return `${f.name}: ${/** @type {Error} */ (e).message}`;
    }
  }
  return "";
}

/** @param {string} file */
function readText(file) {
  return fs.readFileSync(file, "utf8").replace(/^﻿/, "");
}

/** Events carry the whole career; the window only needs a small part. @param {any} payload */
function lite(payload) {
  if (!payload || typeof payload !== "object") return payload;
  const out = {};
  for (const [k, v] of Object.entries(payload)) {
    if (k === "state" || k === "args" || k === "snapshot") continue;
    out[k] = v;
  }
  return out;
}

module.exports = { WindowLink, windowCodeError };
