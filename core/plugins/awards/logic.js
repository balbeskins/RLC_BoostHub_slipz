"use strict";

/**
 * Awards: who wins what at the end of a season.
 *
 * Pure functions over the career state. Game functions come in through `env` (all optional, with fallbacks
 * that read the state directly), so this file can be tested with a copy of a save.
 *
 * Scoring in short:
 *   form      per game: goals, assists, saves and MVPs, plus a little for the series win rate
 *   results   points for the top 4 of the season's events (team events count for the whole roster)
 *   world     form + results + national team cup     -> Wheel d'Or, Rookie, Golden Ascent
 *   region    form + regional results + ranking bonus -> Regional MVPs
 *   rates     goals / assists / saves per game        -> Golden Striker / Playmaker / Savior
 * Only players with enough games count (a share of the most games anyone played).
 */

const L = (de, en) => ({ de, en });

/** The categories, in the order of the ceremony (the big prize last). */
const CATEGORIES = [
  {
    key: "squad",
    kind: "team",
    weight: 2,
    prize: 40000,
    label: L("Team der Saison", "Squad of the Year"),
    desc: L("Das erfolgreichste Team der Saison", "The most successful team of the season"),
  },
  {
    key: "rookie",
    kind: "player",
    weight: 3,
    prize: 20000,
    title: "awards_rookie",
    label: L("Rookie der Saison", "Rookie of the Year"),
    desc: L("Der beste Spieler in seiner ersten Saison", "The best player in his first season"),
  },
  {
    key: "ascent",
    kind: "player",
    weight: 3,
    prize: 20000,
    title: "awards_ascent",
    label: L("Golden Ascent", "Golden Ascent"),
    desc: L("Die grösste Steigerung zur Vorsaison", "The biggest step up from last season"),
  },
  {
    key: "regional",
    kind: "region",
    weight: 3,
    prize: 20000,
    title: "awards_regional",
    label: L("Regional-MVPs", "Regional MVPs"),
    one: L("Regional-MVP", "Regional MVP"),
    desc: L("Der beste Spieler jeder Region", "The best player of every region"),
  },
  {
    key: "savior",
    kind: "player",
    weight: 5,
    prize: 40000,
    title: "awards_savior",
    rate: "saves",
    label: L("Golden Savior", "Golden Savior"),
    desc: L("Die meisten Paraden pro Spiel", "Most saves per game"),
  },
  {
    key: "playmaker",
    kind: "player",
    weight: 5,
    prize: 40000,
    title: "awards_playmaker",
    rate: "assists",
    label: L("Golden Playmaker", "Golden Playmaker"),
    desc: L("Die meisten Vorlagen pro Spiel", "Most assists per game"),
  },
  {
    key: "striker",
    kind: "player",
    weight: 5,
    prize: 40000,
    title: "awards_striker",
    rate: "goals",
    label: L("Golden Striker", "Golden Striker"),
    desc: L("Die meisten Tore pro Spiel", "Most goals per game"),
  },
  {
    key: "wheel",
    kind: "player",
    weight: 10,
    prize: 120000,
    title: "awards_wheel",
    label: L("Wheel d'Or", "Wheel d'Or"),
    desc: L("Der beste Spieler der Welt", "The best player in the world"),
  },
  {
    key: "superwheel",
    kind: "player",
    weight: 20,
    prize: 400000,
    title: "awards_superwheel",
    label: L("Super Wheel d'Or", "Super Wheel d'Or"),
    desc: L("Der Spieler des Jahrzehnts", "The player of the decade"),
  },
];
const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.key, c]));

