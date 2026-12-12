"use strict";

/**
 * Club business (manager careers): buildings the club buys once and that earn every week.
 *
 *  - Fanshop (club store): weekly sales, more with more followers and with series won that week
 *  - Stream-Studio: weekly money plus new followers for the club and its players, more in weeks with matches
 *  - Bootcamp: clubs of your region ask to rent it the week before a LAN (Major, World Championship),
 *    the higher they are in the RLCS ranking the more they pay; you answer by mail or on the page
 *
 * Buildings belong to the club that bought them (a manager who changes club starts without, and finds them
 * again when coming back). Money goes into the club's budget and into the game's ledger.
 *
 * Pure logic; the game's functions come in as `g` (main.js) so it can be tested with a made-up career.
 *
 * data (in the save): { clubs: { "<teamId>": { store, studio, bootcamp } }, nextId, imported }
 */

const BUILDINGS = {
  store: { price: 200000, ledger: "sponsor", payback: 56 },
  studio: { price: 140000, ledger: "media", payback: 64 },
  bootcamp: { price: 320000, ledger: "facility" },
};
const KEYS = Object.keys(BUILDINGS);
const RENT_MIN = 12000;
const RENT_MAX = 45000;
const LAN_KINDS = ["major", "worlds"];
const ASK_DAYS = 13; // the mail comes this many days before the LAN
const STAY_FROM = 8; // the stay: from 8 to 2 days before the LAN
const STAY_TO = 2;
const MAX_OFFERS_KEPT = 30;
const AWAY_DAYS = 60; // longer without a game day at this club: the manager was elsewhere

function defaults() {
  return { clubs: {}, nextId: 1, imported: false };
}

const teamOf = (state, id) => (state.teams || []).find((t) => t && t.id === id) || null;
const playerOf = (state, id) => (state.players || []).find((p) => p && p.id === id) || null;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round100 = (v) => Math.round(v / 100) * 100;

function dayNo(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5) : 0;
}
function addDays(iso, n) {
  return new Date((dayNo(iso) + n) * 864e5).toISOString().slice(0, 10);
}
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

/** the buildings of a club (created empty) */
function clubBox(data, teamId) {
  const k = String(teamId);
  if (!data.clubs[k]) data.clubs[k] = { store: null, studio: null, bootcamp: null };
  return data.clubs[k];
}

/** money of the career's economy: prices are in "real" money, older saves use a bigger scale */
function priceOf(key, g, state) {
  return BUILDINGS[key].price * (g.moneyScale ? g.moneyScale(state) : 1);
}

// ------------------------------------------------------------------ weekly income

function medianFollowers(state) {
  const f = (state.teams || []).map((t) => Math.max(0, (t && t.followers) || 0)).filter((x) => x > 0).sort((a, b) => a - b);
  return f.length ? f[f.length >> 1] : 1;
}
/** a well-followed club sells more (0.75x .. 1.3x of a club with the median following) */
function fanFactor(state, team) {
  const F = Math.max(1, (team && team.followers) || 0);
  const M = Math.max(1, medianFollowers(state));
  return clamp(1 + 0.18 * Math.log10(F / M), 0.75, 1.3);
}

/** the club's series between two days (after `from`, up to `to`): played and won */
function seriesIn(state, from, to) {
  const id = state.userTeamId;
  let played = 0;
  let won = 0;
  for (const f of state.fixtures || []) {
    if (!f || !f.played || (f.homeId !== id && f.awayId !== id)) continue;
    if (!(f.date > from && f.date <= to)) continue;
    played++;
    let home = 0;
    let away = 0;
    for (const x of f.games || []) {
      if (x.homeGoals > x.awayGoals) home++;
      else if (x.awayGoals > x.homeGoals) away++;
    }
    if ((f.homeId === id && home > away) || (f.awayId === id && away > home)) won++;
  }
  return { played, won };
}

/** what a building brings in one week */
function weekly(state, g, key, team, week, opts = {}) {
  const pct = (Number(opts.incomeScale) || 100) / 100;
  const b = BUILDINGS[key];
  const base = (priceOf(key, g, state) / b.payback) * fanFactor(state, team) * pct;
  if (key === "store") return { money: round100(base * (1 + 0.05 * Math.min(4, week.won || 0))) };
  const boost = 1 + 0.1 * Math.min(5, week.played || 0);
  const out = { money: round100(base * (1 + 0.04 * Math.min(5, week.played || 0))) };
  if (opts.studioFollowers !== false) {
    out.club = Math.round(Math.max(120, ((team && team.followers) || 0) * 0.002) * boost);
    out.player = 0.003 * boost;
  } else {
    out.club = 0;
    out.player = 0;
  }
  return out;
}

