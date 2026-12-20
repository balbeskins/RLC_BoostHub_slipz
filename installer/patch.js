// @ts-check
"use strict";

const asar = require("./asar");

/**
 * The only changes the core makes to the game's own files: two appended lines.
 *
 *   main.js           calls the core's boot() and gives it a way to reach main.js's own functions
 *   engine/*.js       league, titles, events, world, season-history: give the core a way to reach their inner functions
 *
 * Everything else runs from <install>/core, outside the game. The core is never copied into the archive.
 */

const MARK = "/*rlc-core*/";

/** A scope line: lets the core run code inside that file (its top-level functions and variables). @param {string} name */
const scopeLine = (name) =>
  `\n;${MARK}(globalThis.__rlcCoreScopes = globalThis.__rlcCoreScopes || {})[${JSON.stringify(name)}] = function (__c, __v) { return eval(__c); };\n`;

/** Engine files the core can reach, by scope name. */
const SCOPED = { league: "engine/league.js", titles: "engine/titles.js", events: "engine/events.js", world: "engine/world.js", "season-history": "engine/season-history.js" };

const REQUIRED = ["main.js", "engine/league.js"];

const APPENDS = {
  // Node reads core\package.json before it loads the boot (the package's "type"): a damaged one (zero bytes after a
  // PC went off during an update) stopped BoostHub from starting at all. Then a plain one goes in its place (version
  // 0.0.0: the updater brings the right one back) and the boot is tried once more.
  // A boot that still fails says so in a message box: without one the plain game opened as if nothing was wrong, and
  // testers thought they were in BoostHub, or that it had not installed.
  "main.js":
    `\n;${MARK}(function () { var p = require("path"), fs = require("fs"), core = p.join(process.resourcesPath, "..", "..", "core");` +
    ` function go() { require(p.join(core, "boot", "main.js")).boot({ scope: function (__c, __v) { return eval(__c); } }); }` +
    ` function fail(e) { console.error("[rlc-core] boot failed", e); try { var el = require("electron"); el.app.whenReady().then(function () {` +
    ` var de = /^de/i.test(el.app.getLocale() || ""), dir = p.dirname(core), why = String((e && e.message) || e);` +
    ` el.dialog.showErrorBox("RLC BoostHub", de` +
    ` ? "BoostHub konnte nicht starten. Das hier ist der normale RL Career Hub ohne BoostHub.\\n\\nStarte im BoostHub-Ordner (" + dir + ") die Datei 'Repair or update RLC BoostHub.bat' oder melde dich im BoostHub-Discord.\\n\\n" + why` +
    ` : "BoostHub could not start. This is the plain RL Career Hub without BoostHub.\\n\\nRun 'Repair or update RLC BoostHub.bat' in the BoostHub folder (" + dir + ") or ask on the BoostHub Discord.\\n\\n" + why); }); } catch (x) { } }` +
    ` try { go(); } catch (e) { var pkg = p.join(core, "package.json"), bad = false; try { JSON.parse(fs.readFileSync(pkg, "utf8").replace(/^\\uFEFF/, "")); } catch (e2) { bad = true; }` +
    ` if (!bad) { fail(e); return; }` +
    ` try { fs.writeFileSync(pkg, JSON.stringify({ name: "rl-career-core-runtime", version: "0.0.0", private: true }, null, 2)); go(); } catch (e3) { fail(e3); } } })();\n`,
  ...Object.fromEntries(Object.entries(SCOPED).map(([name, file]) => [file, scopeLine(name)])),
};

/** Text of other mod loaders: their archives are not a clean base to start from. */
const FOREIGN_MARKS = ["RLC Hub Addon Manager", "rlc-hubplus", "RLC Hub+", "RLC Enhancer", "RLC Mod"];

/** @param {any} archive */
function gameVersion(archive) {
  try {
    return JSON.parse(/** @type {Buffer} */ (asar.readFile(archive, "package.json")).toString("utf8")).version || "?";
  } catch (e) {
    return "?";
  }
}

/** Is this archive already changed (by the core or another mod)? @param {any} archive */
function modState(archive) {
  const main = asar.readFile(archive, "main.js");
  const text = main ? main.toString("utf8") : "";
  if (text.includes(MARK)) return "core";
  if (FOREIGN_MARKS.some((m) => text.includes(m))) return "foreign";
  return "clean";
}

/**
 * The changed files for a clean game archive.
 * @param {any} archive
 * @returns {Map<string, Buffer>}
 */
function planPatch(archive) {
  const changes = new Map();
  for (const [file, text] of Object.entries(APPENDS)) {
    const buf = asar.readFile(archive, file);
    // main.js and the engine are needed; the smaller engine files are a bonus (plugins check scopes())
    if (!buf && !REQUIRED.includes(file)) continue;
    if (!buf) throw new Error(`the game file ${file} is missing: this game version is not supported`);
    const src = buf.toString("utf8");
    if (src.includes(MARK)) throw new Error(`${file} is already patched`);
    changes.set(file, Buffer.from(src + text, "utf8"));
  }
  return changes;
}

/**
 * Patch `cleanFile` (an untouched app.asar) into `outFile`.
 * @param {string} cleanFile @param {string} outFile
 */
function patchArchive(cleanFile, outFile) {
  const archive = asar.readArchive(cleanFile);
  const state = modState(archive);
  if (state !== "clean") throw new Error(`the game archive is not original (${state}); reinstall RL Career Hub`);
  asar.writeArchive(archive, planPatch(archive), outFile);
  return { version: gameVersion(archive) };
}

module.exports = { patchArchive, planPatch, modState, gameVersion, MARK, APPENDS, SCOPED };
