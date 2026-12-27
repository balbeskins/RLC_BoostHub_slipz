"use strict";

/** The studio's only way out: messages to and from the plugin's main part (recorder.js). */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("studio", {
  on: (/** @type {(m: any) => void} */ fn) => void ipcRenderer.on("rlc-clips", (_e, m) => fn(m)),
  send: (/** @type {any} */ m) => ipcRenderer.send("rlc-clips", m),
});
