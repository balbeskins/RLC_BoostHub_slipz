#!/usr/bin/env node
"use strict";

/**
 * Liquipedia pack builder for "World plus" (world-plus): builds core/plugins/world-plus/packs/rl-liquipedia.json
 * (and its pictures in packs/rl-liquipedia/) from the Liquipedia Rocket League wiki.
 *
 * USAGE (from the repository folder; nothing else of the project is needed):
 *
 *   node scripts/liquipedia-pack.js --dry-run
 *       only plans: what would be asked, how many requests at most, where the cache and the pack go. No network.
 *
 *   node scripts/liquipedia-pack.js
 *       builds the pack. Liquipedia asks every tool for a way to reach its author: the User-Agent carries the
 *       project's page (https://github.com/imikwy/RLC_BoostHub) by default, e.g.
 *       "BoostHub-PackBuilder/0.1 (https://github.com/imikwy/RLC_BoostHub)".
 *
 *   node scripts/liquipedia-pack.js --contact "<your e-mail address or a web page where you can be reached>"
 *       the same, with your own contact added to the User-Agent (for your own builds and forks). It is given at
 *       run time only and never written into any file.
 *
 *   Options:
 *     --out <file>               the pack (default core/plugins/world-plus/packs/rl-liquipedia.json)
 *     --cache <dir>              every response is kept here (default .liquipedia-cache); a second run reads it
 *                                instead of asking again, so an interrupted run resumes where it stopped
 *     --refresh                  ask again even when a response is in the cache
 *     --offline                  use the cache only, never the network
 *     --no-images                no logos or photos
 *     --max-photos <n>           at most this many pictures (default 600; players of the best teams first)
 *     --max-orgs <n>             at most this many active orgs (default 1500)
 *     --all-players / --roster-players-only
 *                                also every page of Category:Players (default), or only players on rosters
 *     --events <file.json>       the tournaments that set team tiers: [{ "page": "...", "tier": 1 }]
 *     --season <year>            the RLCS season of the default tournament list (default 2026)
 *     --disbanded-since <date>   disbanded orgs since this day go into the pack (so the game's copies get replaced),
 *                                default 2024-01-01
 *
 * LIQUIPEDIA API TERMS (https://liquipedia.net/api-terms-of-use), followed here:
 *   - a descriptive User-Agent with contact information (the project's page, or --contact)
 *   - gzip: every request sends "Accept-Encoding: gzip"
 *   - at most one request every 2 seconds (action=parse would be one every 30 s: this script never uses it;
 *     pages are read with action=query + prop=revisions, 50 pages per request)
 *   - every response is cached on disk and never asked twice (unless --refresh)
 *
 * LICENCES
 *   Liquipedia's text is CC-BY-SA 3.0: the pack says so in its manifest (source + attribution), and the plugin shows it.
 *   Pictures: a logo or photo is only downloaded when its file page shows a free licence that allows redistribution
 *   and changes (CC-BY, CC-BY-SA, CC0, public domain; not NC/ND, not fair use, not "copyright"). Licence, author and
 *   source URL are stored with each picture. Everything else gets the plugin's placeholder.
 */

const fs = require("fs");
const path = require("path");
const https = require("https");
const zlib = require("zlib");
const crypto = require("crypto");

const API = "https://liquipedia.net/rocketleague/api.php";
const COMMONS_API = "https://liquipedia.net/commons/api.php";
const WIKI = "https://liquipedia.net/rocketleague/";
const GAP_MS = 2000;
const BATCH = 50;
const TOOL = "BoostHub-PackBuilder/0.1";
/** the project's page: the default contact in the User-Agent (Liquipedia asks for a way to reach the tool's author) */
const HOMEPAGE = "https://github.com/imikwy/RLC_BoostHub";

/** the User-Agent: the tool, its page, and a different contact when one is given with --contact */
function userAgentFor(contact) {
  const c = contact || HOMEPAGE;
  return c === HOMEPAGE ? `${TOOL} (${HOMEPAGE})` : `${TOOL} (${HOMEPAGE}; contact: ${c})`;
}

// =====================================================================================================================
// wikitext

/** every {{...}} of a text, outermost and nested, with positions (sorted by start) */
function findTemplates(text) {
  const out = [];
  const stack = [];
  const s = String(text || "");
  for (let i = 0; i < s.length - 1; i++) {
    if (s[i] === "{" && s[i + 1] === "{") {
      stack.push(i);
      i++;
    } else if (s[i] === "}" && s[i + 1] === "}" && stack.length) {
      const start = stack.pop();
      out.push({ start, end: i + 2, inner: s.slice(start + 2, i), depth: stack.length });
      i++;
    }
  }
  return out.sort((a, b) => a.start - b.start).map((t) => ({ ...t, ...parseTemplate(t.inner) }));
}

/** split at "|" outside nested {{ }} and [[ ]] */
function splitTop(inner) {
  const parts = [];
  let depthT = 0;
  let depthL = 0;
  let cur = "";
  for (let i = 0; i < inner.length; i++) {
    const two = inner.slice(i, i + 2);
    if (two === "{{") (depthT++, (cur += two), i++);
    else if (two === "}}") (depthT = Math.max(0, depthT - 1), (cur += two), i++);
    else if (two === "[[") (depthL++, (cur += two), i++);
    else if (two === "]]") (depthL = Math.max(0, depthL - 1), (cur += two), i++);
    else if (inner[i] === "|" && !depthT && !depthL) (parts.push(cur), (cur = ""));
    else cur += inner[i];
  }
  parts.push(cur);
  return parts;
}

/** "Infobox player|id=zen|..." -> { name: "infobox player", params: { id: "zen" }, positional: [] } */
function parseTemplate(inner) {
  const parts = splitTop(String(inner || ""));
  const name = parts[0]
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/^\s*template:/i, "")
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  const params = {};
  const positional = [];
  for (const p of parts.slice(1)) {
    const eq = topEquals(p);
    if (eq > 0) {
      const k = p.slice(0, eq).trim().toLowerCase();
      if (k) params[k] = p.slice(eq + 1).trim();
    } else positional.push(p.trim());
  }
  return { name, params, positional };
}
function topEquals(p) {
  let d = 0;
  for (let i = 0; i < p.length; i++) {
    const two = p.slice(i, i + 2);
    if (two === "{{" || two === "[[") (d++, i++);
    else if (two === "}}" || two === "]]") (d--, i++);
    else if (p[i] === "=" && d === 0) return i;
  }
  return -1;
}

