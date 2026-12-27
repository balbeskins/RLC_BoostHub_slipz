// @ts-check
"use strict";

/**
 * Plugins from a ZIP: look into it, put it in place, take one out again (the plugins page; core actions
 * "plugins.pick", "plugins.install", "plugins.remove" in boot/plugin-install.js).
 *
 * A ZIP is a stranger's file. Nothing of it is run or written before all of it was checked: one plugin with a valid
 * plugin.json, only plain files inside its own folder, nothing too big. The new folder is written beside the old one
 * and swapped at the end, so a plugin is there whole or not at all.
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { validateManifest } = require("./manifest");
const semver = require("./semver");
const { again } = require("./storage");

const LIMIT = { zip: 64 * 1024 * 1024, files: 2000, file: 48 * 1024 * 1024, all: 160 * 1024 * 1024 };
/** what no plugin needs: what Windows would run by itself, and code the page cannot say anything about (.node, .dll) */
const REFUSED = /\.(exe|com|scr|pif|msi|msp|msix|msixbundle|appx|appxbundle|bat|cmd|ps1|psm1|vbs|vbe|jse|wsf|wsh|hta|msc|jar|lnk|url|reg|cpl|sys|dll|ocx|node)$/i;
/** names Windows keeps for itself */
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i;
/** a manifest's id becomes a folder name */
const ID = /^[a-z0-9][a-z0-9.-]{0,62}[a-z0-9-]$/;

