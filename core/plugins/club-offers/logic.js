"use strict";

/**
 * Club offers for managers: other clubs offer you their job during the transfer windows.
 *
 *  - a reputation (0..1, on the same scale as the clubs' strength in the world) grows over seasons:
 *    finishing k-th in your region counts like the k-th strongest club of that region;
 *    Majors and the World Championship add to it, winning them adds a lot
 *  - how many clubs call depends on this season (place in the region against the board target, titles)
 *  - clubs are at most one level above yours; world-class clubs only call after a Major or Worlds title
 *    this season or the last one; clubs that just won one do not look for a manager
 *  - offers arrive one by one by mail, each stands for a few days
 *  - sacked: clubs near the bottom of the table offer a new start straight away
 *
 * Pure logic on the career state; everything the game has to do is passed in as `g` (see main.js),
 * so it can be tested with a made-up career.
 *
 * data (in the save):
 *   offers   open offers
 *   nextId   id of the next offer
 *   window   key of the transfer window the plan belongs to ("<season>:<kind>")
 *   plan     { dates: [day an offer arrives], released, closesOn }
 *   rep      { value, season, cur, at, bigWin, champs: [{ id, s }] }
 *   sackDone offers after the sacking were made
 *   history  [{ date, season, fromId, from, toId, to, reason, fromRegion, toRegion }]
 */

const LEVELS = [0.2, 0.45, 0.7, 0.9]; // bottom | small | mid-table | big | world-class
const MAX_HISTORY = 40;

function defaults() {
  return { offers: [], nextId: 1, window: null, plan: null, rep: null, sackDone: false, history: [], imported: false };
}

const levelOf = (pct) => LEVELS.filter((x) => pct >= x).length;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const teamOf = (state, id) => (state.teams || []).find((t) => t && t.id === id) || null;
const playerOf = (state, id) => (state.players || []).find((p) => p && p.id === id) || null;
const regionName = (state, id) => ((state.regions || []).find((r) => r.id === id) || {}).name || String(id || "").toUpperCase();

// ------------------------------------------------------------------ dates and chance

function dayNo(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : 0;
}
function addDays(iso, n) {
  return new Date((dayNo(iso) + n) * 864e5).toISOString().slice(0, 10);
}
const daysBetween = (a, b) => dayNo(b) - dayNo(a);

/** the same numbers for the same day and club: offers do not change when a save is loaded again */
function chance(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let x = h >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 4294967296;
  };
}

// ------------------------------------------------------------------ clubs

/** every club with a squad, weakest first, with its place in the world (pct 0..1) */
function strengthTable(state, g) {
  const rows = [];
  for (const t of state.teams || []) {
    if (!t || t.national || !t.region || !Array.isArray(t.playerIds) || t.playerIds.length < 3) continue;
    let s = null;
    try {
      s = g.strength(state, t);
    } catch (e) {
      s = null;
    }
    if (!Number.isFinite(s)) continue;
    rows.push({ id: t.id, team: t, s });
  }
  rows.sort((a, b) => a.s - b.s || a.id - b.id);
  rows.forEach((r, i) => (r.pct = rows.length > 1 ? i / (rows.length - 1) : 0.5));
  return rows;
}

/** place of a club among the clubs of its region, by ranking points (last season's if none yet) */
function regionPlace(state, team) {
  const cur = state.ranking || {};
  const any = Object.values(cur).some((v) => Number(v) > 0);
  const ranking = any ? cur : (state.lastSeason && state.lastSeason.ranking) || cur;
  const pts = (id) => Number(ranking[id]) || 0;
  const mates = (state.teams || []).filter((t) => t && !t.national && t.region === team.region);
  mates.sort((a, b) => pts(b.id) - pts(a.id) || a.id - b.id);
  return { pos: mates.findIndex((t) => t.id === team.id) + 1, n: mates.length, played: any };
}

function boardTarget(state, g, n) {
  const t = Number(state.boardTarget) || 0;
  if (t) return t;
  try {
    return g.boardTarget(state) || Math.ceil(n / 2);
  } catch (e) {
    return Math.ceil(n / 2);
  }
}

/** how the season goes, -1 (bad) .. 1 (great): drives how many clubs call */
function performance(state, g) {
  const me = teamOf(state, state.userTeamId);
  if (!me) return 0;
  const r = regionPlace(state, me);
  const target = boardTarget(state, g, r.n);
  let p = (target - r.pos) / Math.max(2, r.n * 0.25);
  for (const e of state.events || []) {
    if (!e || e.championId !== me.id) continue;
    p += e.kind === "worlds" ? 0.7 : e.kind === "major" ? 0.45 : 0.2;
  }
  return clamp(p, -1, 1);
}