/** Golden titles (in the game's titles list). `tier` orders them among the game's own titles (World Champion = 14). */
const TITLES = {
  awards_superwheel: { text: "Super Wheel d'Or {year}", tier: 13 },
  awards_wheel: { text: "Wheel d'Or {year}", tier: 11 },
  awards_striker: { text: "Golden Striker {year}", tier: 8 },
  awards_playmaker: { text: "Golden Playmaker {year}", tier: 8 },
  awards_savior: { text: "Golden Savior {year}", tier: 8 },
  awards_regional: { text: "Regional MVP {year}", tier: 6 },
  awards_ascent: { text: "Golden Ascent {year}", tier: 5 },
  awards_rookie: { text: "Rookie of the Year {year}", tier: 5 },
};

/** Results points for 1st, 2nd and 3rd/4th, by kind of event. */
const RESULT_POINTS = {
  worlds: [16, 10, 6],
  major: [8, 5, 3],
  ewc: [8, 5, 3],
  cup: [6, 4, 2],
  worlds2: [9, 6, 3],
  worlds1: [6, 4, 2],
  major2: [5, 3, 1],
  major1: [4, 2, 1],
  regional: [3, 2, 1],
  regional2: [2, 1, 0],
  regional1: [1, 1, 0],
};
/** The same for the regional score (only regional events count there). */
const REGION_POINTS = { regional: [5, 3, 1], regional2: [4, 2, 1], regional1: [3, 1, 0] };
/** The top 3 teams of each region's ranking. */
const RANKING_BONUS = [5, 3, 1];
/** A player needs at least this share of the most games anyone played. */
const MIN_GAMES_SHARE = 0.55;
/** Golden Ascent: extra points for a player's first Major or World title. */
const FIRST_TITLE_BONUS = 12;
/** Rookie of the Year without any history (first season of a career): young players only. */
const ROOKIE_AGE = 21;
const NOMINEES = 3;

const round1 = (n) => Math.round((Number(n) || 0) * 10) / 10;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const addTo = (map, key, n) => {
  if (key == null || !n) return;
  map.set(key, (map.get(key) || 0) + n);
};
/** 1st -> 0, 2nd -> 1, 3rd/4th -> 2, else -1 */
const tierOf = (placement) => (placement === 1 ? 0 : placement === 2 ? 1 : placement === 3 || placement === 4 ? 2 : -1);

// ------------------------------------------------------------------ game access with fallbacks

function makeEnv(env) {
  const e = env || {};
  const call = (fn, fallback) => (...args) => {
    if (typeof fn === "function") {
      try {
        const out = fn(...args);
        if (out !== undefined) return out;
      } catch (err) {
        /* fall back */
      }
    }
    return fallback(...args);
  };
  return {
    playerById: call(e.playerById, (state, id) => (state.players || []).find((p) => p && p.id === id) || null),
    teamById: call(e.teamById, (state, id) => (state.teams || []).find((t) => t && t.id === id) || null),
    rankingPoints: call(e.rankingPoints, (state, id) => num(state.ranking && state.ranking[id])),
    currentCup: call(e.currentCup, () => null),
    seasonYear: call(e.seasonYear, (state) => {
      const worlds = (state.events || []).find((ev) => ev && ev.kind === "worlds");
      const y = parseInt(String((worlds && (worlds.endDate || worlds.startDate)) || state.currentDate || "").slice(0, 4), 10);
      return Number.isFinite(y) ? y : null;
    }),
  };
}

// ------------------------------------------------------------------ the season's events

function teamSizeOf(ev) {
  const n = Number(ev.teamSize);
  if (n === 1 || n === 2) return n;
  const text = [ev.mode, ev.kind, ev.name, ev.id].filter((x) => x != null).join(" ").toLowerCase();
  if (/\b(1v1|1s|solo|duel)\b/.test(text)) return 1;
  if (/\b(2v2|2s|doubles|duo)\b/.test(text)) return 2;
  return 3;
}

