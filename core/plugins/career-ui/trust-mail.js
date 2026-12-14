"use strict";

/**
 * The trust change a drill reports, as the player sees it.
 *
 * The game keeps the manager's trust with one decimal (its weekly drift and addTrust round to 0.1, e.g. 93.6),
 * but shows it as a whole number (Math.round). A drill (applyDrillSession, simulateDrill) adds a whole number,
 * clamps to 0..100 and reports `after - before`. At a clamp that difference is fractional, with float noise:
 * 93.6 + 7 → 100 gives "trust +6.400000000000006" in the training mail. What the player saw move is
 * round(100) - round(93.6) = +6, so that is the number the mail and the result get.
 */

/** the game's own sign format for these mails: "+6", "-3", "+0" */
const signed = (/** @type {number} */ n) => (n >= 0 ? "+" : "") + n;

/** the whole-number change between two stored trust values, as the game shows trust */
function shownDelta(/** @type {any} */ before, /** @type {any} */ after) {
  return Math.round(Number(after) || 0) - Math.round(Number(before) || 0);
}

/**
 * Tidy what one drill just wrote: the result's trust and the training mail(s) it pushed.
 * @param {any} state the career after the drill
 * @param {number} before the stored trust before the drill
 * @param {number} firstId the inbox id the drill's mail got at the earliest (state.nextId before the drill)
 * @param {any} ret what the game's drill function returned
 * @returns {boolean} whether anything was changed
 */
function tidyDrill(state, before, firstId, ret) {
  if (!state || typeof state !== "object") return false;
  const raw = (Number(state.trust) || 0) - (Number(before) || 0);
  if (Number.isInteger(raw)) return false; // nothing clamped against a fractional trust: the game's number is right
  const shown = shownDelta(before, state.trust);
  let changed = false;
  // the result object: returned directly (applyDrillSession), inside { result } (simulateDrill), and kept in drillWeek
  const results = new Set([ret, ret && ret.result, state.drillWeek && state.drillWeek.result]);
  for (const r of results) {
    if (r && typeof r === "object" && r.trust === raw) {
      r.trust = shown;
      changed = true;
    }
  }
  const from = signed(raw);
  for (const m of Array.isArray(state.inbox) ? state.inbox : []) {
    if (!m || m.type !== "training" || !(Number(m.id) >= firstId) || typeof m.body !== "string") continue;
    if (!m.body.includes(from)) continue;
    m.body = m.body.split(from).join(signed(shown));
    changed = true;
  }
  return changed;
}

/** float noise as it lands in a text: "+6.400000000000006", "-3.5999999999999996" */
const NOISE = /([+-])(\d+\.\d*?)(\d)\3{4,}\d?(?!\d)/g;

/**
 * Training mails already in a save from before this fix: round the noisy trust numbers to whole ones.
 * @param {any} state @returns {number} how many mails were changed
 */
function tidySavedMails(state) {
  let n = 0;
  for (const m of state && Array.isArray(state.inbox) ? state.inbox : []) {
    if (!m || m.type !== "training" || typeof m.body !== "string") continue;
    const body = m.body.replace(NOISE, (s) => signed(Math.round(parseFloat(s))));
    if (body !== m.body) {
      m.body = body;
      n++;
    }
  }
  return n;
}

module.exports = { signed, shownDelta, tidyDrill, tidySavedMails, NOISE };
