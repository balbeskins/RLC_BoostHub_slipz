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
  ["#0b2430", "#23808f", "#8fe9dd", "#dcfffa"], ["#33150a", "#c25a1e", "#ffc48f", "#ffeedd"], ["#0d2b17", "#2f8f4e", "#a4efb8", "#e3ffe9"],
  ["#360d14", "#b8323f", "#ffa8ae", "#ffe4e6"], ["#1f1240", "#6a4fd0", "#c2b4ff", "#ebe6ff"], ["#2e2408", "#a08322", "#f0dc8a", "#fff8dc"],
  ["#0a2540", "#2a6fc0", "#9ccbff", "#e3f0ff"], ["#2d0d33", "#9a3aa8", "#f0a8fb", "#fde6ff"],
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
  { slug: "rlcs-1v1", re: /rlcs.*1v1|1v1.*(world|final|regional|open)/i, tier: "special", shape: "round", tag: "1V1", line: "RLCS", deco: "wings" },
  { slug: "rlcs-2v2", re: /rlcs.*2v2|2v2.*(world|final|regional|open)/i, tier: "intl", shape: "round", tag: "2V2", line: "RLCS", deco: "wings" },
  { slug: "nations", re: /world cup|nations cup|weltmeisterschaft der nationen/i, tier: "world", shape: "round", tag: "WC", line: "NATIONS", deco: "laurel" },
  { slug: "rlcs-worlds", re: /world championship|\bworlds\b|weltmeisterschaft/i, tier: "world", shape: "shield", tag: "RLCS", line: "WORLDS", deco: "laurel" },
  { slug: "rlcs-major", re: /\bmajor\b/i, tier: "major", shape: "shield", tag: "RLCS", line: "MAJOR", deco: "wings" },
  { slug: "rlcs-open", re: /^(rlcs\b.*\b)?(regional )?open( \d+)?$|^rlcs.*\b(open|regional|qualifier)\b/i, tier: "qualifier", shape: "shield", tag: "RLCS", line: "OPEN" },
  { slug: "rlcs", re: /\brlcs\b/i, tier: "major", shape: "shield", tag: "RLCS", line: "SERIES", deco: "wings" },
];
/** kinds the game and the plugins use for the same events, when the name says nothing */
const KINDS = { worlds: "rlcs-worlds", major: "rlcs-major", lcq: "rlcs-lcq", open: "rlcs-open", worldcup: "nations", ewc: "ewc", kickoff: "rlcs-kickoff", regional: "rlcs-open", finale: "club-finale" };
const SLUGS = new Map(KNOWN.map((k) => [k.slug, k]));

const text = (/** @type {any} */ x) => (x && typeof x === "object" ? x.en || x.de || "" : String(x == null ? "" : x)).trim();
/** a name without what changes from year to year: the same series keeps its emblem */
const series = (/** @type {string} */ name) => name.replace(/\b(19|20)\d\d\b|#?\s*\d+$|\bseason \d+|\bs\d+\b/gi, "").replace(/\s+/g, " ").trim().toLowerCase();

/** the mark of a big competition, null when the event is none @param {Ev} ev */
function known(ev) {
  const name = text(ev.name);
  const byName = KNOWN.find((k) => k.re.test(name));
  if (byName) return byName;
  // a kind counts only for the league's own events: a cup of a plugin says "open" too and is no RLCS event
  const kind = String(ev.kind || "").toLowerCase();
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
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="256" height="256" role="img"><title>${esc(o.tag + (line ? " " + line : ""))}</title>` +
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

const cache = new Map();
/**
 * The logo of an event: { slug, svg, uri }. slug: a file in core/assets/tournaments ("" for a made emblem); svg and
 * uri: the drawing, which also stands in when the file does not load.
 * @param {Ev | string} ev
 */
function eventLogo(ev) {
  const e = typeof ev === "string" ? { name: ev } : ev || {};
  const k = known(e);
  const name = text(e.name) || String(e.preset || e.kind || e.id || "RL");
  const base = series(name) || name.toLowerCase();
  const tier = k ? "" : tierOf(e);
  const mode = Number(e.mode);
  const key = k ? k.slug : `${base}|${tier}|${mode || ""}`;
  let hit = cache.get(key);
  if (hit) return hit;
  let svg;
  if (k) svg = brandSvg(k.slug);
  else {
    const seed = hash(key);
    const own = tier === "region" || tier === "custom" || tier === "night";
    const cup = /\b(cup|open|league|series|masters|invitational|showdown|clash|draft|rumble|finals?|classic|championship|weekend|arena)\b/i.exec(base);
    const duel = mode === 1 || mode === 2 ? `${mode}v${mode}` : (/\b[12]v[12]\b/i.exec(name) || [""])[0];
    const word = cup ? cup[1] : "";
    // the letters come from what the ribbon does not say already: "WIN" over "CUP", not "WC"
    const rest = base.replace(/\b([123]v[123])\b/g, "").replace(duel ? "" : word, "").trim();
    svg = draw({
      tag: monogram(rest || base || name),
      line: (duel || (/** @type {any} */ ({ invitational: "INVITE", championship: "CHAMPIONS" })[word] || word)).toUpperCase(),
      shape: SHAPE_IDS[seed % SHAPE_IDS.length],
      colors: own ? HUES[(seed >>> 5) % HUES.length] : /** @type {any} */ (TIERS)[tier],
      field: FIELDS[(seed >>> 9) % FIELDS.length],
      deco: tier === "intl" ? ((seed >>> 13) % 2 ? "wings" : "laurel") : tier === "special" ? "wings" : "",
      stars: tier === "intl" ? 1 : 0,
      seed,
    });
  }
  hit = { slug: k ? k.slug : "", svg, uri: "data:image/svg+xml," + encodeURIComponent(svg) };
  if (cache.size > 300) cache.clear();
  cache.set(key, hit);
  return hit;
}

module.exports = { eventLogo, brandSvg, monogram, SLUGS: [...SLUGS.keys()] };
