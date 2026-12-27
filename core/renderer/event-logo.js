"use strict";

/**
 * The logo of every tournament. An event is known by its name (and its kind, tier or preset): the big competitions
 * have a mark of their own (core/assets/tournaments/<slug>.svg, drawn by us: see its README), every other event gets
 * an emblem made from its name, always the same one: shape, field, wings or laurel, colours by tier, its letters.
 *
 * Pure (no DOM): eventLogo(ev) gives the slug and the drawing, main.js (ctx.ui.eventLogo) makes the <img>.
 */

/** @typedef {{ name?: any, kind?: string, tier?: string, preset?: string, id?: any, mode?: any, series?: string }} Ev */

const hash = (/** @type {any} */ text) => {
  let v = 2166136261;
  for (const c of String(text)) v = Math.imul(v ^ c.charCodeAt(0), 16777619);
  v = Math.imul(v ^ (v >>> 15), 2246822507);
  return (v ^ (v >>> 13)) >>> 0;
};
const esc = (/** @type {any} */ s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);

/** colours of a tier: [dark, middle, light, edge] */
const TIERS = {
  world: ["#2b1c05", "#a8741a", "#ffd873", "#fff1bd"],
  major: ["#1b0d3a", "#6a39d6", "#c4a4ff", "#ece1ff"],
  intl: ["#071f3d", "#1c74cf", "#8fd3ff", "#e2f4ff"],
  region: ["#0b2430", "#23808f", "#8fe9dd", "#dcfffa"],
  qualifier: ["#10243f", "#3b6fb4", "#a9ccf5", "#e6f1ff"],
  special: ["#360b2c", "#c0367f", "#ffa9d3", "#ffe5f3"],
  night: ["#12121f", "#4a4a86", "#b7b6ff", "#ececff"],
  custom: ["#1c2230", "#5a6d8c", "#c3d1e6", "#eef4ff"],
};
/** events of one region or an own tournament take a colour of their own (by name), so a list of them is not one colour */
const HUES = [
  ["#0b2430", "#1e8896", "#8fe9dd", "#dcfffa"], ["#33150a", "#d25b1c", "#ffc48f", "#ffeedd"],
  ["#0d2b17", "#279950", "#9bf0b4", "#e3ffe9"], ["#360d14", "#c92f42", "#ffa8ae", "#ffe4e6"],
  ["#1d1042", "#6e47dc", "#c2b4ff", "#ebe6ff"], ["#2e2307", "#b89020", "#f5de86", "#fff8dc"],
  ["#0a2244", "#246ed4", "#9ccbff", "#e3f0ff"], ["#2e0d36", "#a836b8", "#f0a8fb", "#fde6ff"],
  ["#0d2828", "#169c81", "#7ff2da", "#dffef7"], ["#381728", "#cc3478", "#ff9ec9", "#ffe6f1"],
  ["#1b260b", "#659c24", "#c4f086", "#f0ffdb"], ["#221a12", "#b07438", "#f0c99a", "#fff1e0"],
];

/**
 * The competitions with a mark of their own. re: how the event may be called; tag: the letters; line: the ribbon.
 * The first that fits counts, so the special ones stand before the general ones.
 * @type {{ slug: string, re: RegExp, tier: keyof typeof TIERS, shape: string, tag: string, line: string, deco?: string }[]}
 */
