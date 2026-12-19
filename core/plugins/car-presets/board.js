"use strict";

/**
 * The scoreboard at the top of a match (sent to our BakkesMod plugin as "board").
 *
 * RL Career Hub's matches show Rocket League's own scorebug. With this setting our plugin draws one of three
 * designs over it instead: team names, logos and colours from the career, the series (game 3 of a best of 5,
 * games won) and the competition. "Automatic" picks the design by the competition: the big LAN events get
 * "Esports Pro", opens and cups "Cyber Tournament", everything else "Minimal Broadcast". "Game default" draws
 * nothing and also turns RL Career Hub's own score line (its plugin's cvar rlcareer_scorebug) off, so only Rocket
 * League's scorebug is left; "RL Career's score line" draws nothing and leaves the hub's line on. Score and clock come live from the game; the profile here is sent once before
 * each match. Pure functions, so they are tested without the hub (test/car-presets-board.test.js).
 */

const DESIGNS = ["ivory", "auto", "game", "hub", "pro", "minimal", "cyber"];
const DEFAULT = "ivory";
/** the setting's key (plugin.json) */
const SETTING = "scoreboard";

/** event kinds per design for "automatic" (the hub's events and the plugins' own competitions) */
const BIG = new Set(["major", "worlds", "championship", "international", "lan", "ewc", "world-cup", "worldcup"]);
const CUP = new Set(["open", "cup", "qualifier", "lcq", "regional", "tournament", "tournaments", "hosted"]);

const STAGES = {
  group: { de: "Gruppenphase", en: "Group stage" },
  swiss: { de: "Swiss-Phase", en: "Swiss stage" },
  upper: { de: "Oberes Tableau", en: "Upper bracket" },
  lower: { de: "Unteres Tableau", en: "Lower bracket" },
  playoff: { de: "Playoffs", en: "Playoffs" },
  playoffs: { de: "Playoffs", en: "Playoffs" },
  quarter: { de: "Viertelfinal", en: "Quarterfinal" },
  semi: { de: "Halbfinal", en: "Semifinal" },
  final: { de: "Final", en: "Grand final" },
  league: { de: "Liga", en: "League" },
};

/** a known design, or automatic */
function design(v) {
  return typeof v === "string" && DESIGNS.includes(v) ? v : DEFAULT;
}

/** the design to draw: the setting, with "automatic" decided by the kind of competition; "off" for the game's own */
function choose(setting, eventKind, international) {
  const d = design(setting);
  if (d === "game" || d === "hub") return "off";
  if (d === "ivory") return "minimal";
  if (d !== "auto") return d;
  const k = String(eventKind || "").toLowerCase();
  if (BIG.has(k) || international === true) return "pro";
  if (CUP.has(k)) return "cyber";
  return "minimal";
}

/** "#rrggbb" or "#rgb", else null */
function color(v) {
  return typeof v === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim()) ? v.trim().toLowerCase() : null;
}

/** the file name the plugin finds the logo under (data\rlcareercore\board\): letters, digits, "-", "_", "." */
function logoName(file) {
  if (typeof file !== "string" || !file.trim()) return null;
  const base = file.replace(/\\/g, "/").split("/").pop();
  const stem = base.replace(/\.[^.]*$/, "").replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^[._]+/, "").slice(0, 80);
  return stem ? `${stem}.png` : null;
}

function teamOf(state, id) {
  const list = state && Array.isArray(state.teams) ? state.teams : [];
  return list.find((t) => t && t.id === id) || null;
}

function teamPart(t) {
  if (!t) return null;
  const cols = Array.isArray(t.colors) ? t.colors : [];
  const out = { name: String(t.name || "").slice(0, 64) };
  if (t.abbrev) out.tag = String(t.abbrev).slice(0, 5);
  const c1 = color(cols[0]);
  const c2 = color(cols[1]);
  if (c1) out.color = c1;
  if (c2) out.color2 = c2;
  const logo = logoName(t.logo);
  if (logo) out.logo = logo;
  return out;
}

/** a rank the ranked plugin put on its fixture: { de, en, icon } with a safe picture name, else null */
function rankOf(r) {
  if (!r || typeof r !== "object") return null;
  const icon = typeof r.icon === "string" && /^(rl\/)?[a-z]+(-[a-z]+)*(-[1-3])?$/.test(r.icon) ? r.icon : null;
  return { de: typeof r.de === "string" ? r.de : "", en: typeof r.en === "string" ? r.en : "", icon };
}

/**
 * The "board" command's payload for a match: the fixture `fixtureId` of the career in `state` (its series, its
 * competition), with the user's team blue when it plays (the human is always blue in the hub's matches).
 * A match the career has no fixture for (ranked, Kick Off) gets the design and what is known: the plugin uses
 * the game's own team names then. `opts`: { setting, lang ("de"/"en") }.
 */
