// @ts-check
"use strict";

/**
 * Reads and writes Electron .asar archives (the format the game ships its code in).
 *
 * Layout: [8 bytes: size pickle][header pickle: 4 bytes payload size, 4 bytes string length, JSON, padding][files...]
 * Each file entry in the JSON header has { size, offset (string, relative to the end of the header) }.
 * Changed files get a fresh integrity block, the way Electron writes it.
 */

let fs;
try {
  // inside Electron, "original-fs" sees .asar files as plain files
  fs = require("original-fs");
} catch (e) {
  fs = require("fs");
}
const crypto = require("crypto");

const BLOCK = 4 * 1024 * 1024;

/** @param {string} file */
function readArchive(file) {
  const fd = fs.openSync(file, "r");
  try {
    const head = Buffer.alloc(16);
    fs.readSync(fd, head, 0, 16, 0);
    const headerPickleSize = head.readUInt32LE(4);
    const jsonSize = head.readUInt32LE(12);
    const json = Buffer.alloc(jsonSize);
    fs.readSync(fd, json, 0, jsonSize, 16);
    return { file, header: JSON.parse(json.toString("utf8")), base: 8 + headerPickleSize };
  } finally {
    fs.closeSync(fd);
  }
}

/** @param {any} archive @param {string} name e.g. "engine/league.js" */
function entry(archive, name) {
  let node = archive.header;
  for (const part of name.split("/")) {
    if (!node.files || !node.files[part]) return null;
    node = node.files[part];
  }
  return node;
}

/** @param {any} archive @param {string} name @returns {Buffer|null} */
function readFile(archive, name) {
  const e = entry(archive, name);
  if (!e || e.files || e.unpacked || e.link) return null;
  const buf = Buffer.alloc(e.size);
  const fd = fs.openSync(archive.file, "r");
  try {
    fs.readSync(fd, buf, 0, e.size, archive.base + Number(e.offset));
  } finally {
    fs.closeSync(fd);
  }
  return buf;
}

/** @param {Buffer} buf */
function integrity(buf) {
  const blocks = [];
  for (let i = 0; i < buf.length; i += BLOCK) blocks.push(crypto.createHash("sha256").update(buf.subarray(i, i + BLOCK)).digest("hex"));
  if (!blocks.length) blocks.push(crypto.createHash("sha256").update(Buffer.alloc(0)).digest("hex"));
  return { algorithm: "SHA256", hash: crypto.createHash("sha256").update(buf).digest("hex"), blockSize: BLOCK, blocks };
}

/**
 * Write a copy of `archive` to `out`, with some files replaced or added.
 * @param {any} archive
 * @param {Map<string, Buffer>} changes path -> new content
 * @param {string} out
 */
function writeArchive(archive, changes, out) {
  const header = JSON.parse(JSON.stringify(archive.header));
  for (const name of changes.keys()) {
    const parts = name.split("/");
    let node = header;
    for (const p of parts.slice(0, -1)) {
      node.files[p] = node.files[p] || { files: {} };
      node = node.files[p];
    }
    const leaf = parts[parts.length - 1];
    if (!node.files[leaf]) node.files[leaf] = { size: 0, offset: "0" };
  }

  /** @type {({ buf: Buffer } | { from: number, size: number })[]} */
  const chunks = [];
  let offset = 0;
  (function walk(node, prefix) {
    for (const name of Object.keys(node.files)) {
      const e = node.files[name];
      const full = prefix ? `${prefix}/${name}` : name;
      if (e.files) {
        walk(e, full);
        continue;
      }
      if (e.unpacked || e.link) continue;
      const changed = changes.get(full);
      if (changed) {
        chunks.push({ buf: changed });
        e.size = changed.length;
        e.integrity = integrity(changed);
      } else {
        chunks.push({ from: archive.base + Number(e.offset), size: e.size });
      }
      e.offset = String(offset);
      offset += e.size;
    }
  })(header, "");

  const json = Buffer.from(JSON.stringify(header), "utf8");
  const pad = (4 - (json.length % 4)) % 4;
  const headerPickle = Buffer.alloc(8 + json.length + pad);
  headerPickle.writeUInt32LE(4 + json.length + pad, 0);
  headerPickle.writeUInt32LE(json.length, 4);
  json.copy(headerPickle, 8);
  const sizePickle = Buffer.alloc(8);
  sizePickle.writeUInt32LE(4, 0);
  sizePickle.writeUInt32LE(headerPickle.length, 4);

  const tmp = out + ".tmp";
  const outFd = fs.openSync(tmp, "w");
  const inFd = fs.openSync(archive.file, "r");
  try {
    fs.writeSync(outFd, sizePickle);
    fs.writeSync(outFd, headerPickle);
    const copyBuf = Buffer.alloc(8 * 1024 * 1024);
    for (const c of chunks) {
      if ("buf" in c) {
        fs.writeSync(outFd, c.buf);
        continue;
      }
      let left = c.size;
      let pos = c.from;
      while (left > 0) {
        const n = fs.readSync(inFd, copyBuf, 0, Math.min(copyBuf.length, left), pos);
        if (n <= 0) throw new Error("unexpected end of the archive");
        fs.writeSync(outFd, copyBuf, 0, n);
        left -= n;
        pos += n;
      }
    }
  } finally {
    fs.closeSync(outFd);
    fs.closeSync(inFd);
  }
  fs.renameSync(tmp, out);
}

module.exports = { readArchive, readFile, writeArchive, entry, integrity, fs };