const KNOWN = [
  { slug: "ewc", re: /\bewc\b|esports world cup/i, tier: "world", shape: "hex", tag: "EWC", line: "WORLD CUP", deco: "rays" },
  { slug: "crl", re: /\bcrl\b|collegiate/i, tier: "intl", shape: "crest", tag: "CRL", line: "COLLEGIATE", deco: "laurel" },
  { slug: "club-open", re: /club open/i, tier: "qualifier", shape: "shield", tag: "RLCS", line: "CLUB OPEN" },
  { slug: "club-league", re: /club league/i, tier: "region", shape: "shield", tag: "RLCS", line: "CLUB LEAGUE" },
  { slug: "club-finale", re: /club final|club championship/i, tier: "major", shape: "shield", tag: "RLCS", line: "FINALE", deco: "wings" },
  { slug: "rlcs-kickoff", re: /kick.?off/i, tier: "intl", shape: "shield", tag: "RLCS", line: "KICK-OFF", deco: "wings" },
  { slug: "rlcs-lcq", re: /\blcq\b|last chance/i, tier: "special", shape: "shield", tag: "RLCS", line: "LAST CHANCE" },
  { slug: "rlcs-1v1", re: /rlcs.*1v1|1v1.*rlcs|^1v1\s+(world|final|regional|open)/i, tier: "special", shape: "round", tag: "1V1", line: "RLCS", deco: "wings" },
  { slug: "rlcs-2v2", re: /rlcs.*2v2|2v2.*rlcs|^2v2\s+(world|final|regional|open)/i, tier: "intl", shape: "round", tag: "2V2", line: "RLCS", deco: "wings" },
  { slug: "nations", re: /world cup|nations cup|weltmeisterschaft der nationen/i, tier: "world", shape: "round", tag: "WC", line: "NATIONS", deco: "laurel" },
  { slug: "rlcs-worlds", re: /world championship|\bworlds\b|weltmeisterschaft/i, tier: "world", shape: "shield", tag: "RLCS", line: "WORLDS", deco: "laurel" },
  { slug: "rlcs-major", re: /\bmajor\b/i, tier: "major", shape: "shield", tag: "RLCS", line: "MAJOR", deco: "wings" },
  { slug: "rlcs-open", re: /^(rlcs\b.*\b)?(regional )?open( \d+)?$|^rlcs.*\b(open|regional|qualifier)\b/i, tier: "qualifier", shape: "shield", tag: "RLCS", line: "OPEN" },
  { slug: "rlcs", re: /\brlcs\b/i, tier: "major", shape: "shield", tag: "RLCS", line: "SERIES", deco: "wings" },
];
/** kinds the game and the plugins use for the same events, when the name says nothing */
const KINDS = { rlcs: "rlcs", worlds: "rlcs-worlds", major: "rlcs-major", lcq: "rlcs-lcq", open: "rlcs-open", worldcup: "nations", ewc: "ewc", kickoff: "rlcs-kickoff", regional: "rlcs-open", finale: "club-finale", crl: "crl" };
const SLUGS = new Map(KNOWN.map((k) => [k.slug, k]));

