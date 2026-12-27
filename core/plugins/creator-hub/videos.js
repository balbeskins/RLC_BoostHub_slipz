"use strict";

/**
 * Creator hub: YouTube videos. Pure functions (main.js builds the facts from the game, the tests call these directly).
 *
 * A video is made from a preset ("My latest games", "Champion run", "Tutorial: …") or with an own title. Each preset
 * needs something that really happened (a series in the last two weeks, a title in the last month …); main.js
 * collects those facts. On upload the video gets its expected lifetime views (subscribers, the preset, how good and
 * how fresh the moment is, a fair amount of luck); the views then come in day by day, most in the first days,
 * tutorials and setup videos keep coming for weeks. Likes, comments and new subscribers follow the views.
 *
 * Like on real YouTube a video can flop (barely shown) or, rarely, go viral (the algorithm pushes it for days),
 * more likely for a big moment (a title, an overtime winner, a famous pro across the table). Likes, dislikes and
 * the mood of the comments follow how good and how controversial the video is. The comments are about what really
 * happened in it (aboutOf) and the creator can heart, pin or answer them. A collab adds the partner's audience.
 */

const T = require("./texts");

/**
 * The presets. careers: who can make them; rate: views per subscriber over the video's life; cat: the comment kind;
 * evergreen: views keep coming for longer; pick: the user chooses one thing (a mechanic, a rival, a player).
 */
const PRESETS = [
  { id: "recent", careers: ["player", "manager"], rate: 0.2, cat: "gameplay", icon: "play" },
  { id: "title", careers: ["player", "manager"], rate: 0.65, cat: "champion", icon: "trophy" },
  { id: "mvp", careers: ["player"], rate: 0.32, cat: "gameplay", icon: "star" },
  { id: "tutorial", careers: ["player"], rate: 0.24, cat: "tutorial", icon: "target", evergreen: true, pick: "mechanic" },
  { id: "rival", careers: ["player"], rate: 0.36, cat: "gameplay", icon: "chat", pick: "rival" },
  { id: "gameplay", careers: ["player"], rate: 0.16, cat: "gameplay", icon: "play" },
  { id: "ranked", careers: ["player"], rate: 0.16, cat: "gameplay", icon: "medal" },
  { id: "vlog", careers: ["player", "manager"], rate: 0.18, cat: "vlog", icon: "calendar" },
  { id: "roster", careers: ["manager"], rate: 0.2, cat: "vlog", icon: "users", pick: "player" },
  { id: "setup", careers: ["player"], rate: 0.14, cat: "question", icon: "gear", evergreen: true },
  { id: "qa", careers: ["player", "manager"], rate: 0.12, cat: "question", icon: "chat" },
  { id: "custom", careers: ["player", "manager"], rate: 0.15, cat: "gameplay", icon: "play" },
  // Road to Pro only (road: shown while on the road, the signing for a month after it): more views than a vlog
  { id: "roadTrial", careers: ["player"], rate: 0.3, cat: "vlog", icon: "target", road: true },
  { id: "roadOffer", careers: ["player"], rate: 0.36, cat: "vlog", icon: "medal", road: true },
  { id: "roadSigned", careers: ["player"], rate: 0.5, cat: "champion", icon: "trophy", road: true },
];
/** the Road to Pro history entries each road preset is about (road-to-pro's service: history) */
const ROAD_KINDS = { roadTrial: ["trial-passed", "trial-failed"], roadOffer: ["trial-passed"], roadSigned: ["signed"] };
const ROAD_DAYS = 30;
const PRESET = Object.fromEntries(PRESETS.map((p) => [p.id, p]));

/** mechanics for tutorials; level: how hard (a weak player's tutorial convinces less) */
const MECHANICS = [
  { id: "speedflip", de: "Speedflip", en: "Speedflip", level: 55 },
  { id: "halfflip", de: "Half Flip", en: "Half Flip", level: 40 },
  { id: "wavedash", de: "Wavedash", en: "Wavedash", level: 50 },
  { id: "airdribble", de: "Air Dribble", en: "Air Dribble", level: 65 },
  { id: "ceiling", de: "Ceiling Shot", en: "Ceiling Shot", level: 70 },
  { id: "flipreset", de: "Flip Reset", en: "Flip Reset", level: 82 },
  { id: "musty", de: "Musty Flick", en: "Musty Flick", level: 75 },
  { id: "rotation", de: "Rotation in 3v3", en: "3v3 Rotation", level: 45 },
  { id: "saves", de: "Saves wie ein Pro", en: "Saving like a pro", level: 55 },
  { id: "kickoff", de: "Kickoffs gewinnen", en: "Winning kickoffs", level: 50 },
];

/** the presets' names and what they need, for the picker */
const NAMES = {
  recent: { de: "Meine letzten Games", en: "My latest games", club: { de: "Matchday-Highlights", en: "Matchday highlights" } },
  title: { de: "Champion-Run", en: "Champion run" },
  mvp: { de: "MVP-Highlights", en: "MVP highlights" },
  tutorial: { de: "Tutorial", en: "Tutorial" },
  rival: { de: "Ich gegen meinen Rivalen", en: "Me vs my rival" },
  gameplay: { de: "Gameplay", en: "Gameplay" },
  ranked: { de: "Ranked-Grind", en: "Ranked grind" },
  vlog: { de: "Event-Vlog", en: "Event vlog" },
  roster: { de: "Spieler-Porträt", en: "Player portrait" },
  setup: { de: "Settings & Kamera", en: "Settings & camera" },
  qa: { de: "Q&A mit der Community", en: "Community Q&A" },
  custom: { de: "Eigenes Video", en: "Your own video" },
  roadTrial: { de: "Mein Probetraining", en: "My trial" },
  roadOffer: { de: "Mein erstes Angebot", en: "My first offer" },
  roadSigned: { de: "Ich bin Pro", en: "I went pro" },
};
const NEEDS = {
  recent: { de: "Braucht eine gespielte Serie in den letzten 14 Tagen.", en: "Needs a series played in the last 14 days." },
  title: { de: "Braucht einen Titel in den letzten 30 Tagen.", en: "Needs a title won in the last 30 days." },
  mvp: { de: "Braucht eine MVP-Auszeichnung in den letzten 30 Tagen.", en: "Needs an MVP award in the last 30 days." },
  rival: { de: "Braucht einen Rivalen.", en: "Needs a rival." },
  ranked: { de: "Braucht einen Ranked-Rang (Plugin Ranked).", en: "Needs a ranked rank (Ranked plugin)." },
  vlog: { de: "Braucht ein Event, an dem dein Team gerade spielt oder vor Kurzem gespielt hat.", en: "Needs an event your team plays now or played lately." },
  roster: { de: "Braucht Spieler im Kader.", en: "Needs players in the squad." },
  roadTrial: { de: "Braucht ein Probetraining in den letzten 30 Tagen (Road to Pro).", en: "Needs a trial in the last 30 days (Road to Pro)." },
  roadOffer: { de: "Braucht ein Vertragsangebot in den letzten 30 Tagen (Road to Pro).", en: "Needs a contract offer in the last 30 days (Road to Pro)." },
  roadSigned: { de: "Braucht deine Unterschrift bei einem Club in den letzten 30 Tagen (Road to Pro).", en: "Needs your signing with a club in the last 30 days (Road to Pro)." },
};