/** wikitext to plain text: links, bold, comments, refs and small templates out */
function stripMarkup(v) {
  let s = String(v == null ? "" : v);
  s = s.replace(/<!--[\s\S]*?-->/g, "").replace(/<ref[^>]*\/>/gi, "").replace(/<ref[^>]*>[\s\S]*?<\/ref>/gi, "");
  for (let i = 0; i < 5 && /\{\{[^{}]*\}\}/.test(s); i++) s = s.replace(/\{\{[^{}]*\}\}/g, "");
  s = s.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\[https?:\/\/[^\s\]]+\s+([^\]]*)\]/g, "$1");
  s = s.replace(/'{2,}/g, "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

const MONTHS = { january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12 };
const pad = (n) => String(n).padStart(2, "0");
function validDate(y, m, d) {
  const iso = `${y}-${pad(m)}-${pad(d)}`;
  const t = new Date(iso + "T12:00:00Z");
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === iso ? iso : null;
}
/** a birth date in any of the ways Liquipedia writes it, as YYYY-MM-DD, or null */
function parseDate(v) {
  const raw = String(v == null ? "" : v);
  let m = /birth date(?: and age)?\s*\|\s*(\d{4})\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})/i.exec(raw);
  if (m) return validDate(+m[1], +m[2], +m[3]);
  const s = stripMarkup(raw);
  m = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return validDate(+m[1], +m[2], +m[3]);
  m = /([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})/.exec(s);
  if (m && MONTHS[m[1].toLowerCase()]) return validDate(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
  m = /(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/.exec(s);
  if (m && MONTHS[m[2].toLowerCase()]) return validDate(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
  return null;
}

const fold = (s) =>
  String(s == null ? "" : s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
/** a looser key for team names: without "team", "esports", "gaming", "club" */
const foldTeam = (s) => fold(String(s || "").replace(/\b(team|esports?|e-sports?|gaming|club|gg)\b/gi, "")) || fold(s);

/** a Y/Twitter handle from a value that may be a URL */
function handleOf(v) {
  const s = stripMarkup(v)
    .replace(/^https?:\/\/(www\.)?(twitter|x)\.com\//i, "")
    .replace(/^@/, "")
    .split(/[/?#\s]/)[0];
  return /^[A-Za-z0-9_]{1,15}$/.test(s) ? s : null;
}

function sectionAt(text, pos) {
  const re = /^(={2,6})\s*(.+?)\s*\1\s*$/gm;
  let last = "";
  let m;
  while ((m = re.exec(text)) && m.index < pos) last = m[2];
  return last;
}

const CREATOR_ROLE = /streamer|content ?creator|youtuber|caster|commentator|host|personality|influencer/i;
const STAFF_ROLE = /coach|manager|analyst|director|owner|staff|ceo|founder/i;
const SUB_ROLE = /\b(sub|substitute|stand-?in|reserve)\b/i;

/** a player page: the infobox */
function parsePlayerPage(wikitext, title) {
  const box = findTemplates(wikitext).find((t) => t.name === "infobox player");
  if (!box) return null;
  const p = box.params;
  const roles = [p.role, p.role2, p.roles, p.status === "Content Creator" ? "content creator" : ""].map(stripMarkup).filter(Boolean);
  const statusRaw = stripMarkup(p.status).toLowerCase();
  let status = statusRaw.startsWith("retired") ? "retired" : statusRaw.startsWith("inactive") ? "inactive" : "active";
  const creator = roles.some((r) => CREATOR_ROLE.test(r)) && !roles.some((r) => /player/i.test(r));
  if (creator) status = "creator";
  return {
    page: title || null,
    handle: stripMarkup(p.id) || (title ? String(title).replace(/_/g, " ").replace(/\s*\(.*\)$/, "") : null),
    name: stripMarkup(p.romanized_name) || stripMarkup(p.name) || null,
    nation: stripMarkup(p.country) || null,
    nation2: stripMarkup(p.country2) || null,
    born: parseDate(p.birth_date),
    status,
    team: stripMarkup(p.team) || null,
    roles,
    image: stripMarkup(p.image) || null,
    socials: Object.fromEntries(["twitter", "twitch", "youtube", "instagram", "tiktok"].map((k) => [k, k === "twitter" ? handleOf(p[k]) : stripMarkup(p[k]) || null]).filter(([, v]) => v)),
  };
}

/** a team page: the infobox and the squads */
function parseTeamPage(wikitext, title) {
  const all = findTemplates(wikitext);
  const box = all.find((t) => t.name === "infobox team");
  if (!box) return null;
  const p = box.params;
  const disbanded = stripMarkup(p.disbanded);
  const squads = parseSquads(wikitext, all);
  return {
    page: title || null,
    name: stripMarkup(p.name) || (title ? String(title).replace(/_/g, " ") : null),
    location: stripMarkup(p.location) || null,
    region: stripMarkup(p.region) || null,
    image: stripMarkup(p.image) || null,
    imagedark: stripMarkup(p.imagedark) || null,
    coach: stripMarkup(p.coach) || null,
    manager: stripMarkup(p.manager) || null,
    created: parseDate(p.created) || stripMarkup(p.created) || null,
    disbanded: disbanded ? parseDate(p.disbanded) || disbanded : null,
    socials: Object.fromEntries([["twitter", handleOf(p.twitter)]].filter(([, v]) => v)),
    kind: teamKind(p, stripMarkup(p.name) || (title ? String(title).replace(/_/g, " ") : "")),
    ...squads,
  };
}

/**
 * What a team page is, beyond an esports org: "national" (a country's team: named like its location, or a flag as its
 * picture), "school" (a university, college or school: the infobox's tier says so, or the name), "women" (a women's
 * team of an org), else "org". Only orgs become clubs of a career; the players of the others stay free agents.
 */
function teamKind(p, name) {
  const n = String(name || "");
  const loc = stripMarkup(p.location) || "";
  const image = stripMarkup(p.image) || "";
  if (/^flag of /i.test(image) || (loc && n.toLowerCase() === loc.toLowerCase())) return "national";
  if (/^(school|collegiate|college|university|high ?school)$/i.test(stripMarkup(p.tier) || "")) return "school";
  if (/\b(universit(y|ät|é|à|ario|ária)|college|institut(e|o)?|polytechnic|school|hochschule)\b|\buni\b/i.test(n)) return "school";
  if (/\(women\)|\bwomen\b|\bfemale\b/i.test(n)) return "women";
  return "org";
}

const SQUAD = /^(active ?squad|squad|inactive ?squad|former ?squad|squad ?(start|table))$/;
const ROW = /^(squad ?player|squad ?person|person|squadplayer|squad ?row)$/;

/** the squads of a team page: active players, substitutes, inactive, former, staff */
function parseSquads(wikitext, all) {
  const text = String(wikitext || "");
  const tpl = all || findTemplates(text);
  const out = { active: [], substitutes: [], inactive: [], former: [], staff: [] };
  const squads = tpl.filter((t) => SQUAD.test(t.name));
  const byHeading = (pos) => {
    const head = sectionAt(text, pos).toLowerCase();
    if (/former|past/.test(head)) return "former";
    if (/inactive/.test(head)) return "inactive";
    if (/organi[sz]ation|management|staff|coach/.test(head)) return "staff";
    if (/academy|youth/.test(head)) return "academy";
    return "active";
  };
  const kindOf = (sq) => {
    const st = String(sq.params.status || sq.params.type || "").toLowerCase();
    if (/former/.test(sq.name) || /former|past/.test(st)) return "former";
    if (/inactive/.test(sq.name) || /inactive/.test(st)) return "inactive";
    return byHeading(sq.start);
  };
  // rows inside a squad template ({{ActiveSquad|{{SquadPlayer..}}}}), or between {{SquadStart}} and {{SquadEnd}}
  // (old pages): then the heading above says which squad it is
  for (const r of tpl.filter((t) => ROW.test(t.name))) {
    const inside = squads.filter((sq) => r.start > sq.start && r.end <= sq.end).sort((a, b) => b.start - a.start)[0];
    // a row outside any squad template counts only under a roster heading
    const kind = inside ? kindOf(inside) : /roster|squad|player|active|current|former|inactive|staff|organi[sz]ation/.test(sectionAt(text, r.start).toLowerCase()) ? byHeading(r.start) : "academy";
    const q = r.params;
    const row = {
      id: stripMarkup(q.id || r.positional[0]) || null,
      link: stripMarkup(q.link) || null,
      flag: stripMarkup(q.flag).toLowerCase() || null,
      name: stripMarkup(q.name) || null,
      role: stripMarkup(q.role || q.position) || null,
      joindate: parseDate(q.joindate || q.join) || null,
      leavedate: stripMarkup(q.leavedate || q.leave) || null,
      inactivedate: stripMarkup(q.inactivedate || q.inactive) || null,
    };
    if (!row.id || kind === "academy") continue;
    if (kind === "former" || row.leavedate) out.former.push(row);
    else if (kind === "inactive" || row.inactivedate) out.inactive.push(row);
    else if (kind === "staff" || (row.role && STAFF_ROLE.test(row.role))) out.staff.push(row);
    else if (row.role && SUB_ROLE.test(row.role)) out.substitutes.push(row);
    else out.active.push(row);
  }
  return out;
}

/** a tournament page: placements (prize pool slots) and participants */
function parseEventPage(wikitext) {
  const all = findTemplates(wikitext);
  const placed = new Map();
  const add = (team, place) => {
    const t = stripMarkup(team);
    if (!t) return;
    const k = foldTeam(t);
    const prev = placed.get(k);
    if (!prev || (place != null && (prev.place == null || place < prev.place))) placed.set(k, { team: t, place });
  };
  const slots = all.filter((t) => /^(slot|prize ?pool ?slot)$/.test(t.name));
  const inSlot = new Set();
  for (const s of slots) {
    const m = /(\d+)/.exec(String(s.params.place || ""));
    const place = m ? Number(m[1]) : null;
    for (const [k, v] of Object.entries(s.params)) if (/^team\d*$/.test(k)) add(v, place);
    for (const o of all.filter((t) => /^(team ?)?opponent$/.test(t.name) && t.start > s.start && t.end <= s.end)) {
      inSlot.add(o.start);
      add(o.params.template || o.params.team || o.positional[0], place);
    }
  }
  for (const t of all) {
    if (/^(team ?card|team ?participants?|participant)$/.test(t.name)) add(t.params.team || t.positional[0], null);
    else if (/^(team ?)?opponent$/.test(t.name) && !inSlot.has(t.start) && (t.params.type || "team") === "team") add(t.params.template || t.params.team || t.positional[0], null);
  }
  return [...placed.values()];
}

const FREE = [
  [/\bcc[-_ ]?0\b|\bcc0\b/i, "CC0-1.0"],
  [/public[-_ ]?domain|\{\{\s*pd\b|\bpd-/i, "Public domain"],
  [/\bcc[-_ ]?by[-_ ]?sa[-_ ]?(\d(?:\.\d)?)?/i, "CC-BY-SA"],
  [/\bcc[-_ ]?by[-_ ]?(\d(?:\.\d)?)?(?![-_ ]?(sa|nc|nd))/i, "CC-BY"],
  [/creative commons attribution[- ]share ?alike/i, "CC-BY-SA"],
  [/creative commons attribution(?![- ](share|non|no))/i, "CC-BY"],
];
const NOT_FREE = /non[-_ ]?free|fair[-_ ]?use|all rights reserved|\bcopyright(ed)?\b(?![- ]?free)|\{\{\s*logo|trademark|used with permission|\bnc\b|non[-_ ]?commercial|\bnd\b|no[-_ ]?deriv/i;

/**
 * Is a picture free to redistribute (and to shrink)? From the file page's wikitext and/or the API's extmetadata.
 * @returns {{ free: boolean, licence: string|null, author: string|null, why: string }}
 */
function parseLicence(wikitext, ext) {
  const meta = ext || {};
  const val = (k) => (meta[k] && meta[k].value != null ? String(meta[k].value) : "");
  const metaText = [val("LicenseShortName"), val("License"), val("UsageTerms")].join(" ");
  const text = `${metaText} ${String(wikitext || "")}`;
  if (!text.trim()) return { free: false, licence: null, author: null, why: "no licence information" };
  if (NOT_FREE.test(text)) return { free: false, licence: null, author: null, why: "not a free licence: " + (NOT_FREE.exec(text) || [""])[0] };
  let licence = null;
  for (const [re, name] of FREE) {
    const m = re.exec(text);
    if (m) {
      licence = m[1] ? `${name}-${m[1]}` : name;
      break;
    }
  }
  if (!licence) return { free: false, licence: null, author: null, why: "no free licence found" };
  const info = findTemplates(wikitext || "").find((t) => /^information$/.test(t.name));
  const author =
    stripMarkup(val("Artist")) ||
    (info && stripMarkup(info.params.author || info.params.photographer)) ||
    (/\|\s*(?:author|photographer)\s*=\s*([^|\n}]+)/i.exec(String(wikitext || "")) || [])[1] ||
    null;
  return { free: true, licence, author: author ? stripMarkup(author).slice(0, 200) : null, why: "free" };
}

// ---------------------------------------------------------------------------------------------- countries and regions

const FLAGS = {
  fr: "France", de: "Germany", es: "Spain", it: "Italy", pt: "Portugal", nl: "Netherlands", be: "Belgium", ch: "Switzerland", at: "Austria",
  uk: "United Kingdom", gb: "United Kingdom", en: "United Kingdom", sc: "United Kingdom", wa: "United Kingdom", ie: "Ireland", dk: "Denmark",
  se: "Sweden", no: "Norway", fi: "Finland", is: "Iceland", pl: "Poland", cz: "Czech Republic", sk: "Slovakia", hu: "Hungary", ro: "Romania",
  bg: "Bulgaria", gr: "Greece", hr: "Croatia", rs: "Serbia", si: "Slovenia", ba: "Bosnia and Herzegovina", mk: "North Macedonia", al: "Albania",
  lt: "Lithuania", lv: "Latvia", ee: "Estonia", ua: "Ukraine", by: "Belarus", ru: "Russia", tr: "Turkey", lu: "Luxembourg", mt: "Malta",
  cy: "Cyprus", md: "Moldova", ge: "Georgia", am: "Armenia", az: "Azerbaijan", kz: "Kazakhstan", il: "Israel",
  us: "United States", ca: "Canada", mx: "Mexico", br: "Brazil", ar: "Argentina", cl: "Chile", pe: "Peru", co: "Colombia", uy: "Uruguay",
  py: "Paraguay", bo: "Bolivia", ec: "Ecuador", ve: "Venezuela", cr: "Costa Rica", pa: "Panama", gt: "Guatemala", do: "Dominican Republic",
  pr: "Puerto Rico", au: "Australia", nz: "New Zealand", sa: "Saudi Arabia", ae: "United Arab Emirates", eg: "Egypt", ma: "Morocco",
  dz: "Algeria", tn: "Tunisia", jo: "Jordan", kw: "Kuwait", qa: "Qatar", bh: "Bahrain", om: "Oman", lb: "Lebanon", iq: "Iraq", ly: "Libya",
  sy: "Syria", ps: "Palestine", ye: "Yemen", jp: "Japan", kr: "South Korea", cn: "China", tw: "Taiwan", hk: "Hong Kong", sg: "Singapore",
  th: "Thailand", id: "Indonesia", my: "Malaysia", ph: "Philippines", vn: "Vietnam", in: "India", pk: "Pakistan", za: "South Africa",
  ng: "Nigeria", ke: "Kenya", gh: "Ghana", zw: "Zimbabwe", na: "Namibia", bw: "Botswana", zm: "Zambia", mu: "Mauritius", re: "France",
};
const REGION_OF = {
  na: ["United States", "Canada", "Mexico", "Puerto Rico"],
  sam: ["Brazil", "Argentina", "Chile", "Peru", "Colombia", "Uruguay", "Paraguay", "Bolivia", "Ecuador", "Venezuela", "Costa Rica", "Panama", "Guatemala", "Dominican Republic"],
  oce: ["Australia", "New Zealand"],
  mena: ["Saudi Arabia", "United Arab Emirates", "Egypt", "Morocco", "Algeria", "Tunisia", "Jordan", "Kuwait", "Qatar", "Bahrain", "Oman", "Lebanon", "Iraq", "Libya", "Syria", "Palestine", "Yemen"],
  apac: ["Japan", "South Korea", "China", "Taiwan", "Hong Kong", "Singapore", "Thailand", "Indonesia", "Malaysia", "Philippines", "Vietnam", "India", "Pakistan"],
  ssa: ["South Africa", "Nigeria", "Kenya", "Ghana", "Zimbabwe", "Namibia", "Botswana", "Zambia", "Mauritius"],
};
const EU = new Set(Object.values(FLAGS).filter((c) => !Object.values(REGION_OF).some((l) => l.includes(c))));
function countryRegion(country) {
  if (!country) return null;
  for (const [r, list] of Object.entries(REGION_OF)) if (list.includes(country)) return r;
  return EU.has(country) ? "eu" : null;
}
const REGION_WORDS = [
  [/sub-?saharan|^africa$/i, "ssa"],
  [/middle east|mena|north africa/i, "mena"],
  [/asia|apac|pacific|japan|korea|china/i, "apac"],
  [/oceania|anz|australia/i, "oce"],
  [/south america|latin|sam\b/i, "sam"],
  [/north america|^na$/i, "na"],
  [/europe|^eu$/i, "eu"],
];
function regionOf(raw, location) {
  const s = String(raw || "");
  for (const [re, id] of REGION_WORDS) if (re.test(s)) return id;
  return countryRegion(location);
}

// ---------------------------------------------------------------------------------------------- the pack

/**
 * Turn parsed pages into a world pack (pure; the tests use it on fixtures).
 * @param {{ teams: any[], players: Map<string, any>|Record<string, any>, events?: { tier: number, page: string, results: { team: string, place: number|null }[] }[],
 *   images?: Record<string, { file: string, licence: string, author: string|null, source: string }>, date: string,
 *   maxOrgs?: number, disbandedSince?: string }} input  players: by page title or handle; images: by Liquipedia file name
 */
function assemble(input) {
  const date = input.date;
  const players = input.players instanceof Map ? input.players : new Map(Object.entries(input.players || {}));
  const byKey = new Map();
  for (const [k, p] of players) if (p) byKey.set(fold(k), p), byKey.set(fold(p.handle), p);
  const images = input.images || {};
  // tiers and results per team (best tier, every placement)
  const tierOf = new Map();
  const resultsOf = new Map();
  for (const ev of input.events || []) {
    for (const r of ev.results || []) {
      const k = foldTeam(r.team);
      tierOf.set(k, Math.min(tierOf.get(k) || 9, ev.tier));
      if (r.place != null) {
        if (!resultsOf.has(k)) resultsOf.set(k, []);
        resultsOf.get(k).push({ tier: ev.tier, place: r.place, event: String(ev.page).replace(/_/g, " ").slice(0, 120) });
      }
    }
  }
  const orgs = [];
  const outPlayers = new Map();
  const staff = [];
  const since = input.disbandedSince || "2024-01-01";
  const teamTier = (t) => {
    const k = foldTeam(t.name);
    const fromEvents = tierOf.get(k) || tierOf.get(foldTeam(t.page));
    if (fromEvents) return fromEvents;
    return t.active.length >= 3 ? 3 : 4;
  };
  const sorted = (input.teams || []).filter(Boolean).map((t) => ({ t, tier: teamTier(t) })).sort((a, b) => a.tier - b.tier || a.t.name.localeCompare(b.t.name));
  let activeCount = 0;
  const usedNames = new Set();
  for (const { t, tier } of sorted) {
    if (!t.name || usedNames.has(fold(t.name))) continue;
    const region = regionOf(t.region, t.location);
    if (t.disbanded) {
      const when = parseDate(t.disbanded) || (/^\d{4}$/.test(String(t.disbanded)) ? `${t.disbanded}-12-31` : null);
      if (when && when >= since) {
        usedNames.add(fold(t.name));
        orgs.push({ name: t.name.slice(0, 32), region, status: "disbanded" });
      }
      continue;
    }
    if (t.active.length < 3 || !region) continue;
    // only esports orgs become clubs: national, school and women's teams stay out (their players stay free agents)
    if (t.kind && t.kind !== "org") continue;
    if (activeCount >= (input.maxOrgs || 1500)) continue;
    activeCount++;
    usedNames.add(fold(t.name));
    const roster = [];
    for (const row of [...t.active, ...t.substitutes].slice(0, 7)) {
      const page = byKey.get(fold(row.link || row.id)) || byKey.get(fold(row.id));
      const handle = (page && page.handle) || row.id;
      roster.push(handle);
      const k = fold(handle);
      if (!outPlayers.has(k)) outPlayers.set(k, playerEntry(page, row, t.name, SUB_ROLE.test(row.role || "") ? "substitute" : "player"));
    }
    const coach = (t.staff.find((s) => /coach/i.test(s.role || "")) || {}).id || t.coach || null;
    if (coach) staff.push({ name: stripMarkup(coach).slice(0, 24), role: "coach", team: t.name.slice(0, 32) });
    const logo = t.image && images[t.image] ? images[t.image] : null;
    orgs.push({
      name: t.name.slice(0, 32),
      region,
      status: "active",
      tier,
      results: (resultsOf.get(foldTeam(t.name)) || []).slice(0, 20),
      roster,
      coach: coach ? stripMarkup(coach).slice(0, 24) : null,
      logo: logo ? logo.file : null,
      logoCredit: logo ? { licence: logo.licence, author: logo.author, source: logo.source } : null,
      socials: t.socials && t.socials.twitter ? { y: t.socials.twitter } : null,
      source: WIKI + encodeURI(String(t.page || t.name).replace(/ /g, "_")),
    });
  }
  // everyone else with a page: free agents, legends, creators
  for (const [, p] of players) {
    if (!p || !p.handle) continue;
    const k = fold(p.handle);
    if (outPlayers.has(k)) continue;
    outPlayers.set(k, playerEntry(p, null, null, p.status === "creator" ? "creator" : "player"));
  }
  function playerEntry(page, row, team, role) {
    const handle = ((page && page.handle) || (row && row.id) || "").slice(0, 24);
    const img = page && page.image && images[page.image] ? images[page.image] : null;
    const nation = (page && page.nation) || (row && row.flag && FLAGS[row.flag]) || null;
    const status = page ? page.status : "active";
    return {
      handle,
      name: (page && page.name) || (row && row.name) || null,
      nation,
      born: (page && page.born) || null,
      role: status === "creator" ? "creator" : role,
      status,
      team: team ? team.slice(0, 32) : null,
      // a player on a roster gets his team's tier; one without a club counts as semi-pro or below
      tier: team ? null : status === "active" ? 4 : null,
      photo: img ? img.file : null,
      photoCredit: img ? { licence: img.licence, author: img.author, source: img.source } : null,
      socials: page && page.socials && page.socials.twitter ? { y: page.socials.twitter } : null,
    };
  }
  return {
    format: "rlc-world-pack",
    formatVersion: 1,
    manifest: {
      id: "rl-liquipedia",
      name: { de: "Rocket League (Liquipedia)", en: "Rocket League (Liquipedia)" },
      category: "rl-active",
      // only new orgs and free agents: the game's own orgs and players stay as the game has them (Liquipedia's
      // "active squad" of a big org can be its academy or its staff: Gen.G, NRG, FURIA in beta.71)
      addOnly: true,
      version: date.replace(/-/g, ".").replace(/\.0/g, "."),
      date,
      description: {
        de: "Orgs, Kader, Spieler und Coaches aus dem Liquipedia-Wiki zu Rocket League.",
        en: "Orgs, rosters, players and coaches from the Liquipedia Rocket League wiki.",
      },
      source: {
        name: "Liquipedia",
        url: WIKI,
        licence: "CC-BY-SA 3.0",
        licenceUrl: "https://creativecommons.org/licenses/by-sa/3.0/",
        attribution: "Data from Liquipedia (liquipedia.net/rocketleague) by its contributors, licensed CC-BY-SA 3.0. Pictures: see each picture's credit.",
      },
    },
    orgs,
    players: [...outPlayers.values()].filter((p) => p.handle),
    staff,
  };
}

// =====================================================================================================================
// network: throttled, gzip, cached

class Client {
  /** @param {{ contact?: string|null, cacheDir: string, refresh?: boolean, offline?: boolean, log?: (s: string) => void }} o */
  constructor(o) {
    this.contact = o.contact || null;
    this.cacheDir = o.cacheDir;
    this.refresh = !!o.refresh;
    this.offline = !!o.offline;
    this.log = o.log || (() => {});
    this.last = 0;
    this.asked = 0;
    this.fromCache = 0;
  }
  get userAgent() {
    return userAgentFor(this.contact);
  }
  cacheFile(url, binary) {
    const key = crypto.createHash("sha1").update(url).digest("hex");
    return path.join(this.cacheDir, key.slice(0, 2), key + (binary ? ".bin" : ".json"));
  }
  /** an API request (GET), JSON back */
  async api(base, params) {
    const qs = new URLSearchParams({ ...params, format: "json", formatversion: "2" });
    const url = `${base}?${qs.toString()}`;
    const body = await this.get(url, false);
    return JSON.parse(body.toString("utf8"));
  }
  async get(url, binary) {
    const file = this.cacheFile(url, binary);
    if (!this.refresh && fs.existsSync(file)) {
      this.fromCache++;
      return fs.readFileSync(file);
    }
    if (this.offline) throw new Error(`not in the cache (offline): ${url}`);
    if (!this.contact) throw new Error("--contact is required for requests to Liquipedia");
    let tries = 0;
    for (;;) {
      await this.wait();
      const res = await request(url, { "User-Agent": this.userAgent, "Accept-Encoding": "gzip", Accept: binary ? "image/*" : "application/json" });
      this.asked++;
      if (res.status === 429 || res.status === 503) {
        const after = Math.min(600, Number(res.headers["retry-after"]) || 60 * (tries + 1));
        if (++tries > 4) throw new Error(`Liquipedia keeps answering ${res.status}: stopped (run again later, the cache keeps what is done)`);
        this.log(`Liquipedia says ${res.status}: waiting ${after} s`);
        await sleep(after * 1000);
        continue;
      }
      if (res.status !== 200) throw new Error(`HTTP ${res.status} for ${url}`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file + ".tmp", res.body);
      fs.renameSync(file + ".tmp", file);
      fs.appendFileSync(path.join(this.cacheDir, "index.jsonl"), JSON.stringify({ url, file: path.relative(this.cacheDir, file), at: new Date().toISOString() }) + "\n");
      return res.body;
    }
  }
  async wait() {
    const left = this.last + GAP_MS - Date.now();
    if (left > 0) await sleep(left);
    this.last = Date.now();
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

/** GET with redirects; gzip bodies are unpacked */
function request(url, headers, hops = 0) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers, timeout: 60000 }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 5) {
        res.resume();
        resolve(request(new URL(res.headers.location, url).toString(), headers, hops + 1));
        return;
      }
      const chunks = [];
      res.on("data", (c) => chunks.push(c));
      res.on("end", () => {
        let body = Buffer.concat(chunks);
        try {
          if (/gzip/i.test(String(res.headers["content-encoding"] || ""))) body = zlib.gunzipSync(body);
        } catch (e) {
          reject(new Error(`could not unpack ${url}: ${e.message}`));
          return;
        }
        resolve({ status: res.statusCode, headers: res.headers, body });
      });
      res.on("error", reject);
    });
    req.on("timeout", () => req.destroy(new Error(`timeout: ${url}`)));
    req.on("error", reject);
  });
}

// =====================================================================================================================
// the run

const DEFAULT_REGIONS = ["Europe", "North_America", "South_America", "Oceania", "Middle_East_&_North_Africa", "MENA", "Asia-Pacific", "Asia_Pacific", "Sub-Saharan_Africa"];

function defaultEvents(season) {
  const base = `Rocket_League_Championship_Series/${season}`;
  const majors = ["Boston_Major", "Paris_Major"];
  const list = [...majors.map((m) => ({ page: `${base}/${m}`, tier: 1 })), { page: `${base}/World_Championship`, tier: 1 }];
  for (const m of majors) for (const r of DEFAULT_REGIONS) for (const n of [1, 2, 3]) list.push({ page: `${base}/${m}/${r}/Open_${n}`, tier: 2 });
  // pages that do not exist cost nothing extra: 50 titles go into one request
  return list;
}

function parseArgs(argv) {
  const o = {
    contact: HOMEPAGE,
    out: path.join(__dirname, "..", "core", "plugins", "world-plus", "packs", "rl-liquipedia.json"),
    cache: path.join(process.cwd(), ".liquipedia-cache"),
    images: true,
    maxPhotos: 600,
    maxOrgs: 1500,
    allPlayers: true,
    season: 2026,
    disbandedSince: "2024-01-01",
    teamCategory: "Category:Teams",
    playerCategory: "Category:Players",
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
      return argv[++i];
    };
    if (a === "--dry-run") o.dryRun = true;
    else if (a === "--contact") o.contact = next();
    else if (a === "--out") o.out = path.resolve(next());
    else if (a === "--cache") o.cache = path.resolve(next());
    else if (a === "--refresh") o.refresh = true;
    else if (a === "--offline") o.offline = true;
    else if (a === "--no-images") o.images = false;
    else if (a === "--max-photos") o.maxPhotos = Math.max(0, Number(next()) || 0);
    else if (a === "--max-orgs") o.maxOrgs = Math.max(1, Number(next()) || 1500);
    else if (a === "--all-players") o.allPlayers = true;
    else if (a === "--roster-players-only") o.allPlayers = false;
    else if (a === "--events") o.events = JSON.parse(fs.readFileSync(path.resolve(next()), "utf8"));
    else if (a === "--season") o.season = Number(next()) || 2026;
    else if (a === "--disbanded-since") o.disbandedSince = next();
    else if (a === "--team-category") o.teamCategory = next();
    else if (a === "--player-category") o.playerCategory = next();
    else if (a === "--help" || a === "-h") o.help = true;
    else throw new Error(`unknown option ${a} (see --help)`);
  }
  if (!o.events) o.events = defaultEvents(o.season);
  return o;
}

function plan(o) {
  const cached = fs.existsSync(o.cache) ? countFiles(o.cache) : 0;
  const lines = [
    "Liquipedia pack builder: plan (dry run, no requests)",
    `  API               ${API} (pictures' licences also from ${COMMONS_API})`,
    `  User-Agent        ${userAgentFor(o.contact)}`,
    `  pace              1 request every ${GAP_MS / 1000} s, gzip, action=query only (no action=parse)`,
    `  cache             ${o.cache} (${cached} responses there now; reruns read them instead of asking)`,
    `  pack              ${o.out}`,
    `  pictures          ${o.images ? `${path.join(path.dirname(o.out), path.basename(o.out, ".json"))} (at most ${o.maxPhotos}, free licences only)` : "none (--no-images)"}`,
    "  steps",
    `    1. ${o.teamCategory}: page list (500 per request)`,
    `    2. ${o.events.length} tournament pages for team tiers (${Math.ceil(o.events.length / BATCH)} requests)`,
    "    3. team pages, 50 per request: infobox (region, logo, coach, disbanded) and squads",
    `    4. player pages, 50 per request: rostered players${o.allPlayers ? ` and every page of ${o.playerCategory}` : ""}`,
    o.images ? "    5. picture pages (licence, author), 50 per request; then one download per free picture" : "    5. (no pictures)",
    "    6. the pack is written (and checked like the plugin checks packs)",
    "  a first full run takes roughly 15 to 45 minutes; later runs only ask what is not cached",
  ];
  return lines.join("\n");
}
function countFiles(dir) {
  let n = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) n += e.isDirectory() ? countFiles(path.join(dir, e.name)) : /\.(json|bin)$/.test(e.name) ? 1 : 0;
  return n;
}

async function categoryMembers(client, title) {
  const out = [];
  let cont = null;
  for (let guard = 0; guard < 200; guard++) {
    const params = { action: "query", list: "categorymembers", cmtitle: title, cmlimit: "500", cmnamespace: "0", cmtype: "page" };
    if (cont) params.cmcontinue = cont;
    const j = await client.api(API, params);
    for (const m of (j.query && j.query.categorymembers) || []) out.push(m.title);
    cont = j.continue && j.continue.cmcontinue;
    if (!cont) break;
  }
  return out;
}

/** wikitext of many pages: Map title -> text (redirects followed: the asked title maps to the target's text) */
async function pagesText(client, base, titles, log) {
  const out = new Map();
  const list = [...new Set(titles.filter(Boolean))];
  for (let i = 0; i < list.length; i += BATCH) {
    const chunk = list.slice(i, i + BATCH);
    const j = await client.api(base, { action: "query", prop: "revisions", rvprop: "content", rvslots: "main", redirects: "1", titles: chunk.join("|") });
    const q = j.query || {};
    const redirect = new Map();
    for (const r of [...(q.normalized || []), ...(q.redirects || [])]) redirect.set(r.to, [...(redirect.get(r.from) || [r.from]), r.from]);
    for (const p of q.pages || []) {
      if (p.missing || !p.revisions || !p.revisions[0]) continue;
      const text = p.revisions[0].slots ? p.revisions[0].slots.main.content : p.revisions[0].content;
      out.set(p.title, text);
      for (const from of redirect.get(p.title) || []) out.set(from, text);
    }
    if (log && list.length > BATCH) log(`  ${Math.min(i + BATCH, list.length)}/${list.length} pages`);
  }
  return out;
}

/**
 * Download the pictures with a free licence. opts.width: the thumbnail's width (default 256);
 * opts.prefix: the folder inside dir (default "photos").
 */
async function pictures(client, wanted, dir, log, opts) {
  const width = String((opts && opts.width) || 256);
  const folder = (opts && opts.prefix) || "photos";
  /** file name -> credit + saved file */
  const done = {};
  const names = [...new Set(wanted)];
  const meta = new Map();
  for (let i = 0; i < names.length; i += BATCH) {
    const chunk = names.slice(i, i + BATCH).map((n) => "File:" + n);
    const j = await client.api(API, { action: "query", prop: "imageinfo|revisions", iiprop: "url|extmetadata|mime|size", iiurlwidth: width, rvprop: "content", rvslots: "main", titles: chunk.join("|") });
    for (const p of (j.query && j.query.pages) || []) {
      const info = p.imageinfo && p.imageinfo[0];
      if (!info) continue;
      const text = p.revisions && p.revisions[0] ? (p.revisions[0].slots ? p.revisions[0].slots.main.content : p.revisions[0].content) : "";
      meta.set(p.title.replace(/^File:/, ""), { info, text });
    }
  }
  // file pages that live on Liquipedia's shared commons wiki: their licence text is there
  const needCommons = [...meta].filter(([, m]) => !m.text && /\/commons\//.test(String(m.info.descriptionurl || ""))).map(([n]) => "File:" + n);
  if (needCommons.length) {
    const texts = await pagesText(client, COMMONS_API, needCommons);
    for (const [title, text] of texts) {
      const m = meta.get(title.replace(/^File:/, ""));
      if (m) m.text = text;
    }
  }
  let free = 0;
  let skipped = 0;
  for (const [name, m] of meta) {
    const lic = parseLicence(m.text, m.info.extmetadata);
    if (!lic.free) {
      skipped++;
      continue;
    }
    const url = m.info.thumburl || m.info.url;
    const ext = /\.png$/i.test(url) ? ".png" : /\.jpe?g$/i.test(url) ? ".jpg" : null;
    if (!url || !ext) {
      skipped++;
      continue;
    }
    const body = await client.get(url, true);
    const rel = `${folder}/${fold(name.replace(/\.[a-z]+$/i, "")).slice(0, 60) || "img"}-${crypto.createHash("sha1").update(name).digest("hex").slice(0, 6)}${ext}`;
    fs.mkdirSync(path.join(dir, folder), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
    done[name] = { file: rel, licence: lic.licence, author: lic.author, source: m.info.descriptionurl || `${WIKI}File:${encodeURI(name.replace(/ /g, "_"))}` };
    free++;
  }
  if (log) log(`  pictures: ${free} with a free licence, ${skipped} skipped (not free or unknown), ${names.length - meta.size} not found`);
  return done;
}

async function run(o) {
  const log = (s) => process.stdout.write(s + "\n");
  if (o.help) {
    log(fs.readFileSync(__filename, "utf8").split("*/")[0]);
    return;
  }
  if (o.dryRun) {
    log(plan(o));
    return;
  }
  if (!o.contact && !o.offline) throw new Error('a contact is required (Liquipedia API terms): leave out --contact for the project page, or give --contact "<how to reach you>".');
  fs.mkdirSync(o.cache, { recursive: true });
  const client = new Client({ contact: o.contact, cacheDir: o.cache, refresh: o.refresh, offline: o.offline, log });
  const date = new Date().toISOString().slice(0, 10);

  log(`1. teams (${o.teamCategory})`);
  const teamTitles = await categoryMembers(client, o.teamCategory);
  log(`   ${teamTitles.length} team pages`);

  log(`2. tournaments (${o.events.length} pages)`);
  const evTexts = await pagesText(client, API, o.events.map((e) => e.page));
  const events = o.events.filter((e) => evTexts.has(e.page.replace(/_/g, " ")) || evTexts.has(e.page)).map((e) => ({ ...e, results: parseEventPage(evTexts.get(e.page.replace(/_/g, " ")) || evTexts.get(e.page)) }));
  log(`   ${events.length} found, ${events.reduce((n, e) => n + e.results.length, 0)} team results`);

  log("3. team pages");
  const teamTexts = await pagesText(client, API, teamTitles, log);
  const teams = [];
  for (const [title, text] of teamTexts) {
    if (!teamTitles.includes(title)) continue;
    const t = parseTeamPage(text, title);
    if (t) teams.push(t);
  }
  log(`   ${teams.length} teams with an infobox`);

  log("4. player pages");
  const rostered = teams.filter((t) => !t.disbanded).flatMap((t) => [...t.active, ...t.substitutes].map((r) => r.link || r.id));
  const extra = o.allPlayers ? await categoryMembers(client, o.playerCategory) : [];
  const playerTexts = await pagesText(client, API, [...rostered, ...extra], log);
  const players = new Map();
  for (const [title, text] of playerTexts) {
    const p = parsePlayerPage(text, title);
    if (p) players.set(title, p);
  }
  log(`   ${players.size} players with an infobox`);

  const outDir = path.join(path.dirname(o.out), path.basename(o.out, ".json"));
  let images = {};
  if (o.images && o.maxPhotos > 0) {
    log("5. pictures");
    // the best teams first: their logos and their players' photos
    const pre = assemble({ teams, players, events, date, maxOrgs: o.maxOrgs, disbandedSince: o.disbandedSince });
    const wanted = [];
    const teamByName = new Map(teams.map((t) => [fold(t.name), t]));
    const playerByHandle = new Map([...players.values()].map((p) => [fold(p.handle), p]));
    for (const org of pre.orgs.filter((x) => x.status === "active")) {
      const t = teamByName.get(fold(org.name));
      if (t && t.image) wanted.push(t.image);
      for (const h of org.roster) {
        const p = playerByHandle.get(fold(h));
        if (p && p.image) wanted.push(p.image);
      }
      if (wanted.length >= o.maxPhotos) break;
    }
    images = await pictures(client, wanted.slice(0, o.maxPhotos), outDir, log);
  }

  log("6. pack");
  const pack = assemble({ teams, players, events, images, date, maxOrgs: o.maxOrgs, disbandedSince: o.disbandedSince });
  try {
    const { validatePack } = require("../core/plugins/world-plus/lib/packs");
    const r = validatePack(pack, { file: path.basename(o.out) });
    if (!r.ok) throw new Error(r.errors.map((e) => e.en).join("; "));
    log(`   checked: ${r.warnings.length} notes`);
  } catch (e) {
    if (/Cannot find module/.test(e.message)) log("   (plugin not found next to the script: pack not checked)");
    else throw e;
  }
  fs.mkdirSync(path.dirname(o.out), { recursive: true });
  // the sharp s of a real name stays, written as \u00df: the repository never has the letter itself (Swiss German)
  fs.writeFileSync(o.out + ".tmp", JSON.stringify(pack, null, 1).replace(/\u00df/g, "\\u00df"));
  fs.renameSync(o.out + ".tmp", o.out);
  log(`   ${o.out}: ${pack.orgs.length} orgs, ${pack.players.length} players, ${pack.staff.length} staff`);
  log(`   requests: ${client.asked} asked, ${client.fromCache} from the cache`);
}

if (require.main === module) {
  let o;
  try {
    o = parseArgs(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(e.message + "\n");
    process.exit(2);
  }
  run(o).catch((e) => {
    process.stderr.write(`stopped: ${e.message}\n(what was fetched is in the cache; run the same command again to go on)\n`);
    process.exit(1);
  });
}

module.exports = {
  findTemplates,
  parseTemplate,
  splitTop,
  stripMarkup,
  parseDate,
  parsePlayerPage,
  parseTeamPage,
  teamKind,
  parseSquads,
  parseEventPage,
  parseLicence,
  countryRegion,
  regionOf,
  handleOf,
  assemble,
  parseArgs,
  plan,
  defaultEvents,
  Client,
  pagesText,
  pictures,
  fold,
  API,
  FLAGS,
  HOMEPAGE,
  userAgentFor,
};
