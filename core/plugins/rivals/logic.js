"use strict";

/**
 * Rivals & challenges: the rules, without the game or the core (main.js wires them up).
 *
 *  - when two pros are rivals or nemeses (from the shared relations, both ways), and when it is over
 *  - how an NPC answers a 1v1 challenge (personality, relation, rating gap, fame)
 *  - a showmatch with the game's own match model (or a small stand-in when the game has none)
 *  - what a result, a decline or a reaction does (mind, fans, relations, followers), all small and bounded
 *  - plain English fallback lines for Y when the y-social plugin is not there to write them
 */

// ------------------------------------------------------------------ dates (YYYY-MM-DD, as the game keeps them)

const DAY = 86400000;
const toMs = (/** @type {string} */ d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const isDate = (/** @type {any} */ d) => typeof d === "string" && /^\d{4}-\d{2}-\d{2}/.test(d);
const addDays = (/** @type {string} */ d, /** @type {number} */ n) => new Date(toMs(d) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((toMs(b) - toMs(a)) / DAY);

const clamp = (/** @type {number} */ v, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, v));
const r1 = (/** @type {number} */ v) => Math.round(v * 10) / 10;

// ------------------------------------------------------------------ rivalries

const RULES = {
  /** both directions at or below: a rivalry */
  rival: -40,
  /** both at or below: nemesis (Erzfeind) */
  nemesis: -70,
  /** a nemesis stays one until one side climbs above this */
  nemesisKeep: -55,
  /** both above this for `healDays` days: the rivalry is over */
  heal: -20,
  healDays: 7,
  /** an NPC challenge the user leaves open is gone after this many days */
  expireDays: 3,
  /** a pair can challenge again this many days after the last challenge ended */
  pairCooldown: 5,
  /** open challenges at once: all, and those an NPC sent */
  maxOpen: 3,
  maxNpcOpen: 2,
  /** games in a showmatch (first to 3) */
  bestOf: 5,
  /** days a played showmatch can still be answered (respect / trash talk) */
  reactDays: 2,
  /** days ahead the next free day is looked for */
  lookAhead: 21,
};

/**
 * The level of a pair now. a = what the user thinks of the pro, b = what the pro thinks of the user,
 * current = the level so far (null, "rival", "nemesis"). Between the lines the current level stays (hysteresis).
 * @returns {null|"rival"|"nemesis"}
 */
function levelFor(/** @type {number} */ a, /** @type {number} */ b, /** @type {any} */ current) {
  if (a <= RULES.nemesis && b <= RULES.nemesis) return "nemesis";
  if (current === "nemesis" && a <= RULES.nemesisKeep && b <= RULES.nemesisKeep) return "nemesis";
  if (a <= RULES.rival && b <= RULES.rival) return "rival";
  if (!current) return null;
  return "rival";
}

/** both sides calm again: the clock to the end of a rivalry runs */
const healed = (/** @type {number} */ a, /** @type {number} */ b) => a > RULES.heal && b > RULES.heal;

/** the effect strength setting */
const STRENGTH = { low: 0.5, normal: 1, high: 1.5 };
const strengthOf = (/** @type {any} */ s) => STRENGTH[/** @type {keyof typeof STRENGTH} */ (s)] || 1;

/** how often NPCs challenge the user: chance per quiet day and days between two NPC challenges */
const FREQ = {
  low: { day: 0.03, gap: 14 },
  normal: { day: 0.06, gap: 7 },
  high: { day: 0.12, gap: 4 },
};
const freqOf = (/** @type {any} */ s) => FREQ[/** @type {keyof typeof FREQ} */ (s)] || FREQ.normal;

// ------------------------------------------------------------------ personalities (the same as y-social's)

const PERSONAS = ["humble", "pro", "funny", "hype", "cocky", "salty"];
const PERSONA_WEIGHTS = [22, 20, 16, 14, 16, 12];

/** FNV-1a, 32 bit */
function hash32(/** @type {string} */ str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** a pro's personality: the same id gives the same one as on Y (y-social uses this hash) */
function personaOf(/** @type {any} */ id) {
  const h = hash32("y-persona:" + id) % 100;
  let acc = 0;
  for (let i = 0; i < PERSONAS.length; i++) {
    acc += PERSONA_WEIGHTS[i];
    if (h < acc) return PERSONAS[i];
  }
  return PERSONAS[0];
}

/** personalities with a big mouth: they challenge people for fun */
const BIG_MOUTH = new Set(["cocky", "salty", "hype"]);

// ------------------------------------------------------------------ an NPC answers a challenge

/**
 * The chance that a pro says yes to the user's 1v1.
 * o: { persona, rel (pro's view of the user), gap (pro's rating minus the user's) }
 */
function acceptChance(/** @type {{ persona: string, rel: number, gap: number }} */ o) {
  let p = 0.5;
  p += { cocky: 0.25, hype: 0.15, funny: 0.1, salty: 0.1, pro: 0, humble: -0.05 }[o.persona] || 0;
  if (o.rel <= RULES.rival) p += 0.2; // wants to settle it
  else if (o.rel >= 30) p += 0.15; // a friend says yes
  const gap = Number(o.gap) || 0;
  if (gap >= 5) p += 0.1; // an easy win
  else if (gap <= -5 && o.persona !== "cocky") p -= Math.min(0.3, 0.03 * -gap); // nothing to win
  return r1(clamp(p, 0.1, 0.95) * 100) / 100;
}

/**
 * A big star may not even answer a nobody, and says so in public.
 * Returns the chance of that snub (0 when it cannot happen).
 */
function snubChance(/** @type {{ npcFollowers: number, userFollowers: number, rel: number, persona: string }} */ o) {
  const npc = Number(o.npcFollowers) || 0;
  const me = Math.max(1, Number(o.userFollowers) || 0);
  if (npc < 20000 || npc < me * 6 || o.rel >= 20) return 0;
  return o.persona === "humble" || o.persona === "pro" ? 0.3 : 0.6;
}

/**
 * Who answers how. rand: a seeded random source.
 * @returns {"accept"|"decline"|"snub"}
 */
function npcAnswer(/** @type {{ persona: string, rel: number, gap: number, npcFollowers: number, userFollowers: number }} */ o, /** @type {() => number} */ rand) {
  if (rand() < snubChance(o)) return "snub";
  return rand() < acceptChance(o) ? "accept" : "decline";
}

/**
 * Will this pro challenge the user now? why: "exchange" (a sharp reply on Y), "meeting" (after an official
 * series against the user), "random" (a big mouth on a quiet day). Returns the chance.
 */
function challengeChance(/** @type {{ why: string, level: any, persona: string, rel: number, lost?: boolean }} */ o) {
  const rival = o.level === "rival" || o.level === "nemesis";
  if (o.why === "exchange") return clamp(0.3 + (rival ? 0.2 : 0) + (BIG_MOUTH.has(o.persona) ? 0.1 : 0), 0, 0.7);
  if (o.why === "meeting") {
    if (!rival) return 0;
    if (o.lost) return o.level === "nemesis" ? 0.5 : 0.35; // revenge
    return o.persona === "cocky" ? 0.2 : 0.08; // rubbing it in
  }
  return 1;
}

// ------------------------------------------------------------------ the showmatch

/** a Poisson draw (the game's own when it is given) */
function poissonDraw(/** @type {number} */ lambda, /** @type {() => number} */ rand) {
  const l = Math.exp(-Math.max(0, lambda));
  let k = 0;
  let p = 1;
  do {
    k++;
    p *= rand();
  } while (p > l && k < 60);
  return k - 1;
}

/**
 * Goals per game for each side when the game's model is not there: the rating gap (match ratings, so every
 * condition modifier counts) decides the share of a normal total.
 */
function fallbackRates(/** @type {number} */ ra, /** @type {number} */ rb) {
  const share = 1 / (1 + Math.exp(-(ra - rb) / 6));
  const total = 5.2;
  return { home: total * share, away: total * (1 - share), share };
}

/**
 * Play a showmatch: games until one side has won more than half of bestOf. rates = { home, away, share } (goals per
 * game of side a and side b, overtime share of side a). Returns { games: [[a, b, ot]], score: [a, b], winner: 0|1 }.
 */
function playShowmatch(/** @type {{ home: number, away: number, share: number }} */ rates, /** @type {() => number} */ rand, /** @type {any} */ opts = {}) {
  const bestOf = opts.bestOf || RULES.bestOf;
  const need = Math.floor(bestOf / 2) + 1;
  const draw = typeof opts.poisson === "function" ? opts.poisson : poissonDraw;
  const games = [];
  const score = [0, 0];
  for (let i = 0; i < bestOf && score[0] < need && score[1] < need; i++) {
    let a = draw(rates.home, rand);
    let b = draw(rates.away, rand);
    let ot = false;
    if (a === b) {
      ot = true;
      if (rand() < rates.share) a++;
      else b++;
    }
    games.push([a, b, ot]);
    score[a > b ? 0 : 1]++;
  }
  return { games, score, winner: score[0] > score[1] ? 0 : 1 };
}

// ------------------------------------------------------------------ what it does

/**
 * The user's mind after a showmatch: win +3, loss -3, a rival counts 1.5 times, a nemesis twice; the strength
 * setting scales it; never more than 8 either way.
 */
function showMind(/** @type {boolean} */ won, /** @type {any} */ level, /** @type {number} */ strength) {
  const k = level === "nemesis" ? 2 : level === "rival" ? 1.5 : 1;
  return r1(clamp((won ? 3 : -3) * k * strength, -8, 8));
}

/** the user's fans after a showmatch */
const showFans = (/** @type {boolean} */ won, /** @type {any} */ level) => (won ? (level === "nemesis" ? 3 : level === "rival" ? 2 : 1.5) : level === "nemesis" ? -1.5 : -0.5);

/** reach for the game's bumpFollowers after a showmatch */
const showReach = (/** @type {boolean} */ won, /** @type {any} */ level) => (won ? (level === "nemesis" ? 3 : level === "rival" ? 2.5 : 2) : 0.5);

/** the user's mind before and after an official match against a rival's team */
function matchMind(/** @type {"before"|"won"|"lost"} */ when, /** @type {any} */ level, /** @type {number} */ strength) {
  const nem = level === "nemesis";
  const base = when === "before" ? (nem ? -2 : -1) : when === "won" ? (nem ? 5 : 3) : nem ? -5 : -3;
  return r1(base * strength);
}

/**
 * What the user's reaction to a showmatch does. how: "respect" | "trash" | "none".
 * Returns { toUser (the pro's view of the user), toPro (the user's view of the pro), fans, mind }.
 */
function reaction(/** @type {string} */ how, /** @type {boolean} */ won, /** @type {any} */ level) {
  const rival = level === "rival" || level === "nemesis";
  if (how === "respect") return won ? { toUser: rival ? 7 : 5, toPro: 3, fans: 1, mind: 0 } : { toUser: 4, toPro: 4, fans: 0.5, mind: 1 };
  if (how === "trash") return won ? { toUser: -8, toPro: -2, fans: 1, mind: 1 } : { toUser: -4, toPro: -3, fans: -2, mind: -1 };
  return won ? { toUser: -1, toPro: 0, fans: 0, mind: 0 } : { toUser: 0, toPro: 0, fans: 0, mind: 0 };
}

/** declining, ignoring, being snubbed: { toUser, toPro, fans, mind } for the user */
const SIDE = {
  userDeclines: { toUser: -2, toPro: 0, fans: -1.5, mind: -1 },
  userIgnores: { toUser: -2, toPro: 0, fans: -1, mind: 0 },
  snubbed: { toUser: 0, toPro: -3, fans: 0, mind: -1.5 },
  npcDeclines: { toUser: 0, toPro: -1, fans: 0, mind: 0, npcFans: -1.5, npcMind: -1 },
};

// ------------------------------------------------------------------ why a rivalry

/**
 * The reasons behind a rivalry, from the relation notes (both ways), the meetings and the timeline.
 * notes: [{ why }], meet: { w, l, finalLost }, timeline: [{ type }]. Returns [{ k, n }] strongest first.
 */
function reasonsOf(/** @type {any[]} */ notes, /** @type {any} */ meet, /** @type {any[]} */ timeline) {
  /** @type {Record<string, number>} */
  const c = {};
  const add = (/** @type {string} */ k, n = 1) => (c[k] = (c[k] || 0) + n);
  for (const n of notes || []) {
    const w = String((n && n.why) || "");
    if (/^y: (feindlich|kritisch|mutig) reply/.test(w)) add("replies");
    else if (/called out/.test(w)) add("callout");
    else if (/^y: (rival_jab|challenge|callout|beat_you|lost_to_you|title|award|answer)/.test(w)) add("posts");
    else if (/^rivals: trash/.test(w)) add("trash");
    else if (/^rivals: (declined|ignored|snub)/.test(w)) add("dodged");
    else if (/^rivals: showmatch/.test(w)) add("showmatch");
    else if (/lost together/.test(w)) add("mates");
  }
  if (meet) {
    if (meet.finalLost) add("final", meet.finalLost);
    if (meet.l) add("lost", meet.l);
    if (meet.w) add("won", meet.w);
    if (meet.sl || meet.sw) add("shows", (meet.sl || 0) + (meet.sw || 0));
  }
  for (const e of timeline || []) if (e && e.type === "y:feud") add("feud");
  const order = ["final", "feud", "replies", "callout", "posts", "trash", "dodged", "lost", "won", "shows", "showmatch", "mates"];
  return Object.entries(c)
    .map(([k, n]) => ({ k, n }))
    .sort((a, b) => order.indexOf(a.k) - order.indexOf(b.k))
    .slice(0, 4);
}

// ------------------------------------------------------------------ Y lines when y-social is not there

const LINES = {
  challenge: ["{target} 1v1. first to 3. you in?", "{target} let's settle it in a 1v1. name the day", "been waiting for this. {target}, 1v1 me", "{target} showmatch 1v1? the people want it"],
  user_challenge: ["{target} 1v1 me. first to 3", "{target} you talk a lot. 1v1, this week", "{target} showmatch? 1v1, whenever you want"],
  challenge_accept: ["{target} bet. see you there", "{target} deal. don't back out", "{target} finally. it's on"],
  challenge_decline: ["{target} not now, busy with real games", "{target} pass. focus is on the season", "{target} maybe another time"],
  challenge_snub: ["who? 😂", "{target} get some titles first", "i don't do charity matches"],
  challenge_dodged: ["{target} thought so", "{target} scared, got it", "the offer was there, {target}. noted"],
  showmatch_won: ["{target} gg. {score}. as expected", "{score}. {target} come back when you're ready", "{target} gg, {score} on the board"],
  showmatch_won_warm: ["{target} gg, that was fun. {score}", "{target} good games, close one. {score}"],
  showmatch_lost: ["{target} gg. {score}, you earned it", "{target} respect. {score}, rematch soon", "{target} took that one fair and square. {score}"],
  showmatch_lost_salty: ["{target} lucky bounces. {score} means nothing", "{target} enjoy it while it lasts", "{score}. rematch. now."],
  showmatch_respect: ["{target} gg, respect. that was a good one", "{target} gg wp, enjoyed that"],
  showmatch_trash: ["{target} gg. as expected", "{target} told you. {score}", "{target} next time bring your teammates"],
  rival_jab: ["{target} still waiting for you to win something that matters", "{target} another L. some things never change", "{target} looking great with two teammates, i guess"],
  rival_start: ["the beef between {target} and {author} is real now", "{target} vs {author} is the rivalry of the split", "{target} and {author} clearly can't stand each other 🍿"],
  rival_nemesis: ["{target} and {author}: this is personal now", "{target} vs {author}. nemesis level. the bracket can't come soon enough"],
};

/** one fallback line for a kind (seeded), with the slots filled */
function line(/** @type {string} */ kind, /** @type {Record<string, any>} */ vars, /** @type {() => number} */ rand) {
  const list = /** @type {any} */ (LINES)[kind] || LINES.challenge;
  const pick = list[Math.floor(rand() * list.length) % list.length];
  return String(pick).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : ""));
}

