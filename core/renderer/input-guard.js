"use strict";

/**
 * Presses that belong to the screen before.
 *
 * Loading a save takes a moment. Clicks, Enter or ✕ given meanwhile (a double click on the save, Enter once more
 * because nothing seems to happen) pile up and arrive on the career's first screen a moment later, on whatever sits
 * there: the next match (the game's "Sim match" opened by itself), the calendar. The guard leaves them out:
 *
 *   - hold(now)      a plugin asked for a new screen (a save is loading): everything waits until it shows
 *                    (at most holdMs, so a load that fails gives the input back)
 *   - shown(now)     the screen switched (start menu, career, Kick Off): presses in the next quietMs are left out
 *   - allows(downAt, now)  may a press act now? Not while held, not in the quiet moment, and not when it began
 *                    (mouse button or key went down) before the switch
 *
 * install() puts it in front of everything on the window (capture phase, first listener): mouse, Enter / Space
 * and the controller's press buttons (through Input.guard).
 */
class InputGuard {
  /** @param {{ quietMs?: number, holdMs?: number }} [o] */
  constructor(o) {
    this.quietMs = (o && o.quietMs) || 700;
    this.holdMs = (o && o.holdMs) || 8000;
    this.shownAt = -Infinity;
    /** @type {number|null} */
    this.heldAt = null;
  }

  /** @param {number} now */
  hold(now) {
    this.heldAt = now;
  }

  /** @param {number} now */
  shown(now) {
    this.shownAt = now;
    this.heldAt = null;
  }

  /** @param {number} now */
  held(now) {
    if (this.heldAt == null) return false;
    if (now - this.heldAt <= this.holdMs) return true;
    this.heldAt = null;
    return false;
  }

  /** @param {number} downAt when the press began @param {number} now */
  allows(downAt, now) {
    if (this.held(now)) return false;
    if (now - this.shownAt < this.quietMs) return false;
    return !(downAt < this.shownAt);
  }
}

/** keys that press what is selected (the browser clicks a focused button on them, the game and the core act on Enter) */
const PRESS_KEYS = new Set(["Enter", "NumpadEnter", " ", "Spacebar"]);
/** mouse events that act, or lead to a click */
const POINTER_DOWN = ["pointerdown", "mousedown"];
const POINTER_ACT = ["pointerup", "mouseup", "click", "dblclick", "auxclick", "contextmenu"];

/**
 * The guard's listeners on the window, before any other (call it before Input.start()).
 * screenKey() names the screen (null: start menu); a change is a switch. It is read when the page changes
 * (MutationObserver: right after the game draws, before the input that piled up is handled).
 * @param {{ addEventListener: Function }} win
 * @param {InputGuard} guard
 * @param {{ now?: () => number, screenKey?: () => string|null, log?: { info: Function } }} [o]
 */
function install(win, guard, o) {
  const now = (o && o.now) || (() => performance.now());
  const log = o && o.log;
  let downAt = -Infinity; // the mouse button that is down: when it went down
  const keyDown = new Map(); // key -> when it went down (held keys repeat)
  let told = 0;
  const swallow = (e, why) => {
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    const t = now();
    if (log && t - told > 1000) {
      told = t;
      log.info(`input right after a screen change left out (${why})`);
    }
  };
  const stamp = (e) => (Number.isFinite(e.timeStamp) && e.timeStamp > 0 && e.timeStamp <= now() ? e.timeStamp : now());
  for (const type of POINTER_DOWN) {
    win.addEventListener(
      type,
      (e) => {
        if (!e.isTrusted) return;
        downAt = stamp(e);
        if (!guard.allows(downAt, now())) swallow(e, type);
      },
      true
    );
  }
  for (const type of POINTER_ACT) {
    win.addEventListener(
      type,
      (e) => {
        // a click without a mouse button (a focused button and Enter, our own presses) is judged by its key
        if (!e.isTrusted || (type === "click" && e.detail === 0)) return;
        if (!guard.allows(downAt, now())) swallow(e, type);
      },
      true
    );
  }
  win.addEventListener(
    "keydown",
    (e) => {
      if (!e.isTrusted || !PRESS_KEYS.has(e.key)) return;
      if (!e.repeat || !keyDown.has(e.key)) keyDown.set(e.key, stamp(e));
      if (!guard.allows(/** @type {number} */ (keyDown.get(e.key)), now())) swallow(e, e.key === " " ? "Space" : e.key);
    },
    true
  );
  win.addEventListener(
    "keyup",
    (e) => {
      if (!PRESS_KEYS.has(e.key)) return;
      const at = keyDown.get(e.key);
      keyDown.delete(e.key);
      // Space clicks a focused button on keyup
      if (e.isTrusted && at != null && !guard.allows(at, now())) swallow(e, e.key === " " ? "Space" : e.key);
    },
    true
  );
  let last = screenKeyOf(o);
  return {
    /** look whether the screen switched (call it whenever the page changed) */
    check() {
      const key = screenKeyOf(o);
      if (key === last) return false;
      last = key;
      guard.shown(now());
      return true;
    },
  };
}

function screenKeyOf(o) {
  try {
    return o && o.screenKey ? o.screenKey() : null;
  } catch (e) {
    return null;
  }
}

/**
 * The game's screen, from its snapshot: the start menu (null), a career (by its save) or Kick Off.
 * @param {any} S
 */
function screenOf(S) {
  if (!S || !S.career) return null;
  if (S.career.kickoff) return "kickoff";
  return `career:${S.saveId || ""}`;
}

module.exports = { InputGuard, install, screenOf, PRESS_KEYS };