function userGames(state, g) {
  const mine = (state.fixtures || []).filter((f) => f && (g.isUserFixture ? g.isUserFixture(state, f) : f.homeId === state.userTeamId || f.awayId === state.userTeamId));
  return { all: mine.length, played: mine.filter((f) => f.played).length };
}
const progress = (state, g) => {
  const x = userGames(state, g);
  return x.all ? x.played / x.all : 0;
};

/** no offers before the manager has played a single game (the window at the start of a career) */
function tooEarly(state, g) {
  if ((state.seasonHistory || []).length) return false;
  return userGames(state, g).played === 0;
}

// ------------------------------------------------------------------ reputation

function repOf(state, data) {
  if (!data.rep) data.rep = { value: null, season: state.season, cur: null, at: null, bigWin: null, champs: [] };
  return data.rep;
}

/** this season so far, on the clubs' 0..1 scale */
function seasonScore(state, table, myId) {
  const me = teamOf(state, myId);
  if (!me) return null;
  const place = regionPlace(state, me);
  if (!place.played) return null;
  const strongest = table.filter((r) => r.team.region === me.region).sort((a, b) => b.pct - a.pct);
  if (!strongest.length) return null;
  const k = clamp(Math.round(((place.pos - 1) / Math.max(1, place.n - 1)) * (strongest.length - 1)), 0, strongest.length - 1);
  let s = strongest[k].pct;
  const target = Number(state.boardTarget) || 0;
  if (target && place.pos <= target) s += 0.02;
  let opens = 0;
  for (const e of state.events || []) {
    if (!e) continue;
    const won = e.stage === "done" && e.championId === myId;
    const went = Array.isArray(e.field) && e.field.includes(myId);
    if (e.kind === "worlds") s += won ? 0.2 : went ? 0.05 : 0;
    else if (e.kind === "major") s += won ? 0.12 : went ? 0.02 : 0;
    else if (won) opens++;
  }
  s += Math.min(0.04, opens * 0.01);
  return clamp(s, 0, 1);
}

/**
 * Keep the reputation up to date: a new season folds the last one in, champions of Majors and Worlds are noted,
 * the current season is measured (at most once a week unless `force`).
 */
function updateRep(state, data, g, force, table) {
  const rep = repOf(state, data);
  const me = teamOf(state, state.userTeamId);
  if (!me) return rep;
  if (rep.season !== state.season) {
    if (rep.cur != null && rep.value != null) rep.value = 0.6 * rep.value + 0.4 * rep.cur;
    rep.season = state.season;
    rep.cur = null;
    rep.at = null;
  }
  if (!force && rep.at && daysBetween(rep.at, state.currentDate) < 7 && rep.value != null) return rep;
  const all = table || strengthTable(state, g);
  if (rep.value == null) {
    const mine = all.find((r) => r.id === me.id);
    rep.value = mine ? mine.pct : 0.5;
  }
  for (const e of state.events || []) {
    if (!e || e.stage !== "done" || e.championId == null || (e.kind !== "major" && e.kind !== "worlds")) continue;
    if (!rep.champs.some((c) => c.id === e.championId && c.s === state.season)) rep.champs.push({ id: e.championId, s: state.season });
    if (e.championId === me.id) rep.bigWin = state.season;
  }
  rep.champs = rep.champs.filter((c) => state.season - c.s <= 1);
  if (progress(state, g) > 0) rep.cur = seasonScore(state, all, me.id);
  rep.at = state.currentDate;
  return rep;
}

/** the reputation clubs see right now: past seasons plus what was played of this one */
function liveRep(state, data, g, table) {
  const rep = updateRep(state, data, g, true, table);
  const w = Math.min(0.5, progress(state, g));
  return rep.cur == null ? rep.value : rep.value * (1 - w) + rep.cur * w;
}

// ------------------------------------------------------------------ offers

const AMOUNT = { few: -1, normal: 0, many: 1 };

