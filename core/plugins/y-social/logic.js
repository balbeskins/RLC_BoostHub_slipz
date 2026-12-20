"use strict";

/**
 * Y logic (pure: it gets the game data and helpers passed in, so it can be tested without the game).
 *
 *  - facts of a finished series of the user's team (score, the user's stats, upset, streak, head to head)
 *  - which tone a post gets (relation, rivalry, personality, the hostility setting)
 *  - reply tones, their families and their consequences
 *  - what the free text of a reply means (tone, accepts a challenge or not)
 *  - the candidates for a post on a quiet day
 */

const { words, hash32 } = require("./engine");

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// ------------------------------------------------------------------ reply tones

/** the six tones (+ ignore), their labels in the reply list, and the game's own tone that carries its effects */
const TONES = [
  { key: "nett", de: "Nett", en: "Nice", game: "respect" },
  { key: "cool", de: "Cool", en: "Cool", game: "humble" },
  { key: "elegant", de: "Elegant", en: "Classy", game: "respect" },
  { key: "mutig", de: "Mutig", en: "Bold", game: "callout" },
  { key: "kritisch", de: "Kritisch", en: "Critical", game: "callout" },
  { key: "feindlich", de: "Feindlich", en: "Hostile", game: "callout" },
  { key: "ignore", de: "Ignorieren", en: "Ignore", game: null },
];
const TONE_BY_KEY = new Map(TONES.map((t) => [t.key, t]));

/** "Feindlich", "Hostile", "feindlich" -> "feindlich"; unknown -> null */
function toneKey(label) {
  const l = String(label == null ? "" : label).trim().toLowerCase();
  for (const t of TONES) if (t.key === l || t.de.toLowerCase() === l || t.en.toLowerCase() === l) return t.key;
  return null;
}
/** a tone's label: German or English (the game matches its tones by it), or through tr (main.js passes ctx.t) */
const toneLabel = (key, uiLang, tr) => {
  const t = TONE_BY_KEY.get(key);
  if (!t) return key;
  return typeof tr === "function" ? tr({ de: t.de, en: t.en }) : uiLang === "de" ? t.de : t.en;
};
/** German or English by o.lang, or through o.t (main.js passes ctx.t: every language) */
const textBy = (o) => {
  const de = o.lang === "de";
  return typeof o.t === "function" ? (d, e) => o.t({ de: d, en: e }) : (d, e) => (de ? d : e);
};

/**
 * What the user answers: the families of answers, by what the post is (from the user's side).
 *  - nice: praise (a pro), fan_praise (fans, media), congrats (a title, an award, a record), mate_praise (a teammate),
 *    support (fans after a loss), welcome (a new club), farewell (an old teammate), friendly (a friendly answer),
 *    gg_won / gg_lost (a fair GG after the user's team won / lost)
 *  - hostile: attack, gloat (a winner rubbing it in), sore_loser (a loser blaming luck), envy (someone playing the
 *    user's success down), fan_critic (disappointed fans), mate_critic (a teammate in public), loyalty (a move called
 *    out), dodge_taunt (mocked for saying no to a 1v1)
 *  - the rest: tease (banter), challenge (a 1v1 the user can take), duel_on (the user's 1v1 was accepted),
 *    duel_declined (it was turned down), duel_won / duel_lost (the user won / lost the 1v1), ranked, rumour, neutral
 */
const NICE_FAMILIES = new Set(["praise", "fan_praise", "congrats", "mate_praise", "support", "welcome", "farewell", "friendly", "gg_won", "gg_lost"]);
const HOSTILE_FAMILIES = new Set(["attack", "gloat", "sore_loser", "envy", "fan_critic", "mate_critic", "loyalty", "dodge_taunt"]);
/** families where saying nothing costs nothing */
const QUIET_OK = new Set([...HOSTILE_FAMILIES, "tease", "duel_declined", "rumour", "ranked", "neutral", "duel_won"]);
const FAMILIES = [...NICE_FAMILIES, ...HOSTILE_FAMILIES, "tease", "challenge", "duel_on", "duel_declined", "duel_won", "duel_lost", "ranked", "rumour", "neutral"];

const friendlyTone = (t) => t === "warm" || t === "neutral";
/** situation (and the tone it was written in) -> family; author: "fan" (fans, media, clubs) or a player */
const SIT_FAMILY = {
  challenge: () => "challenge",
  lost_to_you: (t) => (friendlyTone(t) ? "gg_won" : "sore_loser"),
  beat_you: (t) => (friendlyTone(t) ? "gg_lost" : "gloat"),
  title: (t) => (friendlyTone(t) ? "congrats" : "envy"),
  big_game: (t, fan) => (friendlyTone(t) ? (fan ? "fan_praise" : "praise") : "envy"),
  upset: () => "fan_praise",
  record: (t) => (friendlyTone(t) ? "congrats" : "envy"),
  award: (t) => (friendlyTone(t) ? "congrats" : "envy"),
  transfer: (t) => (friendlyTone(t) ? "welcome" : "loyalty"),
  transfer_bye: (t) => (friendlyTone(t) ? "farewell" : "loyalty"),
  callout: (t) => (t === "tease" ? "tease" : "attack"),
  shoutout: (t, fan) => (fan ? "fan_praise" : "praise"),
  fan_praise: () => "fan_praise",
  fan_support: () => "support",
  fan_hate: () => "fan_critic",
  mate_hype: () => "mate_praise",
  mate_cold: () => "mate_critic",
  rival_jab: (t) => (t === "tease" ? "tease" : "attack"),
  duel_accept: () => "duel_on",
  duel_decline: () => "duel_declined",
  // the author won the 1v1: the user lost it
  duel_won: () => "duel_lost",
  duel_lost: () => "duel_won",
  rumour: () => "rumour",
  ranked: () => "ranked",
  feud_news: () => "neutral",
};
/** what the user can answer to the author's own answer in a thread (by its mood) */
const MOOD_FAMILY = { escalate: "attack", defend: "attack", dodge: "attack", retreat: "friendly", warm: "friendly", laugh: "friendly", accept: "duel_on" };