const text = (/** @type {any} */ x) => (x && typeof x === "object" ? x.en || x.de || "" : String(x == null ? "" : x)).trim();
/** a name without what changes from year to year: the same series keeps its emblem */
const series = (/** @type {string} */ name) => name.replace(/\b(19|20)\d\d\b|#?\s*\d+$|\bseason \d+|\bs\d+\b|\bstage \d+\b/gi, "").replace(/\s+/g, " ").trim().toLowerCase();

/** the mark of a big competition, null when the event is none @param {Ev} ev */
function known(ev) {
  const name = text(ev.name);
  const kind = String(ev.kind || "").toLowerCase();
  const tier = String(ev.tier || "").toLowerCase();
  // Explicit official kind always resolves to its real mark (e.g. Discord RLCS rail icon, EWC, Major, Worlds)
  if (kind === "rlcs" || kind === "ewc" || kind === "crl" || kind === "worldcup" || kind === "worlds" || kind === "major" || kind === "lcq" || kind === "kickoff" || kind === "finale") {
    const byName = name ? KNOWN.find((k) => k.re.test(name)) : null;
    return byName || SLUGS.get(KINDS[/** @type {keyof typeof KINDS} */ (kind)]) || null;
  }
  const byName = name ? KNOWN.find((k) => k.re.test(name)) : null;
  if (byName) {
    // Non-RLCS community / minor tier cups must NEVER inherit an RLCS logo unless explicitly named RLCS
    const minorTier = tier === "g" || tier === "d" || tier === "c" || tier === "b" || tier === "community";
    if (minorTier && byName.slug.startsWith("rlcs") && !/\brlcs\b/i.test(name)) return null;
    return byName;
  }
  // a kind counts only for the league's own events: a cup of a plugin says "open" too and is no RLCS event
  return !name && KINDS[/** @type {keyof typeof KINDS} */ (kind)] ? SLUGS.get(KINDS[/** @type {keyof typeof KINDS} */ (kind)]) || null : null;
}

/** up to three letters of a name: "Last Club Standing" -> "LCS", "Winter" -> "WIN" */
function monogram(/** @type {string} */ name) {
  const words = name.replace(/['’]s\b/gi, "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().split(/[^A-Z0-9]+/).filter((w) => w && !/^(THE|OF|AND|DER|DIE|DAS|UND|A|\d{4})$/.test(w));
  if (!words.length) return "RL";
  if (words.length === 1) return words[0].slice(0, 3);
  return words.slice(0, 3).map((w) => (/^\d/.test(w) ? w.slice(0, 1) : w[0])).join("");
}

const TIER_OF = { "rlcs-top": "major", s: "intl", a: "intl", b: "region", c: "region", d: "region", g: "night", intl: "intl", region: "region", special: "special", night: "night", midweek: "night" };
/** @param {Ev} ev */
function tierOf(ev) {
  const t = String(ev.tier || "").toLowerCase();
  const name = text(ev.name);
  if (/night|midweek|rumble|scrim/i.test(name)) return "night";
  if (/draft|all.?star|mixed|showdown|generations|legends|clash|rivalry/i.test(name)) return "special";
  if (/** @type {any} */ (TIER_OF)[t]) return /** @type {any} */ (TIER_OF)[t];
  if (/invitational|masters|champions/i.test(name)) return "intl";
  return "custom";
}

// ------------------------------------------------------------------ the drawing (a square of 128)

const SHAPES = {
  shield: "M64 8 L108 20 V62 C108 90 88 110 64 121 C40 110 20 90 20 62 V20 Z",
  hex: "M64 7 L112 35 V93 L64 121 L16 93 V35 Z",
  round: "M64 9 A55 55 0 1 1 63.9 9 Z",
  crest: "M22 14 H106 L110 24 V66 C110 92 88 108 64 120 C40 108 18 92 18 66 V24 Z",
  diamond: "M64 5 L118 64 L64 123 L10 64 Z",
  oct: "M42 10 H86 L117 41 V87 L86 118 H42 L11 87 V41 Z",
};
const SHAPE_IDS = Object.keys(SHAPES);
const FIELDS = ["chevrons", "stripes", "halves", "arcs", "beams", "grid"];

function field(/** @type {string} */ kind, /** @type {string[]} */ c, /** @type {number} */ seed) {
  const o = 'fill="none" stroke="' + c[2] + '" stroke-opacity=".2"';
  if (kind === "chevrons") return [0, 1, 2, 3].map((i) => `<path d="M6 ${34 + i * 26} L64 ${8 + i * 26} L122 ${34 + i * 26}" ${o} stroke-width="8"/>`).join("");
  if (kind === "stripes") return [0, 1, 2, 3, 4, 5].map((i) => `<path d="M${-30 + i * 34 + (seed % 9)} 128 L${20 + i * 34 + (seed % 9)} 0" ${o} stroke-width="${6 + ((seed >>> i) % 7)}"/>`).join("");
  if (kind === "halves") return `<path d="M64 0 H128 V128 H64 Z" fill="${c[2]}" fill-opacity=".16"/><path d="M64 0 V128" ${o} stroke-width="3"/>`;
  if (kind === "arcs") return [26, 44, 62, 80].map((r) => `<circle cx="64" cy="122" r="${r}" ${o} stroke-width="6"/>`).join("");
  if (kind === "beams") return [-60, -36, -12, 12, 36, 60].map((a) => `<path d="M64 118 L${64 + a * 1.7 - 7} -6 H${64 + a * 1.7 + 7} Z" fill="${c[2]}" fill-opacity=".14"/>`).join("");
  return [28, 52, 76, 100].map((v) => `<path d="M0 ${v} H128 M${v} 0 V128" ${o} stroke-width="2.5"/>`).join("");
}
function deco(/** @type {string} */ kind, /** @type {string[]} */ c) {
  if (kind === "wings") {
    const w = [0, 1, 2].map((i) => `<path d="M${24 - i * 2} ${50 + i * 14} L${2 + i * 5} ${36 + i * 15} L${8 + i * 5} ${60 + i * 11} L24 ${66 + i * 11} Z"/>`).join("");
    return `<g fill="${c[2]}" stroke="${c[0]}" stroke-width="2" stroke-linejoin="round">${w}<g transform="matrix(-1 0 0 1 128 0)">${w}</g></g>`;
  }
  if (kind === "laurel") {
    const leaf = [0, 1, 2, 3, 4, 5].map((i) => {
      const a = (200 - i * 24) * (Math.PI / 180);
      const x = 64 + Math.cos(a) * 58, y = 66 - Math.sin(a) * -1 * 56 * (i < 9 ? 1 : 1);
      return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="9.5" ry="4.2" transform="rotate(${(-62 + i * 24).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
    }).join("");
    return `<g fill="${c[2]}" stroke="${c[0]}" stroke-width="1.6">${leaf}<g transform="matrix(-1 0 0 1 128 0)">${leaf}</g></g>`;
  }
  if (kind === "rays") return Array.from({ length: 12 }, (_, i) => `<path d="M64 64 L60 -2 H68 Z" fill="${c[2]}" fill-opacity=".85" transform="rotate(${i * 30} 64 64)"/>`).join("");
  return "";
}
const stars = (/** @type {number} */ n, /** @type {string} */ fill) =>
  Array.from({ length: n }, (_, i) => `<path transform="translate(${64 + (i - (n - 1) / 2) * 15} ${29 - (n === 3 && i === 1 ? 3 : 0)}) scale(.62)" d="M0 -10 L2.9 -3.5 L10 -3 L4.6 1.7 L6.3 8.6 L0 4.8 L-6.3 8.6 L-4.6 1.7 L-10 -3 L-2.9 -3.5 Z" fill="${fill}"/>`).join("");

/**
 * @param {{ tag: string, line: string, shape: string, colors: string[], field: string, deco: string, stars: number, seed: number }} o
 * @returns {string} an SVG document
 */
function draw(o) {
  const c = o.colors;
  const d = /** @type {any} */ (SHAPES)[o.shape] || SHAPES.shield;
  const id = "e" + o.seed.toString(36);
  const n = o.tag.length;
  const size = n <= 2 ? 46 : n === 3 ? 38 : n === 4 ? 31 : 24;
  const small = !!o.deco;
  const body = small ? ' transform="translate(64 64) scale(.84) translate(-64 -64)"' : "";
  const font = "font-family=\"Bahnschrift,'Arial Narrow',Arial,sans-serif\" text-anchor=\"middle\"";
  const line = o.line.slice(0, 11);
  const lw = Math.max(46, Math.min(112, 20 + line.length * 8.4));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img"><title>${esc(o.tag + (line ? " " + line : ""))}</title>` +
    `<defs><linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[1]}"/><stop offset="1" stop-color="${c[0]}"/></linearGradient>` +
    `<linearGradient id="${id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c[3]}"/><stop offset=".5" stop-color="${c[2]}"/><stop offset="1" stop-color="${c[1]}"/></linearGradient>` +
    `<clipPath id="${id}c"><path d="${d}"/></clipPath></defs>` +
    deco(o.deco, c) +
    `<g${body}><path d="${d}" fill="url(#${id}a)"/><g clip-path="url(#${id}c)">${field(o.field, c, o.seed)}<path d="M0 0 H128 V46 Q64 66 0 46 Z" fill="#fff" fill-opacity=".09"/></g>` +
    `<path d="${d}" fill="none" stroke="url(#${id}b)" stroke-width="5.5" stroke-linejoin="round"/>` +
    `<path d="${d}" fill="none" stroke="${c[0]}" stroke-opacity=".55" stroke-width="1.4" transform="translate(64 64) scale(.9) translate(-64 -64)"/>` +
    stars(o.stars, c[3]) +
    `<text x="64" y="${(line ? 66 : 70) + size * 0.3}" ${font} font-weight="700" font-size="${size}" fill="${c[0]}" stroke="${c[0]}" stroke-width="5" stroke-linejoin="round">${esc(o.tag)}</text>` +
    `<text x="64" y="${(line ? 66 : 70) + size * 0.3}" ${font} font-weight="700" font-size="${size}" fill="url(#${id}b)">${esc(o.tag)}</text></g>` +
    (line
      ? `<path d="M${64 - lw / 2} 86 H${64 + lw / 2} L${64 + lw / 2 - 5} 95 L${64 + lw / 2} 104 H${64 - lw / 2} L${64 - lw / 2 + 5} 95 Z" fill="${c[2]}" stroke="${c[0]}" stroke-width="2" stroke-linejoin="round"/>` +
        `<text x="64" y="99.4" ${font} font-weight="700" font-size="12.4" letter-spacing=".4" fill="${c[0]}">${esc(line)}</text>`
      : "") +
    "</svg>"
  );
}

/** the drawing of a big competition's mark (scripts/event-logos.js writes them as files) @param {string} slug */
function brandSvg(slug) {
  const k = SLUGS.get(slug);
  if (!k) return "";
  const seed = hash(slug);
  return draw({ tag: k.tag, line: k.line, shape: k.shape, colors: TIERS[k.tier], field: k.deco === "rays" ? "beams" : FIELDS[seed % 3 === 0 ? 0 : 4], deco: k.deco || "", stars: k.tier === "world" ? 3 : k.tier === "major" ? 2 : 0, seed });
}

/**
 * 4 approved procedural styles for events without a real logo:
 *  0: heraldic (layered crest/shield + ribbon), 1: geometric (kinetic ESL/FACEIT mark),
 *  2: broadcast (slanted championship plate), 3: seal (architectural double-ring seal).
 */
function drawGeometricEvent(o) {
  const c = o.colors;
  const v = o.seed % 4;
  let mark = "";
  if (v === 0) mark = `<polygon points="64,16 110,58 92,58 64,32 36,58 18,58" fill="${c[3]}"/><polygon points="64,44 110,86 92,86 64,60 36,86 18,86" fill="${c[2]}"/><polygon points="64,74 86,96 64,114 42,96" fill="${c[1]}"/>`;
  else if (v === 1) mark = `<polygon points="64,12 114,64 64,116 14,64" fill="none" stroke="${c[2]}" stroke-width="7"/><polygon points="64,30 96,64 64,98 32,64" fill="${c[1]}"/><polygon points="64,30 96,64 64,64" fill="${c[3]}" opacity=".9"/><circle cx="64" cy="64" r="10" fill="${c[0]}"/>`;
  else if (v === 2) mark = `<polygon points="64,12 108,38 108,90 64,116 20,90 20,38" fill="${c[0]}" stroke="${c[1]}" stroke-width="7"/><path d="M38 48 L64 33 L90 48 L90 80 L64 95 L38 80 Z" fill="none" stroke="${c[3]}" stroke-width="4.5" stroke-dasharray="34 14"/><polygon points="64,44 82,74 46,74" fill="${c[2]}"/>`;
  else mark = `<polygon points="28,100 56,22 74,22 46,100" fill="${c[3]}"/><polygon points="56,100 84,22 102,22 74,100" fill="${c[2]}"/><polygon points="18,72 110,56 105,72 23,88" fill="${c[1]}" opacity=".92"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img"><title>${esc(o.tag)}</title><rect x="6" y="6" width="116" height="116" rx="28" fill="${c[0]}" stroke="${c[1]}" stroke-width="3" stroke-opacity=".55"/>${mark}</svg>`;
}

function drawBroadcastPlate(o) {
  const c = o.colors;
  const id = "bp" + o.seed.toString(36);
  const st = o.stars >= 2 ? "★★★" : o.stars === 1 ? "★★" : "★";
  const sz = o.tag.length > 2 ? 32 : 40;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img"><title>${esc(o.tag)}</title><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c[1]}"/><stop offset="100%" stop-color="${c[0]}"/></linearGradient></defs><polygon points="22,20 120,20 106,108 8,108" fill="url(#${id})" stroke="${c[2]}" stroke-width="4.5"/><polygon points="22,20 40,20 26,108 8,108" fill="${c[3]}" opacity=".9"/><line x1="36" y1="34" x2="112" y2="34" stroke="${c[2]}" stroke-width="2" opacity=".5"/><text x="72" y="78" text-anchor="middle" fill="#fff" font-family="Bahnschrift,'Segoe UI',sans-serif" font-style="italic" font-weight="900" font-size="${sz}">${esc(o.tag)}</text><text x="68" y="98" text-anchor="middle" fill="${c[3]}" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="800" font-size="12" letter-spacing="2.5">${st}</text></svg>`;
}

function drawArchitecturalSeal(o) {
  const c = o.colors;
  const id = "as" + o.seed.toString(36);
  const oct = (o.seed & 1) === 0;
  const sz = o.tag.length > 2 ? 30 : 36;
  const frame = oct
    ? `<polygon points="40,10 88,10 118,40 118,88 88,118 40,118 10,88 10,40" fill="url(#${id}g)" stroke="${c[3]}" stroke-width="4"/><polygon points="44,19 84,19 109,44 109,84 84,109 44,109 19,84 19,44" fill="none" stroke="${c[2]}" stroke-width="2.5" opacity=".75"/>`
    : `<circle cx="64" cy="64" r="55" fill="url(#${id}g)" stroke="${c[3]}" stroke-width="4"/><circle cx="64" cy="64" r="45" fill="none" stroke="${c[2]}" stroke-width="2.5" stroke-dasharray="8 5"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img"><title>${esc(o.tag)}</title><defs><linearGradient id="${id}g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c[1]}"/><stop offset="100%" stop-color="${c[0]}"/></linearGradient></defs>${frame}<line x1="34" y1="46" x2="94" y2="46" stroke="${c[2]}" stroke-width="1.5" opacity=".5"/><line x1="34" y1="82" x2="94" y2="82" stroke="${c[2]}" stroke-width="1.5" opacity=".5"/><text x="64" y="74" text-anchor="middle" fill="${c[3]}" font-family="Consolas,Bahnschrift,monospace" font-weight="900" font-size="${sz}" letter-spacing="2">${esc(o.tag)}</text><text x="64" y="37" text-anchor="middle" fill="${c[2]}" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="700" font-size="10" letter-spacing="2">${esc((o.line || "CUP").slice(0, 9))}</text><text x="64" y="98" text-anchor="middle" fill="${c[2]}" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="700" font-size="9.5" letter-spacing="1.6">2026</text></svg>`;
}

/** Two-tone split gradient crest with contrasting secondary accent color */
function drawTwoToneSplit(o) {
  const c = o.colors;
  const alt = HUES[(o.seed + 5) % HUES.length];
  const id = "tt" + o.seed.toString(36);
  const sz = o.tag.length > 2 ? 32 : 40;
  const ribbon = (o.line || "SERIES").slice(0, 9);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img"><title>${esc(o.tag)}</title>` +
    `<defs><linearGradient id="${id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c[2]}"/><stop offset="100%" stop-color="${c[0]}"/></linearGradient>` +
    `<linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${alt[2]}"/><stop offset="100%" stop-color="${alt[1]}"/></linearGradient>` +
    `<clipPath id="${id}cp"><path d="M64 8 L112 24 V66 C112 94 89 112 64 122 C39 112 16 94 16 66 V24 Z"/></clipPath></defs>` +
    `<g clip-path="url(#${id}cp)"><rect x="0" y="0" width="128" height="128" fill="url(#${id}a)"/><polygon points="128,0 128,128 24,128 84,0" fill="url(#${id}b)" opacity=".92"/><polygon points="78,0 92,0 32,128 18,128" fill="#ffffff" opacity=".16"/></g>` +
    `<path d="M64 8 L112 24 V66 C112 94 89 112 64 122 C39 112 16 94 16 66 V24 Z" fill="none" stroke="${c[3]}" stroke-width="5" stroke-linejoin="round"/>` +
    `<text x="64" y="72" text-anchor="middle" fill="#070a10" stroke="#070a10" stroke-width="5" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="900" font-size="${sz}">${esc(o.tag)}</text>` +
    `<text x="64" y="72" text-anchor="middle" fill="#ffffff" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="900" font-size="${sz}">${esc(o.tag)}</text>` +
    `<rect x="28" y="84" width="72" height="18" rx="4" fill="#0a0e16" fill-opacity=".86" stroke="${c[3]}" stroke-width="1.5"/>` +
    `<text x="64" y="96.5" text-anchor="middle" fill="${c[3]}" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="800" font-size="10.5" letter-spacing="1.6">${esc(ribbon)}</text></svg>`
  );
}

