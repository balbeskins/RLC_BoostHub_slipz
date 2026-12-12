#!/usr/bin/env node
// @ts-check
"use strict";

/**
 * Builds the release ZIP that players download: dist/RLC-BoostHub-v<version>.zip
 *
 *   node scripts/make-release.js [--dry-run] [--allow-dirty-dll]
 *
 * The ZIP holds one folder, RLC-BoostHub-v<version>/, with Install.bat, installer/, core/ and the documents, the
 * same layout as the repository, so Install.bat works from it as it does from a checkout: unpack, double-click
 * Install.bat, play. See docs/RELEASING.md.
 *
 * Before writing, it checks:
 *   - core/package.json and package.json have the same version,
 *   - every built-in plugin accepts that core version (its "core" range),
 *   - CHANGELOG.md mentions the version,
 *   - RLCareerCore.dll is there and newer than the BakkesMod sources (else build it: scripts\build-bakkesmod.cmd),
 *   - everything the one double-click install needs is there (INSTALL_NEEDS).
 * Batch and PowerShell files get Windows line ends (CRLF) in the ZIP, whatever the checkout has.
 * Problems stop the build; --allow-dirty-dll only lets an older DLL through.
 *
 * No dependencies: the ZIP is written with Node's zlib.
 */

const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");

const ROOT = path.resolve(__dirname, "..");
const semver = require(path.join(ROOT, "core", "kernel", "semver.js"));
const DLL = path.join(ROOT, "core", "plugins", "car-presets", "bakkesmod", "RLCareerCore.dll");

/** files and folders of the release, relative to the repository */
const INCLUDE = ["Install.bat", "LICENSE", "THIRD_PARTY_NOTICES.md", "README.md", "CHANGELOG.md", "FEATURES.md", "installer", "core"];
/** what Install.bat needs to install without asking anything (relative to the repository) */
const INSTALL_NEEDS = [
  "Install.bat",
  "installer/run.cmd",
  "installer/find-hub.ps1",
  "installer/install.js",
  "installer/lib.js",
  "installer/messages.js",
  "installer/asar.js",
  "installer/patch.js",
  "core/package.json",
  "core/boot/main.js",
  "core/plugins/car-presets/bm-install.js",
  "core/plugins/car-presets/bakkesmod/RLCareerCore.dll",
];
/** files that cmd.exe or PowerShell read: CRLF in the ZIP */
const CRLF = /\.(bat|cmd|ps1)$/i;
/** the folder and file name of the release */
const releaseName = (/** @type {string} */ version) => `RLC-BoostHub-v${version}`;
/** never shipped */
const SKIP = [/(^|\/)__pycache__(\/|$)/, /\.pyc$/, /(^|\/)test_[^/]*\.py$/, /\.log$/, /\.tmp$/, /\.bak$/, /(^|\/)\.DS_Store$/, /(^|\/)Thumbs\.db$/, /(^|\/)desktop\.ini$/i, /(^|\/)node_modules(\/|$)/, /(^|\/)\./];

function readJson(/** @type {string} */ file) {
  return JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
}

/** @returns {{ version: string, problems: string[], warnings: string[] }} */
function preflight(/** @type {{ allowDirtyDll?: boolean }} */ opts = {}) {
  const problems = /** @type {string[]} */ ([]);
  const warnings = /** @type {string[]} */ ([]);
  const version = readJson(path.join(ROOT, "core", "package.json")).version;
  const rootVersion = readJson(path.join(ROOT, "package.json")).version;
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) problems.push(`core/package.json: "${version}" is not a version like 0.2.0-beta.1`);
  if (rootVersion !== version) problems.push(`package.json has ${rootVersion}, core/package.json ${version}: bump both`);

  // a pre-release is lower than its release: core 0.1.0-beta.2 does NOT satisfy ">=0.1.0"
  const dir = path.join(ROOT, "core", "plugins");
  for (const id of fs.readdirSync(dir)) {
    const pj = path.join(dir, id, "plugin.json");
    if (!fs.existsSync(pj)) continue;
    const m = readJson(pj);
    if (m.core && !semver.satisfies(version, m.core)) problems.push(`built-in plugin "${id}" needs core ${m.core}; ${version} would stop it`);
    if (/[ßẞ]/.test(fs.readFileSync(pj, "utf8"))) warnings.push(`core/plugins/${id}/plugin.json contains "ß"`);
  }

  const changelog = fs.existsSync(path.join(ROOT, "CHANGELOG.md")) ? fs.readFileSync(path.join(ROOT, "CHANGELOG.md"), "utf8") : "";
  if (!changelog.includes(version)) problems.push(`CHANGELOG.md has no section for ${version}`);

  for (const rel of INSTALL_NEEDS) if (!fs.existsSync(path.join(ROOT, rel))) problems.push(`${rel} is missing: Install.bat needs it`);
  for (const rel of ["Install.bat", "installer/run.cmd", "installer/find-hub.ps1"]) {
    const file = path.join(ROOT, rel);
    // cmd.exe reads batch files in the console's code page: anything but ASCII comes out garbled
    if (fs.existsSync(file) && /[^\x00-\x7f]/.test(fs.readFileSync(file, "latin1"))) problems.push(`${rel} must be ASCII only`);
  }
  for (const f of fs.readdirSync(path.join(ROOT, "installer"))) {
    if (/\.js$/.test(f) && /[ßẞ]/.test(fs.readFileSync(path.join(ROOT, "installer", f), "utf8"))) warnings.push(`installer/${f} contains "ß"`);
  }

  if (!fs.existsSync(DLL)) problems.push(`${path.relative(ROOT, DLL)} is missing: build it with scripts\\build-bakkesmod.cmd`);
  else {
    const dllTime = fs.statSync(DLL).mtimeMs;
    const src = path.join(ROOT, "bakkesmod", "src");
    const newest = fs.existsSync(src) ? Math.max(...fs.readdirSync(src).map((f) => fs.statSync(path.join(src, f)).mtimeMs)) : 0;
    if (newest > dllTime) {
      const msg = "RLCareerCore.dll is older than the BakkesMod sources: build it again (scripts\\build-bakkesmod.cmd)";
      (opts.allowDirtyDll ? warnings : problems).push(msg);
    }
  }
  return { version, problems, warnings };
}

