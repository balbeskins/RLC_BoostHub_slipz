// @ts-check
"use strict";

/**
 * Runs read_live.py once with the game's own Python and returns its answer (one JSON line), or
 * { ok: false, why } when it can't. Kept apart from main.js so tests can put a fake reading in its place.
 */

const { execFile } = require("child_process");

const TIMEOUT_MS = 15000;

/**
 * @param {{ exe: string|null, script: string, log?: any }} o
 * @returns {Promise<any>}
 */
function readLive(o) {
  return new Promise((resolve) => {
    if (!o.exe) return resolve({ ok: false, why: "python" });
    const env = Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: "1" });
    execFile(o.exe, ["-B", o.script], { env, timeout: TIMEOUT_MS, windowsHide: true, maxBuffer: 1 << 20 }, (err, stdout) => {
      const line = String(stdout || "")
        .split(/\r?\n/)
        .filter((l) => l.trim().startsWith("{"))
        .pop();
      let r = null;
      try {
        r = line ? JSON.parse(line) : null;
      } catch (e) {
        r = null;
      }
      if (o.log) {
        if (!r) o.log.warn("live read: no answer" + (err ? ` (${err.message})` : ""));
        else if (!r.ok) o.log.warn(`live read: ${r.why}${r.error ? ` (${r.error})` : ""}`);
      }
      resolve(r || { ok: false, why: "run" });
    });
  });
}

module.exports = { readLive };
