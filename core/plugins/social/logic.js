// @ts-check
"use strict";

/**
 * Friends & messages: the rules, without the game (tested in test/social.test.js).
 *
 *  - who someone is to the user (group): party, friends, team, rivals, known
 *  - what the user can write to him now (presets), by what happened between them and around them
 *  - how he answers (mood), by what he thinks of the user and his personality (the same one he has on Y)
 */
const T = require("./texts");

/** how much a conversation may do */
const LIMIT = {
  /** messages to one person in a day: after that he stops answering (and it annoys him a little) */
  perDay: 3,
  /** the same kind of message to one person again after this many days (invites follow ranked's own rules) */
  cooldown: 3,
  /** an apology again after this many days */
  sorry: 14,
  /** "thanks for the support" again after this many days */
  thanks: 30,
  /** messages players start in a day, at most */
  inbound: 2,
  /** a conversation keeps this many messages */
  keep: 60,
  /** conversations kept (the oldest quiet ones go first) */
  threads: 80,
  /** the same line (the same text, whoever's key it is) not again in one conversation within this many days */
  lines: 120,
  /** messages a player starts on his own: at most one a day from the same player */
  perContact: 1,
  /** days a player waits before he writes the same kind of message again (default of the setting "dmPause") */
  pause: 7,
  /** the welcome of a team-mate: once per team, again only after this many days */
  welcome: 365,
  /** messages to one creator in a day (the creators' DMs are the game's: the user writes there now and then) */
  creatorPerDay: 1,
  /** the same kind of message to one creator again after this many days */
  creatorPause: 7,
};

/** what a message does to what he thinks of the user (ctx.career.relate, small steps) */
const EFFECT = { smalltalk: 0.4, gg: 0.6, congrats: 0.6, chin: 0.6, thanks: 0.6, reply: 0.3, sorryYes: 3, trash: -1.5, spam: -0.5 };

/** what he thinks of the user from here on counts as warm / cold */
const WARM = 25;
const COLD = -15;

// ------------------------------------------------------------------ personality (the same as on Y)

