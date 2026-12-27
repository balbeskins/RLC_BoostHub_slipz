"use strict";

/**
 * Studio-grade procedural SVG logo generator for orgless teams & serious stacks.
 * Four distinct approved visual families:
 *   0: varsity  — Stitched athletic championship patches (curved textPath, diamond, shield)
 *   1: geometric — Tier-1 esports brand geometry (delta wings, hex-blade, turbine, crown, prism, spear)
 *   2: roundel  — Modern football/esports club roundels (top/bottom curved ring + central crest)
 *   3: mascot   — 2D esports mascots (Falcon, Wolf, Viper, Oni Helm, Phoenix, Storm Bolt)
 *
 * Uniqueness guarantee: a session registry ensures no two distinct teams receive the exact
 * same (style, motif, primary, accent) combination — colliding teams step to a fresh palette/motif.
 */

const PALETTES = [
  ["#e5b453", "#1d4ed8", "#0c1018"],
  ["#ef4444", "#f8fafc", "#14090c"],
  ["#10b981", "#d9f99d", "#071611"],
  ["#a855f7", "#f2cf83", "#120b1f"],
  ["#f97316", "#fef08a", "#1a0e06"],
  ["#38bdf8", "#f8fafc", "#081421"],
  ["#e11d48", "#38bdf8", "#160812"],
  ["#2563eb", "#f59e0b", "#091021"],
  ["#14b8a6", "#f472b6", "#07171a"],
  ["#eab308", "#e2e8f0", "#171408"],
  ["#6366f1", "#34d399", "#0c0d1f"],
  ["#ec4899", "#fde047", "#1a0914"],
  ["#0ea5e9", "#fb923c", "#071522"],
  ["#84cc16", "#f8fafc", "#0d1707"],
  ["#f43f5e", "#facc15", "#19090d"],
  ["#06b6d4", "#c084fc", "#06161c"],
  ["#d97706", "#38bdf8", "#171007"],
  ["#8b5cf6", "#4ade80", "#110b21"],
  ["#dc2626", "#22d3ee", "#18080a"],
  ["#22c55e", "#f59e0b", "#08180e"],
];

function hash(s) {
  let h = 2166136261;
  for (const ch of String(s || "")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}
const esc = (s) => String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c);
function abbr(name) {
  const w = String(name || "RL").replace(/[^a-zA-Z0-9\s]/g, "").trim().split(/\s+/).filter(Boolean);
  if (w.length >= 2) return (w[0][0] + w[1][0]).toUpperCase();
  return (w[0] || "RL").slice(0, 2).toUpperCase();
}
function cleanUpper(name, max = 13) {
  return esc(String(name || "STACK").replace(/[^a-zA-Z0-9\s-]/g, "").trim().toUpperCase().slice(0, max) || "STACK");
}

