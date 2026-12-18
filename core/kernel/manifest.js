// @ts-check
"use strict";

const { normalise } = require("./settings");

/**
 * plugin.json — the one file every plugin has.
 *
 * {
 *   "id": "my-plugin",                       required, a-z 0-9 . -  (never change it: saves use it)
 *   "name": "My plugin",                     required
 *   "title": { "de": "Mein Plugin", "en": "My plugin" },   the name in the window, per language (default: name)
 *   "version": "1.0.0",                      required
 *   "description": "...", "author": "...", "license": "MIT", "homepage": "https://...",
 *   "features": [{ "de": "Was es kann", "en": "What it does" }, "..."],   the list the plugins page shows
 *   "core": ">=0.1.0",                       core versions it works with (default: any)
 *   "game": ">=0.2.0-beta.38",               game versions it was tested with (only a warning)
 *   "main": "main.js",                       game logic (main process)
 *   "renderer": ["ui.js"],                   screens (game window), run in this order
 *   "styles": ["style.css"],                 CSS for the game window
 *   "drillStyles": ["drill.css"],            CSS for the game's training loading window (drill-loading.html)
 *   "dependsOn": { "other-plugin": "^1.0.0" },
 *   "conflicts": ["some-plugin"],
 *   "provides": ["ratings"],                 capabilities it owns (only one plugin per capability)
 *   "careers": ["player", "manager"],        default: both
 *   "defaultEnabled": true,
 *   "settings": [ ...setting declarations... ],
 *   "languages": [{ "code": "pl", "name": "Polski", "locale": "pl-PL", "file": "pl.json" }]   language packs
 * }
 */

/** @param {any} raw @param {string[]} warnings @returns {(string|Record<string,string>)[]} */
function features(raw, warnings) {
  if (raw === undefined) return [];
  const line = (/** @type {any} */ x) =>
    typeof x === "string" ? x.trim() || null
    : x && typeof x === "object" && !Array.isArray(x) && Object.values(x).every((v) => typeof v === "string") && Object.keys(x).length ? x
    : null;
  let list = null;
  if (Array.isArray(raw)) list = raw.map(line);
  else if (raw && typeof raw === "object") {
    // { de: [...], en: [...] } → [{ de, en }, ...]
    const langs = Object.keys(raw).filter((k) => Array.isArray(raw[k]));
    if (langs.length === Object.keys(raw).length && langs.length) {
      const n = Math.max(...langs.map((k) => raw[k].length));
      list = Array.from({ length: n }, (_, i) => line(Object.fromEntries(langs.filter((k) => typeof raw[k][i] === "string").map((k) => [k, raw[k][i]]))));
    }
  }
  if (!list || list.some((x) => x === null)) {
    warnings.push(`"features" must be a list of short lines (text or { "de": "...", "en": "..." })`);
    return (list || []).filter((x) => x !== null);
  }
  return /** @type {any} */ (list.slice(0, 24));
}

const ID = /^[a-z0-9][a-z0-9.-]{1,63}$/;
const VERSION = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;
const CAREERS = new Set(["player", "manager"]);
const LANG_CODE = /^[a-z]{2,3}(-[a-z0-9]{2,8})?$/;

/**
 * @param {any} raw
 * @returns {{ manifest: any, errors: string[], warnings: string[] }}
 */
