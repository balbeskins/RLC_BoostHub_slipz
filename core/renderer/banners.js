"use strict";

/**
 * Which header picture (core/assets/sections/*.jpg) sits behind a page's title.
 *
 * A tab can name its own with `banner: "money"` (or `banner: false` for none); otherwise the page's id, then its
 * section decide. Pages that draw a big picture of their own (car editor, home) and the game's own screens get none.
 */
const BY_ID = {
  "rivals.main": "rivals",
  "titles.pick": "titles",
  "career-history.main": "career",
  "archives.main": "archive",
  "records.main": "archive",
  "awards.history": "awards",
  "stats.me": "stats",
  "club-business.main": "money",
  "car-presets.editor": null,
  "ewc.home": null,
};
const BY_SECTION = {
  career: "career",
  lifestyle: "money",
  ranked: "ranked",
  competitions: "competitions",
  team: "team",
  garage: "titles",
  stats: "stats",
  settings: "settings",
};
const KEYS = new Set(["career", "money", "ranked", "competitions", "team", "stats", "rivals", "titles", "archive", "awards", "settings"]);

/** @param {{ id: string, section?: string, banner?: string | false, full?: boolean }} tab */
function bannerKey(tab) {
  if (!tab || tab.full || /^hub\./.test(tab.id)) return null;
  if (tab.banner === false) return null;
  if (typeof tab.banner === "string") return KEYS.has(tab.banner) ? tab.banner : null;
  if (Object.prototype.hasOwnProperty.call(BY_ID, tab.id)) return BY_ID[tab.id];
  return BY_SECTION[tab.section || ""] || null;
}

module.exports = { bannerKey, BANNER_KEYS: [...KEYS] };