function payWeek(state, g, key, rec, team, from, to, opts) {
  const week = seriesIn(state, from, to);
  const w = weekly(state, g, key, team, week, opts);
  if (w.money) {
    team.budget = (team.budget || 0) + w.money;
    g.ledger(state, team, BUILDINGS[key].ledger, w.money, g.text(key === "store" ? "ledger-store" : "ledger-studio"));
  }
  rec.earned = (rec.earned || 0) + (w.money || 0);
  let gained = 0;
  if (key === "studio" && (w.club || w.player)) {
    team.followers = Math.max(0, team.followers || 0) + (w.club || 0);
    for (const id of team.playerIds || []) {
      const p = playerOf(state, id);
      if (!p || p.retired) continue;
      const add = Math.max(5, Math.round(Math.max(0, p.followers || 0) * w.player));
      p.followers = Math.max(0, p.followers || 0) + add;
      gained += add;
    }
    rec.followers = (rec.followers || 0) + (w.club || 0);
    rec.playerFollowers = (rec.playerFollowers || 0) + gained;
  }
  rec.weeks = (rec.weeks || 0) + 1;
  rec.last = { date: to, money: w.money || 0, club: w.club || 0, matches: week.played, won: week.won };
}

// ------------------------------------------------------------------ bootcamp rentals

function lans(state) {
  return (state.events || [])
    .filter((e) => e && LAN_KINDS.includes(e.kind) && e.startDate)
    .map((e) => ({ key: `s${state.season}:e${e.id}`, name: e.name, startDate: e.startDate, event: e }))
    .sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
}
const points = (state, id) => Math.max(0, Number((state.ranking || {})[id]) || 0);

/** the higher in the RLCS ranking, the more a club pays for a week */
function rentPrice(state, g, teamId, opts = {}) {
  const top = Math.max(1, ...(state.teams || []).filter((t) => t && !t.national).map((t) => points(state, t.id)));
  const share = Math.min(1, points(state, teamId) / top);
  const pct = (Number(opts.incomeScale) || 100) / 100;
  const v = (RENT_MIN + (RENT_MAX - RENT_MIN) * share) * pct;
  return Math.round(v / 500) * 500 * (g.moneyScale ? g.moneyScale(state) : 1);
}

/** clubs of your region going to that LAN (its field once drawn, else the best ranked) */
function renters(state, lan) {
  const me = teamOf(state, state.userTeamId);
  if (!me) return [];
  const field = lan.event && Array.isArray(lan.event.field) && lan.event.field.length ? lan.event.field : null;
  let ids;
  if (field) ids = field.filter((id) => (teamOf(state, id) || {}).region === me.region);
  else
    ids = (state.teams || [])
      .filter((t) => t && !t.national && t.region === me.region)
      .sort((a, b) => points(state, b.id) - points(state, a.id) || a.id - b.id)
      .slice(0, 6)
      .map((t) => t.id);
  return ids.filter((id) => id !== state.userTeamId);
}
const rentedThisSeason = (state, rec) => (rec.rentals || []).filter((r) => r.season === state.season).length;

