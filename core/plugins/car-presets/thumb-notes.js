// @ts-check
"use strict";

/**
 * Car presets: which item pictures cannot be made on this PC, kept between starts. About a third of Rocket League's
 * picture packages are closed with keys only the game has. Every start tried all of them again (2600 files read, opened
 * in vain, then the game asked for them): two to six minutes of work right when somebody wanted to play (a user's log,
 * 2026-12-27). What did not work is tried again when Rocket League was updated, or after a month.
 */

const fs = require("fs");
const path = require("path");

const MAX_DAYS = 30;

/** Rocket League as it is installed now: an update changes its program file. "" when it cannot be told @param {string | null} cookedDir */
function gameStamp(cookedDir) {
  if (!cookedDir) return "";
  for (const exe of ["RocketLeague.exe"])
    try {
      const s = fs.statSync(path.join(cookedDir, "..", "..", "Binaries", "Win64", exe));
      return `${s.size}:${Math.round(s.mtimeMs)}`;
    } catch (e) {
      /* another folder layout: nothing is remembered */
    }
  return "";
}

/** @param {{ file: string, stamp: string, now?: () => number }} o */
function createNotes(o) {
  const now = o.now || Date.now;
  /** packages we cannot open, and those the game has no picture for either (lower case) */
  let none = new Set();
  let game = new Set();
  /** a whole pass was made with this Rocket League: every picture on the disk is the right one */
  let done = false;
  /** this Rocket League hands none over itself either */
  let off = false;
  let since = now();
  let timer = /** @type {any} */ (null);
  try {
    const d = JSON.parse(fs.readFileSync(o.file, "utf8"));
    if (o.stamp && d && d.stamp === o.stamp && Array.isArray(d.none) && now() - d.since >= 0 && now() - d.since < MAX_DAYS * 864e5) {
      const names = (/** @type {any} */ l) => new Set((Array.isArray(l) ? l : []).filter((/** @type {any} */ x) => typeof x === "string"));
      none = names(d.none);
      game = names(d.game);
      off = d.off === true;
      done = d.done === true;
      since = d.since;
    }
  } catch (e) {
    /* none yet, or damaged: everything is looked at once more */
  }
  function save() {
    clearTimeout(timer);
    timer = null;
    if (!o.stamp) return;
    try {
      const tmp = o.file + ".tmp";
      fs.writeFileSync(tmp, JSON.stringify({ stamp: o.stamp, since, done, off, none: [...none], game: [...game] }), "utf8");
      fs.renameSync(tmp, o.file);
    } catch (e) {
      /* the next start tries them again, as before */
    }
  }
  const later = () => {
    if (timer) return;
    timer = setTimeout(save, 5000);
    if (timer.unref) timer.unref();
  };
  /** a set that is written down a moment after it changed */
  const kept = (/** @type {() => Set<string>} */ of) => ({
    has: (/** @type {string} */ pkg) => of().has(String(pkg).toLowerCase()),
    add(/** @type {string} */ pkg) {
      const k = String(pkg).toLowerCase();
      if (!of().has(k)) of().add(k), later();
    },
    delete(/** @type {string} */ pkg) {
      if (of().delete(String(pkg).toLowerCase())) later();
    },
  });
  return {
    ours: kept(() => none),
    game: kept(() => game),
    isDone: () => done,
    setDone() {
      if (!done) (done = true), save();
    },
    isOff: () => off,
    setOff(/** @type {boolean} */ on) {
      if (off !== on) (off = on), later();
    },
    size: () => none.size,
    save,
  };
}

module.exports = { createNotes, gameStamp, MAX_DAYS };