/** titles: several per preset, {vars} filled from the facts */
const TITLES = {
  recent: {
    de: ["{me} vs {opp}: alle Highlights ({score})", "So lief es gegen {opp} 🔥", "{wins} Siege aus {n} Serien – meine letzten Games", "Gegen {opp} ging es richtig ab"],
    en: ["{me} vs {opp}: all the highlights ({score})", "How it went against {opp} 🔥", "{wins} wins from {n} series – my latest games", "It got wild against {opp}"],
  },
  recentClub: {
    de: ["Matchday: {team} vs {opp} ({score})", "Alle Tore gegen {opp}", "{team} in Form: {wins} aus {n}"],
    en: ["Matchday: {team} vs {opp} ({score})", "Every goal against {opp}", "{team} on form: {wins} from {n}"],
  },
  title: {
    de: ["{event} CHAMPIONS 🏆 unser ganzer Weg zum Titel", "Wir haben {event} gewonnen!", "Der Weg zum Titel: {event}", "Vom ersten Spiel bis zum Pokal – {event}"],
    en: ["{event} CHAMPIONS 🏆 our whole road to the title", "We won {event}!", "Road to the title: {event}", "From the first game to the trophy – {event}"],
  },
  mvp: {
    de: ["MVP bei {event}: meine besten Plays", "Warum ich MVP bei {event} wurde", "{event}: MVP-Highlights"],
    en: ["MVP at {event}: my best plays", "Why I was MVP at {event}", "{event}: MVP highlights"],
  },
  tutorial: {
    de: ["{mech} in 5 Minuten lernen", "So klappt der {mech} wirklich", "{mech} Tutorial – vom Anfänger zum Pro", "Der einfachste Weg zum {mech}"],
    en: ["Learn the {mech} in 5 minutes", "How the {mech} really works", "{mech} tutorial – beginner to pro", "The easiest way to the {mech}"],
  },
  rival: {
    de: ["Ich gegen {rival}: die ganze Geschichte", "{rival} hat zu viel geredet…", "Warum {rival} und ich uns nicht mögen", "Rache an {rival}?"],
    en: ["Me vs {rival}: the whole story", "{rival} talked too much…", "Why {rival} and I don't get along", "Revenge on {rival}?"],
  },
  gameplay: { en: ["Solo gameplay with {me}"], de: ["Solo-Gameplay mit {me}"] },
  gameplayDuo: { en: ["2v2 gameplay with {partner}"], de: ["2v2-Gameplay mit {partner}"] },
  rankedDuo: {
    en: ["Duo grind at {rank}", "A day of duo queue at {rank}", "Can two pros lose at {rank}?"],
    de: ["Duo-Grind auf {rank}", "Ein Tag Duo Queue auf {rank}", "Können zwei Profis auf {rank} verlieren?"],
  },
  rankedTrio: {
    en: ["Trio grind at {rank}", "A day of 3v3 at {rank}", "Can three pros lose at {rank}?"],
    de: ["Trio-Grind auf {rank}", "Ein Tag 3v3 auf {rank}", "Können drei Profis auf {rank} verlieren?"],
  },
  ranked: {
    de: ["Ranked-Grind auf {rank}", "Ein Tag Solo Queue auf {rank}", "Kann ein Pro auf {rank} verlieren?"],
    en: ["Ranked grind at {rank}", "A day of solo queue at {rank}", "Can a pro lose at {rank}?"],
  },
  vlog: {
    de: ["Vlog: unsere Tage bei {event}", "Hinter den Kulissen von {event}", "{event} – was ihr nicht gesehen habt"],
    en: ["Vlog: our days at {event}", "Behind the scenes of {event}", "{event} – what you didn't see"],
  },
  roster: {
    de: ["Lernt {player} kennen", "Ein Tag mit {player}", "{player}: wer steckt dahinter?"],
    en: ["Meet {player}", "A day with {player}", "{player}: who's behind the name?"],
  },
  setup: {
    de: ["Meine Settings, Kamera und Controller", "Diese Settings spiele ich als Pro", "Setup-Tour {year}"],
    en: ["My settings, camera and controller", "The settings I play as a pro", "Setup tour {year}"],
  },
  roadTrial: {
    de: ["Mein Probetraining bei {club}", "Ein Spiel, um Pro zu werden: {club}", "So lief mein Probetraining bei {club}", "Free Agent im Probetraining bei {club}"],
    en: ["My trial with {club}", "One game to go pro: {club}", "How my trial with {club} went", "Free agent on trial with {club}"],
  },
  roadOffer: {
    de: ["{club} will mich verpflichten!", "Mein erstes Vertragsangebot: {club}", "Unterschreibe ich bei {club}?", "Vom Ranked-Grind zum Angebot von {club}"],
    en: ["{club} want to sign me!", "My first contract offer: {club}", "Should I sign with {club}?", "From the ranked grind to an offer from {club}"],
  },
  roadSigned: {
    de: ["ICH BIN PRO: unterschrieben bei {club}", "Von null zu {club}: meine Road to Pro", "Offiziell: ich spiele für {club}", "Der Tag, an dem ich bei {club} unterschrieb"],
    en: ["I WENT PRO: signed with {club}", "From zero to {club}: my road to pro", "Official: I play for {club}", "The day I signed with {club}"],
  },
  qa: {
    de: ["Q&A: eure Fragen, meine Antworten", "Ich beantworte eure Fragen", "{subs} Abos – Q&A!"],
    en: ["Q&A: your questions, my answers", "Answering your questions", "{subs} subs – Q&A!"],
  },
};

