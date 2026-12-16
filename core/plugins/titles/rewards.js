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
 * A tracker colour won in a ranked season is stored as { code: "tc:<look>", color: <look> }: it colours every
 * tracker title. Tracker titles themselves are not stored: their number is read again before every match.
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

/** how bright a look is: a tracker shows the brightest colour it has unlocked */
const BRIGHT = ["tracker", "lime", "purple", "ice", "gold", "red", "ssl", "pink"];
const brighter = (a, b) => (BRIGHT.indexOf(b) > BRIGHT.indexOf(a) ? b : a);

/**
 * Ranked season rewards, by the season reward level reached (ranked world.js REWARD.groups index: 0 bronze,
 * 1 silver, 2 gold, 3 platinum, 4 diamond, 5 champion, 6 gc, 7 ssl) and the final place in a mode. A reward is a
 * season title, a colour for every tracker title, or both. Grand Champion and Supersonic Legend are Rocket League's
 * own season titles (in their colours); the rest is ours.
 */
const LEVELS = [
  { id: "gold", level: 2, color: "lime" },
  { id: "diamond", level: 4, color: "ice" },
  { id: "champion", level: 5, color: "purple", text: "S{s} CHAMPION", rank: 30 },
  { id: "gc", level: 6, color: "red", text: "S{s} GRAND CHAMPION", rank: 40 },
  { id: "ssl", level: 7, color: "ssl", text: "S{s} SUPERSONIC LEGEND", rank: 50 },
];
const TOP = [
  { id: "top100", max: 100, color: "gold", text: "S{s} TOP 100 {mode}", rank: 55 },
  { id: "top1", max: 1, color: "pink", text: "S{s} #1 {mode}", rank: 60 },
];
// what each reward says it needs, for the reward card
const NEED = {
  gold: { de: "10 Siege als Gold", en: "10 wins as Gold" },
  diamond: { de: "10 Siege als Diamant", en: "10 wins as Diamond" },
  champion: { de: "10 Siege als Champion", en: "10 wins as Champion" },
  gc: { de: "10 Siege als Grand Champion", en: "10 wins as Grand Champion" },
  ssl: { de: "10 Siege als Supersonic Legend", en: "10 wins as Supersonic Legend" },
  top100: { de: "Top 100 der Welt am Saisonende", en: "Top 100 of the world at the season's end" },
  top1: { de: "#1 der Welt am Saisonende", en: "#1 of the world at the season's end" },
};
const colorCode = (look) => `tc:${look}`;
const colorSrc = (s) => ({ de: `Farbe für Zähler-Titel, Ranked Saison ${s}`, en: `Colour for tracker titles, ranked season ${s}` });

/**
 * What a season end gives: titles ({ code, text, look, rank, src }) and tracker colours ({ code: "tc:<look>",
 * color: <look>, src }). level: the reward level reached (-1 none), positions: { [mode]: final place | null }.
 */
function seasonTitles(season, level, positions) {
  const out = [];
  const s = Number(season);
  if (!Number.isFinite(s) || s < 1) return out;
  const src = { de: `Ranked Saison ${s}`, en: `Ranked season ${s}` };
  for (const r of LEVELS) {
    if (Number(level) < r.level) continue;
    if (r.text) out.push({ code: `rs:${s}:${r.id}`, text: r.text.replace("{s}", s), look: r.color, rank: r.rank, src });
    out.push({ code: colorCode(r.color), color: r.color, src: colorSrc(s) });
  }
  for (const [mode, pos] of Object.entries(positions || {})) {
    const p = Number(pos);
    if (!MODE[mode] || !Number.isFinite(p) || p < 1) continue;
    // the best place only: a #1 is no top 100 as well
    const r = TOP.slice().reverse().find((x) => p <= x.max);
    if (!r) continue;
    out.push({ code: `rs:${s}:${r.id}:${mode}`, text: r.text.replace("{s}", s).replace("{mode}", MODE[mode]), look: r.color, rank: r.rank, src: { de: `Ranked Saison ${s}, Platz ${p} im ${MODE[mode]}`, en: `Ranked season ${s}, #${p} in ${MODE[mode]}` } });
    if (!out.some((x) => x.code === colorCode(r.color))) out.push({ code: colorCode(r.color), color: r.color, src: colorSrc(s) });
  }
  return out;
}

/**
 * The season's rewards for the reward card: one row per reward, with what it gives and whether it is reached
 * (by the reward level and the places as they stand). [{ id, level, title, color, need, got }]
 */
