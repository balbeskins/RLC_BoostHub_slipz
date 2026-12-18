"use strict";

/**
 * Car presets: the data model. No game access here, so it can be tested on its own.
 *
 * A career keeps (in its save, through ctx.store):
 *
 *   { active: 0,                                   the equipped preset
 *     presets: [{
 *       name: "Auto 1",
 *       items:  { wheels: { id, paint }, ... },    worn on both teams; a missing slot keeps your own item
 *       orange: { boost: { id, paint }, ... }|null only on the orange team; id 0 = your own item there
 *       colors: { blue, orange, accent }|null      "#rrggbb" each, all optional
 *     }] }
 *
 * The catalogue (`cat`) is built from the game's own item list:
 *   { slots: [{ key, index, list, paint }], has(list, id) -> [id, name, body?] | null }
 */

const MAX_PRESETS = 8;
const NAME_MAX = 32;
const PAINT_MAX = 18;
const HEX = /^#[0-9a-f]{6}$/;

/** The body is item slot 0 of the item mod; the game's locker leaves it out, we offer it. */
const BODY_SLOT = { key: "body", index: 0, list: "body", paint: true };

/** The game's locker slots (setup/locker.js), used when the game's list is not at hand. */
const FALLBACK_SLOTS = [
  { key: "decal", index: 1, list: "decal", paint: true },
  { key: "wheels", index: 2, list: "wheels", paint: true },
  { key: "boost", index: 3, list: "boost", paint: true },
  { key: "antenna", index: 4, list: "antenna", paint: true },
  { key: "topper", index: 5, list: "topper", paint: true },
  { key: "finish", index: 7, list: "finish", paint: false },
  { key: "accent", index: 12, list: "finish", paint: false },
  { key: "engine", index: 13, list: "engine", paint: false },
  { key: "trail", index: 14, list: "trail", paint: true },
  { key: "goal", index: 15, list: "goal", paint: true },
  { key: "anthem", index: 18, list: "anthem", paint: false },
];

/** Our slot list: the body first, then the game's own slots. */
function slotsFrom(gameSlots) {
  const list = Array.isArray(gameSlots) && gameSlots.length ? gameSlots : FALLBACK_SLOTS;
  const out = [BODY_SLOT];
  for (const s of list) {
    if (!s || typeof s.key !== "string" || s.key === "body" || !Number.isInteger(s.index)) continue;
    out.push({ key: s.key, index: s.index, list: String(s.list || s.key), paint: !!s.paint });
  }
  return out;
}

const clampPaint = (v) => Math.max(0, Math.min(PAINT_MAX, Math.floor(Number(v) || 0)));
const hex = (v) => (typeof v === "string" && HEX.test(v.toLowerCase()) ? v.toLowerCase() : null);