/** every file of the release: [path in the repo, path in the zip] */
function releaseFiles(/** @type {string} */ folder) {
  /** @type {[string, string][]} */
  const out = [];
  const add = (/** @type {string} */ rel) => {
    const unix = rel.split(path.sep).join("/");
    if (SKIP.some((re) => re.test(unix))) return;
    const full = path.join(ROOT, rel);
    const st = fs.statSync(full);
    if (st.isDirectory()) for (const f of fs.readdirSync(full).sort()) add(path.join(rel, f));
    else if (st.isFile()) out.push([full, `${folder}/${unix}`]);
  };
  for (const rel of INCLUDE) {
    if (!fs.existsSync(path.join(ROOT, rel))) throw new Error(`${rel} is missing`);
    add(rel);
  }
  return out;
}

// ------------------------------------------------------------------ a small ZIP writer (deflate, UTF-8 names)

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** The bytes of a file as they go into the ZIP: batch and PowerShell files with CRLF. @param {string} name @param {Buffer} data */
function zipData(name, data) {
  if (!CRLF.test(name)) return data;
  return Buffer.from(data.toString("latin1").replace(/\r?\n/g, "\r\n"), "latin1");
}

/** @param {Buffer} buf */
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** @param {Date} d */
function dosTime(d) {
  const year = Math.max(1980, d.getFullYear());
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

/**
 * @param {[string, string][]} files [source, name in the zip]
 * @param {string} target
 */
function writeZip(files, target) {
  if (files.length > 0xffff) throw new Error("too many files for a plain ZIP");
  const parts = [];
  const central = [];
  let offset = 0;
  for (const [src, name] of files) {
    const data = zipData(name, fs.readFileSync(src));
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const store = packed.length >= data.length;
    const body = store ? data : packed;
    const crc = crc32(data);
    const { time, date } = dosTime(fs.statSync(src).mtime);
    const nameBuf = Buffer.from(name, "utf8");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 names
    local.writeUInt16LE(store ? 0 : 8, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, nameBuf, body);

    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(0x0800, 8);
    c.writeUInt16LE(store ? 0 : 8, 10);
    c.writeUInt16LE(time, 12);
    c.writeUInt16LE(date, 14);
    c.writeUInt32LE(crc, 16);
    c.writeUInt32LE(body.length, 20);
    c.writeUInt32LE(data.length, 24);
    c.writeUInt16LE(nameBuf.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(c, nameBuf);
    offset += local.length + nameBuf.length + body.length;
  }
  const centralSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  if (offset + centralSize > 0xffffffff) throw new Error("the release is too big for a plain ZIP");
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = target + ".tmp";
  fs.writeFileSync(tmp, Buffer.concat([...parts, ...central, end]));
  fs.renameSync(tmp, target);
}

function main() {
  const args = process.argv.slice(2);
  const dry = args.includes("--dry-run");
  const { version, problems, warnings } = preflight({ allowDirtyDll: args.includes("--allow-dirty-dll") });
  for (const w of warnings) console.log(`! ${w}`);
  if (problems.length) {
    for (const p of problems) console.log(`x ${p}`);
    console.log("\nNo release built. Fix the points above (docs/RELEASING.md).");
    process.exit(1);
  }
  const tag = `v${version}`;
  const folder = releaseName(version);
  const files = releaseFiles(folder);
  if (dry) {
    for (const [, name] of files) console.log(name);
    console.log(`\n${files.length} files (dry run, nothing written)`);
    return;
  }
  const target = path.join(ROOT, "dist", `${folder}.zip`);
  writeZip(files, target);
  const sha = crypto.createHash("sha256").update(fs.readFileSync(target)).digest("hex");
  const mb = (fs.statSync(target).size / 1048576).toFixed(1);
  console.log(`Built ${path.relative(ROOT, target)} (${files.length} files, ${mb} MB)`);
  console.log(`SHA-256 ${sha}`);
  console.log(`Tag: ${tag}   (git tag ${tag} && git push origin ${tag}, then attach the ZIP to the GitHub release)`);
}

if (require.main === module) main();

module.exports = { preflight, releaseFiles, writeZip, crc32, zipData, releaseName, INSTALL_NEEDS };
