"use strict";

/**
 * Bot presets: what a preset is, which bots and ranks there are, and how a preset turns into the bot's plan.
 * No game access and no files here (preset-store.js reads and writes them), so it can be tested on its own.
 *
 * A preset is one complete way for bots to play: which bot, how strong, how steady, how they play as a team, how much
 * they talk. Presets are assigned to three targets: every bot ("all"), the user's team-mates ("mates") and the
 * opponents ("opponents"); a team's own preset goes before the one for everybody. Without a preset a side plays by
 * the plugin's normal settings, as before.
 *
 * Strength has two ways, one switch ("ignoreSkill"):
 *  - off: the game's own strength (the player's rating, stats and the difficulty) plus an offset in steps (tuning.js
 *    withSteps: the same along the ladders' strength at every level),
 *    with the form of the day, team chemistry and rivals as the preset says;
 *  - on: a fixed strength from a Rocket League rank (Bronze I .. Supersonic Legend) plus a fine adjustment. The player
 *    behind the bot, his rating, form, chemistry and the difficulty do not count: the bot plays only by its own rules
 *    and the ones the preset gives it. A ranked match of the ranked plugin keeps its own strength (the MMR decides).
 * On top, "manual" handicaps set the bot's reaction time, pauses, freezes and randomness by hand (what the strength
 * would otherwise work out); the strength is then only used to pick the bot when it is "auto".
 *
 * Ranks on the bot scale: an estimate. The game measured its bots against each other (theta = log goal rate on the
 * ladders' scale; the hub's Nexto at X plays like X between 40 and 90, stock Nexto is 90, stock Ripple 1.1 is 112);
 * nobody measured them against people of each rank. The anchors below put stock Nexto at Grand Champion I (where
 * the RLBot community places it) and Bronze I near the bottom of the ladders (theta -3, the bots holding their inputs
 * most of the time). The floor the game itself builds (rating 40) was Bronze I at first; in the first live test
 * (2026-12-15) that bot was clearly better than a real Bronze player, so the ranks below Champion moved down and the
 * floor is now about Gold II. Below the floor main.js builds the bot from its ladder's lower rungs (DEEP_FLOOR).
 * The UI says "estimate" wherever it shows them.
 */

const T = require("./tuning");

const FORMAT = "boosthub-bot-preset";
const VERSION = 1;
const SHARE_PREFIX = "BHBOT1.";
const TARGETS = ["all", "mates", "opponents"];
/** the plugin settings (hidden) that hold the assignment of each target */
const SETTING_OF = { all: "presetAll", mates: "presetMates", opponents: "presetOpponents" };

/** the game's ladder scale (data/bot-ladders.json, 2026-11-20), for when the game's own is not at hand */
const DEFAULT_SCALE = [
  [40, -1.3998],
  [50, -1.2108],
  [60, -0.7364],
  [68, 0.2426],
  [75, 1.0486],
  [82, 1.0645],
  [90, 1.7028],
  [112, 3.38],
];

/**
 * The eleven bots the game plays: Nexto and the ten with a ladder (Ripple and the botpack). `native` / `theta`: the
 * level each plays at by itself, as the game measured it (the live ladders win when the game has them).
 */
const BOTS = [
  { id: "galactus", name: "GalactusV2", kind: "pack", native: 118.6, theta: 3.8839 },
  { id: "chronos", name: "ChronosV2", kind: "pack", native: 113.6, theta: 3.5049 },
  { id: "ripple-1.1", name: "Ripple 1.1", kind: "ripple", native: 112, theta: 3.38 },
  { id: "megabyte", name: "Megabyte", kind: "pack", native: 109.2, theta: 3.1694 },
  { id: "dice", name: "Dice", kind: "pack", native: 101.5, theta: 2.5819 },
  { id: "ripple-1.0", name: "Ripple 1.0", kind: "ripple", native: 101, theta: 2.5404 },
  { id: "seerv6", name: "SeerV6", kind: "pack", native: 99.2, theta: 2.4016 },
  { id: "fury", name: "Fury", kind: "pack", native: 98.6, theta: 2.3572 },
  { id: "rain", name: "Rain", kind: "pack", native: 97.7, theta: 2.2927 },
  { id: "ducky", name: "Ducky", kind: "pack", native: 94.4, theta: 2.0346 },
  { id: "nexto", name: "Nexto", kind: "nexto", native: T.NEXTO_NATIVE, theta: 1.7028 },
];
const BOT_IDS = BOTS.map((b) => b.id);
/**
 * Our own bot, BoostHub Brain (brain.js): not one of the game's eleven (no ladder, no strength to hold back); it
 * plays the rank it is given, by its own profile. A preset may pick it; Settings → Bots decides whether it plays.
 */
