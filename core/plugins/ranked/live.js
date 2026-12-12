"use strict";

/**
 * Ranked in Rocket League (pure): what the game's in-game score line and kick-off card show for a ranked fixture.
 * The game builds that from the clubs of the fixture (crest, abbreviation, club name, "KICK OFF"); for ranked
 * it shows the players instead: their names, no crests, "RANKED 1V1" and the user's rank.
 */

const MODE = { 1: "1V1", 2: "2V2", 3: "3V3" };
const BLUE = "#2f74d8";
const ORANGE = "#e07b2c";

/** a short tag for the crest tile: the name in capitals, letters and digits only, at most 4 */
function tagOf(name) {
  const s = String(name || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return (s || "RKD").slice(0, 4);
}

/** the names of one side for the score line: "nory" in 1v1, "ikwy / Zen" in 2v2 */
function sideName(names) {
  const list = (names || []).map((n) => String(n || "").trim()).filter(Boolean);
  return list.length ? list.join(" / ") : "?";
}

/**
 * The game's score-line spec with players instead of clubs.
 * spec: the game's { header, style, left, right, ... } (left = the user's side)
 * info: { mode, mine: [names, the user first], theirs: [names], rank: "CHAMPION II" | null, placement: "3/10" | null }
 */
function rankedBug(spec, info) {
  if (!spec || typeof spec !== "object" || !info) return spec;
  const mode = Number(info.mode) || 2;
  const head = [`RANKED ${MODE[mode] || ""}`.trim()];
  if (info.rank) head.push(String(info.rank).toUpperCase());
  else if (info.placement) head.push(`PLACEMENT ${info.placement}`);
  const side = (base, names, color) => ({
    ...(base && typeof base === "object" ? base : {}),
    abbrev: tagOf((names || [])[0]),
    name: sideName(names),
    logoPath: null,
    crop: null,
    dark: false,
    color,
  });
  return {
    ...spec,
    style: "regional",
    header: head,
    left: side(spec.left, info.mine, BLUE),
    right: side(spec.right, info.theirs, ORANGE),
  };
}

module.exports = { tagOf, sideName, rankedBug, MODE };
