// BoostHub: the bridge between the game window and the core.
// Loaded as an extra preload by the core (session.setPreloads). Preloads run sandboxed, so this file
// may only use "electron": keep it self-contained.
"use strict";

const { contextBridge, ipcRenderer, webFrame } = require("electron");

// The game's main page: put the core's styles in before the first frame is drawn, and keep the page
// covered until the core UI says it is ready, so the game's old menu never flashes up. If the core UI
// never comes (broken plugin, ...), the cover lifts by itself after a few seconds.
if (/\/renderer\/index\.html(\?|#|$)/.test(String(location.href).replace(/\\/g, "/"))) {
  try {
    const early = ipcRenderer.sendSync("rlccore:early-style") || {};
    if (early.css) webFrame.insertCSS(early.css);
    const mark = () => {
      const root = document.documentElement;
      if (!root) return;
      if (early.lite) root.classList.add("rlc-lite");
      setTimeout(() => root.classList.add("rlc-ready"), 6000);
    };
    if (document.documentElement) mark();
    else document.addEventListener("DOMContentLoaded", mark, { once: true });
  } catch (e) {
    console.error("[rlc-core] early styles failed", e);
  }
}

// The game's training loading window (over the game while Rocket League starts): the plugins' styles for it
if (/\/renderer\/drill-loading\.html(\?|#|$)/.test(String(location.href).replace(/\\/g, "/"))) {
  try {
    const css = ipcRenderer.sendSync("rlccore:drill-style");
    if (css) webFrame.insertCSS(String(css));
  } catch (e) {
    console.error("[rlc-core] training window styles failed", e);
  }
}

contextBridge.exposeInMainWorld("RLCBridge", {
  version: 1,
  /** Ask the core (or a plugin) for something: invoke("core", "overview") */
  invoke: (target, action, payload) =>
    ipcRenderer.invoke("rlccore:invoke", { target: String(target), action: String(action), payload: payload === undefined ? null : payload }),
  /** Receive events the core pushes to the window. Returns a function that stops listening. */
  subscribe: (fn) => {
    const handler = (_event, message) => {
      try {
        fn(message);
      } catch (e) {
        console.error("[rlc-core] bridge listener failed", e);
      }
    };
    ipcRenderer.on("rlccore:push", handler);
    return () => ipcRenderer.removeListener("rlccore:push", handler);
  },
});
