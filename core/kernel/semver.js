// @ts-check
"use strict";

/**
 * Just enough semver for plugin dependencies.
 * Ranges: "*", "1.2.3" (exact), ">=1.2", ">1.2", "<=2", "<2", "^1.2.0", "~1.2.0",
 * several joined by spaces ("all must match") or by "||" ("one must match").
 * Pre-release tags such as "0.2.0-beta.38" compare by their numbers too.
 */

/** @param {string} v @returns {number[]} */
function parse(v) {
  const s = String(v || "").trim().replace(/^v/, "");
  const [main, pre] = s.split("-", 2);
  const nums = main.split(".").map((n) => parseInt(n, 10) || 0);
  while (nums.length < 3) nums.push(0);
  const out = nums.slice(0, 3);
  // a release is newer than any of its pre-releases: 1.0.0 > 1.0.0-beta.9
  if (pre === undefined) out.push(Infinity);
  else out.push(...(pre.match(/\d+/g) || ["0"]).map(Number));
  return out;
}

/** @param {string} a @param {string} b */
function compare(a, b) {
  const x = parse(a);
  const y = parse(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d > 0 ? 1 : -1;
  }
  return 0;
}

/** @param {string} version @param {string} range */
function satisfies(version, range) {
  const r = String(range || "*").trim();
  if (!r || r === "*") return true;
  return r.split("||").some((part) =>
    part
      .trim()
      .split(/\s+/)
      .every((c) => one(version, c))
  );
}

/** @param {string} v @param {string} c */
function one(v, c) {
  const m = /^(\^|~|>=|<=|>|<|=)?\s*(.+)$/.exec(c);
  if (!m) return false;
  const [, op = "=", target] = m;
  const cmp = compare(v, target);
  const [maj, min] = parse(target);
  const [vMaj, vMin] = parse(v);
  switch (op) {
    case ">=": return cmp >= 0;
    case ">": return cmp > 0;
    case "<=": return cmp <= 0;
    case "<": return cmp < 0;
    case "^": return cmp >= 0 && (maj > 0 ? vMaj === maj : vMaj === 0 && vMin === min);
    case "~": return cmp >= 0 && vMaj === maj && vMin === min;
    default: return cmp === 0;
  }
}

module.exports = { parse, compare, satisfies };
