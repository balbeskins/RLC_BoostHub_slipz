// @ts-check
"use strict";

/**
 * BoostHub's update packages: shared by the release builder (scripts/make-release.js), the updater (self-update.js)
 * and the step that puts an update in place at start (apply-update.js). No dependencies but Node's own.
 *
 * A release has, besides the ZIP, an update manifest (boosthub-update.json) and one package per part:
 *   system      core/ without its plugins and pictures (kernel, window code, boot, data)
 *   assets      core/assets (the pictures)
 *   installer   installer/ (repair and the hub update)
 *   plugin:<id> core/plugins/<id>, one per built-in plugin
 * The manifest names every file of every package with its SHA-256, so the updater compares file by file and
 * downloads only the packages in which something changed, and writes only the files that changed.
 *
 * A package file: gzip of [4 bytes: length of the header, big-endian][header JSON][the files' bytes, one after
 * the other]. Header: { format: 1, id, files: [{ path, size, sha256 }] }. Paths are relative to the install
 * folder, with "/".
 */

const zlib = require("zlib");
const crypto = require("crypto");

const FORMAT = 1;
/** the asset name of the manifest in a GitHub release */
const MANIFEST_NAME = "boosthub-update.json";
/** in core/: every file the release put into the install, for removing files a later release no longer has */
const RELEASE_FILES = "core/release-files.json";

/** @param {Buffer|string} data */
const sha256 = (data) => crypto.createHash("sha256").update(data).digest("hex");

/** Which package a file belongs to ("core/plugins/ranked/main.js" -> "plugin:ranked"); null: none. @param {string} rel */
function packageOf(rel) {
  const p = String(rel).replace(/\\/g, "/");
  if (p.startsWith("installer/")) return "installer";
  const m = /^core\/plugins\/([^/]+)\//.exec(p);
  if (m) return `plugin:${m[1]}`;
  if (p.startsWith("core/assets/")) return "assets";
  if (p.startsWith("core/")) return "system";
  return null;
}

/** The asset name of a package: "plugin:ranked" -> "bh-plugin-ranked.pkg". @param {string} id */
const packageFile = (id) => `bh-${String(id).replace(/[^A-Za-z0-9._-]+/g, "-")}.pkg`;

/** May the updater write or remove this path? Only inside core/ and installer/, never outside the install. @param {string} rel */
function safePath(rel) {
  const p = String(rel || "");
  if (!p || p.includes("\\") || p.includes("\0") || /^[A-Za-z]:/.test(p) || p.startsWith("/")) return false;
  if (p.split("/").some((part) => part === ".." || part === "." || part === "")) return false;
  return packageOf(p) !== null;
}

/**
 * Pack files into one package. @param {string} id @param {{ path: string, data: Buffer }[]} files
 * @returns {{ buffer: Buffer, files: { path: string, size: number, sha256: string }[] }}
 */
function pack(id, files) {
  const list = files.map((f) => ({ path: f.path, size: f.data.length, sha256: sha256(f.data) }));
  const header = Buffer.from(JSON.stringify({ format: FORMAT, id, files: list }), "utf8");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(header.length, 0);
  const raw = Buffer.concat([len, header, ...files.map((f) => f.data)]);
  return { buffer: zlib.gzipSync(raw, { level: 9 }), files: list };
}

/**
 * Unpack a package and check every file against its header. Throws when anything does not fit.
 * @param {Buffer} buffer @returns {{ id: string, files: { path: string, data: Buffer, sha256: string }[] }}
 */
function unpack(buffer) {
  const raw = zlib.gunzipSync(buffer);
  if (raw.length < 4) throw new Error("package too short");
  const hl = raw.readUInt32BE(0);
  if (hl <= 0 || 4 + hl > raw.length) throw new Error("package header broken");
  const header = JSON.parse(raw.subarray(4, 4 + hl).toString("utf8"));
  if (!header || header.format !== FORMAT || !Array.isArray(header.files)) throw new Error("unknown package format");
  let at = 4 + hl;
  const files = [];
  for (const f of header.files) {
    const size = Number(f.size);
    if (!Number.isInteger(size) || size < 0 || at + size > raw.length) throw new Error(`package broken at ${f.path}`);
    const data = raw.subarray(at, at + size);
    at += size;
    if (sha256(data) !== f.sha256) throw new Error(`package file damaged: ${f.path}`);
    if (!safePath(f.path)) throw new Error(`package path refused: ${f.path}`);
    files.push({ path: f.path, data, sha256: f.sha256 });
  }
  if (at !== raw.length) throw new Error("package has extra bytes");
  return { id: String(header.id || ""), files };
}

/**
 * What an update has to do on this install.
 * @param {any} manifest the release's boosthub-update.json
 * @param {(rel: string) => string|null} localSha the SHA-256 of an installed file, null when it is not there
 * @param {string[]|null} installedFiles the files the installed release put in (core/release-files.json), null: unknown
 * @returns {{ packages: any[], write: { path: string, sha256: string, size: number, package: string }[], remove: string[], bytes: number }}
 */
function plan(manifest, localSha, installedFiles) {
  const packages = [];
  const write = [];
  const all = new Set();
  for (const pkg of (manifest && manifest.packages) || []) {
    const changed = [];
    for (const f of pkg.files || []) {
      if (!safePath(f.path)) throw new Error(`manifest path refused: ${f.path}`);
      all.add(f.path);
      if (localSha(f.path) !== f.sha256) changed.push({ path: f.path, sha256: f.sha256, size: Number(f.size) || 0, package: pkg.id });
    }
    if (changed.length) {
      packages.push(pkg);
      write.push(...changed);
    }
  }
  // a file the installed release had and this one has not: gone (only what a release put there, never a player's file)
  const remove = (installedFiles || []).filter((p) => safePath(p) && !all.has(p) && p !== RELEASE_FILES && localSha(p) !== null);
  const bytes = packages.reduce((n, p) => n + (Number(p.size) || 0), 0);
  return { packages, write, remove, bytes };
}

module.exports = { FORMAT, MANIFEST_NAME, RELEASE_FILES, sha256, packageOf, packageFile, safePath, pack, unpack, plan };
