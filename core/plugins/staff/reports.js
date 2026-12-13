"use strict";

/**
 * The staff's mails: the data analyst's monthly report and opponent report, the financial director's finance
 * report. Pure functions over the career state (nothing is written); main.js sends what they return.
 * Every text comes as { title, body } in one language ("de" or "en"); the body is plain lines.
 */

const num = (x) => Number(x) || 0;
const T = (lang, de, en) => (lang === "de" ? de : en);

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
 * @param {{ from: string, to: string, lang: string, monthName: string }} o
 */
function monthlyReport(state, o) {
  const lang = o.lang;
  const team = teamOf(state, state.userTeamId);
  const lines = [];
  const series = ownSeries(state, o.from, o.to);
  const wins = series.filter((f) => resultOf(state, f).won).length;
  const losses = series.filter((f) => {
    const r = resultOf(state, f);
    return !r.won && !r.draw;
  }).length;

  lines.push(T(lang, `RESULTATE (${series.length} Serien: ${wins} Siege, ${losses} Niederlagen)`, `RESULTS (${series.length} series: ${wins} won, ${losses} lost)`));
  if (!series.length) lines.push(T(lang, "Keine Serie gespielt.", "No series played."));
  for (const f of series.slice(-8)) {
    const r = resultOf(state, f);
    lines.push(`${shortDate(f.date, lang)}  ${r.won ? "W" : r.draw ? "D" : "L"} ${r.score}  ${T(lang, "gegen", "vs")} ${r.opp ? r.opp.name : "?"}`);
  }

  const squad = team ? (team.playerIds || []).map((id) => playerOf(state, id)).filter((p) => p && !p.retired) : [];
  const games = (p) => num(p.season && p.season.games);
  const score = (p) => {
    const s = p.season || {};
    return num(s.goals) * 1 + num(s.assists) * 0.7 + num(s.saves) * 0.6 + num(s.mvps) * 3;
  };
  const best = squad.filter((p) => games(p) > 0).sort((a, b) => score(b) / games(b) - score(a) / games(a)).slice(0, 3);
  lines.push("", T(lang, "BESTE SPIELER DER SAISON", "BEST PLAYERS THIS SEASON"));
  if (!best.length) lines.push(T(lang, "Noch keine Spiele in dieser Saison.", "No games this season yet."));
  for (const p of best) {
    const s = p.season || {};
    lines.push(
      T(
        lang,
        `${p.name}: ${num(s.goals)} Tore, ${num(s.assists)} Vorlagen, ${num(s.saves)} Paraden, ${num(s.mvps)} MVP in ${games(p)} Spielen`,
        `${p.name}: ${num(s.goals)} goals, ${num(s.assists)} assists, ${num(s.saves)} saves, ${num(s.mvps)} MVP in ${games(p)} games`
      )
    );
  }

  const watch = [];
  for (const p of squad) {
    if (p.absence && p.absence.until && String(p.absence.until) >= String(state.currentDate)) {
      watch.push(T(lang, `${p.name} fällt aus bis ${shortDate(p.absence.until, lang)}.`, `${p.name} is out until ${shortDate(p.absence.until, lang)}.`));
    }
    if (num(p.form) <= -2) watch.push(T(lang, `${p.name} ist schwach in Form (${signed(num(p.form))}).`, `${p.name} is out of form (${signed(num(p.form))}).`));
    if (p.morale != null && num(p.morale) < 45) watch.push(T(lang, `${p.name} ist unzufrieden (Moral ${Math.round(num(p.morale))}).`, `${p.name} is unhappy (morale ${Math.round(num(p.morale))}).`));
    if (p.contractSeasons != null && num(p.contractSeasons) <= 1 && !p.isUser) watch.push(T(lang, `Der Vertrag von ${p.name} läuft nach dieser Saison aus.`, `${p.name}'s contract ends after this season.`));
  }
  lines.push("", T(lang, "BAUSTELLEN", "THINGS TO WATCH"));
  if (!watch.length) lines.push(T(lang, "Nichts Auffälliges.", "Nothing stands out."));
  lines.push(...watch.slice(0, 8));

  return {
    title: T(lang, `Analyse: dein ${o.monthName}`, `Analysis: your ${o.monthName}`),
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
 * @param {{ lang: string, deep: boolean, styleOf?: (p: any) => string | null }} o
 */
function opponentReport(state, f, o) {
  const lang = o.lang;
  const mine = teamOf(state, state.userTeamId);
  const opp = teamOf(state, f.homeId === state.userTeamId ? f.awayId : f.homeId);
  const ours = lineupOf(state, mine);
  const theirs = lineupOf(state, opp);
  const lines = [];
  const rOurs = avg(ours, exact);
  const rTheirs = avg(theirs, exact);
  const gap = Math.round((rOurs - rTheirs) * 10) / 10;

  lines.push(T(lang, `${opp ? opp.name : "?"} am ${shortDate(f.date, lang)}, Best of ${num(f.bestOf) || 1}`, `${opp ? opp.name : "?"} on ${shortDate(f.date, lang)}, best of ${num(f.bestOf) || 1}`));
  lines.push(
    T(
      lang,
      `Stärke: wir ${fmt1(rOurs)}, sie ${fmt1(rTheirs)} (${gap >= 0 ? "+" : ""}${fmt1(gap)})`,
      `Strength: us ${fmt1(rOurs)}, them ${fmt1(rTheirs)} (${gap >= 0 ? "+" : ""}${fmt1(gap)})`
    )
  );
  lines.push(
    gap >= 3
      ? T(lang, "Wir sind klar Favorit.", "We are clear favourites.")
      : gap <= -3
        ? T(lang, "Sie sind klar Favorit: ein Sieg wäre eine Überraschung.", "They are clear favourites: a win would be an upset.")
        : T(lang, "Ausgeglichen: Tagesform entscheidet.", "Even: the form on the day decides.")
  );

  lines.push("", T(lang, "IHRE SPIELER", "THEIR PLAYERS"));
  const top = theirs.slice().sort((a, b) => exact(b) - exact(a))[0];
  for (const p of theirs) {
    const style = o.deep && typeof o.styleOf === "function" ? o.styleOf(p) : null;
    const s = p.season || {};
    lines.push(
      T(
        lang,
        `${p.name}: Wertung ${Math.floor(exact(p))}, Form ${signed(num(p.form))}, ${num(s.goals)} Tore in ${num(s.games)} Spielen${style ? `, Stil ${style}` : ""}${p === top ? " (ihr Bester)" : ""}`,
        `${p.name}: rating ${Math.floor(exact(p))}, form ${signed(num(p.form))}, ${num(s.goals)} goals in ${num(s.games)} games${style ? `, style ${style}` : ""}${p === top ? " (their best)" : ""}`
      )
    );
  }

  // their last five series
  const theirSeries = (state.fixtures || [])
    .filter((x) => x && x.played && opp && (x.homeId === opp.id || x.awayId === opp.id) && String(x.date) < String(f.date))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : num(b.id) - num(a.id)))
    .slice(0, 5);
  lines.push("", T(lang, "IHRE LETZTEN SERIEN", "THEIR LAST SERIES"));
  if (!theirSeries.length) lines.push(T(lang, "Noch keine in diesem Spielstand.", "None in this save yet."));
  for (const x of theirSeries) {
    const home = x.homeId === opp.id;
    const a = home ? num(x.homeWins) : num(x.awayWins);
    const b = home ? num(x.awayWins) : num(x.homeWins);
    const other = teamOf(state, home ? x.awayId : x.homeId);
    lines.push(`${shortDate(x.date, lang)}  ${a > b ? "W" : a < b ? "L" : "D"} ${a}-${b}  ${T(lang, "gegen", "vs")} ${other ? other.name : "?"}`);
  }

  if (o.deep && opp) {
    const h2h = (state.fixtures || []).filter((x) => x && x.played && isOwn(state, x) && (x.homeId === opp.id || x.awayId === opp.id));
    const w = h2h.filter((x) => resultOf(state, x).won).length;
    const l = h2h.filter((x) => {
      const r = resultOf(state, x);
      return !r.won && !r.draw;
    }).length;
    lines.push("", T(lang, "DIREKTVERGLEICH", "HEAD TO HEAD"));
    lines.push(h2h.length ? T(lang, `${w} Siege, ${l} Niederlagen in ${h2h.length} Serien`, `${w} won, ${l} lost in ${h2h.length} series`) : T(lang, "Erstes Duell in diesem Spielstand.", "First meeting in this save."));
  }

  return { title: T(lang, `Gegner-Analyse: ${opp ? opp.name : "?"}`, `Opponent report: ${opp ? opp.name : "?"}`), body: lines.join("\n") };
}

