"use strict";

/**
 * Numbers and money in the game's own style, for the core and every plugin (RLC.ui.money, RLC.ui.number).
 *
 * The game writes money as "$15K" (fmtMoney, short) and "$1,300" (fmtFullMoney, exact), in every language.
 * We call those same functions, so a number in a plugin looks like the same number on the game's screens.
 * Outside a running game (tests, before the game is ready) the same rules are applied here.
 */

/** the game's short money: $950, $1.3K, $15K, $1.2M, $15M */
function shortMoney(n) {
  n = Number(n) || 0;
  const sign = n < 0 ? "-" : "";
  const a = Math.abs(n);
  if (a >= 1e6) return sign + "$" + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1) + "M";
  if (a >= 1e4) return sign + "$" + Math.round(a / 1e3) + "K";
  if (a >= 1e3) return sign + "$" + String(Math.round(a / 100) / 10) + "K";
  return sign + "$" + Math.round(a);
}

/** the game's exact money: $1,300 */
function fullMoney(n) {
  const v = Math.round(Number(n) || 0);
  return (v < 0 ? "-" : "") + "$" + Math.abs(v).toLocaleString("en-US");
}

/** a plain count in the game's style: 1,437 */
function count(n) {
  return Math.round(Number(n) || 0).toLocaleString("en-US");
}

/**
 * @param {(name: string) => any} gameFn  reads a function of the game window by name (or nothing)
 */
function createFormat(gameFn) {
  const call = (name, fallback, n) => {
    try {
      const f = gameFn(name);
      if (typeof f === "function") {
        const out = f(n);
        if (typeof out === "string" && out) return out;
      }
    } catch (e) {
      /* the fallback below writes the same */
    }
    return fallback(n);
  };
  return {
    /** money: { full: true } for the exact amount ("$1,300"), else short ("$15K") */
    money: (n, opts) => (opts && opts.full ? call("fmtFullMoney", fullMoney, n) : call("fmtMoney", shortMoney, n)),
    number: (n) => count(n),
  };
}

module.exports = { createFormat, shortMoney, fullMoney, count };