const BRAIN = { id: "brain", name: "BoostHub Brain", kind: "brain" };
const PRESET_BOTS = ["auto", ...BOT_IDS, BRAIN.id];

// ------------------------------------------------------------------ ranks

const TIER_NAMES = {
  bronze: { de: "Bronze", en: "Bronze" },
  silver: { de: "Silber", en: "Silver" },
  gold: { de: "Gold", en: "Gold" },
  platinum: { de: "Platin", en: "Platinum" },
  diamond: { de: "Diamant", en: "Diamond" },
  champion: { de: "Champion", en: "Champion" },
  gc: { de: "Grand Champion", en: "Grand Champion" },
  ssl: { de: "Supersonic Legend", en: "Supersonic Legend" },
};
const TIER_ORDER = Object.keys(TIER_NAMES);
/** the picture of each tier (core/assets/ranks/rl/<icon>-<n>.png, as the ranked plugin names them) */
const TIER_ICON = { gc: "grand-champion", ssl: "supersonic-legend" };
const ROMAN = ["", "I", "II", "III"];
/** theta of each rank, lowest first (see above: an estimate, monotonic, Bronze I at the scale's floor) */
const RANK_THETA = [-3.0, -2.75, -2.5, -2.25, -2.0, -1.8, -1.6, -1.4, -1.2, -0.95, -0.7, -0.45, -0.15, 0.15, 0.45, 0.8, 1.1, 1.4, 1.7, 2.07, 2.45, 2.9];
/** the floor handed to the game's strengthOn below its own (40): low enough for every ladder's weakest rung */
const DEEP_FLOOR = -100;

const RANKS = [];
for (const t of TIER_ORDER) {
  for (const n of t === "ssl" ? [0] : [1, 2, 3]) {
    const i = RANKS.length;
    const name = TIER_NAMES[t];
    RANKS.push({
      id: n ? `${t}-${n}` : t,
      i,
      tier: t,
      n,
      theta: RANK_THETA[i],
      name: n ? { de: `${name.de} ${ROMAN[n]}`, en: `${name.en} ${ROMAN[n]}` } : { ...name },
      icon: n ? `ranks/rl/${TIER_ICON[t] || t}-${n}.png` : `ranks/rl/${TIER_ICON[t] || t}.png`,
    });
  }
}
const RANK_BY_ID = new Map(RANKS.map((r) => [r.id, r]));

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v) => typeof v === "number" && Number.isFinite(v);
const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;
const scaleOr = (scale) => (goodScale(scale) ? scale : DEFAULT_SCALE);
function goodScale(scale) {
  return (
    Array.isArray(scale) &&
    scale.length >= 2 &&
    scale.every((p, i) => Array.isArray(p) && num(p[0]) && num(p[1]) && (i === 0 || (p[0] > scale[i - 1][0] && p[1] >= scale[i - 1][1])))
  );
}

/** the bot-scale rating a rank plays at (rounded to a tenth); null for an unknown rank */
function ratingOfRank(rankId, scale) {
  const r = RANK_BY_ID.get(rankId);
  if (!r) return null;
  return round(T.ratingOn(scaleOr(scale), r.theta), 1);
}

/**
 * The rank a strength is about (an estimate): `theta` given, or worked out from a bot-scale `rating`. Returns the
 * highest rank at or below it and how far above that rank it is, in goal-rate steps (theta), or null.
 * @returns {{ rank: any, above: number }|null}
 */
function rankOf({ theta, rating } = {}, scale) {
  let th = theta;
  if (!num(th) && num(rating)) th = T.thetaOn(scaleOr(scale), rating);
  if (!num(th)) return null;
  let at = RANKS[0];
  for (const r of RANKS) if (r.theta <= th + 1e-6) at = r;
  return { rank: at, above: round(th - at.theta, 2) };
}

