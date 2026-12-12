"use strict";

/**
 * Small shared helpers of "World plus": name folding, regions, dates, hashes. No game access.
 */

const crypto = require("crypto");

/** the German sharp s, written as a char code so no text of this plugin carries it */
const SHARP_S = new RegExp(String.fromCharCode(223), "g");

/** compare names without case, accents and punctuation ("Team Vitality" = "team-vitality") */
function fold(s) {
  return String(s == null ? "" : s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/æ/g, "ae")
    .replace(/œ/g, "oe")
    .replace(SHARP_S, "ss")
    .replace(/ł/g, "l")
    .replace(/[^a-z0-9]/g, "");
}

/** the game's seven regions, and the ways packs (and Liquipedia) write them */
const REGION_IDS = ["eu", "na", "sam", "oce", "mena", "apac", "ssa"];
const REGION_ALIASES = {
  eu: ["eu", "europe", "european", "emea"],
  na: ["na", "northamerica", "northamerican", "usa", "us", "unitedstates", "canada"],
  sam: ["sam", "sa", "southamerica", "latam", "latinamerica", "brazil", "br"],
  oce: ["oce", "oceania", "anz", "australia", "newzealand"],
  mena: ["mena", "me", "middleeast", "middleeastandnorthafrica", "middleeastnorthafrica", "northafrica"],
  apac: ["apac", "asia", "asiapacific", "apacnorth", "apacsouth", "east asia", "eastasia", "southeastasia", "sea", "japan", "korea"],
  ssa: ["ssa", "subsaharanafrica", "africa", "southafrica"],
};
const REGION_LOOKUP = new Map();
for (const [id, list] of Object.entries(REGION_ALIASES)) for (const a of list) REGION_LOOKUP.set(fold(a), id);

/** "Europe" -> "eu", "Asia-Pacific" -> "apac"; unknown -> null */
function regionId(raw) {
  if (raw == null) return null;
  return REGION_LOOKUP.get(fold(raw)) || null;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
function isIsoDate(s) {
  if (typeof s !== "string" || !ISO_DATE.test(s)) return false;
  const d = new Date(s + "T12:00:00Z");
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** full years between a birth date and a day (both YYYY-MM-DD), or null */
function ageOn(born, day) {
  if (!isIsoDate(born) || !isIsoDate(day)) return null;
  const [by, bm, bd] = born.split("-").map(Number);
  const [y, m, d] = day.split("-").map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age--;
  return age >= 5 && age <= 90 ? age : null;
}

/** whole years between two YYYY-MM-DD days (b after a), 0 when unknown */
function yearsBetween(a, b) {
  if (!isIsoDate(a) || !isIsoDate(b)) return 0;
  const ms = new Date(b + "T12:00:00Z").getTime() - new Date(a + "T12:00:00Z").getTime();
  return Math.max(0, Math.floor(ms / (365.25 * 86400000)));
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** 32-bit FNV-1a, for seeded choices that stay the same on every run */
function hash32(s) {
  let h = 0x811c9dc5;
  const str = String(s);
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** a seeded random source (mulberry32) */
function seeded(seed) {
  let a = hash32(seed) || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** the game's art key format (20 lower-case hex characters), stable for one picture of one pack */
function artKey(...parts) {
  return crypto.createHash("sha1").update(parts.map(String).join("\u0000")).digest("hex").slice(0, 20);
}

const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

/** { de, en } text with {placeholders} filled */
function L(de, en, vars) {
  const fill = (s) => String(s).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
  return { de: fill(de), en: fill(en) };
}

module.exports = { fold, REGION_IDS, regionId, isIsoDate, ageOn, yearsBetween, clamp, hash32, seeded, artKey, clone, L };
