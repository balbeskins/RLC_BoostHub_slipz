"use strict";
/**
 * The creators of the Rocket League scene: one roster for every feature (ranked opponents, Y posts and replies,
 * tournament hosts). The list itself is data, in core/data/creators.json, so it can be edited without code.
 *
 * Plugins get it as `ctx.career.creators`. A creator's relation key is "creator:<id>" (ctx.career.relate / score);
 * `gameId` links an entry to the same creator in the game's own list (its follow keys are "k<gameId>").
 *
 * Every field is checked: an unknown platform, style or region falls back to a default, an entry without a name
 * or with an id that is taken is skipped, and each problem is listed in `warnings`.
 */

const fs = require("fs");
const path = require("path");

const DEFAULT_FILE = path.join(__dirname, "..", "data", "creators.json");

const PLATFORMS = ["twitch", "youtube", "tiktok"];
const FOCUS = ["rl", "variety"];
/** how a creator talks: each style has its own words on Y (y-social/creators.js) */
const STYLES = ["hype", "chill", "analyst", "coach", "comedy", "freestyle", "caster", "newcomer"];
const REGIONS = ["eu", "na", "sam", "mena", "oce", "apac", "ssa"];

/**
 * The rank ladder, lowest first: the same 22 steps as the ranked plugin's TIERS (Bronze I ... Grand Champion III,
 * Supersonic Legend), so a creator's rank is an index any feature can turn into an MMR.
 */
const TIER_KEYS = [
  "bronze1", "bronze2", "bronze3",
  "silver1", "silver2", "silver3",
  "gold1", "gold2", "gold3",
  "platinum1", "platinum2", "platinum3",
  "diamond1", "diamond2", "diamond3",
  "champion1", "champion2", "champion3",
  "gc1", "gc2", "gc3",
  "ssl",
];
const TIER_ALIASES = { plat: "platinum", champ: "champion", grandchampion: "gc", grandchamp: "gc", supersoniclegend: "ssl" };
/** the rank a creator gets when the data has none (or one we cannot read): Champion I */
const DEFAULT_TIER = 15;

