"use strict";

/**
 * The Y text engine (pure: no game, no core). It writes a post from parts:
 *
 *   [opener] core [detail] [closer] [slang] [emoji]
 *
 * picked by situation x tone (x language), coloured by the author's personality (casing, stops, emoji, slang),
 * with slots like {target} {score} {stat} filled in. A line is only used when all its slots have a value.
 * Every text that is posted is remembered as a hash (per career, capped); a recent text is never used again.
 */

const PARTS = { en: require("./parts/en"), de: require("./parts/de") };
// the second set (1v1 duels, the user's own posts) joins the first
for (const [lang, more] of [["en", require("./parts/en-more")], ["de", require("./parts/de-more")]]) {
  Object.assign(PARTS[lang].sits, more.sits);
  PARTS[lang].compose = more.compose;
  PARTS[lang].reply.challenge.decline = more.replyDecline;
}
// the scene: posts of the pros that are not about the user (the feed is not all about you)
for (const [lang, scene] of [["en", require("./parts/en-scene")], ["de", require("./parts/de-scene")]]) Object.assign(PARTS[lang].sits, scene.sits);
// the answers of the user by what the post is (praise, a declined 1v1, a rumour, ...)
for (const [lang, more] of [["en", require("./parts/en-reply")], ["de", require("./parts/de-reply")]]) Object.assign(PARTS[lang].reply, more.reply);

/** what the user can post (composer): kind -> tones, in order; target: needed, optional or none */
const COMPOSE = {
  announce: { tones: ["cool", "mutig", "elegant", "feindlich"], target: "optional" },
  challenge: { tones: ["cool", "mutig", "nett", "elegant", "feindlich"], target: "needed" },
  praise: { tones: ["nett", "cool", "elegant"], target: "needed" },
  critic: { tones: ["kritisch", "cool", "feindlich"], target: "needed" },
  mood: { tones: ["cool", "nett", "mutig", "kritisch"], target: "none" },
};

/** tones of posts written by others, from friendly to hostile */
const POST_TONES = ["warm", "neutral", "tease", "salty", "hostile"];
/** tones of the user's replies */
const REPLY_TONES = ["nett", "cool", "elegant", "mutig", "kritisch", "feindlich"];
const PERSONAS = ["humble", "pro", "funny", "hype", "cocky", "salty"];
const PERSONA_WEIGHTS = [22, 20, 16, 14, 16, 12];

/** how each personality writes */
const STYLE = {
  humble: { casing: "sentence", stops: 0.8, open: 0.3, detail: 0.5, close: 0.45, slang: 0, emoji: 0.35, own: ["🙏", "💪", "🫡"] },
  pro: { casing: "sentence", stops: 1, open: 0.25, detail: 0.55, close: 0.35, slang: 0, emoji: 0.1, own: ["🤝", "📈"] },
  funny: { casing: "lower", stops: 0, open: 0.5, detail: 0.45, close: 0.4, slang: 0.45, emoji: 0.7, own: ["💀", "😭", "😂"] },
  hype: { casing: "shout", stops: 0, open: 0.55, detail: 0.45, close: 0.35, slang: 0.4, emoji: 0.8, own: ["🔥", "🚀", "😤"] },
  cocky: { casing: "lower", stops: 0, open: 0.4, detail: 0.5, close: 0.5, slang: 0.35, emoji: 0.4, own: ["😴", "🤫", "😮‍💨"] },
  salty: { casing: "lower", stops: 0.3, open: 0.45, detail: 0.5, close: 0.45, slang: 0.25, emoji: 0.3, own: ["🙄", "😐"] },
  /** the user's own replies */
  user: { casing: "lower", stops: 0, open: 0, detail: 0, close: 0.3, slang: 0, emoji: 0.3, own: [] },
  /** clubs and media desks: full sentences, no slang, no openers */
  org: { casing: "sentence", stops: 1, open: 0, detail: 0.5, close: 0, slang: 0, emoji: 0.35, own: ["📣", "🔥", "👀"] },
  /** fan and media accounts */
  fan: { casing: "lower", stops: 0, open: 0.2, detail: 0, close: 0, slang: 0, emoji: 0.45, own: ["🍿", "👀", "🔥"] },
};