/** Dual-gradient cyber-sport diamond prism with bold kinetic slash */
function drawGradientPrism(o) {
  const c = o.colors;
  const alt = HUES[(o.seed + 3) % HUES.length];
  const id = "gp" + o.seed.toString(36);
  const sz = o.tag.length > 2 ? 31 : 38;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128" role="img"><title>${esc(o.tag)}</title>` +
    `<defs><linearGradient id="${id}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${c[1]}"/><stop offset="52%" stop-color="${c[0]}"/><stop offset="100%" stop-color="${alt[1]}"/></linearGradient>` +
    `<linearGradient id="${id}bd" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${c[3]}"/><stop offset="100%" stop-color="${alt[3]}"/></linearGradient></defs>` +
    `<polygon points="64,7 118,36 118,92 64,121 10,92 10,36" fill="url(#${id}bg)" stroke="url(#${id}bd)" stroke-width="5" stroke-linejoin="round"/>` +
    `<polygon points="10,74 118,46 118,62 10,90" fill="${alt[2]}" opacity=".22"/>` +
    `<polygon points="64,20 104,42 104,86 64,108 24,86 24,42" fill="none" stroke="#ffffff" stroke-opacity=".16" stroke-width="2"/>` +
    `<text x="64" y="75" text-anchor="middle" fill="#060910" stroke="#060910" stroke-width="4.5" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="900" font-size="${sz}">${esc(o.tag)}</text>` +
    `<text x="64" y="75" text-anchor="middle" fill="url(#${id}bd)" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="900" font-size="${sz}">${esc(o.tag)}</text>` +
    `<text x="64" y="99" text-anchor="middle" fill="${c[3]}" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="700" font-size="10" letter-spacing="2">${esc((o.line || "CUP").slice(0, 8))}</text></svg>`
  );
}

