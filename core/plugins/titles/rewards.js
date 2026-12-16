"use strict";

/**
 * Titles you earn (pure, no game access): ranked season rewards, trackers that count your career, wins of events
 * the game gives no title for. main.js stores them per career and puts them into Rocket League.
 *
 * An earned title: { code, text, look, src: { de, en }, at, rank }
 *   code   unique per player ("rs:3:gc", "ev:tournaments:12"); its pick key is "earn:<code>"
 *   text   the words over the car (Rocket League shows them in the colour of `look`)
 *   look   a Rocket League title id whose colour and glow the title borrows (rl-titles.json)
 *   rank   how high it stands: the best one is shown when nothing is picked
 * A tracker title is not stored: it is there once the stat reaches its first step, and its number is the
 * player's own, read again before every match ("GOALS: 1,234").
 */

/** the looks (Rocket League title ids of each colour), from plain to the brightest glow */
const LOOK = {
  white: "XP_Veteran", // white, plain
  tracker: "S24_WINS_TRACKER", // the colour of Rocket League's own stat trackers
  lime: "AutoTour_01_Bronze_2", // lime green
  purple: "Squishy_Community", // purple
  ice: "RLCS_01_Contender", // ice blue, glowing
  gold: "CRL_Season_1_Champion", // gold, glowing
  red: "Season15GrandChampion", // red, glowing (Rocket League's own Grand Champion season title)
  ssl: "S15_SuperSonic_Legend", // white, glowing (Rocket League's Supersonic Legend season title)
  pink: "AutoTour_01_SuperSonicLegend_2", // pink, glowing
};

const MODE = { 1: "1V1", 2: "2V2", 3: "3V3" };

/**
 * Ranked season rewards. level: the season reward level reached (ranked world.js REWARD.groups index:
 * 0 bronze .. 5 champion, 6 gc, 7 ssl), as in Rocket League: Grand Champion and Supersonic Legend are Rocket
 * League's own season titles; Champion, the top 100 and #1 are ours.
 */
const SEASON = [
  { id: "champion", level: 5, text: "S{s} CHAMPION", look: "purple", rank: 30, need: { de: "10 Siege als Champion", en: "10 wins as Champion" } },
  { id: "gc", level: 6, text: "S{s} GRAND CHAMPION", look: "red", rank: 40, need: { de: "10 Siege als Grand Champion", en: "10 wins as Grand Champion" } },
  { id: "ssl", level: 7, text: "S{s} SUPERSONIC LEGEND", look: "ssl", rank: 50, need: { de: "10 Siege als Supersonic Legend", en: "10 wins as Supersonic Legend" } },
];
const TOP = [
  { id: "top100", max: 100, text: "S{s} TOP 100 {mode}", look: "gold", rank: 55, need: { de: "Top 100 der Welt am Saisonende", en: "Top 100 of the world at the season's end" } },
  { id: "top1", max: 1, text: "S{s} #1 {mode}", look: "pink", rank: 60, need: { de: "#1 der Welt am Saisonende", en: "#1 of the world at the season's end" } },
];

/** the titles a season end gives: level (reward level or -1), positions { [mode]: place | null } */
function seasonTitles(season, level, positions) {
  const out = [];
  const s = Number(season);
  if (!Number.isFinite(s) || s < 1) return out;
  for (const r of SEASON) {
    if (Number(level) >= r.level) out.push({ code: `rs:${s}:${r.id}`, text: r.text.replace("{s}", s), look: r.look, rank: r.rank, src: { de: `Ranked Saison ${s}`, en: `Ranked season ${s}` } });
  }
  for (const [mode, pos] of Object.entries(positions || {})) {
    const p = Number(pos);
    if (!MODE[mode] || !Number.isFinite(p) || p < 1) continue;
    // the best place only: a #1 is no top 100 as well
    const r = TOP.slice().reverse().find((x) => p <= x.max);
    if (r) out.push({ code: `rs:${s}:${r.id}:${mode}`, text: r.text.replace("{s}", s).replace("{mode}", MODE[mode]), look: r.look, rank: r.rank, src: { de: `Ranked Saison ${s}, Platz ${p} im ${MODE[mode]}`, en: `Ranked season ${s}, #${p} in ${MODE[mode]}` } });
  }
  return out;
}