function validateManifest(raw) {
  const errors = [];
  const warnings = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { manifest: null, errors: ["plugin.json must be an object"], warnings };
  }
  const m = { ...raw };

  if (typeof m.id !== "string" || !ID.test(m.id)) errors.push(`"id" must be 2-64 characters: a-z, 0-9, "." or "-"`);
  if (typeof m.name !== "string" || !m.name.trim()) errors.push(`"name" is missing`);
  // the name as the window shows it, in every language ({ "de": "Turniere", "en": "Tournaments" }); "name" stays the
  // plugin's one plain name (logs, older hubs)
  if (m.title !== undefined) {
    const ok = m.title && typeof m.title === "object" && !Array.isArray(m.title) && Object.keys(m.title).length && Object.values(m.title).every((v) => typeof v === "string" && v.trim());
    if (!ok) {
      warnings.push(`"title" must be { "de": "...", "en": "..." }: the name is shown instead`);
      delete m.title;
    }
  }
  if (typeof m.version !== "string" || !VERSION.test(m.version)) errors.push(`"version" must look like 1.0.0`);

  m.core = typeof m.core === "string" ? m.core : "*";
  m.game = typeof m.game === "string" ? m.game : "*";

  if (m.main !== undefined && typeof m.main !== "string") errors.push(`"main" must be a file name`);
  m.renderer = toList(m.renderer, "renderer", errors);
  m.styles = toList(m.styles, "styles", errors);
  m.drillStyles = toList(m.drillStyles, "drillStyles", errors);
  for (const f of [m.main, ...m.renderer, ...m.styles, ...m.drillStyles].filter(Boolean)) {
    if (/(^|[\\/])\.\.([\\/]|$)/.test(f) || /^[a-zA-Z]:|^[\\/]/.test(f)) errors.push(`"${f}": files must be inside the plugin folder`);
  }

  // features: a list of short lines, each a string or { de, en, ... }; { de: [...], en: [...] } works too
  m.features = features(m.features, warnings);

  m.dependsOn = m.dependsOn === undefined ? {} : m.dependsOn;
  if (!m.dependsOn || typeof m.dependsOn !== "object" || Array.isArray(m.dependsOn)) {
    errors.push(`"dependsOn" must be an object: { "plugin-id": "^1.0.0" }`);
    m.dependsOn = {};
  }
  m.conflicts = toList(m.conflicts, "conflicts", errors);
  m.provides = toList(m.provides, "provides", errors);

  m.careers = m.careers === undefined ? ["player", "manager"] : toList(m.careers, "careers", errors);
  for (const c of m.careers) if (!CAREERS.has(c)) errors.push(`"careers": unknown career "${c}"`);

  m.defaultEnabled = m.defaultEnabled !== false;

  m.settings = m.settings === undefined ? [] : m.settings;
  if (!Array.isArray(m.settings)) {
    errors.push(`"settings" must be a list`);
    m.settings = [];
  } else {
    for (const s of m.settings) {
      try {
        normalise(s);
      } catch (e) {
        errors.push(`setting: ${/** @type {Error} */ (e).message}`);
      }
    }
    // a button calls an action of the main part: without one there is nothing to call
    if (!m.main && m.settings.some((/** @type {any} */ s) => s && s.type === "action")) errors.push(`setting: a button ("type": "action") needs a "main" file with the action`);
  }

  // language packs: [{ "code": "pl", "name": "Polski", "locale": "pl-PL", "file": "pl.json", "rtl": false }]
  m.languages = m.languages === undefined ? [] : m.languages;
  if (!Array.isArray(m.languages)) {
    errors.push(`"languages" must be a list`);
    m.languages = [];
  }
  m.languages = m.languages.filter((l) => {
    const ok =
      l && typeof l === "object" && typeof l.code === "string" && LANG_CODE.test(l.code) && typeof l.name === "string" && l.name.trim() && typeof l.file === "string";
    if (!ok) errors.push(`"languages": each entry needs "code" (like "pl" or "pt-pt"), "name" and "file"`);
    else if (/(^|[\\/])\.\.([\\/]|$)/.test(l.file) || /^[a-zA-Z]:|^[\\/]/.test(l.file)) {
      errors.push(`"${l.file}": files must be inside the plugin folder`);
      return false;
    }
    return ok;
  });

  if (!m.main && !m.renderer.length && !m.styles.length && !m.languages.length) warnings.push("the plugin has no code (no main, renderer, styles or languages)");
  return { manifest: m, errors, warnings };
}

/** @param {any} v @param {string} field @param {string[]} errors @returns {string[]} */
function toList(v, field, errors) {
  if (v === undefined || v === null) return [];
  if (typeof v === "string") return [v];
  if (Array.isArray(v) && v.every((x) => typeof x === "string")) return v;
  errors.push(`"${field}" must be a list of text`);
  return [];
}

module.exports = { validateManifest };