const slug = (/** @type {any} */ s) =>
  String(s == null ? "" : s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");

/** "gc2", "Grand Champion 2", "plat3", "SSL" -> the index on the ladder (0..21), or null */
function tierOf(/** @type {any} */ rank) {
  if (typeof rank === "number" && Number.isInteger(rank) && rank >= 0 && rank < TIER_KEYS.length) return rank;
  let s = String(rank == null ? "" : rank)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
  if (!s) return null;
  // roman numerals at the end: "gciii" -> "gc3"
  const roman = s.match(/^(.*?)(iii|ii|i)$/);
  if (roman && !/\d$/.test(s) && roman[1] && roman[1] !== "ss") s = roman[1] + { i: 1, ii: 2, iii: 3 }[/** @type {"i"|"ii"|"iii"} */ (roman[2])];
  const m = s.match(/^([a-z]+)(\d?)$/);
  if (!m) return null;
  const fam = TIER_ALIASES[m[1]] || m[1];
  if (fam === "ssl") return TIER_KEYS.length - 1;
  const i = TIER_KEYS.indexOf(fam + (m[2] || "1"));
  return i >= 0 ? i : null;
}

/**
 * Check and complete the raw list. Returns { list, warnings }; every entry of the list is frozen:
 * { id, key, name, handle, platform, followers, focus, style, tier, rank, region, gameId, isNew, opponent, posts }
 */
function normalise(/** @type {any} */ raw) {
  const arr = Array.isArray(raw) ? raw : raw && Array.isArray(raw.creators) ? raw.creators : [];
  /** @type {string[]} */
  const warnings = [];
  /** @type {any[]} */
  const list = [];
  const ids = new Set();
  const handles = new Set();
  const games = new Set();
  arr.forEach((/** @type {any} */ c, /** @type {number} */ i) => {
    const where = `creators[${i}]`;
    if (!c || typeof c !== "object" || !String(c.name || "").trim()) {
      warnings.push(`${where}: no name, skipped`);
      return;
    }
    const name = String(c.name).trim().slice(0, 40);
    const id = slug(c.id || name);
    if (!id || ids.has(id)) {
      warnings.push(`${where} (${name}): the id "${id}" is ${id ? "taken" : "empty"}, skipped`);
      return;
    }
    let handle = slug(c.handle || id).slice(0, 24) || id;
    if (handles.has(handle)) {
      warnings.push(`${where} (${name}): the handle "${handle}" is taken, the id is used`);
      handle = id;
    }
    const pick = (/** @type {string} */ field, /** @type {string[]} */ allowed, /** @type {string} */ fallback) => {
      const v = String(c[field] == null ? "" : c[field]).toLowerCase();
      if (allowed.includes(v)) return v;
      if (c[field] != null) warnings.push(`${where} (${name}): unknown ${field} "${c[field]}", "${fallback}" is used`);
      return fallback;
    };
    let tier = tierOf(c.rank);
    if (tier == null) {
      if (c.rank != null) warnings.push(`${where} (${name}): unknown rank "${c.rank}", champion1 is used`);
      tier = DEFAULT_TIER;
    }
    const followers = Math.max(0, Math.round(Number(c.followers) || 0));
    let gameId = c.gameId != null && Number.isInteger(Number(c.gameId)) ? Number(c.gameId) : null;
    if (gameId != null && games.has(gameId)) {
      warnings.push(`${where} (${name}): the gameId ${gameId} is taken, left out`);
      gameId = null;
    }
    ids.add(id);
    handles.add(handle);
    if (gameId != null) games.add(gameId);
    list.push(
      Object.freeze({
        id,
        key: `creator:${id}`,
        name,
        handle,
        platform: pick("platform", PLATFORMS, "youtube"),
        followers,
        focus: pick("focus", FOCUS, "rl"),
        style: pick("style", STYLES, "chill"),
        tier,
        rank: TIER_KEYS[tier],
        region: pick("region", REGIONS, "eu"),
        gameId,
        isNew: c.new === true,
        opponent: c.opponent !== false,
        posts: c.posts !== false,
      })
    );
  });
  return { list, warnings };
}

/** read the roster file; a missing or broken file gives an empty roster and a warning (never throws) */
function loadRoster(/** @type {string} */ file = DEFAULT_FILE) {
  try {
    const text = fs.readFileSync(file, "utf8").replace(/^﻿/, "");
    return normalise(JSON.parse(text));
  } catch (e) {
    return { list: [], warnings: [`${path.basename(file)}: ${e && /** @type {any} */ (e).message}`] };
  }
}

/** how much a creator's size counts when one is picked: bigger shows up more, but not by the follower count itself */
const reachWeight = (/** @type {any} */ c) => Math.pow(1 + (Number(c.followers) || 0) / 1000, 0.35);

class Roster {
  /** @param {any[]} list frozen entries (normalise) @param {string[]} [warnings] */
  constructor(list, warnings) {
    this.all = Object.freeze(list.slice());
    this.warnings = Object.freeze((warnings || []).slice());
    /** @type {Map<string, any>} */
    this.index = new Map();
    for (const c of this.all) {
      this.index.set(c.id, c);
      this.index.set("@" + c.handle, c);
      if (c.gameId != null) this.index.set("k" + c.gameId, c);
    }
  }

  /** the size of the roster */
  get size() {
    return this.all.length;
  }

  /**
   * The creators, biggest first; q filters: { focus, style, platform, region, opponent, posts, minTier, maxTier,
   * isNew, skip: Set|array of ids }
   */
  list(/** @type {any} */ q = {}) {
    const skip = q.skip ? new Set(q.skip) : null;
    return this.all
      .filter(
        (c) =>
          (q.focus == null || c.focus === q.focus) &&
          (q.style == null || c.style === q.style) &&
          (q.platform == null || c.platform === q.platform) &&
          (q.region == null || c.region === q.region) &&
          (q.opponent == null || c.opponent === !!q.opponent) &&
          (q.posts == null || c.posts === !!q.posts) &&
          (q.isNew == null || c.isNew === !!q.isNew) &&
          (q.minTier == null || c.tier >= q.minTier) &&
          (q.maxTier == null || c.tier <= q.maxTier) &&
          !(skip && skip.has(c.id))
      )
      .sort((a, b) => b.followers - a.followers || a.id.localeCompare(b.id));
  }

  /**
   * One creator by its id, its relation key ("creator:<id>"), its handle ("@handle"), the game's follow key
   * ("k<gameId>"), its name, or { gameId }. null when unknown.
   */
  get(/** @type {any} */ x) {
    if (x == null) return null;
    if (typeof x === "object") {
      if (x.gameId != null) return this.index.get("k" + Number(x.gameId)) || null;
      if (x.id != null) return this.get(x.id);
      return null;
    }
    const s = String(x).trim();
    if (s.startsWith("creator:")) return this.index.get(s.slice(8)) || null;
    if (s.startsWith("@")) return this.index.get("@" + slug(s.slice(1))) || null;
    if (/^k\d+$/.test(s)) return this.index.get(s) || null;
    return this.index.get(slug(s)) || this.all.find((c) => c.name.toLowerCase() === s.toLowerCase()) || null;
  }

  /** the relation key of a creator ("creator:<id>"), or null */
  key(/** @type {any} */ x) {
    const c = this.get(x);
    return c ? c.key : null;
  }

  /** is this relation key one of a creator? */
  isKey(/** @type {any} */ k) {
    return typeof k === "string" && k.startsWith("creator:") && this.index.has(k.slice(8));
  }

  /**
   * One creator, picked with a repeatable random source: the filters of list(q), and a weight by size (bigger
   * comes up more often) times q.weight(c) when given (0 leaves one out). null when nobody fits.
   */
  pick(/** @type {() => number} */ rand, /** @type {any} */ q = {}) {
    const cands = this.list(q)
      .map((c) => ({ c, w: reachWeight(c) * (typeof q.weight === "function" ? Math.max(0, Number(q.weight(c)) || 0) : 1) }))
      .filter((x) => x.w > 0);
    if (!cands.length) return null;
    const total = cands.reduce((s, x) => s + x.w, 0);
    let r = (typeof rand === "function" ? rand() : Math.random()) * total;
    for (const x of cands) {
      r -= x.w;
      if (r < 0) return x.c;
    }
    return cands[cands.length - 1].c;
  }
}

module.exports = { Roster, loadRoster, normalise, tierOf, reachWeight, TIER_KEYS, PLATFORMS, FOCUS, STYLES, REGIONS, DEFAULT_FILE };
