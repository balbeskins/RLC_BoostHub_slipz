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
 *
 * Card stats (SHO / PAS / DEF), from the game's own numbers, the same way for every player
 *   SHO  shooting: goals per game (2/3) and goals per shot (1/3)
 *   PAS  passing: assists per game
 *   DEF  defence: saves per game
 *   Each one is a percentile against every active player of the league with enough games. It moves the card's
 *   value up to STAT_SPREAD around the player's rating (the best of the league: rating + 20, the weakest: rating
 *   - 20), within 40..99: a pure league rank would put a 74 next to a 43 on the same card. With fewer than STAT_FULL_GAMES games it is blended with a value from the player's rating, and marked as an
 *   estimate; with no games at all it is the rating value alone.
 */

const ELITE_FORM = 3;
const SIGNATURE_TITLES = ["major_champion", "worlds_champion", "season_champion", "solo_champion"];

const num = (/** @type {any} */ v) => typeof v === "number" && isFinite(v);

/** games from which a card stat counts in full (fewer: blended with the rating, marked as an estimate) */
const STAT_FULL_GAMES = 10;
/** players with at least this many games make up the league's table */
const STAT_POOL_GAMES = 5;
const STAT_MIN = 40;
const STAT_MAX = 99;
/** how far the league rank moves a stat from the rating, either way */
const STAT_SPREAD = 20;

/** a player's numbers over his whole career: past seasons (career) and this one (season) */
function totalsOf(/** @type {any} */ p) {
  const out = { games: 0, goals: 0, assists: 0, saves: 0, shots: 0 };
  for (const part of [p && p.career, p && p.season]) {
    if (!part) continue;
    for (const k of /** @type {(keyof typeof out)[]} */ (Object.keys(out))) out[k] += num(part[k]) ? part[k] : 0;
  }
  return out;
}

/** the raw values behind the three stats; null for a value the numbers cannot give */
function rawStats(/** @type {any} */ t) {
  const g = t.games;
  if (!(g > 0)) return { gpg: null, acc: null, apg: null, spg: null };
  return { gpg: t.goals / g, acc: t.shots > 0 ? Math.min(1, t.goals / t.shots) : null, apg: t.assists / g, spg: t.saves / g };
}

/** the league's table: every raw value of the active players with enough games, sorted */
function statTable(/** @type {any[]} */ players) {
  const table = { gpg: /** @type {number[]} */ ([]), acc: /** @type {number[]} */ ([]), apg: /** @type {number[]} */ ([]), spg: /** @type {number[]} */ ([]), size: 0 };
  for (const p of players || []) {
    if (!p || p.retired) continue;
    const t = totalsOf(p);
    if (t.games < STAT_POOL_GAMES) continue;
    const r = rawStats(t);
    table.size++;
    for (const k of /** @type {("gpg"|"acc"|"apg"|"spg")[]} */ (["gpg", "acc", "apg", "spg"])) {
      const v = r[k];
      if (v != null) table[k].push(v);
    }
  }
  for (const k of /** @type {("gpg"|"acc"|"apg"|"spg")[]} */ (["gpg", "acc", "apg", "spg"])) table[k].sort((a, b) => a - b);
  return table;
}

/** where a value stands in a sorted list, 0..1 (ties count half) */
function percentile(/** @type {number[]} */ sorted, /** @type {number} */ v) {
  const n = sorted.length;
  if (!n) return 0.5;
  let below = 0;
  let same = 0;
  for (const x of sorted) {
    if (x < v) below++;
    else if (x === v) same++;
  }
  return (below + same / 2) / n;
}

const clampStat = (/** @type {number} */ v) => Math.max(STAT_MIN, Math.min(STAT_MAX, v));

/**
 * SHO / PAS / DEF of a player (40..99).
 * @param {any} p the game's player
 * @param {ReturnType<typeof statTable>} table the league's table (statTable)
 * @returns {{ sho: number, pas: number, def: number, games: number, est: boolean }}
 */
function cardStats(p, table) {
  const t = totalsOf(p);
  const r = rawStats(t);
  // the rating's value: what a player of this rating would have, without numbers of his own
  const prior = clampStat(Number(p && p.rating) || 60);
  const toScale = (/** @type {number} */ q) => clampStat(prior + (Math.max(0, Math.min(1, q)) - 0.5) * 2 * STAT_SPREAD);
  const ok = table && table.size >= 10;
  const pct = (/** @type {"gpg"|"acc"|"apg"|"spg"} */ k) => (ok && r[k] != null ? percentile(table[k], /** @type {number} */ (r[k])) : null);
  const gpg = pct("gpg");
  const acc = pct("acc");
  const sho = gpg == null ? null : toScale(acc == null ? gpg : (gpg * 2 + acc) / 3);
  const apg = pct("apg");
  const spg = pct("spg");
  const pas = apg == null ? null : toScale(apg);
  const def = spg == null ? null : toScale(spg);
  const w = Math.min(1, t.games / STAT_FULL_GAMES);
  const blend = (/** @type {number|null} */ v) => Math.round(v == null ? prior : w * v + (1 - w) * prior);
  return { sho: blend(sho), pas: blend(pas), def: blend(def), games: t.games, est: !ok || t.games < STAT_FULL_GAMES };
}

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

module.exports = { STAT_FULL_GAMES, totalsOf, statTable, percentile, cardStats, ELITE_FORM, SIGNATURE_TITLES, chemistry, chemTier, moraleMod, seasonYearOf, tierOf, isPro, pairKey, partKey, formFill, moraleFill, formTone, moraleTone };
// in the game window the files of a plugin share its ctx (there is no require there): ui.js finds this module there
if (typeof ctx === "object" && ctx) ctx.squadCardsModel = module.exports;
