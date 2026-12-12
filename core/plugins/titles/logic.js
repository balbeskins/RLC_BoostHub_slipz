"use strict";

/**
 * The rules of the "titles" plugin, without any game access: everything from the game
 * (its title functions, the career) is passed in. main.js wires them to the game, the tests use them directly.
 *
 * The game's title data, for reference:
 *   player.titles = [{ k: kind, y: year, h?: host, id?: real Rocket League title id }]
 *   TIER[kind] = rank (higher is better), KINDS[kind] = { id(host) -> RL title id, text: "RLCS {year} ..." }
 *   a title "key" is "id:<id>" or "k:<kind>:<year>:<host>" (what the game's chosen(p, key) understands)
 *   match title lines are "<player key>\t<RL title id>\t<text>" (empty text: Rocket League's own)
 */

// ------------------------------------------------------------------ 1v1 / 2v2 titles

/**
 * The kinds for the game's own 1v1/2v2 events. The kind names are the ones other mods used for the same titles,
 * so a save that already has them is understood and nothing is given twice.
 * The ids are Rocket League's own title ids (they give the title its look in the game).
 */
const DUEL_KINDS = {
  rlc1v1_worlds: { tier: 12.5, id: "RLCS_2026_1v1_World_Champion", text: "RLCS {year} 1v1 World Champion" },
  rlc2v2_worlds: { tier: 12.5, id: "RLCS_2026_2v2_World_Champion", text: "RLCS {year} 2v2 World Champion" },
  rlc1v1_open: { tier: 4.5, id: "RLCS_2026_Regional_Champion", text: "RLCS {year} 1v1 Regional Champion" },
  rlc2v2_open: { tier: 4.5, id: "RLCS_2026_Regional_Champion", text: "RLCS {year} 2v2 Regional Champion" },
};

/** kind of title for a duel win: mode 1|2, event kind "finals" (World Championship) or "open" (regional) */
function duelKind(mode, eventKind) {
  const m = mode === 1 ? "1v1" : mode === 2 ? "2v2" : null;
  const e = eventKind === "finals" ? "worlds" : eventKind === "open" ? "open" : null;
  return m && e ? `rlc${m}_${e}` : null;
}

/** the year a title of `season` carries: the year of this season's Worlds, minus the seasons since */
function duelYear(state, season, seasonYear) {
  let year = null;
  try {
    year = seasonYear(state);
  } catch (e) {
    year = null;
  }
  if (!Number.isFinite(year)) return null;
  if (Number.isFinite(season) && Number.isFinite(state && state.season)) year -= state.season - season;
  return year;
}

/**
 * Give every 1v1/2v2 win the game keeps (player.duels.titles) its title. Wins from before the plugin count too;
 * the game's give() refuses a title the player already has, so this can run as often as wanted.
 * @returns {number} titles given
 */
function giveDuelTitles(state, { give, seasonYear }) {
  if (!state || !Array.isArray(state.players)) return 0;
  let given = 0;
  for (const p of state.players) {
    const wins = p && p.duels && Array.isArray(p.duels.titles) ? p.duels.titles : null;
    if (!wins) continue;
    for (const w of wins) {
      const k = w && duelKind(w.mode, w.kind);
      const y = k ? duelYear(state, w.season, seasonYear) : null;
      if (k && y && give(p, { k, y })) given++;
    }
  }
  return given;
}

/** Teach the game's TIER and KINDS the duel kinds. Returns a function that takes them out again. */
function installDuelKinds(TIER, KINDS) {
  const added = [];
  for (const [k, def] of Object.entries(DUEL_KINDS)) {
    if (TIER[k] !== undefined || KINDS[k] !== undefined) continue; // someone else defines it: leave theirs
    TIER[k] = def.tier;
    KINDS[k] = { id: () => def.id, text: def.text };
    added.push(k);
  }
  return () => {
    for (const k of added) {
      delete TIER[k];
      delete KINDS[k];
    }
    added.length = 0;
  };
}

// ------------------------------------------------------------------ "Nx RLCS World Champion"

const MULTI_KIND = "multi_worlds";
/** key of the multiple title (older picks wrote "k:multi_worlds:<n>": the same title) */
const MULTI_KEY = "k:multi_worlds";
const isMultiKey = (key) => typeof key === "string" && key.startsWith(MULTI_KEY);

/**
 * The 3v3 world titles of a player, each counted once. Real titles count by their id (two Worlds in one year
 * happened: Season 3 and 4); a title won in the career counts once per year, and not at all when a real title
 * of that year is there already (the career replays the season of the real data).
 */
function worldTitles(p) {
  const list = ((p && p.titles) || []).filter((t) => t && t.k === "worlds_champion");
  const out = [];
  const ids = new Set();
  const realYears = new Set();
  for (const t of list) {
    if (!t.id || ids.has(t.id)) continue;
    ids.add(t.id);
    realYears.add(t.y);
    out.push(t);
  }
  const years = new Set();
  for (const t of list) {
    if (t.id || realYears.has(t.y) || years.has(t.y)) continue;
    years.add(t.y);
    out.push(t);
  }
  return out;
}

