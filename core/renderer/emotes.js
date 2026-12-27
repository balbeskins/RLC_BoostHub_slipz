"use strict";

/**
 * Emotes in a chat line: a word that is the name of an emote becomes its picture, as in a Twitch chat with 7TV. The
 * line stays text for everything else: it is never read as markup, whoever wrote it.
 */

/** @typedef {{ n: string, u: string, a?: string[], own?: boolean }} Emote */

/** @param {Emote[]} list @returns {Map<string, Emote>} every name, the other ones too */
function indexOf(list) {
  const map = new Map();
  for (const e of Array.isArray(list) ? list : []) {
    if (!e || !e.n || !e.u) continue;
    for (const name of [e.n, ...(e.a || [])]) if (!map.has(name) || name === e.n) map.set(name, e);
  }
  return map;
}

/**
 * A line cut into text and emotes: ["what a goal ", { n, u }, " again"]. Names count as whole words only, written as
 * they are ("Kappa", not "kappa"), as Twitch does it.
 * @param {any} text @param {Map<string, Emote>} index
 * @returns {(string | Emote)[]}
 */
function split(text, index) {
  const s = String(text == null ? "" : text);
  if (!index.size || !s) return s ? [s] : [];
  const out = [];
  let plain = "";
  for (const part of s.split(/(\s+)/)) {
    const e = index.get(part);
    if (!e) {
      plain += part;
      continue;
    }
    if (plain) out.push(plain);
    plain = "";
    out.push(e);
  }
  if (plain) out.push(plain);
  return out;
}

/**
 * @param {any} dom { h } @param {Emote[]} list @param {{ still?: () => boolean }} [o] still: no motion (a slow PC)
 */
function createEmotes(dom, list, o = {}) {
  const index = indexOf(list);
  const picture = (/** @type {Emote} */ e, /** @type {string} */ cls) => {
    const still = !!(o.still && o.still()) && /\.svg$/.test(e.u);
    const img = dom.h("img", { class: ["rlc-emote", cls || ""], src: e.u + (still ? "#still" : ""), alt: e.n, title: e.n, decoding: "async", draggable: "false" });
    // a file that does not load: its name again, as if there was no emote
    img.addEventListener("error", () => img.replaceWith(e.n), { once: true });
    return img;
  };
  return {
    /** a chat line as nodes: text and pictures */
    line: (/** @type {any} */ text) => split(text, index).map((x) => (typeof x === "string" ? x : picture(x, ""))),
    picture: (/** @type {string} */ name, /** @type {string} */ cls) => (index.has(name) ? picture(/** @type {Emote} */ (index.get(name)), cls) : null),
    names: () => [...new Set([...index.values()].map((e) => e.n))],
    has: (/** @type {string} */ name) => index.has(name),
  };
}

const EMOTE_CSS = `
.rlc-emote { height: 26px; width: auto; max-width: 104px; margin: -5px 1px; vertical-align: middle; object-fit: contain; }
`;

module.exports = { createEmotes, split, indexOf, EMOTE_CSS };