function seasonRewards(season, level, positions) {
  const s = Number(season) || 1;
  const best = Object.values(positions || {}).map(Number).filter((p) => Number.isFinite(p) && p >= 1);
  const top = best.length ? Math.min(...best) : null;
  const rows = LEVELS.map((r) => ({ id: r.id, level: r.level, title: r.text ? r.text.replace("{s}", s) : null, color: r.color, need: NEED[r.id], got: Number(level) >= r.level }));
  for (const r of TOP) rows.push({ id: r.id, level: null, title: r.text.replace("{s}", s).replace("{mode}", "2V2"), color: r.color, need: NEED[r.id], got: top != null && top <= r.max });
  return rows;
}

/** kept for older callers: the titles of the season, reached or not */
function seasonPreview(season, level, positions) {
  return seasonRewards(season, level, positions)
    .filter((r) => r.title)
    .map((r) => ({ id: r.id, text: r.title, look: r.color, need: r.need, got: r.got }));
}

/**
 * Trackers, as Rocket League has them ("MVPs: 1,234"): a title that shows a count of the player's own and keeps
 * counting. A tracker becomes a title with a colour, its reward: its own milestones (each tracker's steps) or a
 * ranked season reward (a colour for every tracker). It shows the brightest it has; without one it is no title. The count: the career's matches (player.career) and, for the user, ranked matches.
 * The words follow the hub's language, as Rocket League's own trackers follow the game's.
 */
const MILESTONE_LOOKS = ["lime", "ice", "gold", "pink"];
const TRACKERS = [
  { id: "goals", de: "TORE", en: "GOALS", steps: [100, 500, 1000, 2500], of: (s) => s.goals },
  { id: "assists", de: "VORLAGEN", en: "ASSISTS", steps: [50, 250, 500, 1000], of: (s) => s.assists },
  { id: "saves", de: "PARADEN", en: "SAVES", steps: [100, 500, 1000, 2500], of: (s) => s.saves },
  { id: "shots", de: "SCHÜSSE AUFS TOR", en: "SHOTS ON TARGET", steps: [250, 1000, 2500, 5000], of: (s) => s.shots },
  { id: "mvps", de: "MVPS", en: "MVPS", steps: [25, 100, 250, 500], of: (s) => s.mvps },
  { id: "wins", de: "SIEGE", en: "WINS", steps: [50, 250, 500, 1000], of: (s) => s.wins },
  { id: "matches", de: "SPIELE", en: "MATCHES", steps: [100, 500, 1000, 2500], of: (s) => s.games },
  { id: "ranked", de: "RANKED-SIEGE", en: "RANKED WINS", steps: [25, 100, 250, 500], of: (s) => s.rankedWins },
];

const num = (n, lang) => Math.floor(Number(n) || 0).toLocaleString(lang === "de" ? "de-CH" : "en-US");

/** a tracker's own milestone colour for a count (null below the first step) */
function milestoneLook(t, v) {
  let look = null;
  t.steps.forEach((step, i) => {
    if (v >= step) look = MILESTONE_LOOKS[i];
  });
  return look;
}

/**
 * every tracker title of a player: [{ code, text, look, rank, live, src, next }]. colors: the tracker colours the
 * player has from ranked seasons (["ice", "red", ...]).
 */
function trackerTitles(stats, lang, colors) {
  const s = stats || {};
  const de = lang === "de";
  const won = (colors || []).reduce((a, c) => (BRIGHT.includes(c) ? brighter(a, c) : a), "tracker");
  // only trackers in colour: a colour is the reward that makes a tracker a title (a milestone or a ranked season)
  return trackerAll(s, de, won).filter((x) => x.look !== "tracker");
}
/** one tracker's words with the player's number, colour or not (the reward card's sample: "TORE: 72") */
function trackerSample(stats, lang) {
  return trackerAll(stats || {}, lang === "de", "tracker")[0].text;
}
function trackerAll(s, de, won) {
  return TRACKERS.map((t) => {
    const v = Number(t.of(s)) || 0;
    const mine = milestoneLook(t, v);
    const look = mine ? brighter(won, mine) : won;
    const next = t.steps.find((x) => v < x) || null;
    return {
      code: `tr:${t.id}`,
      text: `${de ? t.de : t.en}: ${num(v, de ? "de" : "en")}`,
      look,
      rank: 1,
      live: true,
      next,
      src: look === "tracker" ? { de: "Zähler: zählt bei jedem Match mit", en: "Tracker: counts with every match" } : { de: "Zähler in Farbe: zählt bei jedem Match mit", en: "Tracker in colour: counts with every match" },
    };
  });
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
  out.push(t.color ? { code: t.code, color: t.color, src: t.src, at: at || null } : { code: t.code, text: t.text, look: t.look, rank: t.rank, src: t.src, at: at || null });
  return out.slice(-200);
}

module.exports = { LOOK, BRIGHT, LEVELS, TOP, TRACKERS, MILESTONE_LOOKS, seasonTitles, seasonRewards, seasonPreview, trackerTitles, trackerSample, eventTitle, addTo, MODE };
