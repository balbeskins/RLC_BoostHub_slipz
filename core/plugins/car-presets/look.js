"use strict";

/**
 * Car presets: how a preset looks, as plain data for the car preview (game window) and for the tests.
 * No DOM and no three.js here.
 *
 * In the game window this file hands its functions to ui.js as ctx.carLook; in Node it is required directly.
 */

/** RL's paints (names from the game's own list, setup/locker.js PAINTS); the swatch colours are ours */
const PAINTS = {
  Crimson: ["#c41e2a", "Karminrot"],
  Lime: ["#8ee53f", "Limette"],
  Black: ["#161616", "Schwarz"],
  "Sky Blue": ["#5ec8f2", "Himmelblau"],
  Cobalt: ["#3557c9", "Kobalt"],
  "Burnt Sienna": ["#8a3b1c", "Siena"],
  "Forest Green": ["#2f7a3a", "Waldgrün"],
  Purple: ["#8d4fc4", "Violett"],
  Pink: ["#f07ab5", "Pink"],
  Orange: ["#f08a24", "Orange"],
  Grey: ["#8b8d91", "Grau"],
  "Titanium White": ["#f2f2f0", "Titanweiss"],
  Saffron: ["#f3d33b", "Safran"],
  Gold: ["#d9ad3c", "Gold"],
  "Rose Gold": ["#e3a698", "Roségold"],
  "White Gold": ["#ece3c4", "Weissgold"],
  Onyx: ["#2b2b2f", "Onyx"],
  Platinum: ["#c8ccd2", "Platin"],
};

/** body colours for the item mod (any colour works there): our own palette, [hex, de, en] */
const SWATCHES = [
  ["#1d3f9e", "Königsblau", "Royal blue"],
  ["#2f6fe0", "Blau", "Blue"],
  ["#57b5f0", "Himmelblau", "Sky blue"],
  ["#1fa7a0", "Türkis", "Teal"],
  ["#2e8b57", "Grün", "Green"],
  ["#8ee53f", "Limette", "Lime"],
  ["#f3d33b", "Gelb", "Yellow"],
  ["#f0a020", "Bernstein", "Amber"],
  ["#f08a24", "Orange", "Orange"],
  ["#e2571e", "Rotorange", "Red orange"],
  ["#c41e2a", "Rot", "Red"],
  ["#7a1430", "Bordeaux", "Burgundy"],
  ["#f07ab5", "Pink", "Pink"],
  ["#8d4fc4", "Violett", "Purple"],
  ["#3b2a6b", "Indigo", "Indigo"],
  ["#8a3b1c", "Braun", "Brown"],
  ["#d9c08c", "Sand", "Sand"],
  ["#f2f2f0", "Weiss", "White"],
  ["#c8ccd2", "Silber", "Silver"],
  ["#8b8d91", "Grau", "Grey"],
  ["#3a3d42", "Anthrazit", "Charcoal"],
  ["#161616", "Schwarz", "Black"],
];

/** Rocket League's own team colours, when neither the preset nor your setup has one */
const TEAM_DEFAULT = { blue: "#2463c9", orange: "#e8761e" };
const ACCENT_DEFAULT = "#e6e6e6";
const RIM_DEFAULT = "#43474e";

const HEX = /^#[0-9a-f]{6}$/;
const hex = (v) => (typeof v === "string" && HEX.test(v.toLowerCase()) ? v.toLowerCase() : null);

/** [229, 180, 83] -> "#e5b453" */
function rgbHex(c) {
  if (!Array.isArray(c) || c.length < 3) return null;
  return "#" + c.slice(0, 3).map((n) => Math.max(0, Math.min(255, Math.round(Number(n) || 0))).toString(16).padStart(2, "0")).join("");
}

/** a paint index of the game's list -> swatch colour (null: unpainted / unknown) */
function paintHex(paints, i) {
  const name = Array.isArray(paints) ? paints[i] : null;
  return (i && name && PAINTS[name] && PAINTS[name][0]) || null;
}

/**
 * How a paint finish looks on the preview: { metalness, roughness }. RL has 147 finishes; the name says enough
 * to get close (matte, metallic, pearl, glossy ...). Textured ones (denim, wood ...) come out satin.
 * @param {string} name
 */