// ------------------------------------------------------------------ the showmatch in Rocket League

const BUG_BLUE = "#2f74d8";
const BUG_ORANGE = "#e07b2c";
/** a short tag for the crest tile: the name in capitals, letters and digits only, at most 4 */
function bugTag(/** @type {any} */ name) {
  const t = String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
  return (t || "1V1").slice(0, 4);
}
/**
 * The game's in-game score line and kick-off card for a showmatch. The game builds them from the clubs of the
 * fixture ("KICK OFF", two crests); a showmatch is two players, so it shows them the way ranked does: their
 * names, no crests, "SHOWMATCH 1V1" and the rivalry when there is one.
 * spec: the game's { header, style, left, right, ... } (left = the user's side)
 * info: { you: name, pro: name, level: "rival" | "nemesis" | null }
 */
function showBug(/** @type {any} */ spec, /** @type {any} */ info) {
  if (!spec || typeof spec !== "object" || !info) return spec;
  const head = ["SHOWMATCH 1V1"];
  if (info.level === "nemesis") head.push("NEMESIS");
  else if (info.level === "rival") head.push("RIVALS");
  const side = (/** @type {any} */ base, /** @type {any} */ name, /** @type {string} */ color) => ({
    ...(base && typeof base === "object" ? base : {}),
    abbrev: bugTag(name),
    name: String(name || "").trim() || "?",
    logoPath: null,
    crop: null,
    dark: false,
    color,
  });
  return { ...spec, style: "regional", header: head, left: side(spec.left, info.you, BUG_BLUE), right: side(spec.right, info.pro, BUG_ORANGE) };
}

module.exports = {
  RULES,
  FREQ,
  STRENGTH,
  SIDE,
  PERSONAS,
  BIG_MOUTH,
  LINES,
  isDate,
  addDays,
  daysBetween,
  clamp,
  r1,
  levelFor,
  healed,
  strengthOf,
  freqOf,
  hash32,
  personaOf,
  acceptChance,
  snubChance,
  npcAnswer,
  challengeChance,
  poissonDraw,
  fallbackRates,
  playShowmatch,
  showMind,
  showFans,
  showReach,
  matchMind,
  reaction,
  reasonsOf,
  line,
  bugTag,
  showBug,
};