const PERSONAS = ["humble", "pro", "funny", "hype", "cocky", "salty"];
const PERSONA_WEIGHTS = [22, 20, 16, 14, 16, 12];
function hash32(/** @type {string} */ str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** a pro's personality: y-social and rivals use the same hash, so he is the same person everywhere */
function personaOf(/** @type {any} */ id) {
  const h = hash32("y-persona:" + id) % 100;
  let acc = 0;
  for (let i = 0; i < PERSONAS.length; i++) {
    acc += PERSONA_WEIGHTS[i];
    if (h < acc) return PERSONAS[i];
  }
  return PERSONAS[0];
}

// ------------------------------------------------------------------ texts

const langOf = (/** @type {any} */ lang) => (String(lang || "").startsWith("de") ? "de" : "en");
function fill(/** @type {string} */ s, /** @type {Record<string, any>} */ vars) {
  return String(s).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
}
/**
 * One text of a list in a language: entry { de: [..], en: [..] } (or plain strings), variant v.
 * With t (the plugin's ctx.t from main.js) the variant goes through it as { de, en }, so a language without its
 * own text is looked up by the English one (language packs); without t the old de/en pick (tests).
 * @param {any} entry @param {string} lang @param {number} v @param {Record<string, any>} [vars]
 * @param {(text: any, vars?: Record<string, any>) => string} [t]
 */
function textOf(entry, lang, v, vars, t) {
  if (!entry) return "";
  const at = (/** @type {any} */ list) => {
    const arr = Array.isArray(list) ? list : [list];
    return arr.length ? arr[Math.abs(Number(v) || 0) % arr.length] : undefined;
  };
  if (typeof t === "function") {
    /** @type {Record<string, any>} */
    const o = {};
    for (const k of Object.keys(entry)) {
      const s = at(entry[k]);
      if (s != null) o[k] = s;
    }
    if (!Object.keys(o).length) return "";
    return t(o, vars || {});
  }
  const s = at(entry[langOf(lang)] || entry.en);
  if (s == null) return "";
  return fill(s, vars || {});
}
/** how many variants a text has */
const variants = (/** @type {any} */ entry) => (entry && Array.isArray(entry.en) ? entry.en.length : 1);

/**
 * a message of a conversation as text: { by: "me"|"them", key, v, vars }
 * @param {any} m @param {string} lang @param {(text: any, vars?: Record<string, any>) => string} [t] ctx.t (see textOf)
 */
function messageText(m, lang, t) {
  if (!m) return "";
  if (m.by === "note") return textOf(T.NOTE[m.key], lang, 0, { ...(m.vars || {}), why: m.vars && m.vars.why ? textOf(T.WHY[m.vars.why] || T.WHY.error, lang, 0, undefined, t) : "" }, t);
  return textOf(entryOf(m), lang, m.v, m.vars, t);
}

/** the text list a message of the user or of a player comes from ({ de: [..], en: [..] }), or null */
function entryOf(/** @type {any} */ m) {
  if (!m) return null;
  if (m.by === "me") return (T.SAY[m.key] && T.SAY[m.key].text) || null;
  if (m.by !== "them") return null;
  const [kind, mood] = String(m.key || "").split(":");
  if (mood) return (T.ANSWER[kind] && T.ANSWER[kind][mood]) || null;
  return T.WRITE[kind] || null;
}

// ------------------------------------------------------------------ who he is to the user

/**
 * The group in the friends list (one per person, the first that fits):
 *   party    in the user's ranked party now
 *   friends  you follow each other, or you like each other (both ways), or regular party partners
 *   team     the user's own team
 *   rivals   a rivalry, or he cannot stand the user
 *   known    everyone else the user knows (followed, met in ranked, wrote to)
 * @param {{ party?: boolean, mutual?: boolean, him?: number, me?: number, sessions?: number, team?: boolean, rival?: boolean }} p
 */
function groupOf(p) {
  if (p.party) return "party";
  if (p.rival || (Number(p.him) || 0) <= -40) return "rivals";
  if (p.mutual || ((Number(p.him) || 0) >= 30 && (Number(p.me) || 0) >= 20) || (Number(p.sessions) || 0) >= 2) return "friends";
  if (p.team) return "team";
  return "known";
}
const GROUPS = ["party", "friends", "team", "rivals", "known"];

/** a person's place in his group: unread first, then the latest conversation, then the closest */
function byCloseness(/** @type {any} */ a, /** @type {any} */ b) {
  return (b.unread || 0) - (a.unread || 0) || String(b.last || "").localeCompare(String(a.last || "")) || (b.chem || 0) - (a.chem || 0) || (b.followers || 0) - (a.followers || 0);
}

// ------------------------------------------------------------------ what the user can write

const daysBetween = (/** @type {string} */ a, /** @type {string} */ b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

/**
 * The messages the user can send him now, in the order they show (the fitting answer to his last message first).
 * @param {{ today: string, lastThem?: string|null, him?: number, followsMe?: boolean, rival?: boolean,
 *   recent?: { gg?: boolean, won?: string|null, lost?: string|null }, party?: Record<string, string|null>|null,
 *   canScrim?: boolean, canChallenge?: boolean, sentToday?: number, used?: Record<string, string> }} c
 * @returns {string[]}
 */
function presets(c) {
  if ((Number(c.sentToday) || 0) >= LIMIT.perDay) return [];
  const him = Number(c.him) || 0;
  const used = c.used || {};
  const ago = (/** @type {string} */ k) => (used[k] ? daysBetween(used[k], c.today) : Infinity);
  const fresh = (/** @type {string} */ k, /** @type {number} */ days) => ago(k) >= days;
  const out = [];
  // an answer to what he wrote last
  const last = String(c.lastThem || "");
  if (/^(won|lost|welcome)$/.test(last)) out.push("re.thanks");
  else if (last === "matchday") out.push("re.yes");
  else if (last === "jab") out.push("re.calm");
  else if (last === "hello") out.push("re.hello");
  // something to do together
  const party = c.party || {};
  if (party[2] === "ok") out.push("duo");
  if (party[3] === "ok") out.push("trio");
  if (c.canScrim) out.push("scrim");
  // what happened lately
  const recent = c.recent || {};
  if (recent.won && fresh("congrats", LIMIT.cooldown)) out.push("congrats");
  else if (recent.lost && fresh("chin", LIMIT.cooldown)) out.push("chin");
  if (recent.gg && fresh("gg", LIMIT.cooldown)) out.push("gg");
  if (c.followsMe && him >= 0 && fresh("thanks", LIMIT.thanks)) out.push("thanks");
  if (fresh("smalltalk", 1)) out.push("smalltalk");
  if (him <= COLD && fresh("sorry", LIMIT.sorry)) out.push("sorry");
  if (c.canChallenge) out.push("challenge");
  if ((him <= -20 || c.rival) && fresh("trash", 1)) out.push("trash");
  return [...new Set(out)];
}

/**
 * What the user can write to a creator in the panel now (the creators' DMs are the game's): thanks after the
 * creator wrote, a word about the offer while the deal is open, a compliment, "busy right now". One message a day
 * to one creator, the same kind again only after a pause. A deal itself (yes, no, terms) stays in the game's Y.
 * @param {{ today: string, lastThem?: boolean, deal?: boolean, sentToday?: number, used?: Record<string, string> }} c
 * @returns {string[]}
 */
function creatorPresets(c) {
  if ((Number(c.sentToday) || 0) >= LIMIT.creatorPerDay) return [];
  const used = c.used || {};
  const fresh = (/** @type {string} */ k) => !used[k] || daysBetween(used[k], c.today) >= LIMIT.creatorPause;
  const out = [];
  if (c.lastThem && fresh("c.thanks")) out.push("c.thanks");
  if (c.deal && fresh("c.details")) out.push("c.details");
  if (fresh("c.content")) out.push("c.content");
  if (c.deal && fresh("c.later")) out.push("c.later");
  return out;
}

/** the user wrote something social: how he takes it (the key of his answer is `${kind}:${mood}`) */
function moodFor(/** @type {string} */ kind, /** @type {number} */ him, /** @type {string} */ persona) {
  const h = Number(him) || 0;
  if (kind === "trash" || kind === "re.calm") {
    if (persona === "funny" && h > -50) return "funny";
    if (persona === "cocky" || persona === "salty" || persona === "hype" || h <= -30) return "hot";
    return "calm";
  }
  if (kind === "sorry") return h > -45 ? "yes" : "no";
  if (h >= WARM) return "warm";
  if (h <= COLD) return "cold";
  return "neutral";
}

/** ranked's reason for a no → the answer he writes */
function partyNo(/** @type {string} */ why) {
  return ["tired", "busy", "rel", "gap", "match"].includes(why) ? why : "no";
}

/** what a social message does to what he thinks of the user (the answer of an apology decides) */
function effectOf(/** @type {string} */ kind, /** @type {string} */ mood) {
  if (kind === "sorry") return mood === "yes" ? EFFECT.sorryYes : 0;
  if (kind === "trash") return EFFECT.trash;
  if (kind.startsWith("re.")) return kind === "re.calm" ? 0 : EFFECT.reply;
  if (mood === "cold") return 0;
  return /** @type {any} */ (EFFECT)[kind] || 0;
}

/**
 * Keep a conversation small: the last LIMIT.keep messages.
 * @param {any[]} list
 */
function trim(list) {
  return list.length > LIMIT.keep ? list.slice(list.length - LIMIT.keep) : list;
}

/**
 * Keep the number of conversations small: the quiet old ones without unread messages go first.
 * @param {Record<string, any>} threads
 */
function pruneThreads(threads) {
  const ids = Object.keys(threads);
  if (ids.length <= LIMIT.threads) return threads;
  const drop = ids
    .filter((id) => !threads[id].unread)
    .sort((a, b) => String(threads[a].last || "").localeCompare(String(threads[b].last || "")))
    .slice(0, ids.length - LIMIT.threads);
  for (const id of drop) delete threads[id];
  return threads;
}

// ------------------------------------------------------------------ no repeats

/**
 * The id of a line: the speaker and the English template, hashed. Two keys with the same text ("Ok.") are the
 * same line, so a conversation never shows it twice in a row of answers.
 * @param {"me"|"them"} by @param {any} entry @param {number} v
 */
function lineId(by, entry, v) {
  if (!entry) return "";
  const list = Array.isArray(entry.en) ? entry.en : [entry.en];
  const s = list.length ? list[Math.abs(Number(v) || 0) % list.length] : "";
  return (by === "me" ? "m" : "t") + hash32(String(s)).toString(36);
}

/** the line memory of a conversation (lines: { id: date }) built from its messages, for conversations from before it */
function linesFrom(/** @type {any[]} */ msgs, /** @type {(m: any) => any} */ entryOf) {
  /** @type {Record<string, string>} */
  const out = {};
  for (const m of msgs || []) {
    if (!m || (m.by !== "me" && m.by !== "them")) continue;
    const id = lineId(m.by, entryOf(m), m.v);
    if (id && (!out[id] || String(m.date || "") > out[id])) out[id] = String(m.date || "");
  }
  return out;
}

/**
 * Pick a variant of a text that this conversation has not had within LIMIT.lines days.
 * Among the fresh ones the seed decides (the same seed, the same pick: the button shows what will be sent).
 * Nothing fresh left: with must (an answer the user asked for) the line used longest ago, else -1 (nothing is
 * written: a player rather stays quiet than says the same again).
 * @param {{ by: "me"|"them", entry: any, lines?: Record<string, string>, today: string, seed?: number, must?: boolean, days?: number }} o
 * @returns {number}
 */
function pickLine(o) {
  const n = Math.max(1, variants(o.entry));
  const lines = o.lines || {};
  const days = o.days == null ? LIMIT.lines : o.days;
  const ago = (/** @type {number} */ v) => {
    const at = lines[lineId(o.by, o.entry, v)];
    return at ? daysBetween(at, o.today) : Infinity;
  };
  const fresh = [];
  for (let v = 0; v < n; v++) if (ago(v) >= days) fresh.push(v);
  const seed = Math.abs(Number(o.seed) || 0);
  if (fresh.length) return fresh[seed % fresh.length];
  if (!o.must) return -1;
  let best = 0;
  for (let v = 1; v < n; v++) if (ago(v) > ago(best)) best = v;
  return best;
}

/** forget lines older than the window (the memory stays small) */
function pruneLines(/** @type {Record<string, string>} */ lines, /** @type {string} */ today) {
  for (const [id, at] of Object.entries(lines || {})) if (!at || daysBetween(at, today) >= LIMIT.lines) delete lines[id];
  return lines;
}

/**
 * May this player start a message of this kind today? (got: { kind: date, day: date } of his conversation)
 *  - one message of his own a day at most
 *  - the same kind again only after `pause` days (a welcome: once per team, see LIMIT.welcome)
 * @param {Record<string, string>|null|undefined} got @param {string} kind @param {string} today @param {number} [pause]
 */
function mayWrite(got, kind, today, pause) {
  const g = got || {};
  if (g.day === today) return false;
  const wait = String(kind).startsWith("welcome") ? LIMIT.welcome : Math.max(1, Number(pause) || LIMIT.pause);
  return !g[kind] || daysBetween(g[kind], today) >= wait;
}

/** the seeded order in which candidates are tried: each one once, the first fitting one writes */
function seededOrder(/** @type {any[]} */ list, /** @type {() => number} */ rand) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1)) % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

module.exports = { entryOf, lineId, linesFrom, pickLine, pruneLines, mayWrite, seededOrder, hash32, LIMIT, EFFECT, WARM, COLD, GROUPS, personaOf, textOf, variants, messageText, fill, langOf, groupOf, byCloseness, presets, creatorPresets, moodFor, partyNo, effectOf, trim, pruneThreads, daysBetween };
