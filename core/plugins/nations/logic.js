// @ts-check
"use strict";

/**
 * National teams: which listed players a career still lacks (test/nations.test.js).
 * A player is in the career when one is marked with his key (rlcNation) or has his name (case ignored).
 */
const keyOf = (/** @type {any} */ s) => String(s || "").normalize("NFC").toLowerCase().trim();

/**
 * The listed players, checked: [{ key, name, nation, home, rating, age, followers }] and warnings.
 * @param {any} data
 */
function read(data) {
  const out = [];
  const warnings = [];
  const seen = new Set();
  for (const n of (data && data.nations) || []) {
    if (!n || typeof n.nation !== "string" || !n.nation.trim()) {
      warnings.push("a nation without a name");
      continue;
    }
    for (const p of n.players || []) {
      const key = keyOf(p && p.name);
      if (!key || seen.has(key)) {
        warnings.push(`${n.nation}: ${key ? key + " twice" : "a player without a name"}`);
        continue;
      }
      seen.add(key);
      const num = (/** @type {any} */ v, /** @type {number} */ d, /** @type {number} */ a, /** @type {number} */ b) => Math.max(a, Math.min(b, Math.round(Number(v) || d)));
      out.push({ key, name: String(p.name).trim(), nation: n.nation.trim(), home: n.home || "eu", rating: num(p.rating, 70, 40, 95), age: num(p.age, 22, 16, 40), followers: num(p.followers, 3000, 0, 5000000) });
    }
  }
  return { players: out, nations: [...new Set(out.map((p) => p.nation))], warnings };
}

/** the listed players the career does not have yet (by mark, then by name) @param {any[]} players @param {any[]} list */
function missing(players, list) {
  const marked = new Set(players.filter((p) => p && p.rlcNation).map((p) => p.rlcNation));
  const names = new Set(players.filter(Boolean).map((p) => keyOf(p.name)));
  return list.filter((x) => !marked.has(x.key) && !names.has(x.key));
}

module.exports = { read, missing, keyOf };
