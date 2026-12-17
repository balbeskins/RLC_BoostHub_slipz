"use strict";

/**
 * Personal staff (player careers): the rules, without game access, so they can be tested on their own.
 *
 * Real pros pay a few people of their own on top of what the club gives them. Four roles, each in three tiers:
 *   coach    personal coach: more from training (the career's "training" modifier), sessions with team-mates
 *   mental   mental coach: a steadier head (condition "mind"), losses hurt morale less
 *   physio   physio: less load and a fitter body day by day, shorter injuries, the physio booking is free
 *   analyst  analyst: a report before every series, a little sharper on match days (rating), a monthly review
 *   social   social media manager: posts on Y for the user and grows the channels (creator-hub does the posting and
 *            reads him through the service "player-staff"; what he posts is switched in Career → Socials)
 * Each one is a person with a name, a tier, a manner and a weekly wage from the user's wallet, and an opinion of the
 * user (the shared relation "staff:<id>" -> user): paid on time, listened to and praised he works a little better;
 * unpaid or treated badly a little worse, and in the end he quits. All effects are small next to the player's own
 * skill (see the systems-as-one rule: bought things are a small extra).
 */

const ROLES = ["coach", "mental", "physio", "analyst", "social"];
const TIERS = [1, 2, 3];
const MANNERS = ["calm", "demanding", "easy", "analytical"];

/** what each role does per tier (before the strength setting and his opinion of the user) */
const EFFECT = {
  coach: { training: [0.06, 0.12, 0.2] }, // share more from training
  mental: { mind: [0.25, 0.45, 0.7], soften: [0.1, 0.2, 0.3] }, // mind a day; share of a morale loss taken away
  physio: { fatigue: [0.4, 0.8, 1.2], fitness: [0.2, 0.4, 0.6], shorten: [0.15, 0.3, 0.45] }, // a day; share of an absence
  analyst: { rating: [0.5, 1, 1.5] }, // match rating points on match days (not in ranked; the game rounds the rating)
  social: { reach: [0.05, 0.1, 0.18] }, // share faster channel growth (creator-hub/pr.js has the same tiers)
};
const STRENGTH = { low: 0.5, normal: 1, high: 1.5 };
/** weekly wage: a share of the user's weekly wage, at least `min` (rounded to 50) */
const WAGE = { share: [0.08, 0.17, 0.32], min: [150, 300, 600] };
const WAGE_SCALE = { low: 0.6, normal: 1, high: 1.5 };
const MARKET_SIZE = 3;
const MARKET_DAYS = 28;
/** days before someone who left can be hired again: let go by the user, or left on their own */
const REHIRE_DAYS = { fired: 7, unpaid: 21, mood: 21 };
/** how many former staff stay on the lists */
const FORMER_MAX = 12;
const PAY_DAYS = 7;
const QUIT_AT = -45; // his opinion of the user at which he leaves
const UNPAID_QUIT = 2; // missed paydays in a row

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const round50 = (v) => Math.max(50, Math.round(v / 50) * 50);
const r2 = (v) => Math.round(v * 100) / 100;

// ------------------------------------------------------------------ dates

const isDate = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
function addDays(iso, n) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function daysBetween(a, b) {
  if (!isDate(a) || !isDate(b)) return 0;
  return Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86400000);
}

// ------------------------------------------------------------------ people

const FIRST = ["Alex", "Sam", "Jonas", "Lea", "Marco", "Nina", "Tom", "Elif", "Lucas", "Mia", "Noah", "Sara", "Felix", "Ines", "David", "Julia", "Ravi", "Hana", "Oskar", "Clara", "Mateo", "Yara", "Leon", "Emma", "Karim", "Sofia", "Jan", "Amara", "Theo", "Lina"];
const LAST = ["Berger", "Novak", "Laurent", "Okafor", "Lindqvist", "Moreau", "Kowalski", "Santos", "Hartmann", "Rossi", "Jensen", "Duarte", "Weber", "Nakamura", "Brennan", "Keller", "Dubois", "Haddad", "Fischer", "Varga", "Costa", "Meyer", "Nilsen", "Ortega", "Schmid", "Kaya", "Lambert", "Horvat", "Silva", "Brandt"];

/** a seeded random in 0..1 from a text (the same key gives the same numbers) */
function rng(key) {
  let h = 2166136261;
  for (const ch of String(key)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  let x = h >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return (x >>> 0) / 4294967296;
  };
}
const pick = (rand, list) => list[Math.floor(rand() * list.length) % list.length];

/** the weekly wage of a tier for a user who earns `userWage` a week */
function wageFor(tier, userWage, scale = "normal") {
  const t = clamp(num(tier, 1), 1, 3) - 1;
  const base = Math.max(WAGE.min[t], num(userWage) * WAGE.share[t]);
  return round50(base * (WAGE_SCALE[scale] || 1));
}

