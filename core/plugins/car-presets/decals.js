"use strict";

/**
 * Which Rocket League package holds a decal's picture, for the 3D car of the editor.
 *
 * The game knows the package ("asset") of its clubs' esports decals (data/decals.json, 84 of them) and reads
 * their pictures straight from Rocket League's files (setup/club-decal.js). Every other decal has no such entry,
 * so we look for its package by name among Rocket League's files: "FaZe Clan (Away)" for the Octane is
 * skin_octane_fazeclan_away or skin_octane_FazeClan_A. The preview car is always an Octane, so the Octane's
 * version of a decal is wanted, whatever body the decal was made for (a Fennec decal shows its Octane twin).
 *
 * Only names are compared here (the main part lists the folder and does the reading).
 */

const fold = (s) =>
  String(s || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** "FaZe Clan (Away)" -> { club: "FaZe Clan", side: "away" }; "Team Vitality (2025)" -> side null */
function parseName(name) {
  let club = String(name || "").trim();
  let side = null;
  const m = club.match(/\(([^)]*)\)\s*$/);
  if (m) {
    const v = m[1].toLowerCase();
    if (/\baway\b/.test(v)) side = "away";
    else if (/\bhome\b/.test(v)) side = "home";
    club = club.slice(0, m.index).trim();
  }
  club = club
    .replace(/\b(19|20)\d\d\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return { club, side };
}

const FILLER = /^(team|esports?|gaming|clan|club|fc|the)$/i;

/** the ways a name can be spelled in a package name, most exact first ("Team Vitality": teamvitality, vitality) */
function tokens(club) {
  const words = String(club || "")
    .split(/\s+/)
    .filter(Boolean);
  const out = [];
  const add = (t) => {
    if (t.length >= 3 && !out.includes(t)) out.push(t);
  };
  add(fold(club));
  const core = words.filter((w) => !FILLER.test(w));
  if (core.length) add(fold(core.join("")));
  return out;
}

/**
 * An index of Rocket League's skin packages: "skin_octane_fazeclan" -> ["skin_octane_fazeclan_away", ...].
 * Thumbnails (…_T_SF.upk) are left out.
 * @param {string[]} files the file names of TAGame/CookedPCConsole
 */
function indexFiles(files) {
  const index = new Map();
  for (const f of files || []) {
    const m = /^(skin_.+)_sf\.upk$/i.exec(f);
    if (!m || /_t$/i.test(m[1])) continue;
    const stem = m[1];
    const parts = stem.toLowerCase().split("_");
    for (const n of [2, 3]) {
      if (parts.length < n) continue;
      const key = parts.slice(0, n).join("_");
      if (!index.has(key)) index.set(key, []);
      const list = index.get(key);
      if (!list.includes(stem)) list.push(stem);
    }
  }
  return index;
}

/** how well the end of a package name fits the side asked for (0: not at all) */
function fit(rest, side) {
  const r = rest.replace(/^_/, "").toLowerCase();
  const away = /(^|_)(away|a)($|_)/.test(r);
  const home = /(^|_)(home|h)($|_)/.test(r);
  if (side === "away") return away ? 3 : 0;
  if (away) return 0;
  if (side === "home") return home ? 3 : r === "" ? 2 : 1;
  return r === "" ? 3 : home ? 2 : 1;
}

/**
 * The packages that may hold a decal's picture on the Octane, best first.
 * @param {string} name the decal's name ("FaZe Clan (Away)")
 * @param {number} body the body it is made for (0: every car)
 * @param {Map<string, string[]>} index from indexFiles
 */
function candidates(name, body, index) {
  if (!index || !index.size) return [];
  const { club, side } = parseName(name);
  const found = [];
  const seen = new Set();
  const take = (key, head, bonus) => {
    for (const stem of index.get(key) || []) {
      const l = stem.toLowerCase();
      if (seen.has(l) || !l.startsWith(head)) continue;
      const rest = l.slice(head.length);
      if (rest && rest[0] !== "_") continue;
      const score = fit(rest, side);
      if (score > 0) {
        seen.add(l);
        found.push({ stem, score: score + bonus });
      }
    }
  };
  for (const tok of tokens(club)) {
    // decals for every car live in their own packages (skin_autovitality_01)
    if (!body) take(`skin_auto${tok}`, `skin_auto${tok}`, 3);
    take(`skin_octane_${tok}`, `skin_octane_${tok}`, 0);
    if (found.length) break;
  }
  return found.sort((a, b) => b.score - a.score || a.stem.localeCompare(b.stem)).map((x) => x.stem);
}

/** an asset of the game's list, made for another body: its Octane twin ("skin_grain_vitality" -> "skin_octane_vitality") */
function octaneTwin(asset, index) {
  const m = /^skin_([a-z]+)_(.+)$/i.exec(String(asset || ""));
  if (!m || /^octane$/i.test(m[1]) || /^auto/i.test(m[1])) return null;
  const want = `skin_octane_${m[2]}`.toLowerCase();
  const key = want.split("_").slice(0, 3).join("_");
  return (index && (index.get(key) || []).find((s) => s.toLowerCase() === want)) || null;
}

/** is this asset one the Octane can wear (octane or every-car package) */
const forOctane = (asset) => /^skin_(octane|auto)/i.test(String(asset || ""));

module.exports = { fold, parseName, tokens, indexFiles, candidates, octaneTwin, forOctane };