function planWindow(state, data, g, w, opts) {
  const me = teamOf(state, state.userTeamId);
  const rand = chance(`club-offers:plan:${state.currentDate}:${me ? me.id : 0}`);
  const table = strengthTable(state, g);
  const perf = performance(state, g);
  const rep = liveRep(state, data, g, table);
  const mine = table.find((r) => r.id === (me && me.id));
  let count = perf >= 0.5 ? 3 : perf >= 0.1 ? 2 : perf >= -0.35 ? 1 : 0;
  if (mine && rep < mine.pct - 0.1) count -= 1; // clubs think less of you than of your club
  if (count > 0 && rand() < 0.2) count -= 1;
  count = clamp(count + (AMOUNT[opts.amount] || 0), 0, 4);
  const len = Math.max(4, w.closesOn ? daysBetween(state.currentDate, w.closesOn) : 28);
  const dates = [];
  for (let i = 0; i < count; i++) {
    const slot = len / count;
    const off = clamp(Math.round(slot * i + 1 + rand() * Math.max(1, slot - 2)), 1, Math.max(1, len - 2));
    dates.push(addDays(state.currentDate, off));
  }
  dates.sort();
  return { dates, released: 0, perf: Math.round(perf * 100) / 100, rep, closesOn: w.closesOn || addDays(state.currentDate, len) };
}

/** clubs that may call: not much smaller than yours, at most one level above, no fresh champions */
function candidates(state, data, table, mine, opts) {
  const rep = repOf(state, data);
  const myLevel = levelOf(mine ? mine.pct : 0.5);
  let top = Math.min(4, myLevel + 1);
  const bigWinner = rep.bigWin != null && state.season - rep.bigWin <= 1;
  if (opts.bigClubsNeedTitle !== false && !bigWinner) top = Math.min(top, 3);
  const champs = new Set((rep.champs || []).map((c) => c.id));
  const floor = (mine ? mine.pct : 0.5) - 0.15;
  return table.filter((r) => r.id !== state.userTeamId && !champs.has(r.id) && levelOf(r.pct) <= top && r.pct >= floor);
}

function pickFrom(rand, rows, taken) {
  const pool = rows.filter((r) => !taken.has(r.id));
  return pool.length ? pool[Math.floor(rand() * pool.length)] : null;
}

function makeOffer(state, data, g, row, why, expires) {
  const t = row.team;
  let lineup = [];
  try {
    lineup = (g.lineup ? g.lineup(state, t) : t.playerIds.slice(0, 3)).map((id) => playerOf(state, id)).filter(Boolean).map((p) => p.name);
  } catch (e) {
    lineup = [];
  }
  const place = regionPlace(state, t);
  return {
    id: data.nextId++,
    clubId: t.id,
    name: t.name,
    region: t.region,
    regionName: regionName(state, t.region),
    level: levelOf(row.pct),
    budget: Math.round(t.budget || 0),
    wageBudget: Math.round(t.wageBudget || 0),
    regionPos: place.pos,
    regionN: place.n,
    lineup,
    why,
    date: state.currentDate,
    expires: expires || null,
  };
}

function releaseOffer(state, data, g, opts) {
  const plan = data.plan;
  const me = teamOf(state, state.userTeamId);
  if (!me || !plan) return null;
  const rand = chance(`club-offers:offer:${state.currentDate}:${me.id}:${plan.released}`);
  const table = strengthTable(state, g);
  const mine = table.find((r) => r.id === me.id);
  const rep = plan.rep != null ? plan.rep : liveRep(state, data, g, table);
  const rows = candidates(state, data, table, mine, opts);
  const aim = clamp(rep + (rand() - 0.5) * 0.12, 0, 1);
  const taken = new Set(data.offers.map((o) => o.clubId).concat(plan.offered || []));
  let row = null;
  for (let w = 0.05; w <= 0.3001 && !row; w += 0.05) row = pickFrom(rand, rows.filter((r) => Math.abs(r.pct - aim) <= w), taken);
  if (!row) return null;
  const up = mine ? row.pct - mine.pct : 0;
  const why = up > 0.1 ? "step-up" : up > -0.05 ? "noticed" : "project";
  const days = clamp(Math.round(Number(opts.offerDays) || 8), 3, 21);
  let expires = addDays(state.currentDate, days - 1 + Math.floor(rand() * 3));
  if (plan.closesOn && expires > plan.closesOn) expires = plan.closesOn;
  const offer = makeOffer(state, data, g, row, why, expires);
  data.offers.push(offer);
  plan.offered = (plan.offered || []).concat([row.id]);
  const n = Math.max(1, daysBetween(state.currentDate, expires));
  g.mail(state, "offer", {
    club: offer.name,
    region: offer.regionName,
    why,
    budget: g.money(offer.budget),
    wage: g.money(offer.wageBudget),
    n,
  });
  return offer;
}

