"use strict";

/**
 * Notices in the match (sent to our BakkesMod plugin as "notices").
 *
 * Our plugin shows a few notices during the hub's matches: a team gives up (forfeit), the offer to give up in the
 * pause, and "Ready? Press any button" at the held first kickoff. They are plain text without a box; this setting
 * says where on the screen: one of eight spots, by default top centre, just under the game's scoreboard.
 * Not covered: the bots' quick chat (the game's own chat feed) and the hub plugin's own texts.
 */

const POSITIONS = ["top-left", "top-center", "top-right", "middle-left", "middle-right", "bottom-left", "bottom-center", "bottom-right"];
const DEFAULT = "top-center";
/** the setting's key (plugin.json) */
const SETTING = "noticePosition";

/** a known spot, or top centre */
function position(v) {
  return typeof v === "string" && POSITIONS.includes(v) ? v : DEFAULT;
}

/** the command's payload from the settings (`get(key)` as ctx.settings.get) */
function config(get) {
  const g = typeof get === "function" ? get : () => undefined;
  return { position: position(g(SETTING)) };
}

module.exports = { POSITIONS, DEFAULT, SETTING, position, config };