/**
 * The family of answers to a post.
 * meta: what we know of it (s: situation, t: tone, a: the author ("fan" for accounts), f: a family set already).
 * who: { mate, fan } about the author now (a teammate's praise is a teammate's, an account's attack is fans').
 */
function replyFamily(meta, post, who) {
  const w = who || {};
  const fan = w.fan != null ? !!w.fan : !!(meta && meta.a === "fan") || !!(post && post.kind && post.kind !== "player");
  let fam = meta && meta.f ? meta.f : null;
  if (!fam && meta && meta.s && SIT_FAMILY[meta.s]) fam = SIT_FAMILY[meta.s](meta.t, fan);
  if (!fam && meta && meta.t) fam = friendlyTone(meta.t) ? (fan ? "fan_praise" : "praise") : meta.t === "tease" ? "tease" : fan ? "fan_critic" : "attack";
  if (!fam) {
    // a post of the game itself (not written by us): its tone is all we have
    const text = String((post && post.text) || "");
    if (post && (!post.kind || post.kind === "player") && /\b1v1\b/i.test(text) && post.tone === "callout") fam = "challenge";
    else if (post && post.tone === "respect") fam = fan ? "fan_praise" : "praise";
    else if (post && post.tone === "callout") fam = fan ? "fan_critic" : "attack";
    else fam = "neutral";
  }
  // a teammate's word is a teammate's (the dressing room hears every answer)
  if (w.mate) {
    if (fam === "praise") fam = "mate_praise";
    else if (fam === "attack") fam = "mate_critic";
  }
  if (fan && fam === "praise") fam = "fan_praise";
  if (fan && fam === "attack") fam = "fan_critic";
  return FAMILIES.includes(fam) ? fam : "neutral";
}

// ------------------------------------------------------------------ tone of a post by someone else

const PERSONA_HEAT = { humble: -0.25, pro: -0.15, hype: -0.05, funny: 0, cocky: 0.15, salty: 0.25 };

/**
 * The tone of a post about the user. rel = what the author thinks of the user (-100..100).
 * @param {{ sit: string, rel: number, persona: string, rand: () => number, hostility?: string, tones: string[] }} o
 */
function pickTone(o) {
  const tones = o.tones && o.tones.length ? o.tones : ["neutral"];
  let heat = -(Number(o.rel) || 0) / 100 + (PERSONA_HEAT[o.persona] || 0) + (o.rand() - 0.5) * 0.3;
  if (o.hostility === "mild") heat -= 0.15;
  if (o.hostility === "spicy") heat += 0.1;
  let want = heat < -0.22 ? "warm" : heat < 0.08 ? "neutral" : heat < 0.28 ? "tease" : heat < 0.5 ? "salty" : "hostile";
  // a nemesis never posts friendly
  if (o.rel <= -70 && o.hostility !== "mild") want = "hostile";
  if (o.hostility === "mild" && want === "hostile") want = "salty";
  if (tones.includes(want)) return want;
  const order = ["warm", "neutral", "tease", "salty", "hostile"];
  const at = order.indexOf(want);
  let best = tones[0];
  let dist = 99;
  for (const t of tones) {
    const d = Math.abs(order.indexOf(t) - at) + (order.indexOf(t) > at ? 0.1 : 0);
    if (d < dist) {
      dist = d;
      best = t;
    }
  }
  if (o.hostility === "mild" && best === "hostile") return tones.includes("salty") ? "salty" : tones[0];
  return best;
}

/** the game's own tone for a post we write (it decides whether the game offers "Reply") */
function gameToneOf(sit, tone) {
  if (sit === "challenge" || sit === "callout" || sit === "rival_jab") return "callout";
  return tone === "warm" || tone === "neutral" ? "respect" : "callout";
}

// ------------------------------------------------------------------ the thread goes on

/**
 * How the author answers the user's reply: warm, laugh, defend, escalate, retreat, accept, dodge.
 * @returns {{ mood: string|null, accepted?: boolean }}
 */
function answerMood(family, tone, persona, rel, rand, accept) {
  if (tone === "ignore") return { mood: null };
  if (family === "challenge") {
    const yes = accept != null ? accept : tone !== "kritisch";
    return { mood: yes ? "accept" : "dodge", accepted: yes };
  }
  const r = rand();
  const p = persona;
  // under something nice a critical answer is about the user's own game: the author cheers the user up (or lets it be)
  if (NICE_FAMILIES.has(family) && tone === "kritisch") return { mood: r < 0.65 ? "warm" : null };
  // a friendly end of a thread: a short word back at most
  if (family === "friendly" && (tone === "nett" || tone === "cool" || tone === "elegant")) return { mood: r < 0.35 ? "laugh" : null };
  switch (tone) {
    case "nett":
    case "elegant":
      if (rel <= -40 && (p === "salty" || p === "cocky") && r < 0.5) return { mood: "defend" };
      return { mood: r < 0.85 ? "warm" : "laugh" };
    case "cool":
      return { mood: p === "salty" && r < 0.4 ? "defend" : r < 0.55 ? "laugh" : "warm" };
    case "mutig":
      if (p === "cocky" || p === "salty") return { mood: r < 0.75 ? "escalate" : "defend" };
      if (p === "funny") return { mood: "laugh" };
      if (p === "hype") return { mood: r < 0.5 ? "laugh" : "escalate" };
      return { mood: r < 0.6 ? "defend" : "warm" };
    case "kritisch":
      if (p === "pro" || p === "humble") return { mood: r < 0.7 ? "defend" : "retreat" };
      if (p === "funny") return { mood: "laugh" };
      return { mood: r < 0.7 ? "escalate" : "defend" };
    case "feindlich":
      if (p === "humble") return { mood: "retreat" };
      if (p === "pro") return { mood: r < 0.5 ? "retreat" : "defend" };
      if (p === "funny") return { mood: r < 0.6 ? "laugh" : "escalate" };
      return { mood: "escalate" };
    default:
      return { mood: "warm" };
  }
}