const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const lang2 = (lang) => T.langOf(lang);
/** a { de, en } text: through the translate function main.js passes (ctx.t, every language), else German or English */
const textOf = (o, L, t) => (typeof t === "function" ? t(o) : o[L] ?? o.en);
function daysBetween(a, b) {
  const x = Date.parse(String(a) + "T00:00:00Z");
  const y = Date.parse(String(b) + "T00:00:00Z");
  return Number.isFinite(x) && Number.isFinite(y) ? Math.round((y - x) / 86400000) : Infinity;
}

/**
 * What can be made today. facts (from main.js):
 *   { career, date, me: { name, rating }, team, recent: [{ opp, won, score, date }], titles: [{ event, kind, date }],
 *     mvps: [{ event, date }], rivals: [{ id, name }], rank: string|null, events: [{ name, date }], roster: [{ id, name }] }
 * t: optional translate function for { de, en } texts (main.js passes ctx.t)
 * @returns {{ id, name, ok, need, pick, options?, cat, icon }[]}
 */
function presetsFor(facts, lang, t) {
  const L = lang2(lang);
  const club = facts.career === "manager";
  const fresh = (list, days) => (list || []).filter((x) => daysBetween(x.date, facts.date) <= days && daysBetween(x.date, facts.date) >= 0);
  const okOf = {
    recent: fresh(facts.recent, 14).length > 0,
    title: fresh(facts.titles, 30).length > 0,
    mvp: fresh(facts.mvps, 30).length > 0,
    tutorial: true,
    rival: (facts.rivals || []).length > 0,
    gameplay: true,
    ranked: !!facts.rank,
    vlog: fresh(facts.events, 7).length > 0,
    roster: (facts.roster || []).length > 0,
    setup: true,
    qa: true,
    custom: true,
    roadTrial: !!roadMoment("roadTrial", facts),
    roadOffer: !!roadMoment("roadOffer", facts),
    roadSigned: !!roadMoment("roadSigned", facts),
  };
  return PRESETS.filter((p) => p.careers.includes(club ? "manager" : "player") && (!p.road || roadShown(p.id, facts))).map((p) => {
    const n = NAMES[p.id];
    const out = { id: p.id, name: textOf(club && n.club ? n.club : n, L, t), ok: !!okOf[p.id], need: okOf[p.id] || !NEEDS[p.id] ? "" : textOf(NEEDS[p.id], L, t), pick: p.pick || null, cat: p.cat, icon: p.icon };
    if (p.pick === "mechanic") out.options = MECHANICS.map((m) => ({ id: m.id, name: textOf({ de: m.de, en: m.en }, L, t) }));
    if (p.pick === "rival") out.options = (facts.rivals || []).map((r) => ({ id: r.id, name: r.name }));
    if (p.pick === "player") out.options = (facts.roster || []).map((r) => ({ id: r.id, name: r.name }));
    return out;
  });
}

/** the newest Road to Pro history entry a road preset is about (last 30 days), or null */
function roadMoment(id, facts) {
  const kinds = ROAD_KINDS[id];
  const road = facts && facts.road;
  if (!kinds || !road || !Array.isArray(road.history)) return null;
  const hit = road.history
    .filter((x) => x && kinds.includes(x.kind) && daysBetween(x.date, facts.date) >= 0 && daysBetween(x.date, facts.date) <= ROAD_DAYS)
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
  return hit ? { club: hit.club || "?", date: hit.date, passed: hit.kind !== "trial-failed", kind: hit.kind } : null;
}
/** a road preset is offered while the user is on the road; the signing one for a month after signing */
function roadShown(id, facts) {
  const road = facts && facts.road;
  if (!road) return false;
  if (id === "roadSigned") return !!roadMoment(id, facts);
  return !!road.on;
}

/** the moment a preset is about: the newest fitting fact */
function momentOf(id, facts, pick) {
  if (ROAD_KINDS[id]) return roadMoment(id, facts);
  const newest = (list) => (list || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0] || null;
  if (id === "recent") {
    const list = (facts.recent || []).filter((x) => daysBetween(x.date, facts.date) <= 14);
    const last = newest(list);
    return last ? { ...last, n: list.length, wins: list.filter((x) => x.won).length } : null;
  }
  if (id === "title") return newest((facts.titles || []).filter((x) => daysBetween(x.date, facts.date) <= 30));
  if (id === "mvp") return newest((facts.mvps || []).filter((x) => daysBetween(x.date, facts.date) <= 30));
  if (id === "vlog") return newest((facts.events || []).filter((x) => daysBetween(x.date, facts.date) <= 7));
  if (id === "rival") return (facts.rivals || []).find((r) => String(r.id) === String(pick)) || (facts.rivals || [])[0] || null;
  if (id === "roster") return (facts.roster || []).find((r) => String(r.id) === String(pick)) || (facts.roster || [])[0] || null;
  if (id === "tutorial") return MECHANICS.find((m) => m.id === pick) || MECHANICS[0];
  return {};
}

/**
 * The video's title for a preset (or the user's own words for "custom"); null when the preset cannot be made.
 * @param {() => number} rand
 * @param {(o: { de: string, en: string }) => string} [t] optional translate function (main.js passes ctx.t)
 */