/** Sacked: clubs near the bottom offer a new start, from different regions if possible. */
function sackOffers(state, data, g) {
  const me = teamOf(state, state.userTeamId);
  if (!me) return [];
  const rand = chance(`club-offers:sacked:${state.currentDate}:${me.id}`);
  const rows = strengthTable(state, g).filter((r) => r.id !== me.id);
  let low = rows.filter((r) => r.pct <= 0.3);
  if (low.length < 3) low = rows.slice(0, Math.max(3, Math.ceil(rows.length * 0.3)));
  const used = new Set();
  const list = [];
  while (list.length < 3) {
    const regions = new Set(list.map((o) => o.region));
    const row = pickFrom(rand, low.filter((r) => !regions.has(r.team.region)), used) || pickFrom(rand, low, used);
    if (!row) break;
    used.add(row.id);
    list.push(makeOffer(state, data, g, row, "restart", null));
  }
  data.offers = list;
  data.plan = null;
  if (list.length) g.mail(state, "sacked", { n: list.length });
  return list;
}

/**
 * Once per game day (after the game moved on).
 * @param {{ enabled?: boolean, sackOffers?: boolean, amount?: string, offerDays?: number, bigClubsNeedTitle?: boolean }} opts
 */
function tick(state, data, g, opts = {}) {
  if (!state || state.mode === "player") return;
  if (state.sacked) {
    if (!data.sackDone && opts.sackOffers !== false) {
      data.sackDone = true;
      sackOffers(state, data, g);
    }
    return;
  }
  data.sackDone = false;
  try {
    updateRep(state, data, g, false);
  } catch (e) {
    /* reputation waits for the next day */
  }
  const w = g.transferWindow(state);
  if (!w || !w.open || opts.enabled === false) {
    data.offers = [];
    data.plan = null;
    data.window = w && w.open ? `${state.season}:${w.kind}` : null;
    return;
  }
  data.offers = data.offers.filter((o) => !o.expires || o.expires >= state.currentDate);
  const key = `${state.season}:${w.kind}`;
  if (data.window !== key) {
    data.window = key;
    data.offers = [];
    data.plan = tooEarly(state, g) ? { dates: [], released: 0, closesOn: w.closesOn || null } : planWindow(state, data, g, w, opts);
  }
  const plan = data.plan;
  if (!plan) return;
  while (plan.released < plan.dates.length && plan.dates[plan.released] <= state.currentDate) {
    releaseOffer(state, data, g, opts);
    plan.released++;
  }
}

// ------------------------------------------------------------------ answers

const LIVE_OUT = ["pending", "countered", "agreed", "awaiting_player", "talks"];
const LIVE_IN = ["pending", "countered", "agreed"];