/** "worlds", "major2", "regional1", "ewc", "cup" ... or null for events that give no points (LCQ, qualifiers). */
function eventClass(ev) {
  if (!ev) return null;
  const kind = String(ev.kind || "").toLowerCase();
  if (kind === "lcq" || kind === "ewclcq") return null;
  const name = `${ev.id ?? ""} ${ev.name ?? ""}`.toLowerCase();
  const size = teamSizeOf(ev);
  const suffix = size === 3 ? "" : String(size);
  if (kind === "ewc" || /\bewc\b/.test(name)) return "ewc";
  if (kind === "fifae" || kind === "worldcup" || /\bfifae\b/.test(name)) return "cup";
  if (kind === "worlds" || /\bworlds?\b/.test(name)) return "worlds" + suffix;
  if (kind === "major" || /\bmajor\b/.test(name)) return "major" + suffix;
  if (kind === "open" || kind === "regional" || /\b(open|regional)\b/.test(name)) return "regional" + suffix;
  return null;
}

function idsOf(entry, state, env) {
  const out = [];
  const push = (v) => {
    const id = v && typeof v === "object" ? (v.id ?? v.pid) : v;
    if (id != null && !out.includes(id)) out.push(id);
  };
  for (const key of ["ids", "playerIds", "players"]) if (Array.isArray(entry[key])) entry[key].forEach(push);
  push(entry.pid);
  push(entry.playerId);
  if (!out.length && entry.teamId == null && entry.id != null && env.playerById(state, entry.id)) push(entry.id);
  return out;
}

/** Events of other modes (1v1 / 2v2 / EWC) that some add-ons keep in state.rlcModes. Read only. */
function modeEvents(state, env) {
  const m = state.rlcModes;
  if (!m || typeof m !== "object") return [];
  const season = Number(state.season);
  const list = Number(m.season) === season && Array.isArray(m.events) ? m.events : m.archive && Array.isArray(m.archive[season]) ? m.archive[season] : [];
  const out = [];
  for (const ev of list) {
    if (!ev || ev.stage === "skipped" || !ev.results) continue;
    const done = ev.stage === "done" || !ev.stage;
    for (const [region, res] of Object.entries(ev.results)) {
      const order = Array.isArray(res) ? res : res && Array.isArray(res.order) ? res.order : [];
      out.push({
        id: `modes:${ev.id}:${region}`,
        kind: ev.kind,
        mode: ev.mode,
        teamSize: ev.teamSize,
        name: ev.name,
        stage: done ? "done" : ev.stage,
        fromModes: true,
        standings: order.map((entry, i) => ({
          teamId: entry && entry.teamId != null ? entry.teamId : null,
          playerIds: entry ? idsOf(entry, state, env) : [],
          placement: Number(entry && (entry.placement ?? entry.place)) || i + 1,
        })),
      });
    }
  }
  return out;
}

/** Finished events of this season, with standings. */
function seasonEvents(state, env) {
  const own = (state.events || []).filter(Boolean);
  const firstStart = own.map((e) => e.startDate).filter(Boolean).sort()[0] || null;
  const seen = new Set();
  const out = [];
  const add = (ev) => {
    if (!ev || ev.stage !== "done" || !Array.isArray(ev.standings) || !ev.standings.length) return;
    if (ev.season != null && Number(ev.season) !== Number(state.season)) return;
    if (ev.season == null && !ev.fromModes && firstStart && ev.startDate && ev.startDate < firstStart) return;
    const key = [ev.id, ev.kind, ev.name, ev.startDate].join("|");
    if (seen.has(key)) return;
    seen.add(key);
    out.push(ev);
  };
  own.forEach(add);
  for (const list of Object.values(state.regionEvents || {})) (list || []).forEach(add);
  modeEvents(state, env).forEach(add);
  return out;
}

// ------------------------------------------------------------------ scoring

/** Form per game: what a player did in an average game of the season. */
function formScore(s) {
  const gp = num(s.games);
  if (!gp) return 0;
  const series = num(s.wins) + num(s.losses);
  const winShare = series ? num(s.wins) / series : 0;
  return (num(s.goals) * 14 + num(s.assists) * 9 + num(s.saves) * 5 + num(s.mvps) * 40) / gp + winShare * 10;
}