/** can the user answer the author's answer again (the thread is capped) */
const continues = (mood, depth) => depth < 3 && (mood === "escalate" || mood === "defend" || mood === "dodge");

/**
 * The consequences of a reply. Deltas for: the author's view of the user (a), the user's view of the author (u),
 * the fans (fans), the coach (coach), the user's mind (mind), extra followers in the game's reach units (reach)
 * and a factor for the likes of the reply.
 * @param {{ tone: string, family: string, mate?: boolean, mood?: string|null, persona?: string, fan?: boolean }} o
 */
function consequences(o) {
  const base = {
    nett: { a: 6, u: 3, fans: 1, coach: 0, mind: 1, reach: 0, likes: 1.0 },
    cool: { a: 2, u: 1, fans: 1, coach: 0, mind: 0, reach: 1, likes: 1.2 },
    elegant: { a: 5, u: 2, fans: 2, coach: 1, mind: 1, reach: 1, likes: 1.3 },
    mutig: { a: -3, u: 0, fans: 2, coach: 0, mind: 1, reach: 2, likes: 1.5 },
    kritisch: { a: -6, u: -3, fans: 0, coach: -1, mind: 0, reach: 1, likes: 1.1 },
    feindlich: { a: -12, u: -10, fans: -1, coach: -3, mind: -1, reach: 2, likes: 1.6 },
    ignore: { a: -1, u: 0, fans: 0, coach: 0, mind: 0, reach: 0, likes: 0 },
    // a polite no to a 1v1 (the "Ablehnen" button)
    decline: { a: -2, u: 0, fans: 0, coach: 0, mind: 0, reach: 0, likes: 0.8 },
  }[o.tone];
  if (!base) return null;
  let c = { ...base };
  const nice = NICE_FAMILIES.has(o.family);
  const hostile = HOSTILE_FAMILIES.has(o.family);
  // under something nice, "critical" is self-criticism ("thanks, but that wasn't my best"): the coach likes it,
  // it weighs on the mind a little, the author is not hurt
  if (nice && o.tone === "kritisch") c = { a: 0, u: 0, fans: 0, coach: 1, mind: -1, reach: 0, likes: 0.9 };
  // rude to someone who was nice
  if (nice && o.tone === "feindlich") {
    c.a = Math.round(c.a * 1.5);
    c.fans -= 2;
  }
  // bold under praise is swagger, not an insult; bold under banter is banter back
  if (nice && o.tone === "mutig") c.a = 0;
  if ((o.family === "tease" || o.family === "friendly") && o.tone === "mutig") c.a = 1;
  // classy under an attack
  if (hostile && (o.tone === "nett" || o.tone === "elegant")) c.fans += 1;
  // a declined 1v1: a jab back is small talk, a mocking one ("scared?") stings
  if (o.family === "duel_declined" && o.tone === "mutig") c.a = -1;
  // ignoring an attack (or a "no") is fine, ignoring praise is a bit cold
  if (o.tone === "ignore" && QUIET_OK.has(o.family)) c.a = 0;
  // a cocky author respects a bold answer
  if (o.tone === "mutig" && o.persona === "cocky") c.a = 1;
  // a teammate in public: the coach cares, the dressing room remembers
  if (o.mate) {
    c.a = Math.round(c.a * 1.5);
    c.u = Math.round(c.u * 1.5);
    if (c.coach < 0) c.coach *= 2;
  }
  // how the author took it
  if (o.mood === "escalate") {
    c.a -= 4;
    c.u -= 4;
    c.mind -= 1;
  } else if (o.mood === "warm") {
    c.a += 2;
  } else if (o.mood === "retreat" && o.tone === "feindlich") {
    c.fans -= 1;
  }
  // a fan account has no relation of its own: the fans as a whole take it
  if (o.fan) {
    c.fans += Math.sign(c.a) * 1;
    c.a = 0;
    c.u = 0;
  }
  return c;
}

// ------------------------------------------------------------------ 1v1 challenges, the user's own posts, what a reply does

/** a reply to a 1v1 challenge: "accept", "decline" or null (ignored: the challenge runs out) */
function challengeAnswer(tone, accept) {
  if (tone === "ignore") return null;
  if (accept === true || accept === false) return accept ? "accept" : "decline";
  return tone === "kritisch" || tone === "decline" ? "decline" : "accept";
}

/** the kinds of the user's own posts (composer) */
const KINDS = [
  { key: "announce", de: "Ansage", en: "Statement" },
  { key: "challenge", de: "Herausforderung 1v1", en: "1v1 challenge" },
  { key: "praise", de: "Lob", en: "Praise" },
  { key: "critic", de: "Kritik", en: "Criticism" },
  { key: "mood", de: "Stimmung", en: "Mood" },
];