/** what this season can still give, for the ranked screen: [{ text, look, need, got }] */
function seasonPreview(season, level, positions) {
  const s = Number(season) || 1;
  const got = new Set(seasonTitles(s, level, positions).map((t) => t.code.replace(/:\d$/, "")));
  const list = SEASON.map((r) => ({ id: r.id, text: r.text.replace("{s}", s), look: r.look, need: r.need, got: got.has(`rs:${s}:${r.id}`) }));
  for (const r of TOP) list.push({ id: r.id, text: r.text.replace("{s}", s).replace("{mode}", "2V2"), look: r.look, need: r.need, got: got.has(`rs:${s}:${r.id}`) });
  return list;
}

/**
 * Trackers, as Rocket League has them ("MVPs: 1,234"): a title that shows a count of the player's own and keeps
 * counting. Every tracker can be picked from the start; its number is read again before every match. The count:
 * the career's matches (player.career) and, for the user, ranked matches (ranked keeps them).
 * The words follow the hub's language, as Rocket League's own trackers follow the game's.
 */
const TRACKERS = [
  { id: "goals", de: "TORE", en: "GOALS", of: (s) => s.goals },
  { id: "assists", de: "VORLAGEN", en: "ASSISTS", of: (s) => s.assists },
  { id: "saves", de: "PARADEN", en: "SAVES", of: (s) => s.saves },
  { id: "shots", de: "SCHÜSSE AUFS TOR", en: "SHOTS ON TARGET", of: (s) => s.shots },
  { id: "mvps", de: "MVPS", en: "MVPS", of: (s) => s.mvps },
  { id: "wins", de: "SIEGE", en: "WINS", of: (s) => s.wins },
  { id: "matches", de: "SPIELE", en: "MATCHES", of: (s) => s.games },
  { id: "ranked", de: "RANKED-SIEGE", en: "RANKED WINS", of: (s) => s.rankedWins },
];

const num = (n, lang) => Math.floor(Number(n) || 0).toLocaleString(lang === "de" ? "de-CH" : "en-US");

/** every tracker title of a player: [{ code, text, look, rank, live, src }] */
function trackerTitles(stats, lang) {
  const s = stats || {};
  const de = lang === "de";
  return TRACKERS.map((t) => ({
    code: `tr:${t.id}`,
    text: `${de ? t.de : t.en}: ${num(t.of(s), lang)}`,
    look: "tracker",
    rank: 1,
    live: true,
    src: { de: "Zähler: zählt bei jedem Match mit", en: "Tracker: counts with every match" },
  }));
}

/** a win of an event the game gives no title for: "<NAME> CHAMPION" (gold, glowing) */
function eventTitle(source, id, name) {
  const n = String(name || "")
    .replace(/[\u0000-\u001f\u007f\t|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!n) return null;
  const text = `${n} Champion`.slice(0, 40);
  return { code: `ev:${source}:${id}`, text, look: "gold", rank: 45, src: { de: `Sieg: ${n}`, en: `Won: ${n}` } };
}

/** keep a stored title list tidy: one per code (the newest), at most 200 */
function addTo(list, t, at) {
  const out = Array.isArray(list) ? list.filter((x) => x && x.code !== t.code) : [];
  out.push({ code: t.code, text: t.text, look: t.look, rank: t.rank, src: t.src, at: at || null });
  return out.slice(-200);
}

module.exports = { LOOK, SEASON, TOP, TRACKERS, seasonTitles, seasonPreview, trackerTitles, eventTitle, addTo, MODE };