function bootcampTick(state, data, g, rec, opts) {
  rec.offers = rec.offers || [];
  rec.rentals = rec.rentals || [];
  rec.seen = rec.seen || {};
  for (const o of rec.offers) {
    if (o.status === "open" && state.currentDate >= o.from) {
      o.status = "expired";
      g.closeMail(state, o.id);
    }
  }
  const max = opts.bootcampPerSeason == null ? 3 : Number(opts.bootcampPerSeason);
  if (rentedThisSeason(state, rec) + rec.offers.filter((o) => o.status === "open").length >= max) return null;
  let made = null;
  for (const lan of lans(state)) {
    const from = addDays(lan.startDate, -STAY_FROM);
    const to = addDays(lan.startDate, -STAY_TO);
    const ask = addDays(lan.startDate, -ASK_DAYS);
    // (a bootcamp bought after the usual day still gets asked, as long as the stay has not begun)
    if (rec.seen[lan.key] || state.currentDate < ask || state.currentDate >= from) continue;
    rec.seen[lan.key] = true;
    const ids = renters(state, lan);
    if (!ids.length) continue;
    const rand = chance(`club-business:${lan.key}:${state.userTeamId}`);
    const weights = ids.map((id) => 1 + points(state, id));
    let r = rand() * weights.reduce((a, b) => a + b, 0);
    let pick = ids[0];
    for (let i = 0; i < ids.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        pick = ids[i];
        break;
      }
    }
    const t = teamOf(state, pick);
    made = { id: data.nextId++, teamId: pick, team: t ? t.name : "?", lan: lan.name, from, to, price: rentPrice(state, g, pick, opts), season: state.season, status: "open", date: state.currentDate };
    rec.offers.push(made);
    if (opts.mails !== false) g.mail(state, "rent", { club: made.team, from: g.date(from), to: g.date(to), event: lan.name, money: g.money(made.price) }, made.id);
    break; // one request a day at most
  }
  if (rec.offers.length > MAX_OFFERS_KEPT) rec.offers = rec.offers.slice(-MAX_OFFERS_KEPT);
  return made;
}

// ------------------------------------------------------------------ day, buy, answer

/** after every game day */
function tick(state, data, g, opts = {}) {
  if (!state || state.mode === "player" || state.sacked) return;
  const team = teamOf(state, state.userTeamId);
  if (!team) return;
  const box = data.clubs[String(team.id)];
  if (!box) return;
  // back at a club after managing elsewhere: the weeks away are not yours to collect
  const away = box.at && dayNo(state.currentDate) - dayNo(box.at) > AWAY_DAYS;
  box.at = state.currentDate;
  for (const key of ["store", "studio"]) {
    const rec = box[key];
    if (!rec || !rec.since) continue;
    if (away) rec.paidTo = addDays(state.currentDate, -((dayNo(state.currentDate) - dayNo(rec.paidTo || rec.since)) % 7));
    let guard = 0;
    while (addDays(rec.paidTo || rec.since, 7) <= state.currentDate && guard++ < 104) {
      const from = rec.paidTo || rec.since;
      const to = addDays(from, 7);
      payWeek(state, g, key, rec, team, from, to, opts);
      rec.paidTo = to;
    }
  }
  if (box.bootcamp && box.bootcamp.since) bootcampTick(state, data, g, box.bootcamp, opts);
}

function buy(state, data, g, key) {
  if (!state) return { ok: false, error: "no-career" };
  if (state.mode === "player") return { ok: false, error: "manager-only" };
  if (!BUILDINGS[key]) return { ok: false, error: "unknown" };
  const team = teamOf(state, state.userTeamId);
  if (!team) return { ok: false, error: "no-club" };
  const box = clubBox(data, team.id);
  if (box[key]) return { ok: false, error: "owned" };
  const cost = priceOf(key, g, state);
  if ((team.budget || 0) < cost) return { ok: false, error: "money", cost };
  team.budget -= cost;
  g.ledger(state, team, "facility", -cost, g.text("name-" + key));
  box[key] = { since: state.currentDate, paidTo: state.currentDate, paid: cost, earned: 0, weeks: 0 };
  box.at = state.currentDate;
  if (key === "bootcamp") Object.assign(box[key], { offers: [], rentals: [], seen: {} });
  g.mail(state, "built-" + key, {});
  return { ok: true, key, cost };
}

function answer(state, data, g, id, yes, opts = {}) {
  const team = teamOf(state, state.userTeamId);
  const rec = team && data.clubs[String(team.id)] && data.clubs[String(team.id)].bootcamp;
  if (!rec) return { ok: false, error: "no-bootcamp" };
  const o = (rec.offers || []).find((x) => x.id === Number(id));
  if (!o || o.status !== "open") return { ok: false, error: "closed" };
  if (!yes) {
    o.status = "declined";
    g.closeMail(state, o.id);
    return { ok: true, declined: true };
  }
  const max = opts.bootcampPerSeason == null ? 3 : Number(opts.bootcampPerSeason);
  if (rentedThisSeason(state, rec) >= max) return { ok: false, error: "full", max };
  o.status = "accepted";
  g.closeMail(state, o.id);
  rec.rentals.push({ season: state.season, teamId: o.teamId, team: o.team, lan: o.lan, from: o.from, to: o.to, price: o.price });
  if (rec.rentals.length > 40) rec.rentals = rec.rentals.slice(-40);
  team.budget = (team.budget || 0) + o.price;
  rec.earned = (rec.earned || 0) + o.price;
  g.ledger(state, team, "facility", o.price, g.text("ledger-rent", { club: o.team }));
  return { ok: true, price: o.price };
}

