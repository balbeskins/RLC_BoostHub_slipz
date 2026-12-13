// @ts-check
"use strict";

/**
 * Squad cards: the rules, without the game (tested in test/squad-cards.test.js).
 *
 * Card tiers
 *   SIGNATURE  something of his own this season: an award (the game's event MVP), or a big title (Major, Worlds,
 *              season, 1v1) won in this career with games of his own. A regional title does not count: the whole
 *              squad gets it, the bench too. Stays for the season.
 *   ELITE      in form: the game's form (-5..+5, +1 a win, -1 a loss) at +3 or more.
 *   PRO        everyone else.
 */

const ELITE_FORM = 3;
const SIGNATURE_TITLES = ["major_champion", "worlds_champion", "season_champion", "solo_champion"];

const num = (/** @type {any} */ v) => typeof v === "number" && isFinite(v);

/** chemistry from two directed relations (-100..100 each): the formula wellbeing, squad-voice and bot-tuning use */
const chemistry = (/** @type {any} */ a, /** @type {any} */ b) => Math.round((((num(a) ? a : 0) + (num(b) ? b : 0)) / 2) * 10) / 10;

/** a word for a chemistry value, the same steps as bot-tuning's chemTier */
function chemTier(/** @type {number} */ c) {
  if (c >= 50) return "close";
  if (c >= 20) return "good";
  if (c > -20) return "neutral";
  if (c > -50) return "tense";
  return "broken";
}

/** the game's own morale step in a match rating (league.js moraleMod) */
function moraleMod(/** @type {any} */ morale) {
  const m = num(morale) ? morale : 72;
  if (m >= 80) return 2;
  if (m >= 65) return 1;
  if (m >= 45) return 0;
  if (m >= 30) return -2;
  return -4;
}

/** the season's year when the game cannot say (titles.js seasonYear: the year of the Worlds, else today's) */
function seasonYearOf(/** @type {any} */ state) {
  const worlds = (state && state.events ? state.events : []).find((/** @type {any} */ e) => e && e.kind === "worlds");
  const d = (worlds && (worlds.endDate || worlds.startDate)) || (state && state.currentDate) || "";
  const y = parseInt(String(d).slice(0, 4), 10);
  return Number.isFinite(y) ? y : null;
}

/**
 * The card tier of a player.
 * @param {any} p the game's player
 * @param {{ year: number|null, season?: number }} when this season's year (titles) and number (awards)
 * @returns {{ tier: "pro"|"elite"|"signature", why: string|null }}
 */
function tierOf(p, when) {
  if (!p) return { tier: "pro", why: null };
  const awards = Array.isArray(p.awards) ? p.awards : [];
  const award = when.season != null ? awards.filter((/** @type {any} */ a) => a && a.season === when.season) : [];
  if (award.length) return { tier: "signature", why: "award:" + String(award[award.length - 1].kind || "") };
  // a big title won in this career (imported history carries an id) and with games of his own
  const titles = Array.isArray(p.titles) ? p.titles : [];
  const played = ((p.season && p.season.games) || 0) > 0;
  const won =
    when.year != null && played ? titles.filter((/** @type {any} */ t) => t && !t.id && t.y === when.year && SIGNATURE_TITLES.includes(String(t.k))) : [];
  if (won.length) return { tier: "signature", why: String(won[won.length - 1].k) };
  if ((Number(p.form) || 0) >= ELITE_FORM) return { tier: "elite", why: "form" };
  return { tier: "pro", why: null };
}

/** a pro: under contract with a club (every club in the game is a pro club; a free agent is not) */
function isPro(/** @type {any} */ p, /** @type {any} */ team) {
  return !!p && !!team && !team.national && !p.freeAgent && !p.retired && (p.isUser || (Number(p.contractSeasons) || 0) > 0);
}

/** the same key for a pair, whichever comes first */
const pairKey = (/** @type {any} */ a, /** @type {any} */ b) => (Number(a) < Number(b) ? `${a}-${b}` : `${b}-${a}`);

/** BoostHub's rating modifier labels -> the groups the match panel shows */
function partKey(/** @type {any} */ label) {
  const l = String(label || "").toLowerCase();
  if (l === "fatigue" || l === "fitness" || l === "mind") return "condition";
  if (l === "team mood") return "teamMood";
  if (l === "chemistry") return "chemistry";
  return "other";
}

/** a gauge's fill 0..1: form -5..+5, morale 0..100 */
const formFill = (/** @type {number} */ f) => Math.max(0, Math.min(1, ((Number(f) || 0) + 5) / 10));
const moraleFill = (/** @type {number} */ m) => Math.max(0, Math.min(1, (Number(m) || 0) / 100));

/** good / ok / bad for a gauge's colour */
const formTone = (/** @type {number} */ f) => (f >= 1 ? "good" : f <= -2 ? "bad" : "ok");
const moraleTone = (/** @type {number} */ m) => (m >= 55 ? "good" : m < 40 ? "bad" : "ok");

module.exports = { ELITE_FORM, SIGNATURE_TITLES, chemistry, chemTier, moraleMod, seasonYearOf, tierOf, isPro, pairKey, partKey, formFill, moraleFill, formTone, moraleTone };
