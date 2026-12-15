"use strict";

/**
 * The BoostHub crew (pure): the list (crew.json) read and checked, which players of a career they are, and the tag
 * each carries next to his name ("ikwy | Developer"). No game, no state changes here: main.js does those.
 */

const ROLE_KEYS = ["founder", "architect", "modsmith", "vanguard"];
const HEX = /^#[0-9a-f]{6}$/i;
const nameKey = (s) =>
  String(s == null ? "" : s)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");

/** crew.json -> { roles, people, warnings }: every field checked, a person without a name or a known role skipped */
function read(data) {
  const warnings = [];
  const roles = {};
  const src = (data && data.roles) || {};
  for (const k of ROLE_KEYS) {
    const r = src[k] || {};
    roles[k] = {
      key: k,
      tag: String(r.tag || k).slice(0, 24),
      de: String(r.de || r.en || k),
      en: String(r.en || r.de || k),
      color: HEX.test(String(r.color || "")) ? String(r.color) : "#e5b453",
    };
  }
  const people = [];
  const seen = new Set();
  for (const p of (data && Array.isArray(data.people) ? data.people : [])) {
    const name = String((p && p.name) || "").trim().slice(0, 20);
    if (!name) {
      warnings.push("a person without a name");
      continue;
    }
    if (!p.role || !roles[p.role]) {
      warnings.push(`${name}: unknown role "${p && p.role}"`);
      continue;
    }
    if (seen.has(nameKey(name))) {
      warnings.push(`${name}: twice`);
      continue;
    }
    seen.add(nameKey(name));
    const num = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d);
    people.push({
      key: nameKey(name),
      // former names (a renamed crew member): a player of an older career carrying one is this person, renamed
      was: (Array.isArray(p.was) ? p.was : []).map((x) => nameKey(x)).filter(Boolean),
      name,
      role: p.role,
      tag: p.tag ? String(p.tag).slice(0, 24) : roles[p.role].tag,
      rating: num(p.rating, 50, 95, 82),
      age: num(p.age, 16, 40, 23),
      followers: num(p.followers, 0, 5000000, 20000),
      nation: p.nation ? String(p.nation) : null,
      home: ["eu", "na", "sam", "mena", "oce", "apac", "ssa"].includes(p.home) ? p.home : "eu",
    });
  }
  return { roles, people, warnings };
}

/**
 * Which crew member each player of a career is: a player marked as one (rlcCrew), else one with the same name
 * (the user named "ikwy" is ikwy). -> Map(playerId -> person)
 */
function match(players, people) {
  const byKey = new Map(people.map((x) => [x.key, x]));
  // a mark or a name of before (crew.json "was") still finds the person
  for (const x of people) for (const k of x.was || []) if (!byKey.has(k)) byKey.set(k, x);
  const out = new Map();
  const taken = new Set();
  for (const p of players || []) {
    if (!p || p.rlcCrew == null) continue;
    const who = byKey.get(String(p.rlcCrew));
    if (who && !taken.has(who.key)) {
      out.set(p.id, who);
      taken.add(who.key);
    }
  }
  for (const p of players || []) {
    if (!p || out.has(p.id) || p.ghost || p.rankedGhost) continue;
    const who = byKey.get(nameKey(p.name));
    if (who && !taken.has(who.key)) {
      out.set(p.id, who);
      taken.add(who.key);
    }
  }
  return out;
}

/** the people of the list who are not in the career yet (they are added as free agents) */
function missing(players, people) {
  const there = new Set([...match(players, people).values()].map((x) => x.key));
  return people.filter((x) => !there.has(x.key));
}

/** the role icons: small and drawn, in the role's colour (currentColor) */
const ICONS = {
  founder: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3 8l4.5 4L12 4l4.5 8L21 8l-2 11H5z"/></svg>',
  architect: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l9 5v10l-9 5-9-5V7z"/><path fill="#0b0d11" d="M12 7l4.5 2.5v5L12 17l-4.5-2.5v-5z"/></svg>',
  modsmith: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M14.7 3.3a5 5 0 0 0-5.9 6.6L3 15.7 8.3 21l5.8-5.8a5 5 0 0 0 6.6-5.9l-3.2 3.2-3.5-.7-.7-3.5z"/></svg>',
  vanguard: '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l8 3v6c0 5-3.4 9.3-8 11-4.6-1.7-8-6-8-11V5z"/><path fill="#0b0d11" d="M10.6 15.6l-3.3-3.3 1.4-1.4 1.9 1.9 4.6-4.6 1.4 1.4z"/></svg>',
};

/** what the window and other plugins see of a crew member: name, role, his tag, its colour, what he did, icon */
function badge(person, roles) {
  const r = roles[person.role];
  return { key: person.key, name: person.name, role: person.role, tag: person.tag, color: r.color, de: r.de, en: r.en, icon: ICONS[person.role] || ICONS.founder };
}

/** the name a crew member's bot carries in Rocket League: "ikwy | Developer" (plain text: the game draws it white) */
function gameName(name, person) {
  const base = String(name == null ? "" : name).trim();
  if (!base || !person) return base;
  const tag = ` | ${person.tag}`;
  return base.endsWith(tag) ? base : `${base}${tag}`.slice(0, 32);
}

module.exports = { ROLE_KEYS, ICONS, nameKey, read, match, missing, badge, gameName };
