// @ts-check
"use strict";

/**
 * The emotes the chats know: the pack of the core (core/assets/emotes/7tv, its emotes.json) and whatever lies in the
 * data folder's "emotes" (KEKW.webp, myEmote.gif ...). A file there with the name of one of ours takes its place, any
 * other name is a new emote. Read once when the window is made: a chat asks for nothing over the network.
 */

const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const FILE = /^([A-Za-z0-9_:-]{2,32})\.(webp|avif|gif|png|apng|svg)$/;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_OWN = 300;

/**
 * @param {string} coreDir @param {string} [dataDir] @param {(m: string) => void} [log]
 * @returns {{ n: string, u: string, a?: string[], own?: boolean }[]} name, address, other names
 */
function listEmotes(coreDir, dataDir, log) {
  /** @type {Map<string, any>} */ const out = new Map();
  const dir = path.join(coreDir, "assets", "emotes", "7tv");
  try {
    const list = JSON.parse(fs.readFileSync(path.join(dir, "emotes.json"), "utf8")).emotes || {};
    for (const [n, x] of Object.entries(list)) {
      const file = String((x && x.file) || "");
      if (!FILE.test(file) || !fs.existsSync(path.join(dir, file))) continue;
      out.set(n, { n, u: pathToFileURL(path.join(dir, file)).href, ...(Array.isArray(x.aliases) && x.aliases.length ? { a: x.aliases.map(String) } : null) });
    }
  } catch (e) {
    if (log) log(`the emotes could not be read: ${/** @type {any} */ (e).message}`);
  }
  if (!dataDir) return [...out.values()];
  const own = path.join(dataDir, "emotes");
  try {
    if (!fs.existsSync(own)) return [...out.values()];
    let n = 0;
    for (const file of fs.readdirSync(own).sort()) {
      const m = FILE.exec(file);
      if (!m || n >= MAX_OWN) continue;
      const at = path.join(own, file);
      const st = fs.statSync(at);
      if (!st.isFile() || st.size > MAX_BYTES) continue;
      const old = out.get(m[1]);
      out.set(m[1], { n: m[1], u: `${pathToFileURL(at).href}?${Math.round(st.mtimeMs)}`, ...(old && old.a ? { a: old.a } : null), own: true });
      n++;
    }
    if (n && log) log(`${n} emote(s) of your own`);
  } catch (e) {
    if (log) log(`your own emotes could not be read: ${/** @type {any} */ (e).message}`);
  }
  return [...out.values()];
}

module.exports = { listEmotes };