/**
 * The candidates of a role for this market (one per tier where it can, a little spread in wage), named after a seed.
 * `taken`: names already in the user's staff, never offered twice. `own`: names of your own staff of this role (World
 * plus → My world), offered first.
 */
function market(role, seed, userWage, scale = "normal", taken = [], own = []) {
  const rand = rng(`${seed}:${role}`);
  const out = [];
  const used = new Set(taken);
  // staff you made yourself (World plus → My world) come first
  const mine = (own || []).map((n) => String(n || "").trim()).filter((n) => n && !used.has(n));
  for (let i = 0; i < MARKET_SIZE; i++) {
    const tier = TIERS[i % TIERS.length];
    let name = mine.length ? /** @type {string} */ (mine.shift()) : "";
    for (let k = 0; k < 20 && (!name || used.has(name)); k++) name = `${pick(rand, FIRST)} ${pick(rand, LAST)}`;
    used.add(name);
    const wage = round50(wageFor(tier, userWage, scale) * (0.9 + rand() * 0.25));
    out.push({ id: `${role}-${seed}-${i}`.replace(/[^a-z0-9-]/gi, ""), role, name, tier, manner: pick(rand, MANNERS), wage });
  }
  return out;
}

/** the user's money needed to sign him: one week's wage */
const signFee = (person) => num(person && person.wage);
/** to let him go: one more week's wage */
const severance = (person) => num(person && person.wage);

// ------------------------------------------------------------------ what he does

/** how well he works for the user: 0.85 (he dislikes him) .. 1.15 (he likes him), and his focus after a hard word */
function moodFactor(opinion, focused = false) {
  const o = clamp(num(opinion), -100, 100);
  return r2((0.85 + 0.3 * ((o + 100) / 200)) * (focused ? 1.1 : 1));
}

/**
 * One effect of the user's staff member of `role` (null when there is none): the tier's value times the strength
 * setting times his mood. `which` is a key of EFFECT[role].
 */
function effect(person, which, opts = {}) {
  if (!person || !EFFECT[person.role] || !EFFECT[person.role][which]) return 0;
  const base = EFFECT[person.role][which][clamp(num(person.tier, 1), 1, 3) - 1];
  const s = STRENGTH[opts.strength] != null ? STRENGTH[opts.strength] : 1;
  return r2(base * s * moodFactor(opts.opinion, opts.focused));
}

// ------------------------------------------------------------------ talks: the user and his staff

/**
 * What the user can say to a staff member. days = cooldown; rel = his opinion change; cost = in weeks of his wage.
 * "work" (with a team-mate) and "raise" have effects in main.js; the rest is the talk itself.
 */
const TALKS = {
  advice: { days: 3, rel: 1 },
  praise: { days: 10, rel: 4 },
  push: { days: 14, rel: -5 }, // a hard word: he focuses (a few weeks better) if he likes the user, else it only hurts
  raise: { days: 28, rel: 9, raise: 0.1 },
  work: { days: 14, rel: 1, cost: 1 }, // he works with a team-mate for a while
};
const PUSH_FOCUS_DAYS = 21;

/** can the user say `talk` now (cooldown), and if not, in how many days */
function talkReady(last, talk, today) {
  const t = TALKS[talk];
  if (!t) return { ok: false, left: 0 };
  if (!isDate(last)) return { ok: true, left: 0 };
  const left = Math.max(0, t.days - daysBetween(last, today));
  return { ok: left === 0, left };
}

/** a hard word: does it focus him (he likes the user enough) or only hurt */
const pushFocuses = (opinion) => num(opinion) >= 10;

/**
 * The tip a staff member gives when asked, from what he sees: a key of texts.js TIP and its numbers.
 * c = the user's condition { fitness, mind, fatigue }, next = days to the next series (or null), form = the user's form.
 */
function adviceFor(role, c, next, form) {
  const cond = c || {};
  if (role === "physio") {
    if (num(cond.fatigue) >= 70) return { key: "physio.rest", vars: { fatigue: Math.round(num(cond.fatigue)) } };
    if (num(cond.fitness) < 55) return { key: "physio.body", vars: { fitness: Math.round(num(cond.fitness)) } };
    return { key: "physio.fine", vars: {} };
  }
  if (role === "mental") {
    if (num(cond.mind) < 45) return { key: "mental.low", vars: { mind: Math.round(num(cond.mind)) } };
    if (next != null && next <= 2) return { key: "mental.match", vars: { days: next } };
    return { key: "mental.fine", vars: {} };
  }
  if (role === "social") {
    if (next != null && next <= 2) return { key: "social.match", vars: { days: next } };
    return { key: num(form) < 0 ? "social.low" : "social.fine", vars: {} };
  }
  if (role === "analyst") {
    if (next != null && next <= 3) return { key: "analyst.next", vars: { days: next } };
    return { key: "analyst.form", vars: { form: num(form) >= 0 ? `+${num(form)}` : String(num(form)) } };
  }
  if (num(cond.fatigue) >= 65) return { key: "coach.tired", vars: {} };
  return { key: num(form) < 0 ? "coach.form" : "coach.drill", vars: {} };
}