/**
 * The eleven bots with what the game knows of them now: `ladders` = the game's data/bot-ladders.json `bots`,
 * `ready(id)` = is it installed, `styles` = the game's playstyles per bot. Strongest first.
 */
function catalogue({ ladders, ready, styles, scale } = {}) {
  const list = BOTS.map((b) => {
    const ladder = ladders && ladders[b.id];
    const top = ladder && Array.isArray(ladder.rungs) ? ladder.rungs[0] : null;
    const native = top && num(top.rating) ? top.rating : b.native;
    const theta = top && num(top.theta) ? top.theta : b.theta;
    const est = rankOf({ theta }, scale);
    let installed = null;
    try {
      installed = typeof ready === "function" ? !!ready(b.id) : null;
    } catch (e) {
      installed = null;
    }
    const style = styles && styles[b.id];
    return {
      id: b.id,
      name: (ladder && (ladder.name || ladder.folder)) || b.name,
      kind: b.kind,
      native: round(native, 1),
      theta: round(theta, 2),
      rank: est ? est.rank.id : null,
      above: est ? est.above : 0,
      team: T.TEAM_TRAINED.includes(b.id),
      installed,
      style: style && style.main ? { main: style.main, plus: !!style.plus } : null,
    };
  });
  return list.sort((a, b) => b.theta - a.theta);
}

/**
 * The strongest bot measured against a Supersonic Legend (an estimate): how many goal-rate steps above, and how many
 * goals it would score for each one of an SSL-level bot (e^theta, bot against bot).
 */
function bestVsSsl(cat, scale) {
  const best = (cat || []).reduce((a, b) => (!a || b.theta > a.theta ? b : a), null);
  if (!best) return null;
  const ssl = RANK_BY_ID.get("ssl");
  const gap = round(best.theta - ssl.theta, 2);
  return { id: best.id, name: best.name, native: best.native, gap, goals: round(Math.exp(gap), 1), sslRating: ratingOfRank("ssl", scale) };
}

// ------------------------------------------------------------------ a preset

const LIMITS = {
  fine: [-10, 10],
  offset: [-20, 20],
  steady: [0, 100],
  reaction: [0, 500], // ms: the 60 ticks the Python accepts at 120 a second
  pauses: [0, 90], // %: windows held evenly by our relay
  freezes: [0, 90], // %: windows held at random (the game's own "hesitate")
  random: [0, 100], // %: how much the bot rolls the dice for its next action (Nexto beta, Ripple temperature)
};
const FORMS = ["off", "light", "normal", "strong"];
const YIELD = ["early", "normal", "late"];
const CHAT = ["off", "few", "normal", "many"];
const NAME_MAX = 40;
const NOTE_MAX = 240;

/** a new preset: the plugin's defaults (steady bots, every team rule on), Diamond II, the bot picked automatically */
function blank() {
  return {
    name: "",
    note: "",
    bot: "auto",
    ignoreSkill: true,
    rank: "diamond-2",
    fine: 0,
    offset: 0,
    form: "normal",
    chemistry: true,
    rival: true,
    steady: 100,
    manual: { on: false, reaction: 0, pauses: 0, freezes: 0, random: 0 },
    team: { teamBots: true, noBump: true, yieldBall: true, yieldWhen: "normal", boostDiscipline: true, passHelp: true, teamwork: true },
    chat: "normal",
  };
}

const text = (v, max) =>
  String(v == null ? "" : v)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
const bool = (v, d) => (typeof v === "boolean" ? v : d);
const pickOf = (v, list, d) => (list.includes(v) ? v : d);
function inRange(v, [lo, hi], d, step = 1) {
  const n = Number(v);
  if (!Number.isFinite(n)) return d;
  return clamp(Math.round(n / step) * step, lo, hi);
}

/**
 * Any object (a file, a pasted code, the window's draft) as a valid preset: unknown fields dropped, every value
 * inside its limits, missing ones from blank(). A name can be a text or { de, en } (the built-in ones).
 */