/** what the plugins page tells the player about the code, by what is in it */
const USES = [
  { id: "network", re: /(^|[^.\w$])fetch\s*\(|XMLHttpRequest|WebSocket\s*\(|require\(\s*["'](node:)?(https?|net|tls|dgram|http2)["']\s*\)/ },
  { id: "programs", re: /child_process/ },
  { id: "files", re: /require\(\s*["'](node:)?fs(\/promises)?["']\s*\)/ },
];

/** an error the page can show in the player's language @param {string} code @param {string} text */
const problem = (code, text) => Object.assign(new Error(text), { code });

/**
 * The files of a ZIP (stored or deflated; no encryption, no ZIP64).
 * @param {Buffer} buf
 * @returns {{ name: string, data: () => Buffer }[]}
 */
function readZip(buf) {
  const bad = (/** @type {string} */ why) => problem("zip", `not a ZIP file we can read: ${why}`);
  if (buf.length > LIMIT.zip) throw problem("big", "the ZIP is too big");
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      end = i;
      break;
    }
  }
  if (end < 0) throw bad("no list of files");
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  if (count === 0xffff || at === 0xffffffff) throw bad("ZIP64");
  if (count > LIMIT.files) throw problem("big", `more than ${LIMIT.files} files`);
  const out = [];
  let all = 0;
  for (let i = 0; i < count; i++) {
    if (at + 46 > buf.length || buf.readUInt32LE(at) !== 0x02014b50) throw bad("its list of files is damaged");
    const flags = buf.readUInt16LE(at + 8);
    const method = buf.readUInt16LE(at + 10);
    const packed = buf.readUInt32LE(at + 20);
    const size = buf.readUInt32LE(at + 24);
    const nameLen = buf.readUInt16LE(at + 28);
    const mode = buf.readUInt32LE(at + 38) >>> 16;
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLen).replace(/\\/g, "/");
    at += 46 + nameLen + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
    if (name.endsWith("/")) continue;
    if (flags & 1) throw bad("it has a password");
    if (method !== 0 && method !== 8) throw bad("a packing nobody uses for plugins");
    if ((mode & 0xf000) === 0xa000) throw problem("path", `"${name}" is a link`);
    all += size;
    if (size > LIMIT.file || all > LIMIT.all) throw problem("big", "too big when unpacked");
    out.push({
      name,
      data() {
        if (local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) throw bad(`"${name}" is damaged`);
        const from = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
        const raw = buf.subarray(from, from + packed);
        if (raw.length !== packed) throw bad(`"${name}" is cut off`);
        let data;
        try {
          // the size in the list is only a claim: never more than it, whatever the packed data turns into
          data = method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(1, size) }) : raw;
        } catch (e) {
          throw bad(`"${name}" cannot be unpacked`);
        }
        if (data.length !== size) throw bad(`"${name}" has another size than it says`);
        return data;
      },
    });
  }
  return out;
}

/** a path inside the plugin's folder, or an error @param {string} name */
function cleanPath(name) {
  const parts = name.split("/");
  if (!name || name.startsWith("/") || parts.some((p) => !p || p === "." || p === ".." || /[<>:"|?*\u0000-\u001f]/.test(p) || /[. ]$/.test(p) || RESERVED.test(p))) throw problem("path", `"${name.slice(0, 120)}" is not a file name for a plugin`);
  return parts.join("/");
}

/**
 * What is in a plugin's ZIP: checked, nothing written, nothing run.
 * @param {Buffer} buf
 * @param {{ coreVersion?: string }} [o]
 * @returns {{ manifest: any, warnings: string[], uses: string[], files: Map<string, Buffer> }}
 */
function openPlugin(buf, o = {}) {
  // what a Mac packs beside the files
  const list = readZip(buf).filter((f) => !/(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/i.test(f.name));
  const found = list.filter((f) => /(^|\/)plugin\.json$/.test(f.name)).sort((a, b) => a.name.split("/").length - b.name.split("/").length);
  if (!found.length) throw problem("none", "there is no plugin.json in it");
  const base = found[0].name.slice(0, -"plugin.json".length);
  if (found.some((f) => f !== found[0] && f.name.split("/").length === found[0].name.split("/").length)) throw problem("many", "there is more than one plugin in it");
  /** @type {Map<string, Buffer>} */
  const files = new Map();
  const seen = new Set();
  for (const f of list) {
    // a README beside the folder is no part of the plugin; a folder that leads out of it is nothing we take
    cleanPath(f.name);
    if (!f.name.startsWith(base)) continue;
    const rel = cleanPath(f.name.slice(base.length));
    if (REFUSED.test(rel)) throw problem("program", `it brings a program ("${rel}")`);
    if (seen.has(rel.toLowerCase())) throw problem("path", `"${rel}" is in it twice`);
    seen.add(rel.toLowerCase());
    files.set(rel, f.data());
  }
  let raw;
  try {
    raw = JSON.parse(String(files.get("plugin.json")).replace(/^\uFEFF/, ""));
  } catch (e) {
    throw problem("manifest", `plugin.json can't be read: ${/** @type {Error} */ (e).message}`);
  }
  const { manifest, errors, warnings } = validateManifest(raw);
  if (errors.length || !manifest || !ID.test(String(manifest.id)) || RESERVED.test(manifest.id)) throw problem("manifest", `plugin.json: ${errors.join("; ") || "no valid id"}`);
  for (const f of [manifest.main, ...manifest.renderer, ...manifest.styles, ...manifest.drillStyles, ...manifest.languages.map((/** @type {any} */ l) => l.file)].filter(Boolean)) {
    if (!files.has(path.posix.normalize(String(f).replace(/\\/g, "/")))) throw problem("manifest", `"${f}" is named in plugin.json but missing`);
  }
  if (o.coreVersion && !semver.satisfies(o.coreVersion, manifest.core)) throw problem("core", `needs BoostHub ${manifest.core}, this is ${o.coreVersion}`);
  const code = [...files].filter(([f]) => /\.(c|m)?js$/i.test(f)).map(([, b]) => b.toString("utf8"));
  return { manifest, warnings, uses: USES.filter((u) => code.some((c) => u.re.test(c))).map((u) => u.id), files };
}

/**
 * The folders of a plugin, by what its plugin.json says: one unpacked by hand often has another name ("stats-main").
 * @param {string} dir the plugins folder @param {string} id
 * @returns {string[]}
 */
function copiesOf(dir, id) {
  /** @type {string[]} */
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!ent.isDirectory() || /^[_.]/.test(ent.name)) continue;
    try {
      if (JSON.parse(fs.readFileSync(path.join(dir, ent.name, "plugin.json"), "utf8").replace(/^\uFEFF/, "")).id === id) out.push(path.join(dir, ent.name));
    } catch (e) {
      // no plugin, or one nobody can read
    }
  }
  return out;
}

/**
 * An install that was cut off (the PC went off between two steps) has put the old version aside and no new one in its
 * place: the old one comes back. Called before the plugins are read, and before the next install.
 * @param {string} dir the plugins folder
 * @returns {string[]} the ids that came back
 */
function restorePlugins(dir) {
  /** @type {string[]} */
  const back = [];
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch (e) {
    return back; // no folder yet
  }
  for (const name of names) {
    const id = name.startsWith("_old-") ? name.slice("_old-".length) : "";
    if (!ID.test(id) || fs.existsSync(path.join(dir, id)) || !fs.existsSync(path.join(dir, name, "plugin.json"))) continue;
    if (copiesOf(dir, id).length) continue;
    try {
      again(() => fs.renameSync(path.join(dir, name), path.join(dir, id)));
      back.push(id);
    } catch (e) {
      // still held by another program: the next start tries again
    }
  }
  return back;
}

/**
 * Put a checked plugin in place; one that is there already is replaced, whatever its folder is called.
 * @param {string} dir the plugins folder @param {{ manifest: any, files: Map<string, Buffer> }} plugin
 * @param {(folder: string) => any} [drop] takes the replaced folders away (the recycle bin); without it they are deleted
 * @returns {string} its folder
 */
function putPlugin(dir, plugin, drop) {
  const id = String(plugin.manifest.id);
  if (!ID.test(id)) throw problem("manifest", "no valid id");
  const to = path.join(dir, id);
  // (folders that start with "_" are never read as plugins)
  const next = path.join(dir, `_new-${id}`);
  const old = path.join(dir, `_old-${id}`);
  fs.mkdirSync(dir, { recursive: true });
  restorePlugins(dir);
  again(() => fs.rmSync(next, { recursive: true, force: true }));
  again(() => fs.rmSync(old, { recursive: true, force: true }));
  /** the folders put aside, where they were and where they are @type {[string, string][]} */
  const aside = [];
  try {
    for (const [rel, data] of plugin.files) {
      const file = path.join(next, ...rel.split("/"));
      if (!path.resolve(file).startsWith(path.resolve(next) + path.sep)) throw problem("path", `"${rel}" leads out of the folder`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
    }
    // every folder this plugin has; the one that runs now is the first, as the plugins are read (kernel/plugins.js)
    const there = copiesOf(dir, id).sort((a, b) => path.basename(a).localeCompare(path.basename(b)));
    if (fs.existsSync(to) && !there.some((d) => d.toLowerCase() === to.toLowerCase())) there.push(to);
    try {
      for (const from of there) {
        let away = old;
        for (let n = 2; fs.existsSync(away); n++) away = `${old}~${n}`;
        again(() => fs.renameSync(from, away));
        aside.push([from, away]);
      }
      again(() => fs.renameSync(next, to));
    } catch (e) {
      for (const [from, away] of aside.reverse()) again(() => fs.renameSync(away, from), 8);
      throw e;
    }
  } finally {
    fs.rmSync(next, { recursive: true, force: true });
  }
  for (const [, away] of aside) {
    try {
      if (drop) drop(away);
      else fs.rmSync(away, { recursive: true, force: true });
    } catch (e) {
      // a file of the old version is still open: the folder is not read, and goes with the next install
    }
  }
  return to;
}

module.exports = { readZip, openPlugin, putPlugin, copiesOf, restorePlugins, LIMIT };