function resultPoints(state, env) {
  const team = new Map(); // teamId -> points (world)
  const player = new Map(); // playerId -> points (world, 1v1/2v2)
  const regionTeam = new Map(); // teamId -> points (regional score)
  const regionPlayer = new Map();
  const counted = { events: 0 };
  for (const ev of seasonEvents(state, env)) {
    const cls = eventClass(ev);
    if (!cls) continue;
    counted.events++;
    const small = /[12]$/.test(cls); // 1v1 / 2v2: points go to the players, not the club
    for (const st of ev.standings) {
      const tier = tierOf(Number(st.placement));
      if (tier < 0) continue;
      const pts = (RESULT_POINTS[cls] || [])[tier] || 0;
      const rpts = (REGION_POINTS[cls] || [])[tier] || 0;
      const pids = Array.isArray(st.playerIds) ? st.playerIds : st.playerId != null ? [st.playerId] : [];
      if (small && pids.length) {
        pids.forEach((pid) => {
          addTo(player, pid, pts);
          addTo(regionPlayer, pid, rpts);
        });
      } else if (st.teamId != null) {
        addTo(team, st.teamId, pts);
        addTo(regionTeam, st.teamId, rpts);
      } else {
        pids.forEach((pid) => {
          addTo(player, pid, pts);
          addTo(regionPlayer, pid, rpts);
        });
      }
    }
  }
  // the national teams' cup (when this season has one)
  const cup = new Map();
  try {
    const c = env.currentCup(state);
    if (c && c.stage === "done") {
      for (const pl of c.placings || []) {
        const tier = tierOf(Number(pl.place));
        if (tier < 0) continue;
        for (const pid of (c.squads && c.squads[pl.teamId]) || []) addTo(cup, pid, RESULT_POINTS.cup[tier]);
      }
    }
  } catch (e) {
    /* no cup */
  }
  return { team, player, regionTeam, regionPlayer, cup, counted };
}

// ------------------------------------------------------------------ the ceremony

/**
 * Pick every winner of the season.
 *
 * @param {any} state   the career
 * @param {any} [env]   game functions: playerById, teamById, rankingPoints, currentCup, seasonYear
 * @param {{ scores?: Record<string, Record<string, number>>, awards?: any[] }} [history]  earlier seasons (from the store)
 * @returns {{ ceremony: any, awards: any[], scores: Record<string, number> }}
 */