/**
 * What a post of the user does. a: what the target thinks of the user, u: the other way, fans, coach, mind,
 * reach (followers, the game's reach units). Same units as consequences().
 */
function composeEffects(kind, tone, o = {}) {
  const T = {
    announce: { cool: { fans: 1, reach: 1 }, mutig: { fans: 2, reach: 2, mind: 1 }, elegant: { fans: 2, coach: 1, reach: 1 }, feindlich: { a: -6, fans: -1, coach: -2, reach: 3 } },
    challenge: { nett: { a: 2, fans: 1, reach: 1 }, cool: { fans: 1, reach: 2 }, elegant: { a: 2, fans: 2, reach: 2 }, mutig: { a: -4, fans: 2, reach: 3 }, feindlich: { a: -10, u: -4, coach: -2, reach: 3 } },
    praise: { nett: { a: 6, u: 2, fans: 1 }, cool: { a: 4, fans: 1, reach: 1 }, elegant: { a: 6, u: 2, fans: 2, coach: 1, reach: 1 } },
    critic: { kritisch: { a: -8, u: -3, coach: -1, reach: 2 }, cool: { a: -3, reach: 1 }, feindlich: { a: -15, u: -8, fans: -1, coach: -3, mind: -1, reach: 3 } },
    mood: { nett: { fans: 1, mind: 1 }, cool: {}, mutig: { fans: 1, mind: 1, reach: 1 }, kritisch: { fans: 1, coach: 1, mind: -1 } },
  };
  const k = T[kind] && T[kind][tone];
  if (!k) return null;
  const c = { a: 0, u: 0, fans: 0, coach: 0, mind: 0, reach: 0, ...k };
  if (kind === "announce" && !o.target) c.a = 0;
  // a teammate called out in public: the coach and the dressing room remember
  if (o.mate && c.a < 0) {
    c.a = Math.round(c.a * 1.5);
    c.coach -= 2;
  }
  return c;
}

/**
 * One short line: what an answer (or a post) will do. c from consequences() / composeEffects().
 * o: { lang, family, tone, rel (what the other one thinks of the user now), rival ("rival"|"nemesis"|null), duel (a 1v1 is open),
 *   t (optional: translate function for { de, en }) }
 */
function effectHint(c, o = {}) {
  const tx = textBy(o);
  const out = [];
  const say = (d, e) => out.push(tx(d, e));
  if (o.tone === "ignore") {
    if (o.duel) say("1v1 verfällt", "the 1v1 runs out");
    say("kein Risiko, keine Reichweite", "no risk, no reach");
    return out.join(", ");
  }
  if (o.family === "send") say("1v1-Anfrage", "1v1 request");
  else if (o.duel || o.family === "challenge") {
    const ans = challengeAnswer(o.tone, null);
    if (ans === "accept") say("nimmt das 1v1 an", "accepts the 1v1");
    else say("lehnt das 1v1 ab", "turns the 1v1 down");
  }
  if (!c) return out.join(", ");
  if (c.reach >= 2) say("+Follower", "+followers");
  else if (c.reach === 1) say("+ein paar Follower", "+a few followers");
  if (c.fans >= 2) say("Fans begeistert", "fans love it");
  else if (c.fans === 1) say("+Fans", "+fans");
  else if (c.fans < 0) say("Fans skeptisch", "fans not impressed");
  const rel = Number(o.rel) || 0;
  if (c.a <= -8) {
    if (o.rival === "nemesis") say("Erzfeind bleibt Erzfeind", "the nemesis stays one");
    else if (o.rival === "rival") say(rel + c.a <= -70 ? "kann zum Erzfeind werden" : "Rivalität heizt sich auf", rel + c.a <= -70 ? "can turn into a nemesis" : "the rivalry heats up");
    else say(rel + c.a <= -40 ? "Rivalität möglich" : "Rivalität wird wahrscheinlicher", rel + c.a <= -40 ? "a rivalry may start" : "a rivalry gets likelier");
  } else if (c.a <= -3) say("Beziehung leidet", "relation suffers");
  else if (c.a >= 4) say("Beziehung wird besser", "relation improves");
  if (c.coach < 0) say("Trainer unzufrieden", "coach unhappy");
  else if (c.coach > 0) say("Trainer zufrieden", "coach likes it");
  if (c.mind > 0) say("Kopf +", "mind +");
  else if (c.mind < 0) say("Kopf −", "mind −");
  if (!out.length) say("kaum Wirkung", "little effect");
  return out.slice(0, 4).join(", ");
}

/**
 * The same as small chips on the right of a reply (or an own post): [{ t: "+Fans", s: "+" | "-" | "" }].
 * "+" is good for the user (the site's green), "-" bad (its red), "" neither (grey). No long sentences.
 * c from consequences() / composeEffects(). o: { lang, family, tone, mate, fan, rel, rival, duel, t (optional translate) }
 */
