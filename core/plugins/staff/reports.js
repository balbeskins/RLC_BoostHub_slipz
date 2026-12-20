"use strict";

/**
 * The staff's mails: the data analyst's monthly report and opponent report, the financial director's finance
 * report. Pure functions over the career state (nothing is written); main.js sends what they return.
 * Every text comes as { title, body } in one language; the body is plain lines. With o.t (ctx.t from main.js)
 * the texts go through it (other languages from the language packs), else "de" or "en" by o.lang (tests).
 * Dates and month names stay in o.lang ("de" or "en").
 */

const num = (x) => Number(x) || 0;
const fill = (s, vars) => (vars ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in vars && vars[k] != null ? String(vars[k]) : m)) : String(s));
/** the texts of one report: T(de, en, vars) through o.t (ctx.t) if there is one, else by o.lang */
const textsOf = (o) => (de, en, vars) => (typeof o.t === "function" ? o.t({ de, en }, vars) : fill(o.lang === "de" ? de : en, vars));

function teamOf(state, id) {
  return (state.teams || []).find((t) => t && t.id === id) || null;
}
function playerOf(state, id) {
  return (state.players || []).find((p) => p && p.id === id) || null;
}
const isOwn = (state, f) => !!f && (f.homeId === state.userTeamId || f.awayId === state.userTeamId);
const started = (f) => !!f.played || (Array.isArray(f.games) && f.games.length > 0) || num(f.homeWins) + num(f.awayWins) > 0;
const exact = (p) => (p.ratingExact == null ? num(p.rating) : num(p.ratingExact));