/**
 * The financial director's report: the club ledger of the month that just ended.
 * @param {any} state
 * @param {{ from: string, to: string, lang: string, monthName: string, money: (x: number) => string, wageRoom: number }} o
 */
function financeReport(state, o) {
  const lang = o.lang;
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
    T(lang, `Einnahmen: ${o.money(income)}`, `Income: ${o.money(income)}`),
    T(lang, `Ausgaben: ${o.money(spent)}`, `Spending: ${o.money(spent)}`),
    T(lang, `Bilanz: ${income - spent >= 0 ? "+" : "−"}${o.money(Math.abs(income - spent))}`, `Balance: ${income - spent >= 0 ? "+" : "−"}${o.money(Math.abs(income - spent))}`),
    "",
    T(lang, `Im Budget: ${o.money(num(team && team.budget))}`, `In the bank: ${o.money(num(team && team.budget))}`),
    T(lang, `Spielraum Löhne: ${o.money(o.wageRoom)}`, `Wage room: ${o.money(o.wageRoom)}`),
  ];
  const kinds = [...byKind.entries()].sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, 6);
  if (kinds.length) {
    lines.push("", T(lang, "GRÖSSTE POSTEN", "BIGGEST ITEMS"));
    for (const [k, v] of kinds) lines.push(`${k}: ${v >= 0 ? "+" : "−"}${o.money(Math.abs(v))}`);
  }
  if (o.wageRoom < 0) lines.push("", T(lang, "Achtung: Die Löhne liegen über dem Lohnbudget.", "Careful: wages are above the wage budget."));
  else if (income - spent < 0 && num(team && team.budget) < spent * 3) lines.push("", T(lang, "Achtung: Das Budget reicht bei diesem Tempo nur noch wenige Monate.", "Careful: at this rate the budget lasts only a few more months."));
  return { title: T(lang, `Finanzbericht ${o.monthName}`, `Finance report ${o.monthName}`), body: lines.join("\n") };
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
