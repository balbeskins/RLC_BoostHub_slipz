// @ts-check
"use strict";

/**
 * The studio window (studio.html) from the main process: opened when it is needed, closed when it was idle for a while,
 * with a session of its own. Its page only holds this plugin's scripts (studio.html allows nothing else). It goes
 * with the hub's own window, else the hub would stay open without one. Without Electron (tests) there is none.
 */

const path = require("path");

const CHANNEL = "rlc-clips";
const IDLE_MS = 60 * 1000;
/**
 * Rocket League's window: its name and its version in brackets, "Rocket League (64-bit, DX11, Cooked)", nothing else. A
 * browser with a page about it is not the game, and the bare name can be a folder: better no recording than a wrong one.
 */
const GAME = /^Rocket League \((?:32|64)-bit[^)]*\)\s*$/i;

/**
 * @param {{ electron?: any, log: any, on: (m: any) => void }} o
 */
function createRecorder(o) {
  const e = o.electron;
  let win = /** @type {any} */ (null);
  let ready = /** @type {Promise<any> | null} */ (null);
  let idle = /** @type {any} */ (null);
  let busy = 0;

  const listen = (/** @type {any} */ ev, /** @type {any} */ m) => {
    // only our own window: another page of the hub has no word here
    if (!win || win.isDestroyed() || ev.sender !== win.webContents || !m || typeof m.t !== "string") return;
    if (m.t === "ready") return;
    try {
      o.on(m);
    } catch (err) {
      o.log.error("clips: a message of the studio failed:", err);
    }
  };

  function open() {
    if (!e || !e.BrowserWindow) return Promise.reject(new Error("no-window"));
    if (win && !win.isDestroyed() && ready) return ready;
    win = new e.BrowserWindow({
      width: 320,
      height: 180,
      show: false,
      frame: false,
      skipTaskbar: true,
      focusable: false,
      webPreferences: { partition: "boosthub-clips", preload: path.join(__dirname, "preload.js"), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, webSecurity: true, spellcheck: false },
    });
    const mine = win;
    // the hub ends when its last window is closed, and this one nobody can see or close
    const others = (typeof e.BrowserWindow.getAllWindows === "function" ? e.BrowserWindow.getAllWindows() : []).filter((/** @type {any} */ w) => w !== mine && !w.isDestroyed());
    let left = others.length;
    const gone = () => --left <= 0 && win === mine && close();
    for (const w of others) w.once("closed", gone);
    // it goes nowhere and opens nothing
    mine.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    mine.webContents.on("will-navigate", (/** @type {any} */ ev) => ev.preventDefault());
    e.ipcMain.on(CHANNEL, listen);
    mine.on("closed", () => {
      e.ipcMain.removeListener(CHANNEL, listen);
      for (const w of others) if (!w.isDestroyed()) w.removeListener("closed", gone);
      if (win !== mine) return;
      win = ready = null;
      busy = 0; // whatever ran in it is over
      o.on({ t: "closed" });
    });
    mine.webContents.on("render-process-gone", (/** @type {any} */ _ev, /** @type {any} */ d) => {
      o.log.warn(`clips: the studio stopped (${d && d.reason})`);
      if (!mine.isDestroyed()) mine.destroy();
    });
    ready = new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error("the studio did not open")), 15000);
      const first = (/** @type {any} */ ev, /** @type {any} */ m) => {
        if (ev.sender !== mine.webContents || !m || m.t !== "ready") return;
        clearTimeout(t);
        e.ipcMain.removeListener(CHANNEL, first);
        ok(m);
      };
      e.ipcMain.on(CHANNEL, first);
      mine.loadFile(path.join(__dirname, "studio.html")).catch(no);
    });
    // one that never opened is not kept
    ready.catch(() => win === mine && close());
    return ready;
  }
  async function send(/** @type {any} */ m) {
    await open();
    if (!win || win.isDestroyed()) throw new Error("the studio was closed");
    win.webContents.send(CHANNEL, m);
    rest();
  }
  /** the same, but only when there is a window: nothing is opened to tell it to stop */
  const tell = (/** @type {any} */ m) => (ready ? send(m).catch(() => {}) : Promise.resolve());
  /** something runs in it (a recording, a montage): it stays open; done() lets it close after a while */
  const hold = () => (busy++, clearTimeout(idle));
  function done() {
    busy = Math.max(0, busy - 1);
    rest();
  }
  /** nothing runs in it: it closes after a while */
  function rest() {
    clearTimeout(idle);
    if (busy || !win) return;
    idle = setTimeout(close, IDLE_MS);
    if (idle.unref) idle.unref();
  }
  function close() {
    clearTimeout(idle);
    if (win && !win.isDestroyed()) win.destroy();
    win = null;
    ready = null;
    busy = 0;
  }
  /** Rocket League's window for the recording, or null when it is not there */
  async function source() {
    if (!e || !e.desktopCapturer) return null;
    const list = await e.desktopCapturer.getSources({ types: ["window"], thumbnailSize: { width: 0, height: 0 } });
    const it = list.find((/** @type {any} */ s) => GAME.test(s.name));
    return it ? it.id : null;
  }
  return { open, send, tell, hold, done, close, source, available: !!(e && e.BrowserWindow) };
}

module.exports = { createRecorder, GAME, CHANNEL };
