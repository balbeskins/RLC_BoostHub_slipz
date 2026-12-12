#!/usr/bin/env node
// @ts-check
"use strict";

/**
 * Checks a plugin folder before you share it:
 *
 *   node scripts/check-plugin.js <plugin folder> [--strict]
 *
 * - plugin.json: parses, passes the core's own manifest check, the folder is named like the id
 * - every file it names exists and stays inside the folder
 * - main.js and window files compile (window files the way the core wraps them)
 * - texts: German without the sharp s, description/features/settings in German and English
 * - ids of sections, tabs and home cards start with the plugin id
 * - no forbidden patterns (alert/confirm/prompt, eval, process.exit ...) and warnings for risky ones
 *   (network calls, child processes, innerHTML, BakkesMod / RCON files, console.log)
 *
 * Exit code 1 when there are errors (with --strict: also warnings). Runs nothing of the plugin.
 */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = path.resolve(__dirname, "..");
const { validateManifest } = require(path.join(ROOT, "core", "kernel", "manifest.js"));
const { windowCodeError } = require(path.join(ROOT, "core", "boot", "window.js"));

/** patterns that are never fine in a plugin */
const FORBIDDEN = [
  { re: /(^|[^.\w$])(alert|confirm|prompt)\s*\(/, msg: "native alert/confirm/prompt: use ctx.ui.toast, ctx.ui.kit.confirm or ctx.ui.choice" },
  { re: /(^|[^.\w$])eval\s*\(/, msg: "eval(): not allowed (and blocked in the game window)" },
  { re: /new\s+Function\s*\(/, msg: "new Function(): not allowed" },
  { re: /process\.exit\s*\(/, msg: "process.exit(): never end the game" },
  { re: /document\.write\s*\(/, msg: "document.write(): not allowed" },
  { re: /\bstate\.rlcCore\s*=/, msg: "replaces the core's box in the save: use ctx.store" },
];

/** patterns that need a good reason */
const RISKY = [
  { re: /(^|[^.\w$])fetch\s*\(|XMLHttpRequest|WebSocket\s*\(|require\(\s*["']https?["']\s*\)|\bnet\.connect\b/, msg: "network access: ask the player first (a setting that is off by default) and say what is sent where" },
  { re: /require\(\s*["']child_process["']\s*\)/, msg: "child processes: only with a very good reason, and never while a match runs" },
  { re: /\.innerHTML\s*=|insertAdjacentHTML/, msg: "innerHTML: game data and names can contain HTML; build elements with ctx.dom.h (texts are inserted as text)" },
  { re: /bakkesmod[\\/]+(cfg|plugins)|plugins\.cfg|rcon_password|rcon_commands/i, msg: "touches BakkesMod or RCON files: don't change the player's BakkesMod or RCON settings" },
  { re: /(^|[^.\w$])console\.(log|warn|error|info)\s*\(/, msg: "console.*: use ctx.log so it reaches logs\\core.log" },
  { re: /\bapi[_-]?key\b[^\n]*\b(log|console)\b|\b(log|console)\.[a-z]+\([^)]*\b(key|token|secret)\b/i, msg: "looks like a key or token is logged: never log keys" },
  { re: /\bwriteSave\b|\.sav\b|saveState\s*\(/, msg: "writes saves directly: let the game save (ctx.game.save()) and keep your data in ctx.store" },
];

/**
 * @param {string} dir
 * @returns {{ errors: string[], warnings: string[], manifest: any }}
 */
function checkPlugin(dir) {
  const errors = /** @type {string[]} */ ([]);
  const warnings = /** @type {string[]} */ ([]);
  const file = path.join(dir, "plugin.json");
  if (!fs.existsSync(file)) return { errors: [`no plugin.json in ${dir}`], warnings, manifest: null };

  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
  } catch (e) {
    return { errors: [`plugin.json can't be read: ${/** @type {Error} */ (e).message}`], warnings, manifest: null };
  }
  const v = validateManifest(raw);
  errors.push(...v.errors.map((x) => `plugin.json: ${x}`));
  warnings.push(...v.warnings.map((x) => `plugin.json: ${x}`));
  const m = v.manifest;
  if (!m) return { errors, warnings, manifest: null };

  if (path.basename(path.resolve(dir)) !== m.id) warnings.push(`the folder is called "${path.basename(path.resolve(dir))}", the plugin "${m.id}": name them the same`);
  if (raw.core === undefined) warnings.push(`plugin.json: no "core" range: add the core version you tested with, e.g. ">=0.1.0"`);
  if (!raw.author) warnings.push(`plugin.json: no "author"`);
  if (!raw.license) warnings.push(`plugin.json: no "license" (say under which licence others may use your plugin)`);

  // texts in both languages
  const both = (/** @type {any} */ x, /** @type {string} */ where) => {
    if (x === undefined || x === null) return;
    if (typeof x === "string") warnings.push(`${where}: only one language; write { "de": "...", "en": "..." }`);
    else if (typeof x === "object" && (!x.de || !x.en)) warnings.push(`${where}: needs both "de" and "en"`);
  };
  both(raw.description, "description");
  (Array.isArray(raw.features) ? raw.features : []).forEach((/** @type {any} */ f, /** @type {number} */ i) => both(f, `features[${i}]`));
  (Array.isArray(raw.settings) ? raw.settings : []).forEach((/** @type {any} */ s) => {
    const k = s && s.key ? `setting "${s.key}"` : "a setting";
    both(s && s.label, `${k} label`);
    if (s && s.description) both(s.description, `${k} description`);
    for (const o of (s && s.options) || []) if (o && typeof o.label === "object") both(o.label, `${k} option "${o.value}"`);
  });

  // files
  const named = [m.main, ...m.renderer, ...m.styles, ...m.languages.map((/** @type {any} */ l) => l.file)].filter(Boolean);
  for (const f of named) {
    const full = path.resolve(dir, f);
    if (!full.startsWith(path.resolve(dir) + path.sep)) errors.push(`"${f}": outside the plugin folder`);
    else if (!fs.existsSync(full)) errors.push(`"${f}" is named in plugin.json but missing`);
  }

  // code compiles
  if (m.main && fs.existsSync(path.join(dir, m.main))) {
    const code = fs.readFileSync(path.join(dir, m.main), "utf8");
    try {
      new vm.Script(`(function (exports, require, module, __filename, __dirname) {\n${code}\n})`, { filename: m.main });
    } catch (e) {
      errors.push(`${m.main} does not compile: ${/** @type {Error} */ (e).message}`);
    }
  }
  const windowFiles = m.renderer.filter((/** @type {string} */ f) => fs.existsSync(path.join(dir, f))).map((/** @type {string} */ f) => ({ name: f, code: fs.readFileSync(path.join(dir, f), "utf8") }));
  const bad = windowCodeError(windowFiles);
  if (bad) errors.push(`window code does not compile (the core would leave the plugin out of the window): ${bad}`);
  for (const f of windowFiles) {
    if (/(^|[^.\w$])require\s*\(\s*["'](?!\.)/.test(f.code)) warnings.push(`${f.name}: window files can't require Node modules (only the plugin's own files are bundled)`);
  }

  // every text file: patterns, the sharp s, ids
  for (const rel of listFiles(dir)) {
    if (!/\.(js|json|css|md)$/i.test(rel)) continue;
    const text = fs.readFileSync(path.join(dir, rel), "utf8");
    if (/[ßẞ]/.test(text)) {
      const line = text.split(/\r?\n/).findIndex((l) => /[ßẞ]/.test(l)) + 1;
      (/\.md$/i.test(rel) ? warnings : errors).push(`${rel}:${line}: German is written with "ss", never "ß"`);
    }
    if (!/\.js$/i.test(rel)) continue;
    const code = stripComments(text);
    for (const p of FORBIDDEN) if (p.re.test(code)) errors.push(`${rel}: ${p.msg}`);
    for (const p of RISKY) if (p.re.test(code)) warnings.push(`${rel}: ${p.msg}`);
    const idRe = /\badd(Section|Tab|Page|HomeCard|HeaderItem|MenuItem)\(\s*\{\s*id:\s*["'`]([^"'`]+)["'`]/g;
    let mm;
    while ((mm = idRe.exec(code))) {
      if (mm[2] !== m.id && !mm[2].startsWith(m.id + ".") && !mm[2].startsWith(m.id + "-")) warnings.push(`${rel}: ${mm[1].toLowerCase()} id "${mm[2]}" should start with "${m.id}."`);
    }
  }
  return { errors, warnings, manifest: m };
}

/** files below dir, relative, without node_modules and hidden folders @param {string} dir */
function listFiles(dir) {
  /** @type {string[]} */
  const out = [];
  const walk = (/** @type {string} */ rel) => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      if (e.name.startsWith(".") || e.name === "node_modules" || e.name === "types") continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(r);
      else out.push(r);
    }
  };
  walk("");
  return out;
}

/** remove // and /* comments (good enough for pattern checks; strings stay) @param {string} code */
function stripComments(code) {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
}

function main() {
  const args = process.argv.slice(2);
  const strict = args.includes("--strict");
  const dirs = args.filter((a) => !a.startsWith("--"));
  if (!dirs.length) {
    console.log("usage: node scripts/check-plugin.js <plugin folder> [more folders] [--strict]");
    process.exit(2);
  }
  let failed = false;
  for (const d of dirs) {
    const dir = path.resolve(d);
    const { errors, warnings, manifest } = checkPlugin(dir);
    console.log(`\n${manifest ? `${manifest.name} (${manifest.id} ${manifest.version})` : dir}`);
    for (const e of errors) console.log(`  x ${e}`);
    for (const w of warnings) console.log(`  ! ${w}`);
    if (!errors.length && !warnings.length) console.log("  ok");
    if (errors.length || (strict && warnings.length)) failed = true;
  }
  console.log(failed ? "\nFix the points above before you share the plugin." : "\nReady to share.");
  process.exit(failed ? 1 : 0);
}

if (require.main === module) main();

module.exports = { checkPlugin, FORBIDDEN, RISKY };