function titleFor(id, facts, o, lang, rand, t) {
  const L = lang2(lang);
  if (id === "custom") {
    const own = String((o && o.title) || "").replace(/\s+/g, " ").trim().slice(0, 80);
    return own || null;
  }
  const m = momentOf(id, facts, o && o.pick);
  if (!m) return null;
  const club = facts.career === "manager";
  const party = partyFor(id, facts);
  const suffix = party ? (party.names.length === 2 ? "Duo" : "Trio") : "";
  const set = TITLES[id === "recent" && club ? "recentClub" : id + suffix];
  if (!set) return null;
  const vars = {
    me: facts.me && facts.me.name,
    team: facts.team,
    opp: m.opp,
    score: m.score,
    wins: m.wins,
    n: m.n,
    event: m.event || m.name,
    rival: m.name,
    club: m.club,
    player: m.name,
    mech: m.en != null ? textOf({ de: m.de, en: m.en }, L, t) : undefined,
    partner: party && party.names[1],
    rank: facts.rank,
    year: String(facts.date || "").slice(0, 4),
    subs: compactSubs(facts.subs),
  };
  // German and English lists are parallel: the same pick in both, translated by its English text
  const list = set[L] || set.en;
  const i = Math.floor(rand() * list.length) % list.length;
  const de = (set.de || [])[i];
  const en = set.en[i];
  const text = typeof t === "function" && de != null && en != null ? t({ de, en }) : list[i];
  return T.fill(text, vars);
}
function compactSubs(n) {
  const v = Math.round(num(n));
  if (v >= 1e6) return `${Math.round(v / 1e5) / 10}M`;
  if (v >= 1e3) return `${Math.round(v / 100) / 10}K`;
  return String(v);
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const round2 = (x) => Math.round(x * 100) / 100;

/**
 * How big the moment is, for the chance to go viral: 0 (nothing special) .. about 2 (a world title won in overtime
 * against a famous pro). A title, an overtime winner, a famous pro across the table and a much bigger collab partner.
 */
function hypeOf(o) {
  const m = o.moment || {};
  let h = 0;
  if (o.preset === "title") h += m.kind === "worlds" ? 1 : m.kind === "major" ? 0.7 : 0.4;
  if (o.preset === "roadSigned") h += 0.4;
  if ((o.preset === "recent" || o.preset === "title") && m.ot && m.won !== false) h += 0.5;
  if ((o.preset === "recent" || o.preset === "title") && m.star && num(m.star.followers) >= 100000) h += 0.4 + Math.min(0.3, num(m.star.followers) / 3e6);
  if (o.collab && num(o.collab.size) > Math.max(1000, num(o.subs) * 3)) h += 0.25;
  return round2(h);
}

/** the setting "videoLuck": how often a video flops or goes viral */
const LUCK = { calm: { viral: 0.4, flop: 0.5 }, normal: { viral: 1, flop: 1 }, wild: { viral: 2.2, flop: 1.5 } };

/**
 * flop, normal or viral: viral is rare (about 1 in 60 for an everyday video), more likely for a big moment; a flop
 * about 1 in 8, less likely for a good one. r: one draw 0..1 (the middle is always normal).
 */
function fateOf(o, quality, hype, r) {
  const k = LUCK[o.luck] || LUCK.normal;
  const viral = Math.min(0.35, (0.015 + hype * 0.07) * k.viral);
  const flop = Math.min(0.4, Math.max(0.03, 0.13 - (quality - 1) * 0.15 - hype * 0.05) * k.flop);
  if (r < viral) return "viral";
  if (r > 1 - flop) return "flop";
  return "normal";
}

/** how much a kind of video splits the audience (dislikes, hate in the comments), before luck */
const CONTROVERSY = { rival: 0.55, custom: 0.28, setup: 0.25, ranked: 0.22, roadOffer: 0.25, title: 0.18, qa: 0.15, tutorial: 0.1, vlog: 0.1, roster: 0.08 };

/**
 * How many views the video gets over its life, and what kind of video it turns out to be.
 * @param {{ preset: string, subs: number, y: number, moment?: any, facts?: any, announced?: boolean, sameKindDays?: number|null, rating?: number, pick?: string, collab?: { size: number }|null, luck?: string }} o
 * @param {() => number} rand
 * @returns {{ total: number, quality: number, fate: "flop"|"normal"|"viral", controversy: number, hype: number }}
 */
function expectedViews(o, rand) {
  const p = PRESET[o.preset] || PRESET.custom;
  let quality = 1;
  const m = o.moment || {};
  if (o.preset === "title") quality *= m.kind === "worlds" ? 1.8 : m.kind === "major" ? 1.45 : m.kind === "lcq" ? 1.1 : 1;
  if (o.preset === "recent") quality *= 0.8 + 0.4 * (m.n ? m.wins / m.n : 0.5);
  if (o.preset === "roadTrial") quality *= m.passed ? 1.15 : 0.85; // a trial that worked is the better story
  if (o.preset === "tutorial") {
    const mech = MECHANICS.find((x) => x.id === o.pick) || MECHANICS[0];
    // a tutorial convinces when the player is clearly better than the mechanic is hard
    quality *= Math.max(0.55, Math.min(1.35, 1 + (num(o.rating) - mech.level) / 60));
  }
  if (o.sameKindDays != null && o.sameKindDays < 7) quality *= 0.6; // the audience saw this a moment ago
  const luck = 0.65 + rand() * 0.75; // 0.65 .. 1.4
  // a collab: a part of the partner's audience watches too
  const theirs = o.collab ? Math.max(0, num(o.collab.size)) * 0.05 : 0;
  const base = Math.max(0, num(o.subs)) * p.rate + 250 + Math.max(0, num(o.y)) * 0.03 + theirs;
  let total = base * quality * luck * (o.announced ? 1.15 : 1);
  const hype = hypeOf(o);
  const fate = fateOf(o, quality, hype, rand());
  const r = rand();
  // viral: the algorithm pushes it far past the own audience (also for a small channel); a flop: barely shown
  if (fate === "viral") total = total * (4 + r * 8) + 3000 * (1 + hype) * (1 + r * 4);
  if (fate === "flop") total *= 0.2 + r * 0.3;
  const base0 = CONTROVERSY[p.id] != null ? CONTROVERSY[p.id] : 0.12;
  const controversy = clamp(base0 + (rand() - 0.5) * 0.3 + (quality < 0.9 ? 0.15 : 0) + (fate === "viral" ? 0.15 : 0), 0, 1);
  return { total: Math.max(30, Math.round(total)), quality: round2(quality), fate, controversy: round2(controversy), hype };
}

/** shares of a curve, from weights per day, adding up to 1 */
const curve = (last, w) => {
  const ws = Array.from({ length: last + 1 }, (_, d) => w(d));
  const sum = ws.reduce((a, b) => a + b, 0);
  return ws.map((x) => x / sum);
};
/** viral: a slow start, the push of the algorithm peaks after three or four days, then a long tail */
const VIRAL = curve(40, (d) => Math.pow(1 + d, 1.6) * Math.pow(0.7, d));
/** a flop: the subscribers who click on day one, then almost nothing */
const FLOP = curve(14, (d) => Math.pow(0.4, d));

/** the part of the lifetime views that comes on day `age` (0 = the upload day); fate: "viral" and "flop" have their own curve */
function dayShare(age, evergreen, fate) {
  if (fate === "viral" || fate === "flop") {
    const c = fate === "viral" ? VIRAL : FLOP;
    return age >= 0 && age < c.length ? c[age] : 0;
  }
  const first = evergreen ? 0.18 : 0.35;
  const r = evergreen ? 0.9 : 0.62;
  const last = evergreen ? 60 : 30;
  if (age === 0) return first;
  if (age < 0 || age > last) return 0;
  const rest = (1 - first) * (1 - r) * Math.pow(r, age - 1);
  // the last day takes what is left, so the shares add up to 1
  if (age === last) return (1 - first) * Math.pow(r, last - 1);
  return rest;
}

/**
 * The rates that follow the views (fixed per video). A good video gets more likes, a controversial or weak one more
 * dislikes and more comments; a flop brings few subscribers, a collab brings some from the partner's side.
 */
function ratesOf(video, rand) {
  const champion = video.cat === "champion";
  const q = num(video.quality) || 1;
  const c = num(video.controversy);
  const fate = video.fate || "normal";
  const like = (0.035 + rand() * 0.03 + (champion ? 0.02 : 0)) * (0.7 + 0.3 * q) * (fate === "viral" ? 1.1 : fate === "flop" ? 0.75 : 1);
  return {
    like: Math.round(like * 1000) / 1000,
    dislike: Math.round(like * (0.02 + c * 0.25 + Math.max(0, 1 - q) * 0.2) * 10000) / 10000,
    comment: Math.round((0.004 + rand() * 0.005) * (1 + c * 0.8) * 10000) / 10000,
    sub: Math.round((0.006 + rand() * 0.012) * q * (champion ? 1.4 : 1) * (fate === "flop" ? 0.6 : fate === "viral" ? 0.8 : 1) * (video.collab ? 1.35 : 1) * 10000) / 10000,
  };
}

/**
 * A new video. Returns the video record (the caller stores it and calls grow for day 0).
 * o.about: what the video is about (aboutOf), for the comments; o.collab: { key, name, kind, size } or null.
 */
function makeVideo(o, rand) {
  const p = PRESET[o.preset] || PRESET.custom;
  const ev = expectedViews(o, rand);
  const v = {
    id: o.id,
    preset: p.id,
    cat: p.id === "custom" ? o.cat || "gameplay" : p.cat,
    title: o.title,
    date: o.date,
    total: ev.total,
    quality: ev.quality,
    fate: ev.fate,
    controversy: ev.controversy,
    hype: ev.hype,
    evergreen: !!p.evergreen,
    views: 0,
    likes: 0,
    dislikes: 0,
    comments: 0,
    subs: 0,
    age: -1,
    minutes: 6 + Math.floor(rand() * 18),
    seconds: Math.floor(rand() * 60),
    announced: !!o.announced,
    pick: o.pick == null ? null : o.pick,
    about: o.about || { preset: p.id },
    collab: o.collab ? { key: o.collab.key, name: o.collab.name, kind: o.collab.kind, size: Math.round(num(o.collab.size)) } : null,
  };
  v.rates = ratesOf(v, rand);
  // the numbers of YouTube's analytics: how much of the video people watch, how often a shown thumbnail is clicked
  const q = num(v.quality) || 1;
  v.retention = round2(clamp(0.32 + (q - 1) * 0.25 + (v.cat === "tutorial" ? 0.06 : 0) + (v.fate === "viral" ? 0.05 : v.fate === "flop" ? -0.08 : 0) + rand() * 0.1, 0.15, 0.7));
  v.ctr = Math.round(clamp(0.035 + rand() * 0.035 + (q - 1) * 0.02 + (v.fate === "viral" ? 0.06 : v.fate === "flop" ? -0.015 : 0), 0.01, 0.16) * 1000) / 1000;
  return v;
}

/**
 * One more day for a video: its views, likes, dislikes, comments and new subscribers. Returns what was added.
 */
function grow(video) {
  video.age = num(video.age) + 1;
  const add = Math.round(num(video.total) * dayShare(video.age, video.evergreen, video.fate));
  if (add <= 0) return { views: 0, subs: 0 };
  const r = video.rates || { like: 0.05, comment: 0.006, sub: 0.01 };
  video.views = num(video.views) + add;
  video.likes = Math.round(video.views * r.like);
  video.dislikes = Math.round(video.views * num(r.dislike));
  video.comments = Math.round(video.views * r.comment);
  const subs = Math.round(add * r.sub);
  video.subs = num(video.subs) + subs;
  return { views: add, subs };
}

/**
 * What a video is about, for comments that fit it: the opponent and the score, overtime, a famous pro across the
 * table, the event, the mechanic of a tutorial, the rival, the player, the club of a trial, the rank.
 * m: the preset's moment (momentOf), facts: the facts of the upload day.
 */
function aboutOf(id, m, facts) {
  const x = m || {};
  const a = { preset: id };
  if (id === "recent" || id === "title") {
    a.opp = x.opp || null;
    a.score = x.score || null;
    a.won = x.won !== false;
    a.ot = !!x.ot;
    a.star = x.star && x.star.name ? x.star.name : null;
  }
  if (id === "title" || id === "mvp" || id === "vlog") a.event = x.event || x.name || null;
  if (id === "tutorial") a.mech = x.id || null;
  if (id === "rival") a.rival = x.name || null;
  if (id === "roster") a.player = x.name || null;
  if (ROAD_KINDS[id]) {
    a.club = x.club || null;
    a.passed = x.passed !== false;
  }
  if (id === "ranked") a.rank = (facts && facts.rank) || null;
  return a;
}

/** the comment kinds that are about what really happened in the video, by preset */
function contextKinds(a) {
  const out = [];
  const add = (k, w) => out.push([k, w]);
  if (a.opp) add(a.won ? "match" : "matchLoss", 3);
  if (a.ot && a.won) add("ot", 2.5);
  if (a.star) add("star", 2);
  if (a.preset === "title" && a.event) add("title", 3);
  if (a.preset === "title") add("champion", 1.5);
  if (a.preset === "mvp" && a.event) add("mvp", 3);
  if (a.preset === "tutorial") add("tech", 4), add("tutorial", 1.5);
  if (a.preset === "rival" && a.rival) add("rival", 4);
  if (a.preset === "roster" && a.player) add("roster", 3);
  if (a.club) add(a.preset === "roadTrial" && !a.passed ? "roadFail" : "road", 3);
  if (a.preset === "ranked" && a.rank) add("ranked", 3);
  if (a.preset === "vlog" && a.event) add("vlog", 3);
  return out;
}

/** the comment kinds every video gets, as on real YouTube, weighted by the mood of the video */
function genericKinds(video, cat) {
  const q = num(video.quality) || 1;
  const c = num(video.controversy);
  // how positive the audience is: a good video lifts it, a controversial one splits it
  const mood = clamp(0.55 + (q - 1) * 0.8 - c * 0.5 + (video.fate === "flop" ? -0.1 : 0), 0.1, 0.9);
  const k = [
    ["praise", 2.2 * mood],
    ["funny", 1],
    ["timestamp", 1.6],
    ["question", cat === "question" || cat === "tutorial" ? 1.8 : 0.9],
    ["regular", 1.2],
    ["critical", 1.6 * (1 - mood)],
    ["hate", 1.4 * (1 - mood) * (0.3 + c)],
  ];
  if (video.fate === "viral") k.push(["viral", 1.6]);
  if (video.fate === "flop") k.push(["flop", 1.4]);
  return { kinds: k, mood };
}

/** how a comment kind reads: good (praise, about the match), critical or hate (the answers you can give follow it) */
const TONE = { critical: "critical", hate: "hate", flop: "critical", question: "question", matchLoss: "critical", roadFail: "critical" };
const toneOf = (kind) => TONE[kind] || "good";
/** the short answers you can give, by tone; fans: what it does to the fans' view of you */
const ANSWERS = {
  good: [{ id: "thanks", fans: 0.5 }, { id: "more", fans: 0.5 }, { id: "haha", fans: 0.4 }],
  question: [{ id: "next", fans: 0.6 }, { id: "thanks", fans: 0.3 }],
  critical: [{ id: "noted", fans: 0.8 }, { id: "thanks", fans: 0.3 }],
  hate: [{ id: "noted", fans: 0.6 }, { id: "clapback", fans: -0.6 }],
};
/** a heart from the creator, the pinned comment */
const HEART_FANS = 0.3;
const PIN_FANS = 0.4;

const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const weighted = (list, rand) => {
  const total = list.reduce((s, x) => s + x[1], 0);
  let r = rand() * total;
  for (const x of list) {
    r -= x[1];
    if (r < 0) return x[0];
  }
  return list[list.length - 1][0];
};

/**
 * The channel's regulars: the same few people under every video (seeded by the owner), and the channel's running
 * gag they joke about.
 */
function regularsOf(owner, lang, randFor) {
  const rand = randFor(`yt-regulars:${owner || ""}`);
  const names = [];
  for (let i = 0; i < 4; i++) names.push(T.chatName(rand));
  const gags = T.YT_GAGS[lang2(lang)] || T.YT_GAGS.en;
  return { names, gag: gags[Math.floor(rand() * gags.length) % gags.length] };
}

/**
 * The comments under a video, always the same for the same video: up to `limit`, with a name and likes. Comment i
 * stays the same while more come in (its id is i). They are about what happened in the video (the about record),
 * mixed with what real YouTube has (first!, timestamps, questions, hate, the inside jokes of the regulars). The
 * pinned comment shows first, then the most liked. video.engage holds what the creator did: { pin, hearts, replies }.
 * @param {any} video
 * @param {string} lang
 * @param {(key: string) => () => number} randFor
 * @param {number} [limit]
 * @param {(o: { de: string, en: string }) => string} [t] optional translate function (main.js passes ctx.t)
 */
function commentsOf(video, lang, randFor, limit = 8, t) {
  const L = lang2(lang);
  const rand = randFor(`yt-comments:${video.id}`);
  const n = Math.min(limit, num(video.comments));
  const a = video.about || { preset: video.preset };
  const mech = a.mech ? MECHANICS.find((m) => m.id === a.mech) : null;
  const regs = regularsOf(video.owner, L, randFor);
  const length = num(video.minutes) * 60 + num(video.seconds) || 600;
  const { kinds } = genericKinds(video, video.cat);
  const pool = contextKinds(a).concat(video.collab && video.collab.name ? [["collab", 2.5]] : [], kinds);
  const engage = video.engage || {};
  const hearts = new Set(Array.isArray(engage.hearts) ? engage.hearts : []);
  const replies = engage.replies || {};
  const recent = new Set();
  const out = [];
  for (let i = 0; i < n; i++) {
    // the first comment is often a "first!", the regulars write about a quarter of the rest
    let kind = i === 0 && rand() < 0.45 ? "first" : weighted(pool, rand);
    const byRegular = kind === "regular" || rand() < 0.2;
    const name = byRegular ? regs.names[Math.floor(rand() * regs.names.length) % regs.names.length] : T.chatName(rand);
    const other = regs.names.filter((x) => x !== name);
    const vars = {
      name: video.owner || "",
      opp: a.opp,
      score: a.score,
      event: a.event,
      tech: mech ? textOf({ de: mech.de, en: mech.en }, L, t) : undefined,
      rival: a.rival,
      club: a.club,
      star: a.star,
      player: a.player,
      rank: a.rank,
      partner: video.collab ? video.collab.name : undefined,
      ts: mmss(Math.floor(rand() * Math.max(30, length - 10))),
      regular: other[Math.floor(rand() * other.length) % other.length],
      gag: regs.gag,
    };
    let text = T.pick(T.COMMENTS, kind, L, rand, { vars, recent });
    if (!text) {
      kind = "praise";
      text = T.pick(T.COMMENTS, kind, L, rand, { vars, recent });
    }
    const weight = kind === "funny" || kind === "timestamp" || kind === "ot" ? 1.6 : kind === "first" ? 0.3 : kind === "hate" ? 0.4 : 1;
    let likes = Math.round((num(video.likes) * (0.02 + rand() * 0.08) * weight) / (i + 1));
    const tone = toneOf(kind);
    const reply = replies[i] ? (ANSWERS[tone] || ANSWERS.good).find((x) => x.id === replies[i]) : null;
    // an answer from the creator brings the comment more likes (people see it)
    if (reply) likes = Math.round(likes * 1.3) + 2;
    out.push({
      id: i,
      name,
      text,
      likes,
      kind,
      tone,
      regular: byRegular,
      hearted: hearts.has(i),
      pinned: engage.pin === i,
      reply: reply ? { id: reply.id, text: T.answerText(reply.id, L, t) } : null,
      answers: reply ? [] : (ANSWERS[tone] || ANSWERS.good).map((x) => ({ id: x.id, text: T.answerText(x.id, L, t) })),
    });
  }
  return out.sort((x, y) => Number(y.pinned) - Number(x.pinned) || y.likes - x.likes);
}

/**
 * What the creator does with a comment: heart it, pin it (one per video; a new pin replaces the old one) or answer it
 * (once, with one of the offered answers). Changes video.engage; returns { ok, fans } (fans: the change of the fans'
 * view of the user) or { ok: false, error }.
 * @param {any} video
 * @param {{ comment: number, act: "heart"|"pin"|"reply", answer?: string }} o
 * @param {any[]} comments the comments as commentsOf gives them now
 */
function engageComment(video, o, comments) {
  const c = (comments || []).find((x) => x.id === Number(o && o.comment));
  if (!c) return { ok: false, error: "comment" };
  const e = (video.engage = video.engage && typeof video.engage === "object" ? video.engage : {});
  if (!Array.isArray(e.hearts)) e.hearts = [];
  if (!e.replies || typeof e.replies !== "object") e.replies = {};
  if (o.act === "heart") {
    if (e.hearts.includes(c.id)) return { ok: false, error: "done" };
    e.hearts.push(c.id);
    return { ok: true, fans: c.tone === "hate" ? 0 : HEART_FANS };
  }
  if (o.act === "pin") {
    if (e.pin === c.id) return { ok: false, error: "done" };
    const first = e.pin == null;
    e.pin = c.id;
    // pinning hate makes it bigger; the first pin of a video shows you care
    return { ok: true, fans: c.tone === "hate" ? -0.4 : first ? PIN_FANS : 0 };
  }
  if (o.act === "reply") {
    if (e.replies[c.id]) return { ok: false, error: "done" };
    const ans = (ANSWERS[c.tone] || ANSWERS.good).find((x) => x.id === (o && o.answer));
    if (!ans) return { ok: false, error: "answer" };
    e.replies[c.id] = ans.id;
    return { ok: true, fans: ans.fans };
  }
  return { ok: false, error: "act" };
}

/**
 * Will they make a video with the user? 0.03 .. 0.95: by what they think of the user (-100 .. 100) and their size
 * against the user's (a much bigger channel says no more often, a smaller one is glad to); a team-mate is easier.
 */
function collabChance(o) {
  const ratio = Math.log10((Math.max(0, num(o.size)) + 100) / (Math.max(0, num(o.mySize)) + 100));
  const p = 0.55 + (clamp(num(o.relation), -100, 100) / 100) * 0.5 - Math.max(0, ratio) * 0.22 + Math.max(0, -ratio) * 0.08 + (o.mate ? 0.2 : 0);
  return round2(clamp(p, 0.03, 0.95));
}
/** the chance in words, for the list */
const chanceWord = (p) => (p >= 0.7 ? "likely" : p >= 0.4 ? "maybe" : "unlikely");

/**
 * The channel's analytics from its videos: per video the views, the average view duration (seconds), the click rate,
 * the subscribers it brought; for the channel the totals, the weighted averages and the best video.
 */
function analyticsOf(videos) {
  const rows = (videos || [])
    .filter((v) => v && num(v.views) > 0)
    .map((v) => {
      const length = num(v.minutes) * 60 + num(v.seconds);
      const retention = v.retention != null ? num(v.retention) : 0.4;
      const ctr = v.ctr != null && num(v.ctr) > 0 ? num(v.ctr) : 0.05;
      return { id: v.id, title: v.title, date: v.date, views: num(v.views), avd: Math.round(length * retention), retention, ctr, impressions: Math.round(num(v.views) / ctr), subs: num(v.subs), likes: num(v.likes), dislikes: num(v.dislikes), fate: v.fate || "normal" };
    });
  const views = rows.reduce((s, r) => s + r.views, 0);
  const impressions = rows.reduce((s, r) => s + r.impressions, 0);
  const best = rows.slice().sort((x, y) => y.views - x.views)[0] || null;
  const likes = rows.reduce((s, r) => s + r.likes, 0);
  const dislikes = rows.reduce((s, r) => s + r.dislikes, 0);
  return {
    rows,
    views,
    impressions,
    ctr: impressions ? Math.round((views / impressions) * 1000) / 1000 : 0,
    avd: views ? Math.round(rows.reduce((s, r) => s + r.avd * r.views, 0) / views) : 0,
    subs: rows.reduce((s, r) => s + r.subs, 0),
    likeRatio: likes + dislikes ? Math.round((likes / (likes + dislikes)) * 1000) / 1000 : 0,
    best: best ? { id: best.id, title: best.title, views: best.views } : null,
  };
}

/** YouTube's money: dollars per 1000 views */
const RPM = 3;
const payout = (views, rpm = RPM) => Math.round((Math.max(0, num(views)) / 1000) * rpm);

// Newest first. Empty entries count towards both windows, including solo games.
function partyFor(id, facts) {
  if (id !== "ranked" && id !== "gameplay") return null;
  const games = facts.games || [];
  const counts = new Map();
  let selected = null;
  for (const [i, group] of games.slice(0, 10).entries()) {
    if (!group || (group.names.length === 3 && id === "gameplay")) continue;
    const record = counts.get(group.key) || { first: i, count: 0, group };
    counts.set(group.key, record);
    record.count++;
    if (record.count >= (i < 5 ? 2 : 4) && (i < 5 || group.names.length === 3)) {
      if (!selected || record.first < selected.first) selected = record;
    }
  }
  return selected && selected.group;
}

/** two names that are the same person ("Jynxzi", "jynxzi ", "JYNXZI") */
const nameKey = (/** @type {any} */ x) => String(x == null ? "" : x).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
/**
 * The people a video's title names beside its owner: "(ft. X)", "feat. X & Y", "with X", "(mit X)", "2v2 ... X". Only
 * what is certain: the marked partner, else names of `known` people (the career's players and creators) after "with",
 * "mit", "and" or "vs". Never the opponent: a "vs" alone names nobody who is in the video.
 */
function namesInTitle(title, owner, known) {
  const text = String(title || "");
  const mine = nameKey(owner);
  const byKey = new Map((known || []).map((/** @type {any} */ n) => [nameKey(n), String(n)]));
  const out = [];
  const add = (/** @type {string} */ raw, /** @type {boolean} */ sure) => {
    const name = raw.replace(/^@/, "").replace(/[\s!?.,…:;)\]]+$/u, "").trim();
    const key = nameKey(name);
    if (!key || key === mine || name.length > 24 || out.some((x) => nameKey(x) === key)) return;
    if (byKey.has(key)) out.push(/** @type {string} */ (byKey.get(key)));
    else if (sure) out.push(name);
  };
  const split = (/** @type {string} */ list) => list.split(/\s*(?:,|&|\+|\bx\b|\band\b|\bund\b)\s*/i).filter(Boolean);
  for (const m of text.matchAll(/(?:[([]\s*(?:ft|feat|featuring)\.?\s+([^)\]]+)[)\]])|(?:\b(?:ft|feat|featuring)\.?\s+([^()[\]|]+?)(?=$|[()[\]|]|\s[-–—]\s))/gi)) for (const n of split(m[1] || m[2])) add(n, true);
  // the words after these can be anything ("with no boost", "(mit Handcam)"): only people who exist
  for (const m of text.matchAll(/\b(?:with|mit|w\/)\s+([^()[\]|]+)/gi)) {
    for (const part of split(m[1])) {
      const words = part.trim().split(/\s+/);
      for (let n = Math.min(3, words.length); n > 0; n--) {
        const name = words.slice(0, n).join(" ");
        if (!byKey.has(nameKey(name))) continue;
        add(name, false);
        break;
      }
    }
  }
  return out.slice(0, 2);
}