function finishLook(name) {
  const n = String(name || "").toLowerCase();
  if (!n) return { metalness: 0.3, roughness: 0.36 };
  if (/toon|matte|velvet|flannel|felt|canvas|burlap|plaster|drywall|chip|cork|fiberboard|paper|notebook|sketch|denim|knitted|furry|cushion|quilted/.test(n))
    return { metalness: 0.04, roughness: 0.82 };
  if (/rough|corroded|sun-damaged|cracked|rock|dirt|sludge/.test(n)) return { metalness: 0.55, roughness: 0.62 };
  if (/smooth|stainless|chrome|bling|mirror/.test(n)) return { metalness: 0.92, roughness: 0.14 };
  if (/brushed|anodized|galvanized|turned|stamped|riveted|diamond plate|metallograph|steel/.test(n)) return { metalness: 0.88, roughness: 0.34 };
  if (/pearl/.test(n)) return { metalness: 0.5, roughness: 0.2 };
  if (/metal|flake|sequin|glitter/.test(n)) return { metalness: 0.8, roughness: 0.28 };
  if (/carbon/.test(n)) return { metalness: 0.35, roughness: 0.3 };
  if (/semigloss/.test(n)) return { metalness: 0.15, roughness: 0.34 };
  if (/gloss|glass|obsidian|glacier|frosty/.test(n)) return { metalness: 0.12, roughness: 0.12 };
  return { metalness: 0.18, roughness: 0.55 };
}

/** What a preset puts on one team: the orange changes on top of the blue items (as model.sideItems) */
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

/**
 * The car on one team, for the preview.
 *
 * opts:
 *   side       "blue" | "orange"
 *   items      what the preset wears on that side (sideItems, a preview already put on top), or null
 *   own        { blue: { items: { slot: { id, paint } }, colors: { primary, secondary } }, orange } (hex), or null
 *   clubKit    { primary, secondary } (hex) when the club's colours are worn, or null
 *   useBody    false: the preset's body is not worn
 *   name(list, id)  the item's name ("" when unknown)
 *   paints     the game's paint names
 *
 * Returns { primary, secondary, finish, accentFinish, rim, decalId, bodyId, bodyName, ownColours }.
 */
function lookOf(preset, opts) {
  const o = opts || {};
  const side = o.side === "orange" ? "orange" : "blue";
  const items = o.items || sideItems(preset, side);
  const ownSide = (o.own && (side === "orange" ? o.own.orange || o.own.blue : o.own.blue)) || null;
  const ownItems = (ownSide && ownSide.items) || {};
  const ownCol = (ownSide && ownSide.colors) || null;
  const colors = (preset && preset.colors) || {};
  const name = typeof o.name === "function" ? o.name : () => "";
  const pick = (key) => (items[key] && items[key].id ? items[key] : ownItems[key] && ownItems[key].id ? ownItems[key] : null);

  let primary;
  let secondary;
  let ownColours = false;
  if (o.clubKit && hex(o.clubKit.primary)) {
    primary = hex(o.clubKit.primary);
    secondary = hex(o.clubKit.secondary) || ACCENT_DEFAULT;
  } else {
    primary = hex(colors[side]) || hex(ownCol && ownCol.primary) || TEAM_DEFAULT[side];
    secondary = hex(colors.accent) || hex(ownCol && ownCol.secondary) || ACCENT_DEFAULT;
    ownColours = !hex(colors[side]) && !hex(colors.accent);
  }

  const finish = pick("finish");
  const accent = pick("accent");
  const wheels = pick("wheels");
  const decal = pick("decal");
  const body = o.useBody === false ? (ownItems.body && ownItems.body.id ? ownItems.body : null) : pick("body");
  return {
    primary,
    secondary,
    finish: finishLook(finish ? name("finish", finish.id) : ""),
    accentFinish: finishLook(accent ? name("finish", accent.id) : ""),
    rim: (wheels && paintHex(o.paints, wheels.paint)) || RIM_DEFAULT,
    decalId: o.clubKit ? 0 : decal ? decal.id : 0,
    bodyId: body ? body.id : 0,
    bodyName: body ? name("body", body.id) : "",
    ownColours,
  };
}

/** the few things that tell a preset apart, for small views (home card, match preview): [[slot, name]] */
function keyItems(preset, name, limit) {
  const out = [];
  const items = (preset && preset.items) || {};
  for (const key of ["body", "decal", "wheels", "boost", "goal", "trail", "topper"]) {
    const it = items[key];
    if (!it || !it.id) continue;
    const n = name(key === "body" ? "body" : key, it.id);
    if (n) out.push([key, n]);
    if (out.length >= (limit || 4)) break;
  }
  return out;
}

const LOOK = { PAINTS, SWATCHES, TEAM_DEFAULT, ACCENT_DEFAULT, RIM_DEFAULT, rgbHex, paintHex, finishLook, sideItems, lookOf, keyItems };

/** game window: share the functions with the plugin's other files */
module.exports = function activate(ctx) {
  ctx.carLook = LOOK;
};
Object.assign(module.exports, LOOK);