function effectChips(c, o = {}) {
  const tx = textBy(o);
  const out = [];
  const chip = (s, d, e) => out.push({ t: (s === "+" ? "+" : s === "-" ? "−" : "") + tx(d, e), s });
  // "Ignorieren" stays a plain row
  if (o.tone === "ignore") return out;
  if (o.family === "send") chip("", "1v1", "1v1");
  else if (o.duel || o.family === "challenge") chip("", challengeAnswer(o.tone, null) === "accept" ? "1v1 ✓" : "1v1 ✗", challengeAnswer(o.tone, null) === "accept" ? "1v1 ✓" : "1v1 ✗");
  if (!c) return out;
  if (c.fans > 0) chip("+", "Fans", "Fans");
  else if (c.fans < 0) chip("-", "Fans", "Fans");
  if (c.reach > 0) chip("+", "Follower", "Followers");
  if (c.coach > 0) chip("+", "Coach", "Coach");
  else if (c.coach < 0) chip("-", "Coach", "Coach");
  // a teammate: the team takes it; anyone else: the relation to the author, or a rivalry when it gets that bad
  if (o.mate) {
    if (c.a >= 2) chip("+", "Team", "Team");
    else if (c.a <= -2) chip("-", "Team", "Team");
  } else if (!o.fan) {
    const rel = Number(o.rel) || 0;
    if (c.a <= -8 && o.rival !== "nemesis") {
      if (o.rival === "rival" && rel + c.a <= -70) chip("", "Erzfeind", "Nemesis");
      else chip("", "Rivalität", "Rivalry");
    } else if (c.a <= -3) chip("-", "Beziehung", "Relation");
    else if (c.a >= 3) chip("+", "Beziehung", "Relation");
  }
  if (c.mind > 0) chip("+", "Kopf", "Mind");
  else if (c.mind < 0) chip("-", "Kopf", "Mind");
  return out.slice(0, 5);
}

// ------------------------------------------------------------------ heat: how much the scene talks about the user

/**
 * 0..100: how controversial the user is right now. ~25-30 for a normal career, more with hostile replies and posts of
 * the last weeks (recent: weighted sum), rivalries and nemeses, feuds, a streak, and fame (followers).
 * @param {{ recent?: number, rivals?: number, nemesis?: number, feuds?: number, streak?: { won: boolean, n: number }, followers?: number }} o
 */
function heat(o = {}) {
  let h = 20;
  h += clamp((Number(o.recent) || 0) * 5, -10, 40);
  h += clamp((o.rivals || 0) * 6 + (o.nemesis || 0) * 10 + (o.feuds || 0) * 3, 0, 26);
  const st = o.streak || { won: true, n: 0 };
  if (st.n >= 2) h += clamp(st.n * (st.won ? 2 : 3), 0, 12);
  const f = Math.max(0, Number(o.followers) || 0);
  h += clamp((Math.log10(f + 1) - 2) * 3.5, 0, 14);
  return Math.round(clamp(h, 0, 100));
}
/** the most of the recent feed that may be about the user: about 1 in 4 at normal heat (30), 1 in 8 when quiet */
const mentionCap = (h) => clamp(0.13 + (Number(h) || 0) * 0.004, 0.12, 0.45);
/** how much more (or less) often the scene posts about the user than the frequency setting says */
const heatRate = (h) => clamp(0.35 + Number(h) / 50, 0.35, 1.8);
/** what one of the user's own replies or posts adds to the heat */
const HEAT_OF = { feindlich: 3, kritisch: 1.5, mutig: 1, cool: 0, nett: -0.5, elegant: -0.5, ignore: 0, decline: 0 };

/** the mood of a fan reaction under the user's reply */
function fanReaction(tone, fansRel, rand) {
  const r = rand();
  if (tone === "ignore") return null;
  if (tone === "feindlich" || tone === "kritisch") return r < 0.45 ? "popcorn" : fansRel + (r - 0.5) * 40 > 0 ? "cheer" : "boo";
  if (tone === "mutig") return r < 0.4 ? "popcorn" : "cheer";
  return r < 0.55 ? "cheer" : null;
}

// ------------------------------------------------------------------ what the user wrote by hand

const WORDS = {
  feindlich: ["trash", "bot", "clown", "washed", "noob", "shut up", "cry", "bozo", "fraud", "garbage", "loser", "who asked", "nobody asked", "stfu", "halt die klappe", "müll", "lächerlich", "heul", "versager", "niemand hat gefragt", "clownerie"],
  kritisch: ["overrated", "not worth", "nicht wert", "keine zeit", "first win", "not good", "bad", "lucky", "luck", "mistake", "worse", "schlecht", "glück", "überbewertet", "fehler", "schwach", "lol no", "standings", "tabelle"],
  mutig: ["1v1", "anytime", "bring it", "let's go", "lets go", "come on", "see you", "watch me", "bet", "jederzeit", "komm", "zeig", "wetten", "los geht", "rematch", "revanche", "ready", "bereit"],
  nett: ["gg", "thanks", "thank", "respect", "love", "good luck", "well played", "danke", "respekt", "glückwunsch", "gratuliere", "gut gespielt", "merci", "❤", "🙏", "appreciate"],
  elegant: ["congrats", "deserved", "verdient", "hut ab", "class", "honour", "honor", "ehre", "credit", "both ways", "beide richtungen"],
  cool: ["lol", "haha", "ok", "sure", "whatever", "chill", "😂", "😎", "🤷", "klar", "okay", "noted", "notiert"],
};
const YES = ["yes", "yeah", "sure", "deal", "bet", "anytime", "let's", "lets", "name the", "when", "set it up", "accepted", "ja", "klar", "jederzeit", "abgemacht", "wann", "bin dabei", "gerne", "angenommen", "okay", "ok"];
const NO = ["no", "nope", "not worth", "no time", "maybe later", "nein", "keine zeit", "nicht wert", "später", "vergiss es", "win something first", "gewinn erst"];

/**
 * What a hand-written reply means.
 * @returns {{ tone: string, accept: boolean|null }}
 */