/** Take the job: the club, its region, its board, its squad. Your player comes with you. */
function accept(state, data, g, offerId) {
  if (!state) return { ok: false, error: "no-career" };
  if (state.mode === "player") return { ok: false, error: "manager-only" };
  if (state.pendingMatch != null) return { ok: false, error: "match" };
  const offer = data.offers.find((o) => o.id === Number(offerId));
  if (!offer) return { ok: false, error: "gone" };
  const old = teamOf(state, state.userTeamId);
  const neu = teamOf(state, offer.clubId);
  if (!old || !neu) return { ok: false, error: "club" };
  const wasSacked = !!state.sacked;
  const oldRegion = state.userRegion;

  const me = playerOf(state, state.userPlayerId);
  if (me && !me.retired && me.teamId === old.id) {
    if (g.ROSTER_MAX && (neu.playerIds || []).length >= g.ROSTER_MAX) {
      let keep = [];
      try {
        keep = g.lineup(state, neu);
      } catch (e) {
        keep = [];
      }
      const out = neu.playerIds
        .map((id) => playerOf(state, id))
        .filter((p) => p && !keep.includes(p.id))
        .sort((a, b) => g.rating(a) - g.rating(b))[0];
      if (out) g.transfer(state, out, neu, null);
    }
    g.transfer(state, me, old, neu);
  }

  state.userTeamId = neu.id;
  if (neu.region && neu.region !== oldRegion) {
    try {
      g.moveRegion(state, neu.region);
    } catch (e) {
      /* below */
    }
    if (state.userRegion !== neu.region) state.userRegion = neu.region;
  }
  state.strikes = 0;
  state.boardPressure = 0;
  state.sacked = false;
  state.sackedReason = "";
  if (g.TRUST_START != null) state.trust = g.TRUST_START;
  try {
    state.boardTarget = g.boardTarget(state);
  } catch (e) {
    /* keep */
  }
  try {
    state.boardExpect = g.boardExpect(state);
  } catch (e) {
    /* keep */
  }
  state.seasonStart = { budget: neu.budget || 0, followers: neu.followers || 0 };
  if ("userKit" in state) state.userKit = null;
  state.negotiations = {};
  state.pendingDeals = [];
  for (const o of state.offersOut || []) if (o && LIVE_OUT.includes(o.status)) o.status = "withdrawn";
  for (const o of state.offersIn || []) if (o && LIVE_IN.includes(o.status)) o.status = "withdrawn";
  if (state.training && Array.isArray(state.training.slots)) state.training.slots = state.training.slots.map(() => ({ pid: 0 }));

  data.offers = [];
  if (data.plan) data.plan.released = data.plan.dates.length; // no more offers in this window
  data.sackDone = false;
  const move = {
    date: state.currentDate,
    season: state.season,
    fromId: old.id,
    from: old.name,
    toId: neu.id,
    to: neu.name,
    reason: wasSacked ? "sacked" : "offer",
    fromRegion: oldRegion || old.region || null,
    toRegion: neu.region || null,
  };
  data.history.push(move);
  if (data.history.length > MAX_HISTORY) data.history.splice(0, data.history.length - MAX_HISTORY);
  g.mail(state, "welcome", {
    old: old.name,
    club: neu.name,
    region: regionName(state, neu.region),
    budget: g.money(neu.budget || 0),
    wage: g.money(neu.wageBudget || 0),
    target: state.boardTarget || "?",
  });
  return { ok: true, club: neu.name, move };
}

/** Say no to one offer, or (id null) to all of them for the rest of the window. */
function decline(state, data, offerId) {
  if (offerId == null) {
    data.offers = [];
    if (data.plan) data.plan.released = data.plan.dates.length;
  } else data.offers = data.offers.filter((o) => o.id !== Number(offerId));
  return { ok: true };
}

/** What the window shows (cheap: no strength table). */
function view(state, data, g) {
  const me = teamOf(state, state.userTeamId);
  let w = null;
  try {
    w = g && g.transferWindow ? g.transferWindow(state) : null;
  } catch (e) {
    w = null;
  }
  const rep = data.rep;
  const value = rep && rep.value != null ? rep.value : null;
  return {
    club: me ? me.name : null,
    sacked: !!state.sacked,
    offers: data.offers.map((o) => ({ ...o })),
    rep: value == null ? null : { value: Math.round(value * 1000) / 1000, level: levelOf(value), season: rep.cur == null ? null : Math.round(rep.cur * 1000) / 1000, bigWin: rep.bigWin },
    window: w ? { open: !!w.open, kind: w.kind || null, closesOn: w.closesOn || null, nextOpens: w.nextOpens || null } : null,
    history: data.history.slice(-12).reverse(),
  };
}

/** Old saves of the Addon Manager "club-offers" addon: take its reputation and history (read only). */
function importOld(state, data) {
  const old = state && state.rlcJobs;
  if (!old || typeof old !== "object") return false;
  let any = false;
  if (old.rep && old.rep.value != null && !data.rep) {
    data.rep = { value: Number(old.rep.value) || 0.5, season: old.rep.season || state.season, cur: null, at: null, bigWin: old.rep.bigWin ?? null, champs: Array.isArray(old.rep.champs) ? old.rep.champs.map((c) => ({ id: c.id, s: c.s })) : [] };
    any = true;
  }
  if (Array.isArray(old.history) && !data.history.length) {
    data.history = old.history.slice(-MAX_HISTORY).map((h) => ({
      date: h.date,
      season: h.season,
      fromId: h.fromId,
      from: h.from,
      toId: h.toId,
      to: h.to,
      reason: h.sacked ? "sacked" : "offer",
      fromRegion: h.fromRegion || null,
      toRegion: h.toRegion || null,
    }));
    any = any || data.history.length > 0;
  }
  return any;
}

module.exports = {
  defaults,
  tick,
  accept,
  decline,
  view,
  importOld,
  strengthTable,
  performance,
  seasonScore,
  updateRep,
  liveRep,
  candidates,
  sackOffers,
  planWindow,
  levelOf,
  addDays,
  chance,
  LEVELS,
};