/** "2026-03-14" -> "14.03." (de) or "Mar 14" (en) */
function shortDate(iso, lang) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  if (!m) return String(iso || "");
  if (lang === "de") return `${m[3]}.${m[2]}.`;
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${months[Number(m[2]) - 1]} ${Number(m[3])}`;
}

/** the user's side of a played series: { opp, won, score } */
function resultOf(state, f) {
  const home = f.homeId === state.userTeamId;
  const ours = home ? num(f.homeWins) : num(f.awayWins);
  const theirs = home ? num(f.awayWins) : num(f.homeWins);
  return { opp: teamOf(state, home ? f.awayId : f.homeId), won: ours > theirs, draw: ours === theirs, score: `${ours}-${theirs}` };
}

/** the three a team plays with: its lineup, else its best three */
function lineupOf(state, team) {
  if (!team) return [];
  const ids = Array.isArray(team.lineup) && team.lineup.length ? team.lineup : (team.playerIds || []).slice();
  const list = ids.map((id) => playerOf(state, id)).filter((p) => p && !p.retired);
  if (Array.isArray(team.lineup) && team.lineup.length) return list.slice(0, 3);
  return list.sort((a, b) => exact(b) - exact(a)).slice(0, 3);
}
const avg = (list, f) => (list.length ? list.reduce((s, x) => s + f(x), 0) / list.length : 0);
const fmt1 = (x) => (Math.round(x * 10) / 10).toFixed(1);
const signed = (x) => (x > 0 ? `+${x}` : String(x));

/** played series of the user's club between two dates (from inclusive, to exclusive), oldest first */
function ownSeries(state, from, to) {
  return (state.fixtures || [])
    .filter((f) => f && isOwn(state, f) && started(f) && f.played && String(f.date) >= from && String(f.date) < to)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : num(a.id) - num(b.id)));
}

/**
 * The data analyst's monthly report for the month that just ended.
 * @param {any} state
 * @param {{ from: string, to: string, lang: string, monthName: string, t?: (text: any, vars?: any) => string }} o
 */
function monthlyReport(state, o) {
  const lang = o.lang;
  const T = textsOf(o);
  const team = teamOf(state, state.userTeamId);
  const lines = [];
  const series = ownSeries(state, o.from, o.to);
  const wins = series.filter((f) => resultOf(state, f).won).length;
  const losses = series.filter((f) => {
    const r = resultOf(state, f);
    return !r.won && !r.draw;
  }).length;

  lines.push(T("RESULTATE ({n} Serien: {wins} Siege, {losses} Niederlagen)", "RESULTS ({n} series: {wins} won, {losses} lost)", { n: series.length, wins, losses }));
  if (!series.length) lines.push(T("Keine Serie gespielt.", "No series played."));
  for (const f of series.slice(-8)) {
    const r = resultOf(state, f);
    lines.push(T("{date}  {res} {score}  gegen {opp}", "{date}  {res} {score}  vs {opp}", { date: shortDate(f.date, lang), res: r.won ? "W" : r.draw ? "D" : "L", score: r.score, opp: r.opp ? r.opp.name : "?" }));
  }

  const squad = team ? (team.playerIds || []).map((id) => playerOf(state, id)).filter((p) => p && !p.retired) : [];
  const games = (p) => num(p.season && p.season.games);
  const score = (p) => {
    const s = p.season || {};
    return num(s.goals) * 1 + num(s.assists) * 0.7 + num(s.saves) * 0.6 + num(s.mvps) * 3;
  };
  const best = squad.filter((p) => games(p) > 0).sort((a, b) => score(b) / games(b) - score(a) / games(a)).slice(0, 3);
  lines.push("", T("BESTE SPIELER DER SAISON", "BEST PLAYERS THIS SEASON"));
  if (!best.length) lines.push(T("Noch keine Spiele in dieser Saison.", "No games this season yet."));
  for (const p of best) {
    const s = p.season || {};
    lines.push(
      T(
        "{name}: {goals} Tore, {assists} Vorlagen, {saves} Paraden, {mvps} MVP in {games} Spielen",
        "{name}: {goals} goals, {assists} assists, {saves} saves, {mvps} MVP in {games} games",
        { name: p.name, goals: num(s.goals), assists: num(s.assists), saves: num(s.saves), mvps: num(s.mvps), games: games(p) }
      )
    );
  }

  const watch = [];
  for (const p of squad) {
    if (p.absence && p.absence.until && String(p.absence.until) >= String(state.currentDate)) {
      watch.push(T("{name} fällt aus bis {date}.", "{name} is out until {date}.", { name: p.name, date: shortDate(p.absence.until, lang) }));
    }
    if (num(p.form) <= -2) watch.push(T("{name} ist schwach in Form ({form}).", "{name} is out of form ({form}).", { name: p.name, form: signed(num(p.form)) }));
    if (p.morale != null && num(p.morale) < 45) watch.push(T("{name} ist unzufrieden (Moral {morale}).", "{name} is unhappy (morale {morale}).", { name: p.name, morale: Math.round(num(p.morale)) }));
    if (p.contractSeasons != null && num(p.contractSeasons) <= 1 && !p.isUser) watch.push(T("Der Vertrag von {name} läuft nach dieser Saison aus.", "{name}'s contract ends after this season.", { name: p.name }));
  }
  lines.push("", T("BAUSTELLEN", "THINGS TO WATCH"));
  if (!watch.length) lines.push(T("Nichts Auffälliges.", "Nothing stands out."));
  lines.push(...watch.slice(0, 8));

  return {
    title: T("Analyse: dein {month}", "Analysis: your {month}", { month: o.monthName }),
    body: lines.join("\n"),
  };
}

/** the next series of the user's club that has not started, from a date on (inclusive) up to a last date */
function nextSeries(state, from, until) {
  return (
    (state.fixtures || [])
      .filter((f) => f && f.id != null && isOwn(state, f) && !started(f) && String(f.date) >= from && String(f.date) <= until && teamOf(state, f.homeId) && teamOf(state, f.awayId))
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : num(a.id) - num(b.id)))[0] || null
  );
}

/**
 * The data analyst's report on the next opponent.
 * @param {any} state
 * @param {any} f the fixture
 * @param {{ lang: string, deep: boolean, styleOf?: (p: any) => string | null, t?: (text: any, vars?: any) => string }} o
 */
function opponentReport(state, f, o) {
  const lang = o.lang;
  const T = textsOf(o);
  const mine = teamOf(state, state.userTeamId);
  const opp = teamOf(state, f.homeId === state.userTeamId ? f.awayId : f.homeId);
  const ours = lineupOf(state, mine);
  const theirs = lineupOf(state, opp);
  const lines = [];
  const rOurs = avg(ours, exact);
  const rTheirs = avg(theirs, exact);
  const gap = Math.round((rOurs - rTheirs) * 10) / 10;

  lines.push(T("{opp} am {date}, Best of {bo}", "{opp} on {date}, best of {bo}", { opp: opp ? opp.name : "?", date: shortDate(f.date, lang), bo: num(f.bestOf) || 1 }));
  lines.push(
    T("Stärke: wir {ours}, sie {theirs} ({gap})", "Strength: us {ours}, them {theirs} ({gap})", { ours: fmt1(rOurs), theirs: fmt1(rTheirs), gap: `${gap >= 0 ? "+" : ""}${fmt1(gap)}` })
  );
  lines.push(
    gap >= 3
      ? T("Wir sind klar Favorit.", "We are clear favourites.")
      : gap <= -3
        ? T("Sie sind klar Favorit: ein Sieg wäre eine Überraschung.", "They are clear favourites: a win would be an upset.")
        : T("Ausgeglichen: Tagesform entscheidet.", "Even: the form on the day decides.")
  );

  lines.push("", T("IHRE SPIELER", "THEIR PLAYERS"));
  const top = theirs.slice().sort((a, b) => exact(b) - exact(a))[0];
  for (const p of theirs) {
    const style = o.deep && typeof o.styleOf === "function" ? o.styleOf(p) : null;
    const s = p.season || {};
    lines.push(
      T("{name}: Wertung {rating}, Form {form}, {goals} Tore in {games} Spielen{style}{best}", "{name}: rating {rating}, form {form}, {goals} goals in {games} games{style}{best}", {
        name: p.name,
        rating: Math.floor(exact(p)),
        form: signed(num(p.form)),
        goals: num(s.goals),
        games: num(s.games),
        style: style ? T(", Stil {style}", ", style {style}", { style }) : "",
        best: p === top ? T(" (ihr Bester)", " (their best)") : "",
      })
    );
  }

  // their last five series
  const theirSeries = (state.fixtures || [])
    .filter((x) => x && x.played && opp && (x.homeId === opp.id || x.awayId === opp.id) && String(x.date) < String(f.date))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : num(b.id) - num(a.id)))
    .slice(0, 5);
  lines.push("", T("IHRE LETZTEN SERIEN", "THEIR LAST SERIES"));
  if (!theirSeries.length) lines.push(T("Noch keine in diesem Spielstand.", "None in this save yet."));
  for (const x of theirSeries) {
    const home = x.homeId === opp.id;
    const a = home ? num(x.homeWins) : num(x.awayWins);
    const b = home ? num(x.awayWins) : num(x.homeWins);
    const other = teamOf(state, home ? x.awayId : x.homeId);
    lines.push(T("{date}  {res} {score}  gegen {opp}", "{date}  {res} {score}  vs {opp}", { date: shortDate(x.date, lang), res: a > b ? "W" : a < b ? "L" : "D", score: `${a}-${b}`, opp: other ? other.name : "?" }));
  }

  if (o.deep && opp) {
    const h2h = (state.fixtures || []).filter((x) => x && x.played && isOwn(state, x) && (x.homeId === opp.id || x.awayId === opp.id));
    const w = h2h.filter((x) => resultOf(state, x).won).length;
    const l = h2h.filter((x) => {
      const r = resultOf(state, x);
      return !r.won && !r.draw;
    }).length;
    lines.push("", T("DIREKTVERGLEICH", "HEAD TO HEAD"));
    lines.push(h2h.length ? T("{w} Siege, {l} Niederlagen in {n} Serien", "{w} won, {l} lost in {n} series", { w, l, n: h2h.length }) : T("Erstes Duell in diesem Spielstand.", "First meeting in this save."));
  }

  return { title: T("Gegner-Analyse: {opp}", "Opponent report: {opp}", { opp: opp ? opp.name : "?" }), body: lines.join("\n") };
}

/**
 * The financial director's report: the club ledger of the month that just ended.
 * @param {any} state
 * @param {{ from: string, to: string, lang: string, monthName: string, money: (x: number) => string, wageRoom: number, t?: (text: any, vars?: any) => string }} o
 */
function financeReport(state, o) {
  const T = textsOf(o);
  const team = teamOf(state, state.userTeamId);
  const rows = (state.ledger || []).filter((r) => r && String(r.date) >= o.from && String(r.date) < o.to && Number.isFinite(Number(r.amount)));
  const income = rows.filter((r) => num(r.amount) > 0).reduce((s, r) => s + num(r.amount), 0);
  const spent = rows.filter((r) => num(r.amount) < 0).reduce((s, r) => s - num(r.amount), 0);
  const byKind = new Map();
  for (const r of rows) {
    const k = String(r.kind || "other");
    byKind.set(k, num(byKind.get(k)) + num(r.amount));
  }
  const lines = [
    T("Einnahmen: {money}", "Income: {money}", { money: o.money(income) }),
    T("Ausgaben: {money}", "Spending: {money}", { money: o.money(spent) }),
    T("Bilanz: {money}", "Balance: {money}", { money: `${income - spent >= 0 ? "+" : "−"}${o.money(Math.abs(income - spent))}` }),
    "",
    T("Im Budget: {money}", "In the bank: {money}", { money: o.money(num(team && team.budget)) }),
    T("Spielraum Löhne: {money}", "Wage room: {money}", { money: o.money(o.wageRoom) }),
  ];
  const kinds = [...byKind.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6);
  if (kinds.length) {
    lines.push("", T("GRÖSSTE POSTEN", "BIGGEST ITEMS"));
    for (const [k, v] of kinds) lines.push(`${k}: ${v >= 0 ? "+" : "−"}${o.money(Math.abs(v))}`);
  }
  if (o.wageRoom < 0) lines.push("", T("Achtung: Die Löhne liegen über dem Lohnbudget.", "Careful: wages are above the wage budget."));
  else if (income - spent < 0 && num(team && team.budget) < spent * 3) lines.push("", T("Achtung: Das Budget reicht bei diesem Tempo nur noch wenige Monate.", "Careful: at this rate the budget lasts only a few more months."));
  return { title: T("Finanzbericht {month}", "Finance report {month}", { month: o.monthName }), body: lines.join("\n") };
}

const MONTHS = {
  de: ["Januar", "Februar", "März", "April", "Mai", "Juni", "Juli", "August", "September", "Oktober", "November", "Dezember"],
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
};
/** "2026-03" -> "März 2026" */
function monthName(ym, lang) {
  const m = /^(\d{4})-(\d{2})/.exec(String(ym || ""));
  if (!m) return String(ym || "");
  return `${(MONTHS[lang] || MONTHS.en)[Number(m[2]) - 1]} ${m[1]}`;
}

module.exports = { monthlyReport, opponentReport, financeReport, nextSeries, ownSeries, lineupOf, shortDate, monthName };