const CAR_COVER = [null, "solopreview", "duopreview", "triopreview"];
/**
 * Everybody who is in a video, each once, the owner first, three at most: the people of its match or party (the
 * cover's names as they were kept), its collab partner, and whoever its title names.
 */
function peopleOf(o) {
  const out = [];
  const add = (/** @type {any} */ name) => {
    const text = String(name == null ? "" : name).trim();
    if (text && out.length < 3 && !out.some((x) => nameKey(x) === nameKey(text))) out.push(text);
  };
  for (const n of [o.owner, ...(o.names || []), o.collab && o.collab.name, ...namesInTitle(o.title, o.owner, o.known)]) add(n);
  return out;
}
/**
 * A cover that shows as many cars as there are people in the video, with their names on the plates. Covers without
 * cars (a tutorial, a vlog, a talk) stay. Rank emblems belong to a name: they stay with it, a newcomer has none.
 * o: { owner, title, collab, known }. The same for a new upload and for a video from a save.
 */
function coverWith(cov, o) {
  if (!cov || !CAR_COVER.includes(cov.image)) return cov;
  const before = Array.isArray(cov.names) ? cov.names : [];
  const names = peopleOf({ ...o, owner: before[0] || o.owner, names: before.slice(1) });
  if (!names.length || (names.length === before.length && cov.image === CAR_COVER[names.length])) return cov;
  const out = { ...cov, image: CAR_COVER[names.length], names };
  if (cov.rankIcons || (cov.rankIcon && names.length === 3)) {
    out.rankIcons = names.map((n, i) => (cov.rankIcons && cov.rankIcons[before.findIndex((x) => nameKey(x) === nameKey(n))]) || (i === 0 && cov.rankIcon) || null);
    delete out.rankIcon;
    if (names.length !== 3) delete out.rankIcons, (out.rankIcon = out.names.length && cov.rankIcons ? cov.rankIcons[0] : cov.rankIcon);
  }
  return out;
}