function drawVarsity(name, pal, variant, id) {
  const [a, b, d] = pal;
  const ab = esc(abbr(name));
  const lbl = cleanUpper(name, 12);
  const shape = variant % 3;
  if (shape === 0) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="128" height="128"><defs><path id="${id}a" d="M 22,60 A 38,38 0 1,1 98,60"/><linearGradient id="${id}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${a}"/><stop offset="100%" stop-color="${d}"/></linearGradient></defs><circle cx="60" cy="60" r="54" fill="${d}" stroke="#fff" stroke-width="3.5"/><circle cx="60" cy="60" r="47" fill="url(#${id}g)" stroke="${a}" stroke-width="2" stroke-dasharray="4 3"/><circle cx="60" cy="60" r="32" fill="${d}" stroke="${b}" stroke-width="2.5"/><text fill="#fff" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="800" font-size="9" letter-spacing="2"><textPath href="#${id}a" startOffset="50%" text-anchor="middle">${lbl}</textPath></text><text x="63" y="73" text-anchor="middle" fill="${a}" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="900" font-size="34">${ab}</text><text x="60" y="70" text-anchor="middle" fill="#fff" stroke="${d}" stroke-width="1.5" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="900" font-size="34">${ab}</text><text x="60" y="102" text-anchor="middle" fill="${b}" font-size="9" letter-spacing="3">★ ★</text></svg>`;
  }
  if (shape === 1) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="128" height="128"><polygon points="60,6 114,60 60,114 6,60" fill="${d}" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><polygon points="60,15 105,60 60,105 15,60" fill="${a}" stroke="${b}" stroke-width="2" stroke-dasharray="5 3"/><polygon points="60,24 96,60 60,96 24,60" fill="${d}"/><text x="63" y="71" text-anchor="middle" fill="${b}" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="900" font-size="34">${ab}</text><text x="60" y="68" text-anchor="middle" fill="#fff" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="900" font-size="34">${ab}</text><rect x="20" y="76" width="80" height="17" rx="3" fill="${b}" stroke="${d}" stroke-width="2"/><text x="60" y="88" text-anchor="middle" fill="${d}" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="800" font-size="8.8" letter-spacing="1.1">${lbl}</text></svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="128" height="128"><path d="M18 18 L102 18 L102 68 C102 92 80 106 60 113 C40 106 18 92 18 68 Z" fill="${d}" stroke="#fff" stroke-width="4" stroke-linejoin="round"/><path d="M25 25 L95 25 L95 66 C95 86 76 98 60 105 C44 98 25 86 25 66 Z" fill="${a}" stroke="${b}" stroke-width="2" stroke-dasharray="5 3"/><path d="M25 25 L95 25 L95 45 L25 45 Z" fill="${d}"/><text x="60" y="38.5" text-anchor="middle" fill="${b}" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="800" font-size="9" letter-spacing="1.4">${lbl}</text><text x="63" y="84" text-anchor="middle" fill="${d}" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="900" font-size="38">${ab}</text><text x="60" y="81" text-anchor="middle" fill="#fff" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="900" font-size="38">${ab}</text></svg>`;
}