function computeSeason(state, env, history) {
  const g = makeEnv(env);
  const hist = history || {};
  const season = num(state.season);
  const year = g.seasonYear(state);
  const teams = (state.teams || []).filter((t) => t && t.region && !t.national);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const regionName = new Map();
  for (const t of teams) if (!regionName.has(t.region)) regionName.set(t.region, String(t.region).toUpperCase());
  for (const r of state.regions || []) if (r && regionName.has(r.id)) regionName.set(r.id, r.name || r.short || r.id);
  const userTeam = state.userTeamId;

  const res = resultPoints(state, g);

  const pool = (state.players || []).filter((p) => p && !p.retired && p.teamId >= 0 && teamById.has(p.teamId) && p.season && num(p.season.games) > 0);
  let maxGames = 0;
  const regionMax = new Map();
  for (const p of pool) {
    const rid = teamById.get(p.teamId).region;
    maxGames = Math.max(maxGames, num(p.season.games));
    regionMax.set(rid, Math.max(regionMax.get(rid) || 0, num(p.season.games)));
  }

  const rankBonus = new Map();
  for (const rid of regionName.keys()) {
    teams
      .filter((t) => t.region === rid)
      .map((t) => ({ id: t.id, pts: num(g.rankingPoints(state, t.id)) }))
      .filter((x) => x.pts > 0)
      .sort((a, b) => b.pts - a.pts || a.id - b.id)
      .slice(0, RANKING_BONUS.length)
      .forEach((x, i) => addTo(rankBonus, x.id, RANKING_BONUS[i]));
  }

  const rows = pool.map((p) => {
    const s = p.season;
    const gp = num(s.games);
    const rid = teamById.get(p.teamId).region;
    const form = formScore(s);
    return {
      p,
      rid,
      gp,
      form,
      rates: { goals: num(s.goals) / gp, assists: num(s.assists) / gp, saves: num(s.saves) / gp },
      okWorld: gp >= MIN_GAMES_SHARE * maxGames,
      okRegion: gp >= MIN_GAMES_SHARE * (regionMax.get(rid) || gp),
      world: form + (res.team.get(p.teamId) || 0) + (res.player.get(p.id) || 0) + (res.cup.get(p.id) || 0),
      region: form + (res.regionTeam.get(p.teamId) || 0) + (res.regionPlayer.get(p.id) || 0) + (rankBonus.get(p.teamId) || 0),
    };
  });
  const world = rows.filter((r) => r.okWorld);

  const teamLabel = (tid) => {
    const t = teamById.get(tid) || g.teamById(state, tid);
    return t ? { tm: t.abbrev || t.name || "", tn: t.name || t.abbrev || "" } : { tm: "", tn: "" };
  };
  const nominee = (r, value, extra) => ({
    p: r.p.id,
    n: r.p.name,
    t: r.p.teamId,
    ...teamLabel(r.p.teamId),
    v: round1(value),
    gp: r.gp,
    g: num(r.p.season.goals),
    a: num(r.p.season.assists),
    s: num(r.p.season.saves),
    m: num(r.p.season.mvps),
    ...(r.p.isUser ? { u: 1 } : null),
    ...(extra || null),
  });
  const best = (list, key) => list.slice().sort((a, b) => key(b) - key(a) || b.world - a.world || a.p.id - b.p.id).slice(0, NOMINEES);

  const cats = [];

  // Squad of the Year: results first, then the roster's form
  {
    const ranked = teams
      .map((t) => {
        const mine = rows.filter((r) => r.p.teamId === t.id);
        return { t, mine, pts: res.team.get(t.id) || 0, form: mine.reduce((n, r) => n + r.form, 0) };
      })
      .filter((x) => x.mine.length)
      .sort((a, b) => b.pts - a.pts || b.form - a.form || a.t.id - b.t.id)
      .slice(0, NOMINEES);
    cats.push({
      key: "squad",
      nominees: ranked.map((x) => ({
        t: x.t.id,
        tm: x.t.abbrev || x.t.name,
        tn: x.t.name,
        v: round1(x.pts),
        f: round1(x.form),
        ps: x.mine.sort((a, b) => b.gp - a.gp).slice(0, 4).map((r) => r.p.name),
        ...(x.t.id === userTeam ? { u: 1 } : null),
      })),
    });
  }

  // Rookie of the Year: first season in this career's records; without any history the young players
  {
    const earlier = new Set();
    for (const [s, map] of Object.entries(hist.scores || {})) if (Number(s) < season) Object.keys(map || {}).forEach((pid) => earlier.add(String(pid)));
    const noHistory = earlier.size === 0;
    const rookies = world.filter((r) => !(r.p.career && num(r.p.career.games) > 0) && !earlier.has(String(r.p.id)) && (!noHistory || num(r.p.age) <= ROOKIE_AGE));
    cats.push({ key: "rookie", young: noHistory ? 1 : undefined, nominees: best(rookies, (r) => r.world).map((r) => nominee(r, r.world)) });
  }

  // Golden Ascent: the biggest step up from last season's score
  {
    const prev = hist.scores && hist.scores[season - 1];
    if (!prev || !Object.keys(prev).length) {
      cats.push({ key: "ascent", needsHistory: 1, nominees: [] });
    } else {
      const firstTitle = (p) => {
        const big = (p.titles || []).filter((t) => t && (t.k === "major_champion" || t.k === "worlds_champion"));
        return big.some((t) => t.y === year) && !big.some((t) => t.y < year);
      };
      const rising = world
        .filter((r) => prev[r.p.id] != null)
        .map((r) => {
          const bonus = firstTitle(r.p) ? FIRST_TITLE_BONUS : 0;
          return { r, delta: r.world - prev[r.p.id] + bonus, from: prev[r.p.id], bonus };
        })
        .sort((a, b) => b.delta - a.delta || a.r.p.id - b.r.p.id)
        .slice(0, NOMINEES);
      cats.push({
        key: "ascent",
        nominees: rising.map((x) => nominee(x.r, x.delta, { from: round1(x.from), to: round1(x.r.world), ...(x.bonus ? { ft: 1 } : null) })),
      });
    }
  }

  // Regional MVPs: one per region, the regions with the most games first
  {
    const regions = [];
    for (const [rid, name] of regionName) {
      const inRegion = rows.filter((r) => r.rid === rid && r.okRegion);
      if (!inRegion.length) continue;
      regions.push({
        id: rid,
        name,
        games: inRegion.reduce((n, r) => n + r.gp, 0),
        nominees: best(inRegion, (r) => r.region).map((r) => nominee(r, r.region)),
      });
    }
    regions.sort((a, b) => b.games - a.games || String(a.name).localeCompare(String(b.name)));
    cats.push({ key: "regional", regions: regions.map(({ games, ...r }) => r) });
  }

  // Golden Savior / Playmaker / Striker: per game
  for (const key of ["savior", "playmaker", "striker"]) {
    const stat = CAT[key].rate;
    cats.push({ key, nominees: best(world, (r) => r.rates[stat]).map((r) => nominee(r, r.form, { r: round2(r.rates[stat]) })) });
  }

  // Wheel d'Or: the best player in the world
  cats.push({ key: "wheel", nominees: best(world, (r) => r.world).map((r) => nominee(r, r.world)) });

  // winners
  const awards = [];
  const award = (c, n, region) =>
    awards.push({ s: season, y: year, c, p: n.p ?? null, n: n.n, t: n.t, tm: n.tm, ...(region ? { r: region } : null), ...(n.u ? { u: 1 } : null) });
  for (const c of cats) {
    if (c.key === "squad") {
      const w = c.nominees[0];
      if (w) awards.push({ s: season, y: year, c: "squad", p: null, n: w.tn, t: w.t, tm: w.tm, ...(w.u ? { u: 1 } : null) });
    } else if (c.key === "regional") {
      for (const rg of c.regions) if (rg.nominees[0]) award("regional", rg.nominees[0], rg.id);
    } else if (c.nominees && c.nominees[0]) {
      award(c.key, c.nominees[0]);
    }
  }

  // Super Wheel d'Or: every tenth season, the most honours of the decade
  let superWheel = null;
  if (season > 0 && season % 10 === 0) {
    const board = decadeBoard((hist.awards || []).concat(awards), season - 9, season);
    const top = board[0];
    if (top) {
      const p = g.playerById(state, top.p);
      const tid = p && p.teamId >= 0 ? p.teamId : top.t;
      superWheel = { p: top.p, n: p ? p.name : top.n, t: tid, ...teamLabel(tid), v: top.pts, from: season - 9, ...(p && p.isUser ? { u: 1 } : null) };
      awards.push({ s: season, y: year, c: "superwheel", p: superWheel.p, n: superWheel.n, t: superWheel.t, tm: superWheel.tm, ...(superWheel.u ? { u: 1 } : null) });
      cats.push({ key: "superwheel", nominees: board.slice(0, NOMINEES).map((row, i) => (i === 0 ? superWheel : { p: row.p, n: row.n, t: row.t, tm: row.tm, v: row.pts })) });
    }
  }

  const scores = {};
  for (const r of rows) scores[r.p.id] = round1(r.world);

  return {
    ceremony: { season, year, date: state.currentDate || null, events: res.counted.events, cats },
    awards,
    scores,
  };
}