function cover(id, facts, cat) {
  const index = facts.nextVideo || 1;
  if (id === "tutorial" || (id === "custom" && cat === "tutorial")) return { image: "guidepreview" };
  if (id === "vlog" || (id === "custom" && cat === "vlog")) return { image: "rlcsarena" + (1 + (index - 1) % 3) };
  if (id === "custom" && cat === "question") return { image: "talk" + (1 + (index - 1) % 2) };
  const group = id === "recent" || id === "title" ? momentOf(id, facts)?.group : partyFor(id, facts);
  const result = group
    ? { image: group.names.length === 3 ? "triopreview" : "duopreview", names: group.names, logo: group.logo }
    : { image: "solopreview", names: [facts.me.name] };
  if (id === "ranked" && group?.names.length === 3) result.rankIcons = group.rankIcons || facts.legacyRanks?.(group);
  else if (id === "ranked" && facts.rankIcon) result.rankIcon = facts.rankIcon;
  // a video about a tournament wears its logo (where no club's crest is)
  const event = id === "title" ? (momentOf(id, facts) || {}).event : null;
  if (event) result.event = String(event);
  return result;
}

module.exports = {
  cover,
  coverWith,
  peopleOf,
  namesInTitle,
  roadMoment,
  roadShown,
  ROAD_KINDS,
  PRESETS,
  PRESET,
  MECHANICS,
  NAMES,
  presetsFor,
  momentOf,
  titleFor,
  hypeOf,
  fateOf,
  LUCK,
  expectedViews,
  dayShare,
  makeVideo,
  grow,
  aboutOf,
  regularsOf,
  commentsOf,
  engageComment,
  ANSWERS,
  collabChance,
  chanceWord,
  analyticsOf,
  payout,
  RPM,
  daysBetween,
};