function drawGeometric(name, pal, variant) {
  const [a, b, d] = pal;
  const v = variant % 6;
  let mark = "";
  if (v === 0) {
    mark = `<path d="M60 12 L106 38 L92 48 L60 28 L28 48 L14 38 Z" fill="${a}"/><path d="M18 48 L60 74 L102 48 L96 68 L60 92 L24 68 Z" fill="#fff"/><path d="M60 36 L82 50 L60 66 L38 50 Z" fill="${b}"/><path d="M60 92 L78 80 L60 108 L42 80 Z" fill="${a}"/>`;
  } else if (v === 1) {
    mark = `<path d="M60 10 L104 35 L104 85 L60 110 L16 85 L16 35 Z" fill="${d}" stroke="${a}" stroke-width="5"/><path d="M60 24 L90 41 L90 58 L60 41 L30 58 L30 41 Z" fill="${a}"/><path d="M30 64 L60 81 L90 64 L90 79 L60 96 L30 79 Z" fill="#fff"/><polygon points="60,48 74,60 60,72 46,60" fill="${b}"/>`;
  } else if (v === 2) {
    mark = `<circle cx="60" cy="60" r="48" fill="${d}" stroke="${a}" stroke-width="4"/><path d="M60 18 A42 42 0 0 1 96 40 L72 52 A16 16 0 0 0 60 44 Z" fill="${a}"/><path d="M98 78 A42 42 0 0 1 60 102 L60 76 A16 16 0 0 0 74 68 Z" fill="#fff"/><path d="M22 78 A42 42 0 0 1 24 40 L46 52 A16 16 0 0 0 46 68 Z" fill="${b}"/><circle cx="60" cy="60" r="10" fill="${a}"/>`;
  } else if (v === 3) {
    mark = `<path d="M22 22 L44 40 L60 14 L76 40 L98 22 L90 78 L60 108 L30 78 Z" fill="${d}" stroke="${a}" stroke-width="4.5"/><polygon points="32,36 46,48 60,26 74,48 88,36 82,72 60,94 38,72" fill="${a}"/><polygon points="60,26 74,48 88,36 82,72 60,94" fill="#000" opacity=".24"/><polygon points="60,48 72,62 60,82 48,62" fill="#fff"/>`;
  } else if (v === 4) {
    mark = `<polygon points="60,8 106,60 60,112 14,60" fill="${d}" stroke="${a}" stroke-width="5"/><polygon points="66,22 36,64 58,64 52,98 86,54 62,54" fill="${a}"/><polygon points="64,32 46,60 59,60 56,84 76,57 62,57" fill="#fff"/>`;
  } else {
    mark = `<path d="M24 34 L60 12 L96 34 L60 54 Z" fill="${a}"/><path d="M24 86 L60 108 L96 86 L60 66 Z" fill="#fff"/><polygon points="18,60 60,44 102,60 60,76" fill="${d}" stroke="${a}" stroke-width="3.5"/><circle cx="60" cy="60" r="7" fill="${b}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="128" height="128">${mark}</svg>`;
}

function drawRoundel(name, pal, variant, id) {
  const [a, b, d] = pal;
  const lbl = cleanUpper(name, 14);
  const ab = esc(abbr(name));
  const motif = variant % 3;
  let center = "";
  if (motif === 0) {
    center = `<defs><clipPath id="${id}c"><circle cx="60" cy="60" r="31"/></clipPath></defs><g clip-path="url(#${id}c)"><rect x="28" y="28" width="64" height="64" fill="${d}"/><rect x="34" y="28" width="11" height="64" fill="${a}"/><rect x="54.5" y="28" width="11" height="64" fill="${a}"/><rect x="75" y="28" width="11" height="64" fill="${a}"/></g><circle cx="60" cy="60" r="16" fill="${d}" stroke="${b}" stroke-width="2.5"/><text x="60" y="65.5" text-anchor="middle" fill="#fff" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="800" font-size="16">${ab}</text>`;
  } else if (motif === 1) {
    center = `<defs><clipPath id="${id}c"><circle cx="60" cy="60" r="31"/></clipPath></defs><g clip-path="url(#${id}c)"><rect x="28" y="28" width="64" height="64" fill="${d}"/><polygon points="24,80 80,24 96,24 96,40 40,96 24,96" fill="${a}"/></g><polygon points="60,41 64.5,53 77,53 67,60.5 70.5,73 60,65.5 49.5,73 53,60.5 43,53 55.5,53" fill="#fff" stroke="${d}" stroke-width="1.5"/>`;
  } else {
    center = `<circle cx="60" cy="60" r="31" fill="${d}"/><polygon points="60,36 82,58 72,58 60,46 48,58 38,58" fill="${a}"/><polygon points="60,52 82,74 72,74 60,62 48,74 38,74" fill="#fff"/><circle cx="60" cy="80" r="4" fill="${b}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="128" height="128"><defs><path id="${id}t" d="M 18,60 A 42,42 0 1,1 102,60"/><path id="${id}b" d="M 102,60 A 42,42 0 1,1 18,60"/></defs><circle cx="60" cy="60" r="55" fill="${d}" stroke="${a}" stroke-width="3.5"/><circle cx="60" cy="60" r="49" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1"/><circle cx="60" cy="60" r="32" fill="none" stroke="${a}" stroke-width="2"/><text fill="#fff" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="800" font-size="9.5" letter-spacing="2.4"><textPath href="#${id}t" startOffset="50%" text-anchor="middle">${lbl}</textPath></text><text fill="${a}" font-family="Bahnschrift,'Segoe UI',sans-serif" font-weight="700" font-size="7.5" letter-spacing="2.2"><textPath href="#${id}b" startOffset="50%" text-anchor="middle">RLC · 2026</textPath></text><circle cx="19" cy="60" r="2.2" fill="${b}"/><circle cx="101" cy="60" r="2.2" fill="${b}"/>${center}</svg>`;
}

function drawMascot(name, pal, variant) {
  const [a, b, d] = pal;
  const m = variant % 6;
  let art = "";
  if (m === 0) {
    // Cyber Falcon / Hawk
    art = `<path d="M16 30 L52 14 L86 28 L76 48 L88 64 L54 88 L22 70 L32 52 Z" fill="${d}" stroke="${b}" stroke-width="4" stroke-linejoin="round"/><path d="M24 34 L54 20 L80 32 L64 46 L76 58 L52 80 L30 66 L44 50 Z" fill="${a}"/><path d="M52 20 L80 32 L64 46 L52 38 Z" fill="${b}"/><polygon points="40,42 58,46 46,52" fill="#fff"/><path d="M28 54 L52 68 L68 58 L52 78 Z" fill="${b}" opacity=".9"/>`;
  } else if (m === 1) {
    // Apex Wolf
    art = `<polygon points="22,16 38,34 62,34 78,16 86,52 70,76 50,90 30,76 14,52" fill="${d}" stroke="${b}" stroke-width="4" stroke-linejoin="round"/><polygon points="26,24 40,38 50,34 60,38 74,24 80,50 50,82 20,50" fill="${a}"/><polygon points="50,34 74,24 80,50 50,82" fill="#000" opacity=".22"/><polygon points="30,48 44,54 34,58" fill="${b}"/><polygon points="70,48 56,54 66,58" fill="${b}"/><polygon points="44,64 56,64 50,74" fill="#fff"/>`;
  } else if (m === 2) {
    // Viper Crest
    art = `<polygon points="50,10 86,28 78,74 50,92 22,74 14,28" fill="${d}" stroke="${b}" stroke-width="4" stroke-linejoin="round"/><path d="M28 28 L50 18 L72 28 L64 62 L50 82 L36 62 Z" fill="${a}"/><path d="M34 36 L50 48 L66 36 L60 56 L50 72 L40 56 Z" fill="${d}"/><polygon points="36,42 46,48 39,50" fill="${b}"/><polygon points="64,42 54,48 61,50" fill="${b}"/><polygon points="45,58 48,72 50,62 52,72 55,58" fill="#fff"/>`;
  } else if (m === 3) {
    // Horned Oni Helm
    art = `<path d="M16 18 L38 30 L50 14 L62 30 L84 18 L78 52 L84 70 L50 90 L16 70 L22 52 Z" fill="${d}" stroke="${b}" stroke-width="4" stroke-linejoin="round"/><path d="M22 24 L40 34 L50 22 L60 34 L78 24 L70 46 L30 46 Z" fill="${b}"/><polygon points="26,48 74,48 68,74 50,84 32,74" fill="${a}"/><polygon points="34,56 46,60 36,64" fill="#fff"/><polygon points="66,56 54,60 64,64" fill="#fff"/><path d="M38 72 L50 68 L62 72 L50 78 Z" fill="${d}"/>`;
  } else if (m === 4) {
    // Phoenix Wings
    art = `<path d="M50 10 L62 28 L88 22 L76 46 L90 60 L64 74 L50 92 L36 74 L10 60 L24 46 L12 22 L38 28 Z" fill="${d}" stroke="${b}" stroke-width="4" stroke-linejoin="round"/><path d="M50 18 L58 34 L80 30 L68 50 L78 60 L50 84 L22 60 L32 50 L20 30 L42 34 Z" fill="${a}"/><path d="M50 28 L60 48 L50 74 L40 48 Z" fill="${b}"/><polygon points="50,38 56,50 50,62 44,50" fill="#fff"/>`;
  } else {
    // Storm Bolt
    art = `<polygon points="50,8 88,36 74,88 26,88 12,36" fill="${d}" stroke="${b}" stroke-width="4" stroke-linejoin="round"/><polygon points="56,18 28,54 48,54 42,84 74,44 52,44" fill="${b}"/><polygon points="54,24 34,51 49,51 46,74 68,47 51,47" fill="${a}"/><polygon points="52,32 42,48 52,48 48,64 60,48 51,48" fill="#fff"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="128" height="128">${art}</svg>`;
}

/**
 * Eligibility policy for orgless stacks (per user specification):
 *  - Player's own stack: always allowed unless explicitly disabled
 *  - Elite stacks (avgMmr >= 1860 SSL OR regionRank <= 64): 100% get auto-logos
 *  - High-tier / serious stacks (avgMmr >= 1650 GC2+ OR regionRank <= 128 OR reachedDay2): ~60% deterministic
 *  - Lower/casual mixes: no auto-logo
 * @param {{ name?: string, avgMmr?: number, mmr?: number, regionRank?: number, rank?: number, reachedDay2?: boolean, isUser?: boolean, forceLogo?: boolean }} team
 */
function shouldHaveAutoLogo(team) {
  if (!team) return false;
  if (team.isUser || team.forceLogo) return true;
  const mmr = Number(team.avgMmr ?? team.mmr ?? 0);
  const rank = Number(team.regionRank ?? team.rank ?? 9999);
  if (mmr >= 1860 || (rank > 0 && rank <= 64)) return true;
  if (mmr >= 1650 || (rank > 0 && rank <= 128) || team.reachedDay2) {
    return hash("serious:" + String(team.name || "")) % 100 < 62;
  }
  return false;
}

const STYLES = ["varsity", "geometric", "roundel", "mascot"];
/** collision tracker: nameKey -> visual signature, and signature -> nameKey */
const assignedByName = new Map();
const usedSignatures = new Map();

function resetRegistry() {
  assignedByName.clear();
  usedSignatures.clear();
}

/**
 * Generates a unique, deterministic SVG team logo (guaranteed distinct colors/motifs across teams).
 * @param {string | { name: string, seed?: number, style?: string, customPng?: string, colors?: string[], avgMmr?: number, regionRank?: number, isUser?: boolean, forceLogo?: boolean }} teamOrName
 * @param {{ enabled?: boolean, force?: boolean }} [opts]
 * @returns {{ style: string, svg: string, uri: string, colors: string[], signature: string } | null}
 */
function teamLogo(teamOrName, opts = {}) {
  const t = typeof teamOrName === "string" ? { name: teamOrName } : teamOrName || {};
  if (t.customPng && typeof t.customPng === "string" && t.customPng.startsWith("data:image/")) {
    return { style: "custom-png", svg: "", uri: t.customPng, colors: t.colors || PALETTES[0], signature: "png:" + t.name };
  }
  if (opts.enabled === false) return null;
  if (!opts.force && !shouldHaveAutoLogo(t)) return null;

  const name = String(t.name || "Stack").trim();
  const seed = Number(t.seed) || 0;
  const nameKey = `${name.toLowerCase()}#${seed}`;

  let chosen = assignedByName.get(nameKey);
  if (!chosen) {
    const h = hash(nameKey);
    let styleIdx = t.style && STYLES.includes(t.style) ? STYLES.indexOf(t.style) : h % STYLES.length;
    let variant = (h >>> 3) % 6;
    let palIdx = (h >>> 7) % PALETTES.length;
    let sig = `${styleIdx}:${variant}:${palIdx}`;
    // Guarantee uniqueness: if another team already owns this exact visual signature, step palette/motif
    let tries = 0;
    while (usedSignatures.has(sig) && usedSignatures.get(sig) !== nameKey && tries < 480) {
      tries++;
      palIdx = (palIdx + 1) % PALETTES.length;
      if (tries % PALETTES.length === 0) variant = (variant + 1) % 6;
      if (tries % (PALETTES.length * 6) === 0) styleIdx = (styleIdx + 1) % STYLES.length;
      sig = `${styleIdx}:${variant}:${palIdx}`;
    }
    let extraHue = 0;
    if (usedSignatures.has(sig) && usedSignatures.get(sig) !== nameKey) {
      extraHue = ((h % 330) + 17) % 360;
      sig = `${sig}:h${extraHue}`;
    }
    chosen = { styleIdx, variant, palIdx, sig, extraHue };
    assignedByName.set(nameKey, chosen);
    usedSignatures.set(sig, nameKey);
  }

  const style = STYLES[chosen.styleIdx];
  const basePal = PALETTES[chosen.palIdx];
  const pal = Array.isArray(t.colors) && t.colors.length >= 2
    ? [t.colors[0], t.colors[1], t.colors[2] || "#0c1018"]
    : chosen.extraHue
      ? [`hsl(${chosen.extraHue} 78% 58%)`, `hsl(${(chosen.extraHue + 135) % 360} 82% 70%)`, basePal[2]]
      : basePal;
  const id = "tl" + hash(nameKey + chosen.sig).toString(36);
  const svg =
    style === "varsity" ? drawVarsity(name, pal, chosen.variant, id)
    : style === "geometric" ? drawGeometric(name, pal, chosen.variant)
    : style === "roundel" ? drawRoundel(name, pal, chosen.variant, id)
    : drawMascot(name, pal, chosen.variant);

  return { style, svg, uri: "data:image/svg+xml," + encodeURIComponent(svg), colors: pal, signature: chosen.sig };
}

module.exports = { teamLogo, shouldHaveAutoLogo, resetRegistry, STYLES, PALETTES };