// ------------------------------------------------------------------ rankings

/** Honour points per player in a range of seasons (Super Wheel d'Or itself not counted). */
function decadeBoard(awards, from, to) {
  const rows = new Map();
  for (const a of awards || []) {
    if (!a || a.p == null || a.c === "superwheel" || a.c === "squad") continue;
    if (a.s < from || a.s > to) continue;
    const w = (CAT[a.c] && CAT[a.c].weight) || 0;
    if (!w) continue;
    const row = rows.get(a.p) || { p: a.p, n: a.n, t: a.t, tm: a.tm, pts: 0, wins: {} };
    row.n = a.n || row.n;
    if (a.t != null) row.t = a.t;
    if (a.tm) row.tm = a.tm;
    row.pts += w;
    row.wins[a.c] = (row.wins[a.c] || 0) + 1;
    if (a.u) row.u = 1;
    rows.set(a.p, row);
  }
  return [...rows.values()].sort((a, b) => b.pts - a.pts || a.p - b.p);
}

/**
 * All-time rankings, the race for the Super Wheel d'Or of the current decade, and records.
 * @param {any[]} awards @param {number} season the current season
 */
function rankings(awards, season) {
  const list = (awards || []).filter(Boolean);
  const players = new Map();
  for (const a of list) {
    if (a.p == null) continue;
    const w = (CAT[a.c] && CAT[a.c].weight) || 0;
    const row = players.get(a.p) || { p: a.p, n: a.n, t: a.t, tm: a.tm, pts: 0, wins: {}, total: 0 };
    row.n = a.n || row.n;
    if (a.t != null) row.t = a.t;
    if (a.tm) row.tm = a.tm;
    row.pts += w;
    row.total++;
    row.wins[a.c] = (row.wins[a.c] || 0) + 1;
    if (a.u) row.u = 1;
    players.set(a.p, row);
  }
  const allTime = [...players.values()].sort((a, b) => b.pts - a.pts || b.total - a.total || a.p - b.p);

  const teams = new Map();
  for (const a of list) {
    if (a.c !== "squad") continue;
    const row = teams.get(a.t) || { t: a.t, n: a.n, tm: a.tm, wins: 0 };
    row.wins++;
    row.n = a.n || row.n;
    if (a.u) row.u = 1;
    teams.set(a.t, row);
  }

  const cur = Math.max(1, num(season) || 1);
  const start = Math.floor((cur - 1) / 10) * 10 + 1;
  const end = start + 9;
  const most = (key) => {
    const best = allTime.filter((r) => key(r) > 0).sort((a, b) => key(b) - key(a) || b.pts - a.pts)[0];
    return best ? { p: best.p, n: best.n, tm: best.tm, v: key(best) } : null;
  };
  return {
    allTime,
    squads: [...teams.values()].sort((a, b) => b.wins - a.wins || String(a.n).localeCompare(String(b.n))),
    decade: { start, end, season: cur, rows: decadeBoard(list, start, end) },
    records: {
      wheel: most((r) => r.wins.wheel || 0),
      golden: most((r) => (r.wins.striker || 0) + (r.wins.playmaker || 0) + (r.wins.savior || 0)),
      total: most((r) => r.total),
    },
  };
}

/** Keep the store small: old ceremonies keep only their winners. */
function trimCeremony(c) {
  if (!c || !Array.isArray(c.cats)) return c;
  return {
    ...c,
    trimmed: 1,
    cats: c.cats.map((cat) =>
      cat.regions ? { ...cat, regions: cat.regions.map((r) => ({ ...r, nominees: r.nominees.slice(0, 1) })) } : { ...cat, nominees: (cat.nominees || []).slice(0, 1) }
    ),
  };
}

module.exports = {
  CATEGORIES,
  CAT,
  TITLES,
  RESULT_POINTS,
  eventClass,
  seasonEvents,
  formScore,
  computeSeason,
  decadeBoard,
  rankings,
  trimCeremony,
  makeEnv,
};