/** does the text contain the word or phrase (whole words; emoji anywhere) */
function has(t, w) {
  if (!/\p{L}/u.test(w)) return t.includes(w);
  const esc = w.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}($|[^\\p{L}\\p{N}])`, "u").test(t);
}

function classify(text) {
  const t = String(text || "").toLowerCase();
  const score = {};
  for (const [tone, list] of Object.entries(WORDS)) score[tone] = list.reduce((n, w) => n + (has(t, w) ? 1 : 0), 0);
  // shouting and many exclamation marks read as bold
  if (/!!/.test(t) || (String(text).length > 8 && String(text) === String(text).toUpperCase())) score.mutig += 1;
  let tone = "cool";
  let best = 0;
  for (const k of ["feindlich", "kritisch", "mutig", "elegant", "nett", "cool"]) {
    if (score[k] > best) {
      best = score[k];
      tone = k;
    }
  }
  const no = NO.some((w) => has(t, w));
  const yes = !no && (YES.some((w) => has(t, w)) || score.mutig > 0);
  return { tone, accept: no ? false : yes ? true : null };
}

// ------------------------------------------------------------------ facts of the game

const sideOf = (fixture, teamId) => (fixture.homeId === teamId ? "home" : fixture.awayId === teamId ? "away" : null);

/** did the user's side win the series */
function userWon(fixture, side) {
  const h = fixture.homeWins || 0;
  const a = fixture.awayWins || 0;
  const homeWon = h || a ? h > a : (fixture.homeGoals || 0) > (fixture.awayGoals || 0);
  return side === "home" ? homeWon : !homeWon;
}

/** series score from the winner's side, e.g. "3-1" (German "3:1") */
function scoreline(fixture, lang) {
  const h = fixture.homeWins || 0;
  const a = fixture.awayWins || 0;
  const [x, y] = h || a ? [Math.max(h, a), Math.min(h, a)] : [Math.max(fixture.homeGoals || 0, fixture.awayGoals || 0), Math.min(fixture.homeGoals || 0, fixture.awayGoals || 0)];
  return lang === "de" ? `${x}:${y}` : `${x}-${y}`;
}

/**
 * How a series (or a single game) was won: "close" (one game in it, or one goal), "rout" (a sweep by two goals a game
 * or more, or three in a single game) or "clear". Lines are chosen by it: no "we had our chances" after a beating.
 */
function marginOf(fixture) {
  if (!fixture) return "clear";
  const h = Number(fixture.homeWins) || 0;
  const a = Number(fixture.awayWins) || 0;
  const homeWon = userWon(fixture, "home");
  let n = 0;
  let diff = 0;
  for (const g of fixture.games || []) {
    if (!g || g.homeGoals == null || g.awayGoals == null) continue;
    n++;
    diff += homeWon ? g.homeGoals - g.awayGoals : g.awayGoals - g.homeGoals;
  }
  if (h || a) {
    const loser = Math.min(h, a);
    if (Math.abs(h - a) === 1 && loser >= 1) return "close";
    if (h + a === 1) return n && diff <= 1 ? "close" : n && diff >= 3 ? "rout" : "clear";
    if (loser === 0 && (n ? diff >= 2 * n : h + a >= 3)) return "rout";
    return "clear";
  }
  const d = Math.abs((Number(fixture.homeGoals) || 0) - (Number(fixture.awayGoals) || 0));
  return d <= 1 ? "close" : d >= 3 ? "rout" : "clear";
}

/** the user's numbers in a series (from the game's per-game lines) */
function userLines(fixture, userId) {
  const out = { goals: 0, assists: 0, saves: 0, shots: 0, played: false };
  for (const g of fixture.games || []) {
    for (const l of [...(g.homeLines || []), ...(g.awayLines || [])]) {
      if (!l || l.id !== userId) continue;
      out.played = true;
      out.goals += l.goals || 0;
      out.assists += l.assists || 0;
      out.saves += l.saves || 0;
      out.shots += l.shots || 0;
    }
  }
  return out;
}

const plural = (n, pair) => `${n} ${n === 1 ? pair[0] : pair[1]}`;

/** "4 goals, 2 assists" (the two biggest numbers), "" when nothing stands out */
function statText(lang, s, mvp) {
  const w = words(lang);
  const parts = [];
  if (s.goals) parts.push([s.goals * 3, plural(s.goals, w.goals)]);
  if (s.assists) parts.push([s.assists * 2, plural(s.assists, w.assists)]);
  if (s.saves) parts.push([s.saves * 1.5, plural(s.saves, w.saves)]);
  parts.sort((a, b) => b[0] - a[0]);
  const txt = parts.slice(0, 2).map((p) => p[1]).join(", ");
  return mvp && txt ? `${txt}, ${w.mvp}` : txt;
}

/** was it a big personal series (stat threshold), scaled by the number of games */
function bigGame(s, games, mvp) {
  const n = Math.max(1, games);
  return s.goals >= Math.max(4, n * 1.5) || s.goals + s.assists >= Math.max(6, n * 2.2) || s.saves >= Math.max(8, n * 3) || (mvp && s.goals + s.assists >= 4);
}

/** the user's team's results, newest first: [true, false, ...] (true = won) */
function recentResults(fixtures, teamId, beforeDate) {
  return (fixtures || [])
    .filter((f) => f && f.played && (f.homeId === teamId || f.awayId === teamId) && (!beforeDate || String(f.date) <= beforeDate))
    .sort((a, b) => (String(b.date) < String(a.date) ? -1 : String(b.date) > String(a.date) ? 1 : (b.id || 0) - (a.id || 0)))
    .map((f) => userWon(f, sideOf(f, teamId)));
}

/** current streak: { won: bool, n } */
function streakOf(results) {
  if (!results.length) return { won: true, n: 0 };
  const first = results[0];
  let n = 0;
  for (const r of results) {
    if (r !== first) break;
    n++;
  }
  return { won: first, n };
}

function streakText(lang, st) {
  if (!st || st.n < 3) return "";
  const w = words(lang);
  return (st.won ? w.streakWin : w.streakLoss).replace("{n}", st.n);
}

/** series between two teams this season (from a date on): { meetings, a, b } wins of each */
function headToHead(fixtures, a, b, since) {
  let meetings = 0;
  let wa = 0;
  let wb = 0;
  for (const f of fixtures || []) {
    if (!f || !f.played) continue;
    if (since && String(f.date) < since) continue;
    const pair = (f.homeId === a && f.awayId === b) || (f.homeId === b && f.awayId === a);
    if (!pair) continue;
    meetings++;
    if (userWon(f, sideOf(f, a))) wa++;
    else wb++;
  }
  return { meetings, a: wa, b: wb };
}

/** "{a}-{b} in our series this season" from the author's side, or "after everything that was said" for a feud */
function rivalText(lang, h2h, feud) {
  const w = words(lang);
  if (h2h && h2h.meetings >= 2) return w.h2hScore.replace("{a}", h2h.a).replace("{b}", h2h.b);
  if (feud) return w.feud;
  return "";
}

/** average rating of a team's best three */
function teamLevel(state, team) {
  if (!team) return 0;
  const ids = (team.lineup && team.lineup.length ? team.lineup : team.playerIds || []).slice(0, 3);
  const rs = ids.map((id) => (state.players || []).find((p) => p.id === id)).filter(Boolean).map((p) => Number(p.rating) || 0);
  return rs.length ? rs.reduce((x, y) => x + y, 0) / rs.length : 0;
}

/**
 * Everything worth saying about a finished series of the user's team.
 * @param {any} state @param {any} fixture @param {{ side?: string|null, lang: string, since?: string }} o
 */
function seriesFacts(state, fixture, o) {
  const teamId = o.teamId != null ? o.teamId : state.userTeamId;
  const side = o.side || sideOf(fixture, teamId);
  if (!side) return null;
  const myId = side === "home" ? fixture.homeId : fixture.awayId;
  const oppId = side === "home" ? fixture.awayId : fixture.homeId;
  const team = (state.teams || []).find((t) => t.id === myId) || null;
  const opp = (state.teams || []).find((t) => t.id === oppId) || null;
  const won = userWon(fixture, side);
  const lines = userLines(fixture, state.userPlayerId);
  const mvp = fixture.mvpId != null && fixture.mvpId === state.userPlayerId;
  const games = (fixture.games || []).length || (fixture.homeWins || 0) + (fixture.awayWins || 0);
  const ev = (state.events || []).find((e) => e.id === fixture.eventId) || null;
  const lvlMe = teamLevel(state, team);
  const lvlOpp = teamLevel(state, opp);
  const results = recentResults(state.fixtures, myId, fixture.date);
  const st = streakOf(results);
  const h2h = headToHead(state.fixtures, oppId, myId, o.since);
  return {
    fixtureId: fixture.id,
    won,
    team,
    opp,
    event: ev ? ev.name : "",
    eventKind: ev ? ev.kind : "",
    stage: fixture.stage || "",
    final: fixture.stage === "final",
    score: scoreline(fixture, o.lang),
    lines,
    mvp,
    played: lines.played,
    big: lines.played && bigGame(lines, games, mvp),
    stat: lines.played ? statText(o.lang, lines, mvp) : "",
    upset: won && lvlOpp - lvlMe >= 3,
    margin: marginOf(fixture),
    upsetAgainst: !won && lvlMe - lvlOpp >= 3,
    streak: st,
    streakText: streakText(o.lang, st),
    h2h, // from the opponent's side: a = opponent wins
  };
}

// ------------------------------------------------------------------ quiet days

/**
 * Candidates for a post that tags the user on a day without a series.
 * env: { score(a, b), mates: player[], pros: player[], fansRel, streak, user, recentAuthor(id): bool }
 * @returns {{ sit: string, author: "pro"|"fan"|"mate", id?: any, weight: number }[]}
 */
function dailyCandidates(env) {
  const out = [];
  const u = env.user;
  if (!u) return out;
  for (const p of env.pros) {
    if (env.recentAuthor(p.id)) continue;
    const r = env.score(p.id, u.id);
    if (r <= -40) out.push({ sit: "rival_jab", author: "pro", id: p.id, weight: 2.5 + (-r - 40) / 30 });
    if (r <= -15 || (env.persona(p.id) === "cocky" && Math.abs((p.rating || 0) - (u.rating || 0)) <= 6 && hash32(`ch:${p.id}:${env.date}`) % 9 === 0))
      out.push({ sit: "challenge", author: "pro", id: p.id, weight: r <= -15 ? 1.2 + -r / 60 : 0.6 });
    if (r >= 30) out.push({ sit: "shoutout", author: "pro", id: p.id, weight: 0.6 + r / 100 });
  }
  for (const m of env.mates) {
    if (env.recentAuthor(m.id)) continue;
    const chem = (env.score(m.id, u.id) + env.score(u.id, m.id)) / 2;
    if (chem >= 20) out.push({ sit: "mate_hype", author: "mate", id: m.id, weight: 0.5 + chem / 60 });
    if (chem <= -20) out.push({ sit: "mate_cold", author: "mate", id: m.id, weight: 0.5 + -chem / 50 });
  }
  const st = env.streak || { won: true, n: 0 };
  // after a loss the fans who stay: head up (not only the angry ones)
  if (!st.won && st.n >= 1 && env.fansRel >= -15) out.push({ sit: "fan_support", author: "fan", weight: 0.5 + Math.min(3, st.n) * 0.2 + Math.max(0, env.fansRel) / 60 });
  // the transfer window: the media hear things
  if (env.rumourClub) out.push({ sit: "rumour", author: "media", weight: 0.45 });
  const praise = 0.5 + Math.max(0, env.fansRel) / 25 + (st.won && st.n >= 2 ? 1 : 0);
  const hate = Math.max(0, -env.fansRel) / 25 + (!st.won && st.n >= 2 ? 1.2 + st.n * 0.2 : 0);
  out.push({ sit: "fan_praise", author: "fan", weight: praise });
  if (hate > 0) out.push({ sit: "fan_hate", author: "fan", weight: hate });
  return out;
}

// ------------------------------------------------------------------ the scene

/** at most this many scene posts a day, and in three days */
const SCENE_MAX = 4;
const SCENE_3DAYS = 10;

/**
 * How many scene posts today (posts of the scene that are not about the user, besides the game's own):
 * lively on days with results and before matches or in the transfer window, quieter on empty days, fewer when the
 * game itself was loud today, a few more when the user's posts would fill the feed. Never more than SCENE_MAX a day
 * or SCENE_3DAYS in three days.
 * o: { results, eventNear, window, gameToday, short, scale, recent, rand }
 */
function sceneBudget(o) {
  let n = o.results > 0 ? 1.5 + Math.min(1.2, o.results * 0.2) : o.eventNear ? 1.3 : 0.75;
  if (o.window) n += 0.5;
  n -= Math.min(1.2, Math.max(0, Number(o.gameToday) || 0) / 6);
  if (o.short > 0) n += Math.min(1.5, o.short / 4);
  n = Math.max(0, n * (o.scale == null ? 1 : o.scale));
  const whole = Math.floor(n);
  const out = whole + (o.rand() < n - whole ? 1 : 0);
  return Math.max(0, Math.min(out, SCENE_MAX, SCENE_3DAYS - (Number(o.recent) || 0)));
}
/** the frequency setting for the scene */
const SCENE_SCALE = { low: 0.6, normal: 1, high: 1.4 };

/** weighted pick */
function pickWeighted(list, rand) {
  const total = list.reduce((n, x) => n + Math.max(0, x.weight), 0);
  if (total <= 0) return null;
  let r = rand() * total;
  for (const x of list) {
    r -= Math.max(0, x.weight);
    if (r <= 0) return x;
  }
  return list[list.length - 1];
}

/** rate limits per frequency setting */
const FREQ = {
  low: { day: 0.12, week: 2, series: 1, authorDays: 10 },
  normal: { day: 0.28, week: 4, series: 2, authorDays: 6 },
  high: { day: 0.5, week: 7, series: 3, authorDays: 3 },
};
const freq = (v) => FREQ[v] || FREQ.normal;

/** days between two "YYYY-MM-DD" dates */
function daysBetween(a, b) {
  const x = Date.parse(a + "T00:00:00Z");
  const y = Date.parse(b + "T00:00:00Z");
  return isFinite(x) && isFinite(y) ? Math.round((y - x) / 86400000) : 999;
}

// ------------------------------------------------------------------ accounts

const FAN_A = ["octane", "boost", "flip", "reset", "aerial", "pinch", "demo", "kickoff", "turtle", "ceiling", "wavedash", "dribble", "bump", "rotation", "freeplay", "musty", "flick", "speedflip", "overtime", "backboard", "goalline", "airroll", "halfflip", "fiftyfifty"];
const FAN_B = ["_rl", "fan", "enjoyer", "andy", "watcher", "takes", "_hq", "clips", "daily", "central", "", "_fc", "nerd", "lover"];
const MEDIA = ["boostpad_press", "zero_seconds_desk", "the_kickoff_report", "ceiling_shot_news", "bracket_tea", "freeplay_gazette"];

/** a made-up fan account (stable for a seed) */
function fanAccount(seed) {
  const h = hash32("fan:" + seed);
  const name = FAN_A[h % FAN_A.length] + FAN_B[(h >>> 8) % FAN_B.length] + ((h >>> 16) % 3 === 0 ? String((h >>> 18) % 100) : "");
  return { handle: name, followers: 40 + ((h >>> 4) % 1400) };
}
/** a made-up media account */
function mediaAccount(seed) {
  const h = hash32("media:" + seed);
  return { handle: MEDIA[h % MEDIA.length], followers: 18000 + (h % 60000) };
}

module.exports = {
  NICE_FAMILIES,
  HOSTILE_FAMILIES,
  FAMILIES,
  MOOD_FAMILY,
  SIT_FAMILY,
  TONES,
  toneKey,
  toneLabel,
  replyFamily,
  pickTone,
  gameToneOf,
  answerMood,
  continues,
  consequences,
  challengeAnswer,
  KINDS,
  composeEffects,
  effectHint,
  effectChips,
  heat,
  mentionCap,
  heatRate,
  HEAT_OF,
  fanReaction,
  classify,
  sideOf,
  userWon,
  scoreline,
  marginOf,
  userLines,
  statText,
  bigGame,
  recentResults,
  streakOf,
  streakText,
  headToHead,
  rivalText,
  teamLevel,
  seriesFacts,
  dailyCandidates,
  SCENE_MAX,
  SCENE_3DAYS,
  SCENE_SCALE,
  sceneBudget,
  pickWeighted,
  FREQ,
  freq,
  daysBetween,
  fanAccount,
  mediaAccount,
  clamp,
};