function profile(state, fixtureId, opts = {}) {
  const lang = opts.lang === "en" ? "en" : "de";
  const fixtures = state && Array.isArray(state.fixtures) ? state.fixtures : [];
  const id = Number(fixtureId);
  const fx = Number.isFinite(id) ? fixtures.find((f) => f && f.id === id) : null;
  const events = state && Array.isArray(state.events) ? state.events : [];
  const ev = fx ? events.find((e) => e && e.id === fx.eventId) : null;
  const ranked = !!(fx && fx.rlcRanked);
  const out = { design: choose(opts.setting, ranked ? "ranked" : ev ? ev.kind : opts.kind, ev ? ev.international : undefined) };
  if (design(opts.setting) === "ivory") out.ivory = true;
  if (Number.isFinite(id)) out.match = id;
  if (out.design === "off") {
    // our board draws nothing: "hubLine" says whether RL Career Hub's own score line stays (only for "hub")
    out.hubLine = design(opts.setting) === "hub";
    return out;
  }
  if (ranked) {
    // ranked (the ranked plugin): solo queue, no clubs. The fixture names your club and some club of an opponent
    // only for the game's bookkeeping, so the board shows the sides as Rocket League's ranked does
    const size = Math.max(1, Math.min(3, Number(fx.teamSize) || 1));
    out.blue = { name: lang === "de" ? "Blau" : "Blue", tag: lang === "de" ? "BLAU" : "BLUE", color: "#2f6fe0", color2: "#12305f" };
    out.orange = { name: "Orange", tag: "ORA", color: "#f08a24", color2: "#6a3608" };
    out.event = `Ranked ${size}v${size}`;
    // your rank with its division above the score ("RANKED 2V2 // CHAMPION I · DIV III"), the rank emblems as the
    // sides' crests: yours on blue, the opponents' average on orange (bm.js copies the pictures for the plugin)
    const me = rankOf(fx.rlcRanked.rank);
    const opp = rankOf(fx.rlcRanked.opp);
    const label = me && (me[lang] || me.en);
    if (label) out.round = String(label).slice(0, 60);
    for (const [side, r] of [["blue", me], ["orange", opp]]) {
      if (!r || !r.icon) continue;
      out[side].logo = logoName(`rank_${r.icon.replace(/\//g, "_")}.png`);
      out[side].rankIcon = r.icon;
    }
    const bestOf = Math.max(1, Math.min(15, Number(fx.bestOf) || 1));
    if (bestOf > 1) {
      const games = Array.isArray(fx.games) ? fx.games.length : 0;
      out.series = { game: Math.min(bestOf, games + 1), bestOf, blue: Number(fx.homeWins) || 0, orange: Number(fx.awayWins) || 0 };
    }
    return out;
  }
  if (fx && fx.rlcShow) {
    // a showmatch (the rivals plugin): two players, each in his club's colours and crest
    const players = Array.isArray(state.players) ? state.players : [];
    const byId = (id) => players.find((p) => p && p.id === id) || null;
    const you = byId(fx.rlcShow.uid != null ? fx.rlcShow.uid : state.userPlayerId);
    const pro = byId(fx.rlcShow.pid);
    const side = (pl, fallback) => {
      const club = pl ? teamPart(teamOf(state, pl.teamId)) : null;
      const name = pl ? String(pl.name || "").slice(0, 64) : fallback;
      const out = { ...(club || {}), name, tag: name.replace(/[^A-Za-z0-9]/g, "").slice(0, 4).toUpperCase() || "1V1" };
      return out;
    };
    out.blue = side(you, lang === "de" ? "Du" : "You");
    out.orange = side(pro, "?");
    // teammates: the same club colours on both sides would read as one team
    if (you && pro && you.teamId === pro.teamId) {
      out.orange.color = "#f08a24";
      out.orange.color2 = "#6a3608";
    }
    out.event = "Showmatch 1v1";
    const lvl = fx.rlcShow.level;
    if (lvl === "nemesis") out.round = lang === "de" ? "Erzfeind" : "Nemesis";
    else if (lvl === "rival") out.round = lang === "de" ? "Rivale" : "Rival";
    const bestOf = Math.max(1, Math.min(15, Number(fx.bestOf) || 1));
    if (bestOf > 1) {
      const games = Array.isArray(fx.games) ? fx.games.length : 0;
      out.series = { game: Math.min(bestOf, games + 1), bestOf, blue: Number(fx.homeWins) || 0, orange: Number(fx.awayWins) || 0 };
    }
    return out;
  }
  if (fx) {
    const user = state.userTeamId;
    const homeBlue = fx.awayId !== user || fx.homeId === user;
    const blueId = homeBlue ? fx.homeId : fx.awayId;
    const orangeId = homeBlue ? fx.awayId : fx.homeId;
    const blue = teamPart(teamOf(state, blueId));
    const orange = teamPart(teamOf(state, orangeId));
    if (blue) out.blue = blue;
    if (orange) out.orange = orange;
    const bestOf = Math.max(1, Math.min(15, Number(fx.bestOf) || 1));
    const hw = Number(fx.homeWins) || 0;
    const aw = Number(fx.awayWins) || 0;
    const played = Array.isArray(fx.games) ? fx.games.length : hw + aw;
    out.series = {
      game: Math.min(bestOf, played + 1),
      bestOf,
      blue: homeBlue ? hw : aw,
      orange: homeBlue ? aw : hw,
    };
  }
  const eventName = ev && ev.name ? String(ev.name) : state && state.leagueName ? String(state.leagueName) : "";
  if (eventName) out.event = eventName.slice(0, 60);
  const stage = fx && STAGES[fx.stage];
  if (stage) out.round = stage[lang];
  return out;
}

