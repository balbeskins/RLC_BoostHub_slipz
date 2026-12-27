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

// ------------------------------------------------------------------ "2-Time World Champion"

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

/**
 * "2-Time World Champion" for 2 or more world titles, as Rocket League has them (its esports titles
 * 2Time_World_Champion .. 5Time_World_Champion, their colour with them; from 6 on the 5's look with its own number);
 * else null
 */
function multiTitle(p, describe) {
  const won = worldTitles(p);
  if (won.length < 2) return null;
  const latest = won.reduce((a, b) => ((b.y || 0) > (a.y || 0) ? b : a));
  const n = won.length;
  const id = `${Math.min(5, n)}Time_World_Champion`;
  const text = `${n}-Time World Champion`;
  void describe;
  return { key: MULTI_KEY, id, text, display: text, kind: MULTI_KIND, year: latest.y, count: n };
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

// ------------------------------------------------------------------ every Rocket League title, and your own

/**
 * The catalog (rl-titles.json): { colors: [{ c, g, de, en, sample }], titles: [[id, text, colour index, group]] }.
 * Every title of Rocket League with its look: c is the text colour, g the glow (hex, "" for none). A title picked
 * from it goes to Rocket League by its id with an empty text, so the game shows its own text in every language.
 */
const RL_PREFIX = "rl:";
const MY_PREFIX = "my:";
const GROUPS = ["ranked", "esports", "tournaments", "community", "other"];
const MAX_CUSTOM = 30;
const MAX_TEXT = 32;

/** the catalog with an index by id */
function indexCatalog(data) {
  const colors = Array.isArray(data && data.colors) ? data.colors : [];
  const titles = Array.isArray(data && data.titles) ? data.titles.filter((x) => Array.isArray(x) && typeof x[0] === "string" && typeof x[1] === "string") : [];
  const byId = new Map(titles.map((x) => [x[0], x]));
  return { colors, titles, byId };
}

/** the rank emblems Rocket League's own titles have in their text ("S1 {Legend} Tournament Winner"), as words */
const RANK_WORDS = { bronze: "Bronze", silver: "Silver", gold: "Gold", platinum: "Platinum", diamond: "Diamond", champion: "Champion", champ: "Champion", grandchampion: "Grand Champion", legend: "Supersonic Legend", supersoniclegend: "Supersonic Legend" };
const TOKEN = /\{([A-Za-z0-9_ ]*)\}/g;
/** has a title a rank's emblem in its text? Only Rocket League itself can draw it, and only from the title's id */
const hasEmblem = (text) => [...String(text || "").matchAll(TOKEN)].some((m) => RANK_WORDS[m[1].toLowerCase()] !== undefined);
/**
 * What a title says in plain words: a rank's emblem becomes the rank's name ("S1 Supersonic Legend Tournament Winner"),
 * a tracker's number and anything unknown goes. Never a brace, whatever comes in: this is what every text of ours
 * shows (the hub, the banners, the rows of Rocket League's scoreboard).
 */
const plainText = (text) =>
  String(text || "")
    .replace(TOKEN, (_, word) => RANK_WORDS[word.toLowerCase()] || "")
    .replace(/[{}]/g, "")
    .replace(/\s+/g, " ")
    .replace(/[\s:]+$/, "")
    .trim();

/** one catalog entry as the window sees it */
function rlEntry(cat, x) {
  const col = cat.colors[x[2]] || {};
  return { key: RL_PREFIX + x[0], id: x[0], text: "", display: plainText(x[1]), kind: "rl", group: x[3] || "other", color: col.c || "", glow: col.g || "" };
}

/** a search in the catalog: { q, group, offset, limit } -> { total, items } */
function searchCatalog(cat, q = {}) {
  const words = String(q.q || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .split(/\s+/)
    .filter(Boolean);
  const group = GROUPS.includes(q.group) ? q.group : null;
  const color = Number.isInteger(q.color) && cat.colors[q.color] ? q.color : null;
  const hits = cat.titles.filter((x) => {
    if (group && x[3] !== group) return false;
    if (color != null && x[2] !== color) return false;
    if (!words.length) return true;
    const hay = (plainText(x[1]) + " " + x[0]).toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  const offset = Math.max(0, Math.floor(Number(q.offset) || 0));
  const limit = Math.min(200, Math.max(1, Math.floor(Number(q.limit) || 60)));
  return { total: hits.length, items: hits.slice(offset, offset + limit).map((x) => rlEntry(cat, x)) };
}

/** your own title's text: one line, no tabs (the match lines use them), at most 32 characters; "" when unusable */
function cleanCustomText(text) {
  return String(text || "")
    .replace(/[\u0000-\u001f\u007f|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TEXT)
    .trim();
}

/** one of your own titles as the window sees it ({ n, text, color }: the colour is an index into the catalog) */
function myEntry(cat, c) {
  const col = cat.colors[c.color] || cat.colors[0] || {};
  return { key: MY_PREFIX + c.n, n: c.n, id: col.sample || "", text: c.text, display: c.text, kind: "custom", color: col.c || "", glow: col.g || "", colorIndex: c.color, fx: FX.includes(c.fx) ? c.fx : "none" };
}

/**
 * Add or change one of your own titles. list: the stored list; q: { n?, text, color }.
 * Returns { ok, list, entry } or { ok: false, error }.
 */
/** the effects an own title can have in the hub: animated lettering (ui.js titles-fx-*) */
const FX = ["none", "pulse", "shine", "glitch", "frost", "fire", "electric", "void", "eternal"];

function saveCustom(list, q, cat) {
  const text = cleanCustomText(q && q.text);
  if (!text) return { ok: false, error: "text" };
  const color = Number(q && q.color);
  if (!Number.isInteger(color) || !cat.colors[color] || !cat.colors[color].sample) return { ok: false, error: "color" };
  // an effect for the hub (Rocket League itself shows the title in its colour only)
  const fx = FX.includes(q && q.fx) ? q.fx : "none";
  const out = Array.isArray(list) ? list.slice() : [];
  const n = q && q.n != null ? Number(q.n) : null;
  let entry = n != null ? out.find((c) => c.n === n) : null;
  if (entry) Object.assign(entry, { text, color, fx });
  else {
    if (out.length >= MAX_CUSTOM) return { ok: false, error: "full" };
    entry = { n: out.reduce((m, c) => Math.max(m, c.n), 0) + 1, text, color, fx };
    out.push(entry);
  }
  return { ok: true, list: out, entry };
}

/**
 * A pick that is not one of the game's own titles: "rl:<id>" (any Rocket League title, while allowed) or
 * "my:<n>" (one of your own). Returns the title ({ key, id, text, display, kind, color, glow }) or null.
 * opts: { cat, custom: [{ n, text, color }], all: boolean, mine: boolean }
 */
function resolveExtra(key, opts) {
  if (typeof key !== "string" || !opts || !opts.cat) return null;
  if (key.startsWith(RL_PREFIX)) {
    if (opts.all === false) return null;
    const x = opts.cat.byId.get(key.slice(RL_PREFIX.length));
    return x ? rlEntry(opts.cat, x) : null;
  }
  if (key.startsWith(MY_PREFIX)) {
    if (opts.mine === false) return null;
    const n = Number(key.slice(MY_PREFIX.length));
    const c = (opts.custom || []).find((x) => x && x.n === n);
    return c ? myEntry(opts.cat, c) : null;
  }
  return null;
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
function applyPicks(lines, ids, { state, lookup, picks, chosen, keyOf, extra, best }) {
  if (!Array.isArray(lines) || !picks) return lines;
  const out = lines.slice();
  const seen = new Set();
  const lineAt = (who) => out.findIndex((l) => typeof l === "string" && l.split("\t")[0] === who);
  for (const id of ids || []) {
    const p = lookup(id);
    if (!p || seen.has(p.id)) continue;
    seen.add(p.id);
    const who = lineKey(p, keyOf);
    if (!who) continue;
    const key = isMine(state, p) ? picks[p.id] : null;
    let t = key ? (extra && extra(key, p)) || chosen(p, key) : null;
    // nothing picked and nothing from the game: the best title the player earned with us (a season, an event, a tracker)
    if (!t && !key && best && lineAt(who) < 0) t = best(p);
    if (!t || !t.id) continue;
    const line = `${who}\t${t.id}\t${t.text || ""}`;
    const at = lineAt(who);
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

/** may `key` be picked for this player? (null/"" = automatic; extra: resolveExtra for any title and your own) */
function validPick(key, list, extra, p) {
  if (!key) return true;
  if (extra && extra(key, p)) return true;
  return (list || []).some((c) => c && c.key === key);
}

/**
 * What the title page shows for one player.
 * @param {any} p
 * @param {{ choices: Function, chosen: Function, pick?: string|null }} deps
 */
function playerView(p, { choices, chosen, pick, extra, earned }) {
  const list = (choices(p) || []).map((c) => ({ key: c.key, display: c.display || c.text || c.id, id: c.id || "", kind: c.kind || "", year: c.year || null }));
  // the titles earned with us (seasons, events, trackers), best first, after the game's own
  for (const e of earned || []) list.push({ key: e.key, display: e.display, id: e.id, kind: e.kind, color: e.color, glow: e.glow, src: e.src || null, live: !!e.live, next: e.next || null });
  const auto = chosen(p, null);
  const other = pick && extra ? extra(pick, p) : null;
  const valid = pick && (other || list.some((c) => c.key === pick)) ? pick : null;
  return {
    picked: other ? { key: other.key, display: other.display, id: other.id, kind: other.kind, color: other.color, glow: other.glow } : null,
    id: p.id,
    name: p.name,
    isUser: !!p.isUser,
    teamId: p.teamId,
    pick: valid,
    auto: auto ? { key: auto.key || "", display: auto.display || auto.text || auto.id, id: auto.id || "", kind: auto.kind || "" } : null,
    choices: list,
  };
}

// U+00C0..U+00FF and U+0100..U+017F as ASCII: the same table as BoostHub's BakkesMod plugin (botnames.cpp plain())
const LATIN1 = ["A", "A", "A", "A", "A", "A", "AE", "C", "E", "E", "E", "E", "I", "I", "I", "I", "D", "N", "O", "O", "O", "O", "O", "x", "O", "U", "U", "U", "U", "Y", "Th", "ss",
  "a", "a", "a", "a", "a", "a", "ae", "c", "e", "e", "e", "e", "i", "i", "i", "i", "d", "n", "o", "o", "o", "o", "o", "", "o", "u", "u", "u", "u", "y", "th", "y"];
const EXT_A = "AaAaAaCcCcCcCcDdDdEeEeEeEeEeGgGgGgGgHhHhIiIiIiIiIiIiJjKkkLlLlLlLlLlNnNnNnnNnOoOoOoOoRrRrRrSsSsSsSsTtTtTtUuUuUuUuUuUuWwYyYZzZzZzs";

/**
 * A name as BoostHub's BakkesMod plugin writes it on a bot of a match with Rocket League's own bots: plain ASCII
 * ("Kérian" -> "Kerian"), because BakkesMod breaks every accent. Kept in step with botnames.cpp plain().
 */
function plainName(name) {
  let raw = "";
  for (const ch of String(name == null ? "" : name)) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x20 && cp < 0x7f) raw += ch;
    else if (cp >= 0xc0 && cp <= 0xff) raw += LATIN1[cp - 0xc0];
    else if (cp >= 0x100 && cp <= 0x17f) raw += EXT_A[cp - 0x100];
    else if (cp === 0xa0 || cp === 9) raw += " ";
  }
  return raw.replace(/ +/g, " ").trim();
}

/**
 * The game's plugin finds a player's title by a key made from the name on the scoreboard (keyOf). A bot of a match
 * with Rocket League's own bots shows its name in plain letters ("Kerian": key "kerian", while "Kérian" gives
 * "krian"), so it found no title and kept the one it had. Each such player gets a second line under the plain key.
 */
function plainAliases(lines, ids, lookup, keyOf) {
  if (!Array.isArray(lines) || !Array.isArray(ids)) return lines;
  const out = lines.slice();
  const keys = new Set(out.map((l) => (typeof l === "string" ? l.split("\t")[0] : "")));
  for (const id of ids) {
    const p = lookup(id);
    if (!p || p.isUser || !p.name) continue;
    let key, plainKey;
    try {
      key = keyOf(p.name);
      plainKey = keyOf(plainName(p.name));
    } catch (e) {
      continue;
    }
    if (!key || !plainKey || key === plainKey || keys.has(plainKey) || !keys.has(key)) continue;
    const line = out.find((l) => typeof l === "string" && l.split("\t")[0] === key);
    out.push(plainKey + line.slice(key.length));
    keys.add(plainKey);
  }
  return out;
}

module.exports = {
  FX,
  plainName,
  plainAliases,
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
  RL_PREFIX,
  MY_PREFIX,
  GROUPS,
  MAX_CUSTOM,
  MAX_TEXT,
  indexCatalog,
  plainText,
  hasEmblem,
  searchCatalog,
  cleanCustomText,
  myEntry,
  saveCustom,
  resolveExtra,
};