function clean(input) {
  const src = input && typeof input === "object" ? input : {};
  const d = blank();
  const m = src.manual && typeof src.manual === "object" ? src.manual : {};
  const tm = src.team && typeof src.team === "object" ? src.team : {};
  const name =
    src.name && typeof src.name === "object" && !Array.isArray(src.name)
      ? { de: text(src.name.de, NAME_MAX), en: text(src.name.en, NAME_MAX) }
      : text(src.name, NAME_MAX);
  return {
    name,
    note: src.note && typeof src.note === "object" ? { de: text(src.note.de, NOTE_MAX), en: text(src.note.en, NOTE_MAX) } : text(src.note, NOTE_MAX),
    bot: PRESET_BOTS.includes(src.bot) ? src.bot : d.bot,
    ignoreSkill: bool(src.ignoreSkill, d.ignoreSkill),
    rank: RANK_BY_ID.has(src.rank) ? src.rank : d.rank,
    fine: inRange(src.fine, LIMITS.fine, d.fine, 0.5),
    offset: inRange(src.offset, LIMITS.offset, d.offset),
    form: pickOf(src.form, FORMS, d.form),
    chemistry: bool(src.chemistry, d.chemistry),
    rival: bool(src.rival, d.rival),
    steady: inRange(src.steady, LIMITS.steady, d.steady, 5),
    manual: {
      on: bool(m.on, false),
      reaction: inRange(m.reaction, LIMITS.reaction, 0, 10),
      pauses: inRange(m.pauses, LIMITS.pauses, 0, 5),
      freezes: inRange(m.freezes, LIMITS.freezes, 0, 5),
      random: inRange(m.random, LIMITS.random, 0, 5),
    },
    team: {
      teamBots: bool(tm.teamBots, d.team.teamBots),
      noBump: bool(tm.noBump, d.team.noBump),
      yieldBall: bool(tm.yieldBall, d.team.yieldBall),
      yieldWhen: pickOf(tm.yieldWhen, YIELD, d.team.yieldWhen),
      boostDiscipline: bool(tm.boostDiscipline, d.team.boostDiscipline),
      passHelp: bool(tm.passHelp, d.team.passHelp),
      teamwork: bool(tm.teamwork, d.team.teamwork),
    },
    chat: pickOf(src.chat, CHAT, d.chat),
  };
}

/** a preset as a file: the format line first, so anyone opening it sees what it is */
function toFile(preset, extra = {}) {
  return { format: FORMAT, v: VERSION, ...clean(preset), ...extra };
}

/** a file's content (parsed JSON) as a preset, or null when it is not one of ours */
function fromFile(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
  if (obj.format != null && obj.format !== FORMAT) return null;
  if (num(obj.v) && obj.v > VERSION) return null; // made by a newer BoostHub: better not guess
  return clean(obj);
}

/** a short code to share a preset in a chat: "BHBOT1." + the preset as base64url JSON */
function encode(preset) {
  const json = JSON.stringify(toFile(preset));
  return SHARE_PREFIX + Buffer.from(json, "utf8").toString("base64url");
}

/** a pasted code or the JSON of a preset file back to a preset, or null */
function decode(input) {
  const s = String(input == null ? "" : input).trim();
  if (!s) return null;
  let obj = null;
  try {
    if (s.startsWith(SHARE_PREFIX)) obj = JSON.parse(Buffer.from(s.slice(SHARE_PREFIX.length).replace(/\s+/g, ""), "base64url").toString("utf8"));
    else if (s.startsWith("{")) obj = JSON.parse(s);
  } catch (e) {
    return null;
  }
  return fromFile(obj);
}