/** what the page and the mails show */
function view(state, data, g, opts = {}) {
  const team = teamOf(state, state.userTeamId);
  if (!team || state.mode === "player") return null;
  const box = data.clubs[String(team.id)] || {};
  const none = { played: 0, won: 0 };
  const buildings = KEYS.map((key) => {
    const rec = box[key] || null;
    const price = priceOf(key, g, state);
    const base = { key, price, owned: !!rec, since: rec ? rec.since : null, earned: rec ? rec.earned || 0 : 0, affordable: !rec && (team.budget || 0) >= price };
    if (key === "bootcamp") {
      const region = (state.teams || []).filter((x) => x && !x.national && x.region === team.region && x.id !== team.id).sort((a, b) => points(state, b.id) - points(state, a.id) || a.id - b.id);
      const next = lans(state).find((l) => !(rec && rec.seen && rec.seen[l.key]) && addDays(l.startDate, -STAY_FROM) > state.currentDate);
      return {
        ...base,
        perSeason: opts.bootcampPerSeason == null ? 3 : Number(opts.bootcampPerSeason),
        used: rec ? rentedThisSeason(state, rec) : 0,
        max: rentPrice(state, g, region[0] ? region[0].id : -1, opts) || 0,
        best: region[0] ? { team: region[0].name, price: rentPrice(state, g, region[0].id, opts) } : null,
        low: region.length ? { team: region[region.length - 1].name, price: rentPrice(state, g, region[region.length - 1].id, opts) } : null,
        next: next ? { name: next.name, date: addDays(next.startDate, -ASK_DAYS) } : null,
        offers: rec ? (rec.offers || []).filter((o) => o.status === "open").map((o) => ({ ...o })) : [],
        rentals: rec ? (rec.rentals || []).slice(-10).reverse() : [],
      };
    }
    const quiet = weekly(state, g, key, team, none, opts);
    const busy = weekly(state, g, key, team, { played: 2, won: 2 }, opts);
    return {
      ...base,
      weeks: rec ? rec.weeks || 0 : 0,
      followers: rec ? rec.followers || 0 : 0,
      playerFollowers: rec ? rec.playerFollowers || 0 : 0,
      last: rec ? rec.last || null : null,
      est: { money: quiet.money, moneyBusy: busy.money, club: quiet.club || 0, clubBusy: busy.club || 0, player: quiet.player || 0 },
    };
  });
  const week = buildings.filter((b) => b.owned && b.est).reduce((n, b) => n + b.est.money, 0);
  return {
    club: team.name,
    budget: team.budget || 0,
    followers: team.followers || 0,
    week,
    earned: buildings.reduce((n, b) => n + (b.earned || 0), 0),
    requests: (buildings.find((b) => b.key === "bootcamp") || {}).offers || [],
    buildings,
  };
}

/** Old saves of the Addon Manager "club-business" addon: take over what was built (read only). */
function importOld(state, data) {
  const old = state && state.rlcBiz;
  if (!old || typeof old !== "object") return 0;
  let n = 0;
  for (const key of KEYS) {
    const r = old[key];
    if (!r || !r.since || r.teamId == null) continue;
    const box = clubBox(data, r.teamId);
    if (box[key]) continue;
    const rec = { since: r.since, paidTo: r.paidTo || r.since, paid: r.paid || 0, earned: r.earned || 0, weeks: r.weeks || 0 };
    if (key === "studio") Object.assign(rec, { followers: r.followers || 0, playerFollowers: r.playerFollowers || 0 });
    if (key === "bootcamp") {
      rec.offers = [];
      rec.rentals = Array.isArray(r.rentals) ? r.rentals.map((x) => ({ season: x.season, teamId: x.teamId, team: x.team, lan: x.lan, from: x.from, to: x.to, price: x.price })) : [];
      rec.seen = { ...(r.seen || {}) };
    }
    box[key] = rec;
    if (!box.at || rec.paidTo > box.at) box.at = rec.paidTo; // weeks long past are not paid again
    n++;
  }
  return n;
}

module.exports = { defaults, tick, buy, answer, view, importOld, weekly, rentPrice, renters, lans, seriesIn, fanFactor, BUILDINGS, KEYS, addDays };