const cache = new Map();
/** optional Road to Pro real series emblems (lazy-loaded once so Season & Tournaments share the full logo bank) */
let rtpEmblems = null;
function tryRoadEmblems() {
  if (typeof window !== "undefined" && window.RLC && window.RLC.roadEmblems) return window.RLC.roadEmblems;
  if (rtpEmblems !== null) return rtpEmblems;
  try {
    rtpEmblems = require("../plugins/road-to-pro/emblems");
  } catch {
    rtpEmblems = false;
  }
  return rtpEmblems;
}

/**
 * The logo of an event: { slug, svg, uri }. slug: a file in core/assets/tournaments ("" for a made emblem); svg and
 * uri: the drawing, which also stands in when the file does not load.
 * @param {Ev | string} ev
 * @param {{ auto?: boolean }} [opts]
 */
function eventLogo(ev, opts = {}) {
  const auto = opts.auto !== false;
  const e = typeof ev === "string" ? { name: ev } : ev || {};
  const k = known(e);
  const name = text(e.name) || String(e.preset || e.kind || e.id || "RL");
  const base = series(name) || name.toLowerCase();
  const tier = k ? "" : tierOf(e);
  const mode = Number(e.mode);
  const key = k ? k.slug : `${base}|${tier}|${mode || ""}|${auto ? 1 : 0}`;
  let hit = cache.get(key);
  if (hit) return hit;
  let svg = "";
  if (k) {
    svg = brandSvg(k.slug);
  } else {
    // Check if Road to Pro has a dedicated real series emblem for this tournament name
    const emb = tryRoadEmblems();
    const spec = emb && typeof emb.specOf === "function" ? emb.specOf(name, String(e.tier || "D").toUpperCase()) : null;
    if (spec && spec.kind && !/^l\d+$/.test(spec.kind) && spec.kind !== "rlcs" && spec.kind !== "ewc" && spec.kind !== "fifae") {
      svg = emb.logoSvg(spec, 128);
    } else if (!auto) {
      hit = { slug: "", svg: "", uri: "" };
      cache.set(key, hit);
      return hit;
    } else {
      const seed = hash(key);
      const seed2 = hash("style:" + key);
      const seed3 = hash("color:" + key);
      const cup = /\b(cup|open|league|series|masters|invitational|showdown|clash|draft|rumble|finals?|classic|championship|weekend|arena)\b/i.exec(base);
      const duel = mode === 1 || mode === 2 ? `${mode}v${mode}` : (/\b[12]v[12]\b/i.exec(name) || [""])[0];
      const word = cup ? cup[1] : "";
      const rest = base.replace(/\b([123]v[123])\b/g, "").replace(duel ? "" : word, "").trim();
      const specObj = {
        tag: monogram(rest || base || name),
        line: (duel || (/** @type {any} */ ({ invitational: "INVITE", championship: "CHAMPIONS" })[word] || word)).toUpperCase(),
        shape: SHAPE_IDS[seed % SHAPE_IDS.length],
        colors: HUES[seed3 % HUES.length],
        field: FIELDS[(seed >>> 9) % FIELDS.length],
        deco: tier === "intl" ? ((seed >>> 13) % 2 ? "wings" : "laurel") : tier === "special" ? "wings" : "",
        stars: tier === "intl" ? 1 : tier === "major" ? 2 : 0,
        seed,
      };
      const styleChoice = seed2 % 6;
      svg =
        styleChoice === 0 ? drawTwoToneSplit(specObj)
        : styleChoice === 1 ? drawGradientPrism(specObj)
        : styleChoice === 2 ? drawBroadcastPlate(specObj)
        : styleChoice === 3 ? draw(specObj)
        : styleChoice === 4 ? drawGeometricEvent(specObj)
        : drawArchitecturalSeal(specObj);
    }
  }
  hit = { slug: k ? k.slug : "", svg, uri: svg ? "data:image/svg+xml," + encodeURIComponent(svg) : "" };
  if (cache.size > 400) cache.clear();
  cache.set(key, hit);
  return hit;
}

module.exports = { eventLogo, brandSvg, monogram, SLUGS: [...SLUGS.keys()] };