/** "#e5b453" -> [229, 180, 83] */
function hexToRgb(v) {
  const h = hex(v);
  if (!h) return null;
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** [229, 180, 83] -> "#e5b453" */
function rgbToHex(c) {
  if (!Array.isArray(c) || c.length < 3) return null;
  return "#" + c.slice(0, 3).map((x) => Math.max(0, Math.min(255, Math.round(Number(x) || 0))).toString(16).padStart(2, "0")).join("");
}

/**
 * A preset from a decoded item mod code (the game's locker.decode: { blue: { items: { <slot index>: { id, paint } },
 * colors }, orange? }): what a code from BakkesMod's car designer, a friend or a design site wears. Items the game
 * does not know are left out (the slot keeps your own item). Returns null when nothing in it is known.
 */
function fromLoadout(decoded, cat, name) {
  if (!decoded || !decoded.blue || !cat || !Array.isArray(cat.slots)) return null;
  const side = (s) => {
    const out = {};
    for (const slot of cat.slots) {
      const v = s && s.items ? s.items[slot.index] : null;
      if (!v || !(Number(v.id) > 0)) continue;
      const item = cleanItem(slot, { id: Number(v.id), paint: Number(v.paint) || 0 }, cat);
      if (item) out[slot.key] = item;
    }
    return out;
  };
  const items = side(decoded.blue);
  let orange = null;
  if (decoded.orange) {
    const o = side(decoded.orange);
    const diff = {};
    for (const [k, v] of Object.entries(o)) if (!items[k] || items[k].id !== v.id || items[k].paint !== v.paint) diff[k] = v;
    if (Object.keys(diff).length) orange = diff;
  }
  if (!Object.keys(items).length && !orange) return null;
  const bc = decoded.blue.colors, oc = decoded.orange && decoded.orange.colors;
  const colors = bc && bc.primary ? { blue: rgbToHex(bc.primary), orange: rgbToHex((oc && oc.primary) || bc.primary), accent: rgbToHex(bc.secondary) } : null;
  return { name: String(name || "Import").slice(0, 32), items, orange, colors };
}

function emptyPreset(n) {
  return { name: `Auto ${n}`, items: {}, orange: null, colors: null };
}

/** One { id, paint } for a slot, or null when the item is not in the game's list. */
function cleanItem(slot, v, cat) {
  const id = Math.floor(Number(v && v.id) || 0);
  if (id <= 0) return null;
  if (cat && !cat.has(slot.list, id)) return null;
  return { id, paint: slot.paint ? clampPaint(v.paint) : 0 };
}

function cleanColors(c) {
  if (!c || typeof c !== "object") return null;
  const out = {};
  for (const k of ["blue", "orange", "accent"]) {
    const v = hex(c[k]);
    if (v) out[k] = v;
  }
  return Object.keys(out).length ? out : null;
}

/**
 * A preset as it is stored. Unknown items (not in the game's list) are dropped.
 * @param {any} raw @param {number} i position (for the default name) @param {any} cat
 */
function cleanPreset(raw, i, cat) {
  const r = raw && typeof raw === "object" ? raw : {};
  const slots = (cat && cat.slots) || slotsFrom(null);
  const name = String(r.name || "").replace(/\s+/g, " ").trim().slice(0, NAME_MAX) || `Auto ${i + 1}`;
  const items = {};
  for (const s of slots) {
    const v = cleanItem(s, r.items && r.items[s.key], cat);
    if (v) items[s.key] = v;
  }
  let orange = {};
  for (const s of slots) {
    const v = r.orange && r.orange[s.key];
    if (!v) continue;
    if (!(Number(v.id) > 0)) {
      // "your own item" on orange only makes sense when blue sets one
      if (items[s.key]) orange[s.key] = { id: 0, paint: 0 };
      continue;
    }
    const it = cleanItem(s, v, cat);
    if (!it) continue;
    const blue = items[s.key];
    if (blue && blue.id === it.id && blue.paint === it.paint) continue; // the same as blue: no override
    orange[s.key] = it;
  }
  if (!Object.keys(orange).length) orange = null;
  return { name, items, orange, colors: cleanColors(r.colors) };
}

/** The whole data of a career, checked: 1 to 8 presets, a valid equipped one. */
function normalise(raw, cat) {
  const r = raw && typeof raw === "object" ? raw : {};
  const presets = (Array.isArray(r.presets) ? r.presets : []).slice(0, MAX_PRESETS).map((p, i) => cleanPreset(p, i, cat));
  if (!presets.length) presets.push(emptyPreset(1));
  const active = Math.max(0, Math.min(presets.length - 1, Math.floor(Number(r.active) || 0)));
  return { active, presets };
}

/** What a preset puts on one team: the orange changes on top of the blue items. */
function sideItems(preset, side) {
  const out = { ...((preset && preset.items) || {}) };
  if (side === "orange" && preset && preset.orange) {
    for (const [k, v] of Object.entries(preset.orange)) {
      if (v && v.id > 0) out[k] = { id: v.id, paint: v.paint || 0 };
      else delete out[k];
    }
  }
  return out;
}

/** Does any slot or colour of the preset change the car? */
function isEmpty(preset) {
  return !preset || (!Object.keys(preset.items || {}).length && !preset.orange && !preset.colors);
}

// ------------------------------------------------------------------ decals

/**
 * The bodies a decal is made for: [] = every car, null = unknown decal. The hub's list has one body per decal
 * ([id, name, body]); the game's own list (our BakkesMod plugin) can name several (a 4th field).
 */
function decalBodies(cat, id) {
  const it = cat.has("decal", id);
  if (!it) return null;
  if (Array.isArray(it[3]) && it[3].length) return it[3].map(Number).filter((b) => b > 0);
  const b = Number(it[2]) || 0;
  return b > 0 ? [b] : [];
}
/** fits as far as we know (unknown body: yes) */
function decalFits(cat, id, body) {
  const b = decalBodies(cat, id);
  return !!b && (!b.length || !body || b.includes(body));
}
/** known to fit (made for every car, or for this body) */
function decalSure(cat, id, body) {
  const b = decalBodies(cat, id);
  return !!b && (!b.length || (body > 0 && b.includes(body)));
}

// ------------------------------------------------------------------ the car for a match

const ITEM_LIMIT = 15; // the item mod code holds at most 15 items per team

/**
 * What the car wears in a match, in the shape of the game's item mod code (locker.encode):
 *   { blue: { items: { <slot index>: { id, paint } }, colors: { primary, secondary }|null, wheelTeam }, orange? }
 *
 * opts:
 *   cat         the catalogue
 *   own         your own item mod setup (locker.decode of it), or null: kept for every slot the preset leaves free
 *   kit         { decalId, primary, secondary } when you wear your club's colours (the game's lockerKitFor), or null
 *   drivenBody  the body in your Rocket League garage (0 = unknown)
 *   useBody     false: the preset's body is not worn
 *
 * Returns null when there is nothing to put on (your own car stays as it is).
 */
function loadoutFor(preset, opts) {
  const o = opts || {};
  const cat = o.cat;
  if (!cat) return null;
  const sides = {};
  let touched = false;
  for (const side of ["blue", "orange"]) {
    const ownSide = o.own ? (side === "orange" ? o.own.orange || o.own.blue : o.own.blue) : null;
    const items = {};
    for (const [idx, v] of Object.entries((ownSide && ownSide.items) || {})) {
      if (v && v.id > 0) items[Number(idx)] = { id: v.id, paint: v.paint || 0 };
    }
    const ownDecal = items[1] || null;
    const mine = sideItems(preset, side);
    const fromPreset = new Set();
    for (const s of cat.slots) {
      const v = mine[s.key];
      if (!v || (s.key === "body" && o.useBody === false)) continue;
      items[s.index] = { id: v.id, paint: s.paint ? v.paint || 0 : 0 };
      fromPreset.add(s.index);
    }
    const body = (items[0] && items[0].id) || Number(o.drivenBody) || 0;
    const kit = o.kit || null;
    if (kit && kit.decalId && decalSure(cat, kit.decalId, body)) {
      items[1] = { id: kit.decalId, paint: 0 };
      fromPreset.add(1);
    }
    // a decal of the preset that does not fit this body: your own one stays (if that fits)
    if (fromPreset.has(1) && !decalSure(cat, items[1].id, body)) {
      fromPreset.delete(1);
      if (ownDecal) items[1] = ownDecal;
      else delete items[1];
    }
    if (items[1] && !fromPreset.has(1) && !decalFits(cat, items[1].id, body)) delete items[1];
    // too many items for the code: your own extras go first
    const keys = Object.keys(items).map(Number).sort((a, b) => b - a);
    for (const k of keys) {
      if (Object.keys(items).length <= ITEM_LIMIT) break;
      if (!fromPreset.has(k)) delete items[k];
    }

    const ownColors = (ownSide && ownSide.colors) || null;
    let colors = ownColors;
    if (kit && kit.primary) {
      colors = { primary: kit.primary, secondary: kit.secondary || [255, 255, 255] };
      touched = true;
    } else if (preset && preset.colors) {
      const primary = hexToRgb(preset.colors[side]) || (ownColors && ownColors.primary) || null;
      const accent = hexToRgb(preset.colors.accent);
      if (primary && (hexToRgb(preset.colors[side]) || accent)) {
        colors = { primary, secondary: accent || (ownColors && ownColors.secondary) || [229, 229, 229] };
        touched = true;
      }
    }
    if (fromPreset.size) touched = true;
    sides[side] = { items, colors: colors || null, wheelTeam: (ownSide && ownSide.wheelTeam) || 0 };
  }
  if (!touched) return null;
  return JSON.stringify(sides.blue) === JSON.stringify(sides.orange) ? { blue: sides.blue } : { blue: sides.blue, orange: sides.orange };
}

// ------------------------------------------------------------------ other sources

/**
 * Presets of the old "My Car Presets" addon (state.hubPlusData["car-presets"]), read only.
 * Its colours were numbers in a colour table of its own: they are left out.
 */
function importLegacy(old, cat) {
  const lk = old && old.locker;
  if (!lk || !Array.isArray(lk.presets) || !lk.presets.length) return null;
  const orange = Array.isArray(old.orange) ? old.orange : [];
  const presets = lk.presets.slice(0, MAX_PRESETS).map((p, i) => ({
    name: p && p.name,
    items: (p && p.items) || {},
    orange: orange[i] || null,
    colors: null,
  }));
  return normalise({ active: lk.active, presets }, cat);
}

/** the game's pro preset fields (data/presets.json) -> our slots, with their paint field */
const PRO_FIELDS = [
  ["body", "carId", "bodyPaintId"],
  ["decal", "decalId", "decalPaintId"],
  ["wheels", "wheelsId", "wheelsPaintId"],
  ["boost", "boostId", "boostPaintId"],
  ["antenna", "antennaId", "antennaPaintId"],
  ["topper", "topperId", "topperPaintId"],
  ["finish", "paintFinishId", null],
  ["accent", "customFinishId", null],
  ["engine", "engineAudioId", null],
  ["trail", "trailsId", "trailsPaintId"],
  ["goal", "goalExplosionId", "goalExplosionPaintId"],
];

function proSide(side, cat) {
  const out = {};
  if (!side) return out;
  const slots = (cat && cat.slots) || slotsFrom(null);
  for (const [key, field, paintField] of PRO_FIELDS) {
    const s = slots.find((x) => x.key === key);
    if (!s) continue;
    const v = cleanItem(s, { id: side[field], paint: paintField ? side[paintField] : 0 }, cat);
    if (v) out[key] = v;
  }
  return out;
}

/**
 * A pro's look (one entry of data/presets.json) as a preset: both teams as the pro had them.
 * @param {any} look @param {string} proName @param {any} cat
 */
function proLook(look, proName, cat) {
  const blue = proSide(look && (look.blue || look.orange), cat);
  const orangeSide = proSide(look && (look.orange || look.blue), cat);
  const orange = {};
  for (const [k, v] of Object.entries(orangeSide)) {
    const b = blue[k];
    if (!b || b.id !== v.id || b.paint !== v.paint) orange[k] = v;
  }
  const name = `${proName || ""} ${(look && look.body) || ""}`.replace(/\s+/g, " ").trim();
  return cleanPreset({ name, items: blue, orange, colors: null }, 0, cat);
}

/** "Zen" -> "zen", the way the game keys its pro presets */
function proKey(name) {
  return String(name || "")
    .normalize("NFD")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

module.exports = {
  fromLoadout,
  rgbToHex,
  MAX_PRESETS,
  NAME_MAX,
  PAINT_MAX,
  BODY_SLOT,
  FALLBACK_SLOTS,
  slotsFrom,
  emptyPreset,
  cleanPreset,
  normalise,
  sideItems,
  isEmpty,
  hexToRgb,
  decalFits,
  decalSure,
  loadoutFor,
  importLegacy,
  proLook,
  proKey,
};
