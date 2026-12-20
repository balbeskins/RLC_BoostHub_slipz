// @ts-check
"use strict";

/**
 * The installer's decisions, as plain functions without side effects (tested in test/installer.test.js):
 * which folder is RL Career Hub, which game archive is untouched, which language to talk in, whether a
 * program runs, where BakkesMod is. install.js gathers the facts (registry, processes, files) and asks these.
 *
 * Windows paths throughout (path.win32), so the results do not depend on the platform the tests run on.
 */

const win = require("path").win32;

const HUB_EXE = "RL Career Hub.exe";
/** the install folder in Documents (technical name, unchanged so existing installs keep working) */
const DOCS_DIR = "RL Career Core";
/** the install folder in %LOCALAPPDATA%, next to RL Career Hub, when Documents is in OneDrive */
const LOCAL_DIR = "RLC BoostHub";
const RL_EXE = "RocketLeague.exe";
/** the folder RLC Hub Addon Manager keeps in Documents (its own copy of the game lives in it) */
const ADDON_MANAGER = "RLC Hub Addon Manager";

/** "de" for a German Windows (de, de-CH, de-DE, ...), else "en". @param {string|null|undefined} tag */
function pickLang(tag) {
  return /^de(\b|[-_]|$)/i.test(String(tag || "").trim()) ? "de" : "en";
}

/**
 * The folder of a program from an uninstall entry's text:
 *   `"C:\Games\RL Career Hub\Uninstall RL Career Hub.exe" /currentuser`   -> C:\Games\RL Career Hub
 *   `C:\Games\RL Career Hub\RL Career Hub.exe,0`                           -> C:\Games\RL Career Hub
 *   `C:\Games\RL Career Hub\`                                               -> C:\Games\RL Career Hub
 * @param {string|null|undefined} text
 */