/** a file name from a preset name: "Diamond Gegner" -> "diamond-gegner" */
function slug(name) {
  const base = String((name && typeof name === "object" ? name.en || name.de : name) || "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\u00df/g, "ss") // the German sharp s
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
  return base || "preset";
}

// ------------------------------------------------------------------ the built-in presets

/**
 * One preset per rank tier (division II of it, SSL as it is), for every side: a steady bot of that level, picked
 * automatically, everything else as the plugin's defaults. And one that plays as RL Career Hub has it.
 */
function builtins() {
  const out = [];
  for (const t of TIER_ORDER) {
    const rank = t === "ssl" ? "ssl" : `${t}-2`;
    const r = RANK_BY_ID.get(rank);
    out.push({
      id: `builtin:${t}`,
      builtin: true,
      preset: clean({
        ...blank(),
        name: TIER_NAMES[t],
        note: {
          de: `Bots auf ${r.name.de}-Niveau (Schätzung), gleichmässig, ohne Spielerstärke.`,
          en: `Bots at ${r.name.en} level (estimate), steady, without the player's strength.`,
        },
        rank,
      }),
    });
  }
  out.push({
    id: "builtin:game",
    builtin: true,
    preset: clean({
      ...blank(),
      name: { de: "Wie im Spiel", en: "As in the game" },
      note: {
        de: "Wie RL Career Hub die Bots macht: Spielerstärke, zufällige Aussetzer, kein Teamspiel, kein Chat.",
        en: "Bots as RL Career Hub makes them: the player's strength, random freezes, no team play, no chat.",
      },
      ignoreSkill: false,
      form: "off",
      chemistry: false,
      rival: false,
      steady: 0,
      team: { teamBots: false, noBump: false, yieldBall: false, yieldWhen: "normal", boostDiscipline: false, passHelp: false, teamwork: false },
      chat: "off",
    }),
  });
  return out;
}
const BUILTIN = builtins();
const builtin = (id) => BUILTIN.find((b) => b.id === id) || null;

// ------------------------------------------------------------------ what a preset does to a match

/**
 * The preset each side plays by: a team's own first, then the one for everybody. `lookup(id)` gives a preset (or
 * null when it is gone); a test overrides both sides for one match.
 * @returns {{ mates: any, opponents: any, ids: { mates: string|null, opponents: string|null } }}
 */
function resolve(assign, lookup, test) {
  const a = assign || {};
  const find = (id) => {
    if (!id) return null;
    try {
      const p = lookup(id);
      return p ? clean(p) : null;
    } catch (e) {
      return null;
    }
  };
  if (test) {
    return { mates: test.mates ? clean(test.mates) : null, opponents: test.opponents ? clean(test.opponents) : null, ids: { mates: test.mates ? "test" : null, opponents: test.opponents ? "test" : null } };
  }
  const side = (k) => {
    for (const id of [a[k], a.all]) {
      const p = find(id);
      if (p) return { p, id };
    }
    return { p: null, id: null };
  };
  const m = side("mates");
  const o = side("opponents");
  return { mates: m.p, opponents: o.p, ids: { mates: m.id, opponents: o.id } };
}

/**
 * The plugin's config for a match with presets: the team rules come from the team-mates' preset (they only act for
 * the user's team-mates), "bots among themselves" goes for both teams when either side wants it, quick chat from the
 * team-mates' preset and the opponents' (whether they talk at all). Sides without a preset keep the settings.
 */
function withPresets(cfg, sides) {
  const out = { ...cfg, rules: { ...cfg.rules } };
  const m = sides && sides.mates;
  const o = sides && sides.opponents;
  if (m) {
    const t = m.team;
    Object.assign(out.rules, { noBump: t.noBump, yieldBall: t.yieldBall, yieldWhen: t.yieldWhen, boostDiscipline: t.boostDiscipline, passHelp: t.passHelp, teamwork: t.teamwork });
    out.chatAmount = m.chat;
  }
  if (o) {
    out.rules.teamwork = m ? m.team.teamwork || o.team.teamwork : cfg.rules.teamwork || o.team.teamwork;
    out.chatOpponents = o.chat !== "off";
    if (!m && out.chatAmount === "off" && o.chat !== "off") out.chatAmount = o.chat;
  }
  return out;
}

/**
 * What a preset changes in one bot's plan (main.js plan): `mate` = a team-mate of the user, `ranked` = a match of the
 * ranked plugin (it brings its own strength: only the bot, steadiness and the rules apply there), `scale` = the
 * ladders' scale. Returns the fields to put over the plan, and which effects of the career still count.
 */
function planOf(preset, { mate, ranked, scale } = {}) {
  const p = clean(preset);
  const strength = !ranked;
  const fixed = strength && p.ignoreSkill ? round(ratingOfRank(p.rank, scale) + p.fine, 1) : null;
  return {
    s: p.manual.on && strength ? 0 : p.steady / 100,
    rating: strength && !p.ignoreSkill ? p.offset : 0,
    fixed,
    form: strength && p.ignoreSkill ? "off" : p.form,
    chemistry: !p.ignoreSkill && mate && p.chemistry,
    rival: !p.ignoreSkill && !mate && p.rival,
    bot: p.bot,
    teamOnly: mate && p.bot === "auto" && p.team.teamBots,
    manual: p.manual.on && strength ? { ...p.manual } : null,
  };
}

/** ticks of 120 a second from milliseconds, inside what the Python accepts */
const ticksOf = (ms) => clamp(Math.round((Number(ms) || 0) * 0.12), T.RELAY.delay[0], T.RELAY.delay[1]);

/**
 * A strength set by hand: `kind` "pack" ({ delay, hesitate }), "ripple" ({ blend, temperature, delay, hesitate }) or
 * "nexto" ({ beta, delay, tickSkip, commit }), from the game's own (`base`, for the fields we do not set). `hold` is
 * the share our relay holds evenly. Nexto has no random freezes of its own: they become even pauses there.
 */
function manualStrength(base, manual, kind) {
  const m = manual || {};
  const b = base && typeof base === "object" && !base.stock ? base : {};
  const delay = ticksOf(m.reaction);
  const pauses = clamp((Number(m.pauses) || 0) / 100, 0, T.RELAY.hesitate[1]);
  const freezes = clamp((Number(m.freezes) || 0) / 100, 0, T.RELAY.hesitate[1]);
  const r = clamp((Number(m.random) || 0) / 100, 0, 1);
  // nothing held back at all: a bot at full strength stays the game's own stock bot (Ripple's bandit included)
  if (base && base.stock && !delay && !pauses && !freezes && !r) return base;
  const withHold = (out, hold) => (hold > 0 ? { ...out, hold: round(hold, 2) } : out);
  if (kind === "nexto") {
    const out = { ...b, beta: round(1 - 0.5 * r, 3), delay };
    delete out.hesitate;
    delete out.hold;
    return withHold(out, clamp(pauses + freezes, 0, T.RELAY.hesitate[1]));
  }
  if (kind === "ripple") {
    const blend = num(b.blend) ? clamp(b.blend, T.RIPPLE.blend[0], T.RIPPLE.blend[1]) : 1;
    const temperature = round(T.RIPPLE.temperature[0] + (1 - T.RIPPLE.temperature[0]) * r, 2);
    return withHold({ blend, temperature, delay, hesitate: round(freezes, 2) }, pauses);
  }
  return withHold({ delay, hesitate: round(freezes, 2) }, pauses);
}

/** a one-line summary of a preset for the log */
function describe(preset, scale) {
  const p = clean(preset);
  const parts = [p.bot === "auto" ? "auto bot" : p.bot];
  if (p.ignoreSkill) parts.push(`${p.rank}${p.fine ? (p.fine > 0 ? "+" : "") + p.fine : ""} = ${round(ratingOfRank(p.rank, scale) + p.fine, 1)}`);
  else parts.push(`career${p.offset ? (p.offset > 0 ? " +" : " ") + p.offset : ""}`);
  if (p.manual.on) parts.push(`manual ${p.manual.reaction}ms p${p.manual.pauses} f${p.manual.freezes} r${p.manual.random}`);
  else parts.push(`steady ${p.steady}%`);
  return parts.join(", ");
}

module.exports = {
  FORMAT,
  VERSION,
  SHARE_PREFIX,
  TARGETS,
  SETTING_OF,
  DEFAULT_SCALE,
  DEEP_FLOOR,
  BOTS,
  BOT_IDS,
  BRAIN,
  PRESET_BOTS,
  RANKS,
  TIER_NAMES,
  LIMITS,
  FORMS,
  YIELD,
  CHAT,
  NAME_MAX,
  NOTE_MAX,
  BUILTIN,
  rankById: (id) => RANK_BY_ID.get(id) || null,
  ratingOfRank,
  rankOf,
  catalogue,
  bestVsSsl,
  blank,
  clean,
  toFile,
  fromFile,
  encode,
  decode,
  slug,
  builtin,
  resolve,
  withPresets,
  planOf,
  ticksOf,
  manualStrength,
  describe,
};
