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
 * Trackers: the player's career numbers (player.career: games, goals, assists, saves, shots, mvps, wins) and
 * ranked wins. Each has steps; the first one unlocks it, each further one a brighter look.
 */
const TRACKERS = [
  { id: "goals", label: "GOALS", steps: [100, 500, 1000, 2500, 5000], of: (s) => s.goals },
  { id: "assists", label: "ASSISTS", steps: [100, 500, 1000, 2500, 5000], of: (s) => s.assists },
  { id: "saves", label: "SAVES", steps: [100, 500, 1000, 2500, 5000], of: (s) => s.saves },
  { id: "shots", label: "SHOTS ON TARGET", steps: [250, 1000, 2500, 5000, 10000], of: (s) => s.shots },
  { id: "mvps", label: "MVPS", steps: [25, 100, 250, 500, 1000], of: (s) => s.mvps },
  { id: "wins", label: "WINS", steps: [50, 250, 500, 1000, 2500], of: (s) => s.wins },
  { id: "ranked", label: "RANKED WINS", steps: [25, 100, 250, 500, 1000], of: (s) => s.rankedWins },
  // the career keeps no minutes: a match is five minutes of play (the clock of every match, without overtime)
  { id: "time", label: "TIME PLAYED", unit: "H", steps: [10, 50, 100, 250, 500], of: (s) => (Number(s.games) || 0) * 5 / 60 },
];
const TRACK_LOOKS = ["tracker", "lime", "ice", "gold", "pink"];

const num = (n) => Math.floor(Number(n) || 0).toLocaleString("en-US");

/** the player's tracker titles: [{ code, text, look, rank, step, next, value, src }] (only the unlocked ones) */
function trackerTitles(stats) {
  const s = stats || {};
  const out = [];
  for (const t of TRACKERS) {
    const v = Number(t.of(s)) || 0;
    let step = -1;
    for (let i = 0; i < t.steps.length; i++) if (v >= t.steps[i]) step = i;
    if (step < 0) continue;
    out.push({
      code: `tr:${t.id}`,
      text: `${t.label}: ${num(v)}${t.unit ? " " + t.unit : ""}`,
      look: TRACK_LOOKS[step],
      rank: 5 + step * 4,
      step,
      next: t.steps[step + 1] || null,
      value: Math.floor(v),
      live: true,
      src: { de: `Zähler, Stufe ${step + 1} von ${t.steps.length}`, en: `Tracker, step ${step + 1} of ${t.steps.length}` },
    });
  }
  return out;
}

/** what the trackers will give next, for the window: [{ id, label, value, next, step, of }] */
function trackerProgress(stats) {
  const s = stats || {};
  return TRACKERS.map((t) => {
    const v = Number(t.of(s)) || 0;
    let step = -1;
    for (let i = 0; i < t.steps.length; i++) if (v >= t.steps[i]) step = i;
    return { id: t.id, label: t.label, value: Math.floor(v), step, of: t.steps.length, next: t.steps[step + 1] || null, look: TRACK_LOOKS[Math.min(step + 1, TRACK_LOOKS.length - 1)] };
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
  out.push({ code: t.code, text: t.text, look: t.look, rank: t.rank, src: t.src, at: at || null });
  return out.slice(-200);
}

module.exports = { LOOK, SEASON, TOP, TRACKERS, TRACK_LOOKS, seasonTitles, seasonPreview, trackerTitles, trackerProgress, eventTitle, addTo, MODE };