function folderOf(text) {
  let s = String(text || "").trim();
  if (!s) return "";
  if (s.startsWith('"')) {
    const end = s.indexOf('"', 1);
    s = end > 0 ? s.slice(1, end) : s.slice(1);
  }
  s = s.replace(/,\s*-?\d+\s*$/, "");
  // "...\RL Career Hub.exe" or "...\Uninstall RL Career Hub.exe /currentuser": the folder of the program
  const exe = /\.exe(?=$|[\s,"])/i.exec(s);
  if (exe) s = win.dirname(s.slice(0, exe.index + 4));
  s = s.replace(/[\\/]+$/, "");
  return /^[a-z]:$/i.test(s) ? s + "\\" : s;
}

/** same folder? (Windows: case does not matter, nor a trailing backslash) @param {string} a @param {string} b */
function samePath(a, b) {
  if (!a || !b) return false;
  const n = (/** @type {string} */ p) => win.resolve(p).replace(/[\\/]+$/, "").toLowerCase();
  return n(a) === n(b);
}

/**
 * Is a folder inside OneDrive? (the folders OneDrive gives in the environment, or a folder named "OneDrive" or
 * "OneDrive - <organisation>" on the way)
 * @param {string} dir @param {Record<string, string | undefined>} env
 */
function inOneDrive(dir, env) {
  if (!dir) return false;
  const d = win.resolve(dir).toLowerCase() + "\\";
  for (const k of ["OneDrive", "OneDriveConsumer", "OneDriveCommercial"]) {
    const od = env && env[k];
    if (od && d.startsWith(win.resolve(od).replace(/[\\/]+$/, "").toLowerCase() + "\\")) return true;
  }
  return win
    .resolve(dir)
    .split(/[\\/]+/)
    .some((part) => /^onedrive($| - )/i.test(part));
}

/**
 * The install folder when none is given. An install that is there stays where it is (Documents\RL Career Core, or
 * an earlier one in AppData). A new one goes to Documents\RL Career Core, unless Documents is in OneDrive: then it
 * goes next to RL Career Hub's own folder, %LOCALAPPDATA%\RLC BoostHub (OneDrive would upload the game copy and the
 * saves, and holds files the game needs while it syncs).
 * @param {{ documents: string, localAppData: string, env: Record<string, string | undefined>, exists: (p: string) => boolean }} o
 * @returns {{ root: string, why: "documents" | "local" | "existing" | "onedrive" }}
 */
function pickRoot(o) {
  const docs = o.documents ? win.join(o.documents, DOCS_DIR) : "";
  const local = o.localAppData ? win.join(o.localAppData, LOCAL_DIR) : "";
  if (local && o.exists(win.join(local, "install.json"))) return { root: local, why: "existing" };
  if (docs && o.exists(docs)) return { root: docs, why: "existing" };
  if (local && inOneDrive(o.documents, o.env)) return { root: local, why: "onedrive" };
  return docs ? { root: docs, why: "documents" } : { root: local, why: "local" };
}

/** @param {string[]} list */
function uniquePaths(list) {
  /** @type {string[]} */
  const out = [];
  for (const p of list) if (p && !out.some((q) => samePath(p, q))) out.push(p);
  return out;
}

/**
 * Every place RL Career Hub may be, best first. Nothing here touches the disk.
 * @param {{
 *   registry?: { name?: string, location?: string, icon?: string, uninstall?: string }[],
 *   installed?: string|null,
 *   env?: Record<string, string|undefined>,
 *   drives?: string[],
 *   processes?: string[],
 *   execPath?: string,
 *   documents?: string,
 * }} o
 *   registry: uninstall entries (HKCU/HKLM ...\Uninstall\*) whose DisplayName names RL Career Hub
 *   installed: the hub folder an earlier install wrote into install.json
 *   drives: roots of the fixed drives ("D:\")
 *   processes: paths of running "RL Career Hub.exe"
 *   execPath: the program running the installer (RL Career Hub.exe itself, when started by Install.bat)
 */
function hubCandidates(o) {
  const env = o.env || {};
  /** @type {string[]} */
  const out = [];
  const add = (/** @type {string|null|undefined} */ d) => {
    const f = folderOf(d);
    if (f) out.push(f);
  };
  for (const e of o.registry || []) {
    if (e && /RL\s*Career\s*Hub/i.test(String(e.name || ""))) {
      add(e.location);
      add(e.icon);
      add(e.uninstall);
    }
  }
  add(o.installed);
  if (env.LOCALAPPDATA) {
    add(win.join(env.LOCALAPPDATA, "Programs", "RL Career Hub"));
    add(win.join(env.LOCALAPPDATA, "Programs", "rl-career-hub"));
  }
  for (const pf of [env.ProgramFiles, env["ProgramFiles(x86)"], env.ProgramW6432]) if (pf) add(win.join(pf, "RL Career Hub"));
  for (const d of o.drives || []) {
    for (const sub of ["Program Files\\RL Career Hub", "Program Files (x86)\\RL Career Hub", "RL Career Hub", "Games\\RL Career Hub", "Spiele\\RL Career Hub"]) add(win.join(d, sub));
  }
  for (const p of o.processes || []) add(p);
  if (o.execPath && win.basename(o.execPath).toLowerCase() === HUB_EXE.toLowerCase()) add(o.execPath);
  // RLC Hub Addon Manager's own copy: a working hub, but it does not get the game's updates; last resort
  if (o.documents) add(win.join(o.documents, ADDON_MANAGER, "RL Career Hub"));
  return uniquePaths(out);
}

/**
 * BoostHub's own copy of the game (<install>\game, next to install.json) is never the hub: the installer
 * rewrites it, and its archive is ours.
 * @param {string} dir @param {(file: string) => boolean} exists
 */
function isOwnGameCopy(dir, exists) {
  return win.basename(dir.replace(/[\\/]+$/, "")).toLowerCase() === "game" && exists(win.join(win.dirname(dir.replace(/[\\/]+$/, "")), "install.json"));
}

/**
 * The first candidate that is a real RL Career Hub folder.
 * @param {string[]} candidates
 * @param {(dir: string) => boolean} isHub  has "RL Career Hub.exe" and resources\app.asar
 * @param {(dir: string) => boolean} [skip] e.g. BoostHub's own game copy
 * @returns {string|null}
 */
function pickHub(candidates, isHub, skip = () => false) {
  for (const c of candidates) if (c && !skip(c) && isHub(c)) return c;
  return null;
}

/** names other mod loaders give their backup of the untouched archive, best first */
const BACKUP_NAMES = ["app.asar.original", "app.asar.orig", "app.asar.bak", "app.asar.backup", "app.asar.clean", "app.asar.vanilla", "app.asar.unpatched", "app.asar.old"];

/**
 * Archives that may be an untouched copy of the game, best first, for a hub another mod has changed.
 * @param {{
 *   hub: string,
 *   hubResources?: string[],   file names in <hub>\resources
 *   addonManager?: { dir: string, resources: string[] }[],   Documents\RLC Hub Addon Manager\<folder>\resources and its file names
 *   ownCopy?: string|null,    <install>\game\resources\app.asar.original of an earlier BoostHub install
 * }} o
 * @returns {string[]}
 */
function cleanArchiveCandidates(o) {
  /** @type {string[]} */
  const out = [];
  const backups = (/** @type {string} */ dir, /** @type {string[]} */ names) => {
    const lower = names.map((n) => n.toLowerCase());
    for (const b of BACKUP_NAMES) {
      const i = lower.indexOf(b);
      if (i >= 0) out.push(win.join(dir, names[i]));
    }
    // any other "app.asar.<something>" (not our own temporary files)
    for (const n of names) {
      const l = n.toLowerCase();
      if (l.startsWith("app.asar.") && !BACKUP_NAMES.includes(l) && !/\.(tmp|new|part)$/.test(l)) out.push(win.join(dir, n));
    }
  };
  backups(win.join(o.hub, "resources"), o.hubResources || []);
  for (const am of o.addonManager || []) {
    backups(am.dir, am.resources);
    if (am.resources.some((n) => n.toLowerCase() === "app.asar")) out.push(win.join(am.dir, "app.asar"));
  }
  if (o.ownCopy) out.push(o.ownCopy);
  return uniquePaths(out);
}

/**
 * The untouched archive to build from: clean and the same game version as the hub (its other files are copied
 * from the hub, so they must match). With an unknown version ("?") any clean one goes.
 * @param {{ file: string, state: string, version: string }[]} found  modState() and gameVersion() of each candidate
 * @param {string} version the hub's version
 */
function pickCleanArchive(found, version) {
  for (const f of found) {
    if (!f || f.state !== "clean") continue;
    if (!version || version === "?" || f.version === version) return f;
  }
  return null;
}

/**
 * Process ids from `tasklist /FO CSV /NH`. Its other lines ("INFO: No tasks ...", in the Windows language) are
 * ignored. @param {string} text @param {string} image e.g. "RL Career Hub.exe"
 */
function parseTasklist(text, image) {
  /** @type {number[]} */
  const pids = [];
  for (const line of String(text || "").split(/\r?\n/)) {
    const m = /^"([^"]*)","(\d+)"/.exec(line.trim());
    if (m && m[1].toLowerCase() === image.toLowerCase()) pids.push(Number(m[2]));
  }
  return pids;
}