/** "Nx RLCS World Champion" for 2 or more world titles, in the game's title format; else null */
function multiTitle(p, describe) {
  const won = worldTitles(p);
  if (won.length < 2) return null;
  const latest = won.reduce((a, b) => ((b.y || 0) > (a.y || 0) ? b : a));
  let d = null;
  try {
    d = describe ? describe(latest) : null;
  } catch (e) {
    d = null;
  }
  const text = `${won.length}x RLCS World Champion`;
  return { key: MULTI_KEY, id: (d && d.id) || "RLCS_2026_World_Champion", text, display: text, kind: MULTI_KIND, year: latest.y, count: won.length };
}

/** best(p) with the multiple title on top */
function bestWithMulti(p, best, describe) {
  return multiTitle(p, describe) || best(p);
}

/** choices(p) with the multiple title first */
function choicesWithMulti(p, choices, describe) {
  const list = choices(p) || [];
  const m = multiTitle(p, describe);
  return m ? [m, ...list.filter((c) => c && c.key !== m.key)] : list;
}

// ------------------------------------------------------------------ picks

/** a player of your club, or your own player */
function isMine(state, p) {
  if (!state || !p) return false;
  if (p.isUser || (state.userPlayerId != null && p.id === state.userPlayerId)) return true;
  return state.userTeamId != null && p.teamId === state.userTeamId && !p.retired;
}

/** ids of the players whose titles you choose: your club, and your own player */
function myPlayerIds(state) {
  if (!state) return [];
  const team = (state.teams || []).find((t) => t && t.id === state.userTeamId);
  const ids = team && Array.isArray(team.playerIds) ? team.playerIds.filter((id) => id !== state.userPlayerId) : [];
  if (state.userPlayerId != null) ids.unshift(state.userPlayerId);
  return ids;
}

/** the player's key in the match title lines (the game's rule) */
function lineKey(p, keyOf) {
  return p.isUser ? "@you" : keyOf(p.name);
}

/**
 * Put the picked titles into the game's match title lines.
 * @param {string[]} lines   the game's lines
 * @param {any[]} ids        the players of the match
 * @param {{ state: any, lookup: (id: any) => any, picks: Record<string, string>, chosen: Function, keyOf: Function }} deps
 */
function applyPicks(lines, ids, { state, lookup, picks, chosen, keyOf }) {
  if (!Array.isArray(lines) || !picks) return lines;
  const out = lines.slice();
  const seen = new Set();
  for (const id of ids || []) {
    const p = lookup(id);
    if (!p || seen.has(p.id) || !isMine(state, p)) continue;
    seen.add(p.id);
    const key = picks[p.id];
    if (!key) continue;
    const t = chosen(p, key);
    const who = lineKey(p, keyOf);
    if (!t || !t.id || !who) continue;
    const line = `${who}\t${t.id}\t${t.text || ""}`;
    const at = out.findIndex((l) => typeof l === "string" && l.split("\t")[0] === who);
    if (at >= 0) out[at] = line;
    else out.push(line);
  }
  return out;
}

/** picks an older title mod left in the save (read only): { playerId: key } */
function oldPicks(state) {
  const out = {};
  if (!state) return out;
  const add = (src) => {
    if (!src || typeof src !== "object") return;
    for (const [id, key] of Object.entries(src)) if (typeof key === "string" && key && out[id] === undefined) out[id] = key;
  };
  add(state.hubPlusData && state.hubPlusData["title-pick"] && state.hubPlusData["title-pick"].picks);
  add(state.rlcTitlePicks);
  // the game's own (switched off) locker keeps one title for your player
  if (state.locker && typeof state.locker.title === "string" && state.locker.title && state.userPlayerId != null && out[state.userPlayerId] === undefined) {
    out[state.userPlayerId] = state.locker.title;
  }
  return out;
}

/** may `key` be picked for this player? (null/"" = automatic) */
function validPick(key, list) {
  if (!key) return true;
  return (list || []).some((c) => c && c.key === key);
}

/**
 * What the title page shows for one player.
 * @param {any} p
 * @param {{ choices: Function, chosen: Function, pick?: string|null }} deps
 */
function playerView(p, { choices, chosen, pick }) {
  const list = (choices(p) || []).map((c) => ({ key: c.key, display: c.display || c.text || c.id, id: c.id || "", kind: c.kind || "", year: c.year || null }));
  const auto = chosen(p, null);
  const valid = pick && list.some((c) => c.key === pick) ? pick : null;
  return {
    id: p.id,
    name: p.name,
    isUser: !!p.isUser,
    teamId: p.teamId,
    pick: valid,
    auto: auto ? { key: auto.key || "", display: auto.display || auto.text || auto.id, id: auto.id || "", kind: auto.kind || "" } : null,
    choices: list,
  };
}

module.exports = {
  DUEL_KINDS,
  duelKind,
  duelYear,
  giveDuelTitles,
  installDuelKinds,
  MULTI_KIND,
  MULTI_KEY,
  isMultiKey,
  worldTitles,
  multiTitle,
  bestWithMulti,
  choicesWithMulti,
  isMine,
  myPlayerIds,
  lineKey,
  applyPicks,
  oldPicks,
  validPick,
  playerView,
};
