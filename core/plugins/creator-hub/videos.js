"use strict";

/**
 * Creator hub: YouTube videos. Pure functions (main.js builds the facts from the game, the tests call these directly).
 *
 * A video is made from a preset ("My latest games", "Champion run", "Tutorial: …") or with an own title. Each preset
 * needs something that really happened (a series in the last two weeks, a title in the last month …); main.js
 * collects those facts. On upload the video gets its expected lifetime views (subscribers, the preset, how good and
 * how fresh the moment is, a fair amount of luck); the views then come in day by day, most in the first days,
 * tutorials and setup videos keep coming for weeks. Likes, comments and new subscribers follow the views.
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

/**
 * How many views the video gets over its life.
 * @param {{ preset: string, subs: number, y: number, moment?: any, facts?: any, announced?: boolean, sameKindDays?: number|null, rating?: number, pick?: string }} o
 * @param {() => number} rand
 * @returns {{ total: number, quality: number }}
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
  const base = Math.max(0, num(o.subs)) * p.rate + 250 + Math.max(0, num(o.y)) * 0.03;
  const total = Math.round(base * quality * luck * (o.announced ? 1.15 : 1));
  return { total: Math.max(30, total), quality: Math.round(quality * 100) / 100 };
}

/** the part of the lifetime views that comes on day `age` (0 = the upload day) */
function dayShare(age, evergreen) {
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

/** the rates that follow the views (fixed per video) */
function ratesOf(video, rand) {
  const champion = video.cat === "champion";
  return {
    like: Math.round((0.035 + rand() * 0.03 + (champion ? 0.02 : 0)) * 1000) / 1000,
    comment: Math.round((0.004 + rand() * 0.005) * 10000) / 10000,
    sub: Math.round((0.006 + rand() * 0.012) * (video.quality || 1) * (champion ? 1.4 : 1) * 10000) / 10000,
  };
}

/**
 * A new video. Returns the video record (the caller stores it and calls grow for day 0).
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
    evergreen: !!p.evergreen,
    views: 0,
    likes: 0,
    comments: 0,
    subs: 0,
    age: -1,
    minutes: 6 + Math.floor(rand() * 18),
    seconds: Math.floor(rand() * 60),
    announced: !!o.announced,
    pick: o.pick == null ? null : o.pick,
  };
  v.rates = ratesOf(v, rand);
  return v;
}

/**
 * One more day for a video: its views, likes, comments and new subscribers. Returns what was added.
 */
function grow(video) {
  video.age = num(video.age) + 1;
  const add = Math.round(num(video.total) * dayShare(video.age, video.evergreen));
  if (add <= 0) return { views: 0, subs: 0 };
  const r = video.rates || { like: 0.05, comment: 0.006, sub: 0.01 };
  video.views = num(video.views) + add;
  video.likes = Math.round(video.views * r.like);
  video.comments = Math.round(video.views * r.comment);
  const subs = Math.round(add * r.sub);
  video.subs = num(video.subs) + subs;
  return { views: add, subs };
}

/** the comment kinds a video's comments are drawn from */
const COMMENT_MIX = {
  gameplay: ["praise", "praise", "funny", "question", "critical"],
  champion: ["champion", "champion", "praise", "funny"],
  tutorial: ["tutorial", "tutorial", "question", "praise", "critical"],
  vlog: ["praise", "funny", "question", "praise"],
  question: ["question", "praise", "funny", "critical"],
};

/**
 * The comments under a video, always the same for the same video: up to `limit`, with a name and likes.
 * @param {any} video
 * @param {string} lang
 * @param {(key: string) => () => number} randFor
 */
function commentsOf(video, lang, randFor, limit = 8) {
  const rand = randFor(`yt-comments:${video.id}`);
  const n = Math.min(limit, num(video.comments));
  const mix = COMMENT_MIX[video.cat] || COMMENT_MIX.gameplay;
  const recent = new Set();
  const out = [];
  for (let i = 0; i < n; i++) {
    const kind = mix[Math.floor(rand() * mix.length) % mix.length];
    const text = T.pick(T.COMMENTS, kind, lang, rand, { vars: { name: video.owner || "" }, recent });
    out.push({ name: T.chatName(rand), text, likes: Math.round(num(video.likes) * (0.02 + rand() * 0.08) / (i + 1)), kind });
  }
  return out.sort((a, b) => b.likes - a.likes);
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
  return result;
}

module.exports = { cover, roadMoment, roadShown, ROAD_KINDS, PRESETS, PRESET, MECHANICS, NAMES, presetsFor, momentOf, titleFor, expectedViews, dayShare, makeVideo, grow, commentsOf, payout, RPM, daysBetween };