/**
 * Working with a team-mate for a while: what it does to him. Returns the condition change and how much he and the
 * user grow together (relation steps both ways; chemistry is read from them).
 */
function workWith(role, tier) {
  const t = clamp(num(tier, 1), 1, 3);
  if (role === "physio") return { nudge: { fatigue: -6 - 2 * t, fitness: 3 + t }, bond: 2 };
  if (role === "mental") return { nudge: { mind: 3 + 2 * t }, bond: 2, morale: 1 + t };
  if (role === "coach") return { nudge: {}, bond: 3 + t };
  if (role === "social") return null; // he works for the user's channels, not with team-mates
  return { nudge: {}, bond: 2, morale: t };
}

// ------------------------------------------------------------------ the week: pay, mood, leaving

/**
 * A payday: whether he is paid and what changes. paid = the wallet had it. Returns { opinion: delta, unpaid: count,
 * quits: bool }.
 */
function payday(paid, unpaid) {
  if (paid) return { opinion: 1, unpaid: 0, quits: false };
  const n = num(unpaid) + 1;
  return { opinion: -15, unpaid: n, quits: n >= UNPAID_QUIT };
}

/** after a series: how his opinion moves (won / lost, a big defeat), and what he says (a key of texts.js AFTER) */
function afterSeries(role, won, margin) {
  const big = Math.abs(num(margin)) >= 3;
  const rel = won ? 1 : big ? -1 : 0;
  const key = `${role}.${won ? (big ? "bigwin" : "win") : big ? "bigloss" : "loss"}`;
  return { rel, key };
}

/** does he leave: too low an opinion of the user */
const quits = (opinion) => num(opinion) <= QUIT_AT;

// ------------------------------------------------------------------ interactions with others

/**
 * What a staff member may do on his own this week with the user's team-mates, from what he sees. mates: [{ id, name,
 * fatigue, mind }]. Returns null or { kind, mate, nudge, bond } (the main part applies it).
 */
function weeklyInitiative(role, mates, rand) {
  const list = (mates || []).filter((m) => m && m.id != null);
  if (!list.length) return null;
  if (role === "physio") {
    const tired = list.filter((m) => num(m.fatigue) >= 60).sort((a, b) => num(b.fatigue) - num(a.fatigue))[0];
    return tired ? { kind: "physio.mate", mate: tired, nudge: { fatigue: -5 }, bond: 1 } : null;
  }
  if (role === "mental") {
    const low = list.filter((m) => num(m.mind) < 45).sort((a, b) => num(a.mind) - num(b.mind))[0];
    return low ? { kind: "mental.mate", mate: low, nudge: { mind: 3 }, bond: 1 } : null;
  }
  if (role === "coach") {
    if (rand() < 0.5) return null;
    const m = list[Math.floor(rand() * list.length) % list.length];
    return { kind: "coach.session", mate: m, nudge: {}, bond: 1 };
  }
  return null;
}

/**
 * A clash between the personal coach and the club coach: more likely when the club coach thinks little of the user.
 * Returns the chance this week (0..0.25).
 */
function clashChance(clubCoachOpinion, manner) {
  const o = clamp(num(clubCoachOpinion), -100, 100);
  const base = 0.04 + Math.max(0, -o) / 100 * 0.15;
  return r2(clamp(base * (manner === "demanding" ? 1.5 : manner === "easy" ? 0.6 : 1), 0, 0.25));
}

/** the two ways out of a clash: side with the club coach or with your own; relation changes for each */
const CLASH = {
  club: { club: 6, own: -8 },
  own: { club: -6, own: 6 },
};

module.exports = {
  ROLES,
  TIERS,
  MANNERS,
  EFFECT,
  STRENGTH,
  WAGE,
  WAGE_SCALE,
  MARKET_SIZE,
  MARKET_DAYS,
  REHIRE_DAYS,
  FORMER_MAX,
  PAY_DAYS,
  QUIT_AT,
  UNPAID_QUIT,
  TALKS,
  PUSH_FOCUS_DAYS,
  CLASH,
  clamp,
  isDate,
  addDays,
  daysBetween,
  rng,
  wageFor,
  market,
  signFee,
  severance,
  moodFactor,
  effect,
  talkReady,
  pushFocuses,
  adviceFor,
  workWith,
  payday,
  afterSeries,
  quits,
  weeklyInitiative,
  clashChance,
};