/**
 * Where BakkesMod keeps its plugins, best first: BakkesMod's own registry entry, then its usual folder.
 * @param {{ registry?: string|null, env?: Record<string, string|undefined> }} o
 */
function bakkesModCandidates(o) {
  const env = o.env || {};
  /** @type {string[]} */
  const out = [];
  const reg = String(o.registry || "").trim().replace(/^"|"$/g, "").replace(/[\\/]+$/, "");
  if (reg) out.push(reg);
  if (env.APPDATA) out.push(win.join(env.APPDATA, "bakkesmod", "bakkesmod"));
  return uniquePaths(out);
}

/** @param {string[]} candidates @param {(dir: string) => boolean} hasPlugins @returns {string|null} */
function pickBakkesModDir(candidates, hasPlugins) {
  for (const c of candidates) if (hasPlugins(c)) return c;
  return null;
}

/**
 * Should the installer put our BakkesMod plugin in? Not when the player turned the car-presets plugin off, or
 * its "Editor in Rocket League" setting: the hub would take it out again at its next start.
 * @param {any} plugins <data>\rlc-core\plugins.json  @param {any} settings <data>\rlc-core\settings.json
 */
function bakkesModWanted(plugins, settings) {
  if (plugins && plugins.enabled && plugins.enabled["car-presets"] === false) return false;
  const v = settings && settings.values && settings.values["car-presets"];
  return !(v && v.inGame === false);
}

/**
 * The environment for starting the game from the installer: without ELECTRON_RUN_AS_NODE (the installer itself
 * runs with it, and the game would start as plain Node) and without the installer's own variables.
 * @param {Record<string, string|undefined>} env
 */
function gameEnv(env) {
  /** @type {Record<string, string|undefined>} */
  const out = {};
  for (const [k, v] of Object.entries(env || {})) {
    if (/^(ELECTRON_RUN_AS_NODE|BOOSTHUB_LANG|BH_[A-Z_]+)$/i.test(k)) continue;
    out[k] = v;
  }
  return out;
}

/**
 * Built-in plugins that stay off on a new install even though the installer turns the others on. Empty: every
 * built-in plugin is safe for a new player (world-plus only acts on new careers and ships just a small corrections
 * pack). Put an id here, with the reason, if a plugin ever needs a choice the player should make first.
 * @type {string[]}
 */
const KEEP_OFF = [];

/**
 * The plugin switches a brand-new install starts with: every built-in plugin that is off by default ("defaultEnabled":
 * false) is turned on, so the player gets everything at once. Only for a data folder BoostHub has never run with
 * (no plugins.json yet): a player who turned a plugin off keeps it off, and an existing install is never changed.
 * @param {{ id?: string, defaultEnabled?: boolean }[]} manifests the built-in plugins' plugin.json
 * @returns {Record<string, boolean>} for plugins.json "enabled"
 */
function firstInstallEnabled(manifests) {
  /** @type {Record<string, boolean>} */
  const out = {};
  for (const m of manifests || []) {
    if (m && typeof m.id === "string" && m.id && m.defaultEnabled === false && !KEEP_OFF.includes(m.id)) out[m.id] = true;
  }
  return out;
}

module.exports = {
  DOCS_DIR,
  LOCAL_DIR,
  inOneDrive,
  pickRoot,
  HUB_EXE,
  RL_EXE,
  ADDON_MANAGER,
  BACKUP_NAMES,
  pickLang,
  folderOf,
  samePath,
  uniquePaths,
  hubCandidates,
  isOwnGameCopy,
  pickHub,
  cleanArchiveCandidates,
  pickCleanArchive,
  parseTasklist,
  bakkesModCandidates,
  pickBakkesModDir,
  bakkesModWanted,
  gameEnv,
  KEEP_OFF,
  firstInstallEnabled,
};