/**
 * The team names on Rocket League's own scoreboard (the "team-names" command), as Rocket League does it: a team of
 * club mates is its club ("GHT"), anybody else is simply blue and orange. So a career fixture between two teams
 * (league, tournaments, Majors, national teams, Kick Off's two clubs) shows both teams' names; ranked (solo queue,
 * random mates), a showmatch (two players, no teams) and a match without a fixture show "Blue" / "Orange".
 * -> { match?, blue, orange } (names, never empty). Independent of the board's design: also with the game's scorebug.
 */
function teamNames(state, fixtureId, opts = {}) {
  const lang = opts.lang === "en" ? "en" : "de";
  const plain = { blue: lang === "de" ? "Blau" : "Blue", orange: "Orange" };
  const id = Number(fixtureId);
  const out = Number.isFinite(id) ? { match: id, ...plain } : { ...plain };
  const fixtures = state && Array.isArray(state.fixtures) ? state.fixtures : [];
  const fx = Number.isFinite(id) ? fixtures.find((f) => f && f.id === id) : null;
  if (!fx || fx.rlcRanked || fx.rlcShow) return out;
  const user = state.userTeamId;
  const homeBlue = fx.awayId !== user || fx.homeId === user;
  const nameOf = (teamId) => {
    const t = teamOf(state, teamId);
    const n = t ? String(t.name || t.abbrev || "").trim() : "";
    return n ? n.slice(0, 32) : null;
  };
  const blue = nameOf(homeBlue ? fx.homeId : fx.awayId);
  const orange = nameOf(homeBlue ? fx.awayId : fx.homeId);
  // both or none: one club against "Orange" would read as if the other side had no team
  if (blue && orange) {
    out.blue = blue;
    out.orange = orange;
  }
  return out;
}

/**
 * The names of the bots on each side of a match (the "bot-names" command): { match, mine, theirs } or null.
 * The same names, in the same order, as RL Career Hub gives the bots (its playMatch: the user's side without the user,
 * then the other club's line-up; ";" and '"' become spaces). The plugin puts the right one on every bot of each team,
 * which the game's own plugin does not do with Rocket League's built-in bots. g: the game's league functions
 * { sideLineup, userSideId, teamById, lineupFor, playerById }.
 */
function botNames(state, fixtureId, g = {}) {
  const id = Number(fixtureId);
  const fixtures = state && Array.isArray(state.fixtures) ? state.fixtures : [];
  const fx = Number.isFinite(id) ? fixtures.find((f) => f && f.id === id) : null;
  if (!fx || !g || typeof g.sideLineup !== "function" || typeof g.userSideId !== "function" || typeof g.teamById !== "function" || typeof g.lineupFor !== "function" || typeof g.playerById !== "function") return null;
  const clean = (n) => String(n == null ? "" : n).replace(/[;"]/g, " ").trim();
  const nameOf = (pid) => {
    const p = g.playerById(state, pid);
    return p ? clean(p.name) : "";
  };
  try {
    const side = g.userSideId(state, fx);
    if (side == null) return null;
    const mine = (g.sideLineup(state, fx) || []).filter((pid) => pid !== state.userPlayerId).map(nameOf).filter(Boolean);
    const other = g.teamById(state, fx.homeId === side ? fx.awayId : fx.homeId);
    const theirs = other ? (g.lineupFor(state, other, fx) || []).map(nameOf).filter(Boolean) : [];
    if (!mine.length && !theirs.length) return null;
    return { match: id, mine, theirs };
  } catch (e) {
    return null;
  }
}

module.exports = { DESIGNS, DEFAULT, SETTING, STAGES, design, choose, color, logoName, profile, teamNames, botNames };