const USED_MAX = 1200;

// ------------------------------------------------------------------ random and hashing

/** FNV-1a, 32 bit */
function hash32(str) {
  let h = 2166136261;
  const s = String(str);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** small seeded random source (mulberry32) */
function rng(seed) {
  let a = (typeof seed === "number" ? seed : hash32(seed)) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** slang only where it fits the tone: a salty word never under a warm post, no hype under an attack */
function slangFor(P, persona, tone) {
  const list = P.slang[persona] || [];
  if (persona === "salty") return tone === "salty" || tone === "hostile" || tone === "tease" ? list : [];
  if (persona === "hype") return tone === "warm" || tone === "neutral" ? list : [];
  return list;
}

const pick = (rand, list) => (list && list.length ? list[Math.floor(rand() * list.length) % list.length] : null);

/** a stable personality for an author id (same id, same personality, in every career) */
function personaOf(id) {
  const h = hash32("y-persona:" + id) % 100;
  let acc = 0;
  for (let i = 0; i < PERSONAS.length; i++) {
    acc += PERSONA_WEIGHTS[i];
    if (h < acc) return PERSONAS[i];
  }
  return PERSONAS[0];
}

// ------------------------------------------------------------------ parts

function langOf(lang) {
  return PARTS[lang] ? lang : "en";
}

/** the other language of a post (the game translates between English and the language set) */
const otherLang = (lang) => (langOf(lang) === "de" ? "en" : "de");

/** the part set of a situation (German falls back to English for missing situations) */
function sitParts(lang, sit) {
  const own = PARTS[langOf(lang)].sits[sit];
  return own || PARTS.en.sits[sit] || null;
}

/**
 * Slot values for one language: a value may be given in both ({ de, en }), e.g. "2-1 in our series this season",
 * so the same post can be written in the other language too (the game's "Translate post").
 */
function slotsFor(slots, lang) {
  const out = {};
  for (const [k, v] of Object.entries(slots || {})) {
    if (v && typeof v === "object" && !Array.isArray(v) && ("de" in v || "en" in v)) out[k] = v[langOf(lang)] != null ? v[langOf(lang)] : v.en;
    else out[k] = v;
  }
  return out;
}

/** tones a situation has lines for */
function tonesOf(sit, lang = "en") {
  const s = sitParts(lang, sit);
  return s ? POST_TONES.filter((t) => s[t] && s[t].core && s[t].core.length) : [];
}

/** the tone itself if the situation has it, else the nearest one (towards neutral first) */
function nearestTone(sit, tone, lang = "en") {
  const have = tonesOf(sit, lang);
  if (!have.length) return null;
  if (have.includes(tone)) return tone;
  const at = POST_TONES.indexOf(tone);
  let best = have[0];
  let dist = 99;
  for (const t of have) {
    const i = POST_TONES.indexOf(t);
    // ties go to the friendlier tone
    const d = Math.abs(i - at) + (i > at ? 0.1 : 0);
    if (d < dist) {
      dist = d;
      best = t;
    }
  }
  return best;
}

const SLOT_RE = /\{([a-zA-Z]+)\}/g;
const slotsIn = (line) => [...String(line).matchAll(SLOT_RE)].map((m) => m[1]);
/** the conditions of a writing (slots.cond: ["close"], ["mate", "rout"], ...) */
const condOf = (slots) => (slots && Array.isArray(slots.cond) ? slots.cond : []);

/**
 * Marks in front of a line: "!" only on spicy; "[close|clear]" only when one of these conditions holds, "[-rout]"
 * not when it holds (conditions: the margin of a result, who wrote the post, ...; given as slots.cond).
 * "![rout]..." is both. The marks are never part of the text.
 */
const MARK_RE = /^(!?)(?:\[([^\]]*)\])?/;
function marks(line) {
  const m = MARK_RE.exec(String(line));
  const tags = m && m[2] ? m[2].split(/[|,]/).map((x) => x.trim()).filter(Boolean) : [];
  return { spicy: !!(m && m[1]), want: tags.filter((t) => t.charAt(0) !== "-"), not: tags.filter((t) => t.charAt(0) === "-").map((t) => t.slice(1)), len: m ? m[0].length : 0 };
}
/** does the line fit the conditions (no "[...]" mark: always) */
function fits(line, cond) {
  const k = marks(line);
  const have = Array.isArray(cond) ? cond : [];
  if (k.not.some((t) => have.includes(t))) return false;
  return !k.want.length || k.want.some((t) => have.includes(t));
}
/** is the line usable at this heat (a "!" line only on spicy) and for these conditions */
function allowed(line, spicy, cond) {
  return (spicy || !marks(line).spicy) && fits(line, cond);
}
/** a line marked for these conditions (not just unmarked) */
const marked = (line) => marks(line).want.length > 0;
const bare = (line) => String(line).slice(marks(line).len);

/** fill the slots of a line; null when one is missing */
function fill(line, slots) {
  let ok = true;
  const out = bare(line).replace(SLOT_RE, (all, k) => {
    const v = slots ? slots[k] : null;
    if (v == null || v === "") {
      ok = false;
      return all;
    }
    return String(v);
  });
  return ok ? out : null;
}

// ------------------------------------------------------------------ assembly and style

const END_RE = /[.!?:,…]$/;
const EMOJI_RE = /\p{Extended_Pictographic}/u;

function joinSentences(parts) {
  let out = "";
  for (const raw of parts) {
    if (raw == null || raw === false) continue;
    const p = String(raw).trim();
    if (!p) continue;
    if (!out) out = p;
    else if (END_RE.test(out) || EMOJI_RE.test(out.slice(-2))) out += " " + p;
    else out += ". " + p;
  }
  return out;
}

/** casing and punctuation of a personality; @handles stay as they are */
function applyStyle(text, style, rand, lang) {
  let s = text;
  if (style.casing === "lower") {
    s = s.replace(/(^|\s)([^\s@]+)/g, (all, sp, w) => sp + (w === w.toUpperCase() && w.length > 1 && /[A-Z]/.test(w) && w.length <= 4 ? w : w.toLowerCase()));
  } else {
    // sentence case: first letter of every sentence up
    s = s.replace(/(^|[.!?]\s+)([a-zäöü])/g, (all, pre, c) => pre + c.toUpperCase());
    // Y shorthand stays shorthand: "GG", "GL", "lol"; and the English "I"
    s = s.replace(/(?<![\p{L}\p{N}])(Gg|Ggs|Gl|Wp)(?![\p{L}\p{N}])/gu, (w) => (w === "Ggs" ? "GGs" : w.toUpperCase())).replace(/(?<![\p{L}])Lol(?![\p{L}])/gu, "lol");
    if (lang === "en") s = s.replace(/(^|[^\p{L}'])i(?=$|[^\p{L}])/gu, "$1I");
    if (style.casing === "shout") {
      // the first sentence shouted, the rest as is
      const end = s.search(/[.!?]\s/);
      const head = end > 0 ? s.slice(0, end) : s;
      if (head.length <= 60) s = head.replace(/(^|\s)([^\s@]+)/g, (all, sp, w) => sp + w.toUpperCase()) + s.slice(head.length);
    }
  }
  const wantsStop = rand() < style.stops;
  if (wantsStop && !END_RE.test(s) && !EMOJI_RE.test(s.slice(-2))) s += ".";
  if (!wantsStop && /[^.]\.$/.test(s)) s = s.slice(0, -1);
  if (style.casing === "shout" && /[.]$/.test(s)) s = s.slice(0, -1) + "!!";
  return s;
}

/** a normalised key for "the same message": no emoji, no casing, no punctuation */
function textKey(text) {
  return hash32(
    String(text)
      .toLowerCase()
      .replace(/[^\p{L}\p{N}@ ]+/gu, " ")
      .replace(/\s+/g, " ")
      .trim()
  ).toString(36);
}

/** remember a posted text (the list is capped, newest last) */
function remember(used, text) {
  if (!Array.isArray(used)) return;
  used.push(textKey(text));
  if (used.length > USED_MAX) used.splice(0, used.length - USED_MAX);
}
const isUsed = (used, text) => Array.isArray(used) && used.includes(textKey(text));

/**
 * Build one text from a pool, trying new combinations until it is not a recently used one.
 * pool: { core, detail, open, close, slang, emoji }, style: STYLE entry.
 * opts.attempt: build exactly that try (the same seed in the other language gives the same picks where the part
 * lists match: the twin of a post for "Translate post"); used texts and the length cap are not checked then.
 * @returns {{ text: string, fresh: boolean, attempt: number } | null}
 */
function assemble(pool, style, slots, opts) {
  const rand = rng(opts.seed);
  const spicy = !!opts.spicy;
  const cond = condOf(slots);
  let cores = pool.core.filter((l) => allowed(l, spicy, cond) && fill(l, slots) != null);
  // lines written for exactly this case come first (half the time at least): "we got destroyed" after a rout
  const special = cores.filter(marked);
  if (special.length && special.length < cores.length && rand() < 0.5) cores = special;
  if (!cores.length) return null;
  const details = (pool.detail || []).filter((l) => allowed(l, spicy, cond) && fill(l, slots) != null);
  const forced = Number.isInteger(opts.attempt) && opts.attempt >= 0 ? opts.attempt : -1;
  const tries = forced >= 0 ? forced + 1 : opts.tries || 30;
  let last = null;
  let lastAt = -1;
  for (let i = 0; i < tries; i++) {
    const core = pick(rand, cores);
    const coreSlots = new Set(slotsIn(core).filter((k) => k !== "target"));
    const parts = [];
    const open = rand() < style.open ? pick(rand, pool.open) : null;
    const usable = details.filter((d) => !slotsIn(d).some((k) => coreSlots.has(k)));
    const detail = rand() < style.detail ? pick(rand, usable) : null;
    const close = rand() < style.close ? pick(rand, pool.close) : null;
    const slang = rand() < style.slang ? pick(rand, pool.slang) : null;
    const emojiList = (pool.emoji || []).concat(style.own || []);
    const emoji = rand() < style.emoji ? pick(rand, emojiList) : null;
    let body = fill(core, slots);
    if (open) body = /[,:]$/.test(open) || open === "lol" || open === "so" ? `${open} ${body}` : joinSentences([open, body]);
    const text0 = joinSentences([body, detail && fill(detail, slots), close]);
    let text = applyStyle(text0, style, rand, opts.lang);
    if (slang) text += (EMOJI_RE.test(text.slice(-2)) ? " " : " ") + (style.casing === "shout" ? slang.toUpperCase() : slang);
    if (emoji) text += " " + emoji;
    if (opts.mustInclude && !text.toLowerCase().includes(opts.mustInclude.toLowerCase())) text = `${opts.mustInclude} ${text}`;
    if (forced >= 0) {
      if (i === forced) return { text, fresh: true, attempt: i };
      continue;
    }
    if (opts.max && text.length > opts.max) continue;
    last = text;
    lastAt = i;
    if (!isUsed(opts.used, text)) return { text, fresh: true, attempt: i };
  }
  return last ? { text: last, fresh: false, attempt: lastAt } : null;
}

// ------------------------------------------------------------------ public writers

/**
 * A post by someone else about the user.
 * @param {{ sit: string, tone: string, lang?: string, persona?: string, slots: any, seed: any, used?: string[],
 *   peek?: boolean, spicy?: boolean, mustInclude?: string }} o
 * @returns {{ text: string, tone: string, fresh: boolean } | null}
 */
/**
 * A post of the user (composer): kind (announce, challenge, praise, critic, mood) and a reply tone.
 * slots.target is the player written to (needed for challenge, praise, critic).
 */
/*
 * Every writer takes { lang, seed, slots, used, peek, ... } and returns { text, fresh, attempt }.
 * o.strict: only this language's own parts (no English fallback): for the twin of a post in the other language.
 * o.attempt: replay that try (see assemble).
 */
function writeCompose(o) {
  const lang = langOf(o.lang);
  const P = PARTS[lang];
  if (o.strict && !(P.compose && P.compose[o.kind])) return null;
  const kind = (P.compose && P.compose[o.kind]) || PARTS.en.compose[o.kind];
  if (!kind) return null;
  const lines = kind[o.tone] || kind[(COMPOSE[o.kind] || { tones: [] }).tones[0]];
  if (!lines) return null;
  const slots = slotsFor(o.slots, lang);
  // with a target, a line that names the target; without one, the lines that need none
  const core = slots.target ? lines.filter((l) => slotsIn(l).includes("target")) : lines;
  const pool = { core: core.length ? core : lines, detail: [], open: [], close: P.replyClose[o.tone] || [], slang: [], emoji: P.replyEmoji[o.tone] || [] };
  const style = { ...STYLE.user, casing: lang === "de" ? "sentence" : "lower" };
  const r = assemble(pool, style, slots, { seed: o.seed, used: o.used, lang, spicy: o.spicy !== false, mustInclude: slots.target || undefined, max: 250, attempt: o.attempt });
  if (!r) return null;
  if (!o.peek) remember(o.used, r.text);
  return { text: r.text, fresh: r.fresh, attempt: r.attempt };
}

function writePost(o) {
  const lang = langOf(o.lang);
  const P = PARTS[lang];
  if (o.strict && !P.sits[o.sit]) return null;
  const sit = sitParts(lang, o.sit);
  if (!sit) return null;
  const tone = nearestTone(o.sit, o.tone, lang);
  if (!tone) return null;
  const set = sit[tone];
  const persona = STYLE[o.persona] ? o.persona : "pro";
  const pool = {
    core: set.core,
    detail: (set.detail || []).concat(sit.detail || []),
    // plain: no generic openers and closers ("huge respect," before a post about sleep)
    open: sit.plain ? [] : P.open[tone] || [],
    close: sit.plain ? [] : P.close[tone] || [],
    slang: slangFor(P, persona, tone),
    emoji: P.emoji[tone] || [],
  };
  const r = assemble(pool, STYLE[persona], slotsFor(o.slots, lang), { seed: o.seed, used: o.used, spicy: o.spicy, mustInclude: o.mustInclude, lang, max: 270, attempt: o.attempt });
  if (!r) return null;
  if (!o.peek) remember(o.used, r.text);
  return { text: r.text, tone, fresh: r.fresh, attempt: r.attempt };
}

/**
 * The user's reply in a tone.
 * @param {{ family: string, tone: string, lang?: string, slots?: any, seed: any, used?: string[], peek?: boolean }} o
 */
function writeReply(o) {
  const lang = langOf(o.lang);
  const P = PARTS[lang];
  // a situation without its own answers gets neutral ones (never thanks for praise that was not given)
  const fam = (P.reply[o.family] || (o.strict ? null : PARTS.en.reply[o.family]) || P.reply.neutral)[o.tone];
  if (!fam) return null;
  const pool = { core: fam, detail: [], open: [], close: P.replyClose[o.tone] || [], slang: [], emoji: P.replyEmoji[o.tone] || [] };
  const style = { ...STYLE.user, casing: lang === "de" ? "sentence" : "lower" };
  const r = assemble(pool, style, slotsFor(o.slots, lang), { seed: o.seed, used: o.used, lang, spicy: true, max: 250, attempt: o.attempt });
  if (!r) return null;
  if (!o.peek) remember(o.used, r.text);
  return { text: r.text, fresh: r.fresh, attempt: r.attempt };
}

/** mood of an answer -> the post tone whose openers, closers and emoji it borrows */
const MOOD_TONE = { warm: "warm", laugh: "tease", defend: "neutral", escalate: "hostile", retreat: "neutral", accept: "tease", dodge: "tease" };

/**
 * The author's answer to the user's reply.
 * @param {{ mood: string, lang?: string, persona?: string, seed: any, used?: string[], spicy?: boolean, mustInclude?: string, peek?: boolean }} o
 */
function writeAnswer(o) {
  const lang = langOf(o.lang);
  const P = PARTS[lang];
  const lines = P.answer[o.mood] || (o.strict ? null : PARTS.en.answer[o.mood]);
  if (!lines) return null;
  const tone = MOOD_TONE[o.mood] || "neutral";
  const persona = STYLE[o.persona] ? o.persona : "pro";
  const pool = { core: lines, detail: [], open: [], close: P.close[tone] || [], slang: slangFor(P, persona, tone), emoji: P.emoji[tone] || [] };
  const style = { ...STYLE[persona], open: 0, detail: 0, close: STYLE[persona].close * 0.6 };
  const r = assemble(pool, style, slotsFor(o.slots, lang), { seed: o.seed, used: o.used, spicy: o.spicy, mustInclude: o.mustInclude, lang, max: 250, attempt: o.attempt });
  if (!r) return null;
  if (!o.peek) remember(o.used, r.text);
  return { text: r.text, fresh: r.fresh, attempt: r.attempt };
}

/**
 * A fan under a thread. kind: cheer | boo | popcorn
 * @param {{ kind: string, lang?: string, slots?: any, seed: any, used?: string[] }} o
 */
function writeFan(o) {
  const lang = langOf(o.lang);
  const P = PARTS[lang];
  const lines = P.fan[o.kind] || (o.strict ? null : PARTS.en.fan[o.kind]);
  if (!lines) return null;
  const tone = o.kind === "boo" ? "salty" : o.kind === "popcorn" ? "tease" : "warm";
  const pool = { core: lines, detail: [], open: P.open[tone] || [], close: [], slang: [], emoji: P.emoji[tone] || [] };
  const r = assemble(pool, STYLE.fan, slotsFor(o.slots, lang), { seed: o.seed, used: o.used, lang, max: 200, attempt: o.attempt });
  if (!r) return null;
  if (!o.peek) remember(o.used, r.text);
  return { text: r.text, fresh: r.fresh, attempt: r.attempt };
}

/** the label of "ignore" in the reply list */
const ignoreText = (lang) => PARTS[langOf(lang)].ignore;
/** small words for slot values */
const words = (lang) => PARTS[langOf(lang)].words;

// ------------------------------------------------------------------ counting (for tests and the report)

/** how many different texts a situation x tone can give (words, opener, detail, closer, slang, emoji) */
function combinations(sit, tone, lang = "en", persona = "funny") {
  const L = langOf(lang);
  const P = PARTS[L];
  const s = sitParts(L, sit);
  const t = nearestTone(sit, tone, L);
  if (!s || !t) return 0;
  const set = s[t];
  const cores = set.core.length;
  const details = (set.detail || []).length + (s.detail || []).length;
  const opens = (P.open[t] || []).length;
  const closes = (P.close[t] || []).length;
  const slang = slangFor(P, persona, t).length;
  const emoji = (P.emoji[t] || []).length + ((STYLE[persona] || {}).own || []).length;
  return cores * (details + 1) * (opens + 1) * (closes + 1) * (slang + 1) * (emoji + 1);
}

/** every line of a language, for checks */
function allLines(lang) {
  const P = PARTS[langOf(lang)];
  const out = [];
  const walk = (v) => {
    if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(P.open);
  walk(P.close);
  walk(P.slang);
  walk(P.sits);
  walk(P.reply);
  walk(P.replyClose);
  walk(P.answer);
  walk(P.fan);
  walk(P.compose);
  return out;
}

/** number of parts in a language */
function partCount(lang) {
  return allLines(lang).length;
}

module.exports = {
  PARTS,
  POST_TONES,
  REPLY_TONES,
  PERSONAS,
  STYLE,
  USED_MAX,
  hash32,
  rng,
  pick,
  personaOf,
  otherLang,
  slotsFor,
  sitParts,
  tonesOf,
  nearestTone,
  fill,
  slotsIn,
  fits,
  bare,
  textKey,
  remember,
  isUsed,
  writePost,
  writeReply,
  writeAnswer,
  writeFan,
  writeCompose,
  COMPOSE,
  ignoreText,
  words,
  combinations,
  allLines,
  partCount,
};
