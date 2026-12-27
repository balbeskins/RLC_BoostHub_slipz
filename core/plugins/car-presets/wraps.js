"use strict";

/**
 * Decals of your own: the library on this PC (all careers share it).
 *
 *   decals\<id>\decal.json   { id, name, body, hash, at, made, from, layers }
 *   decals\<id>\decal.png    the picture as Rocket League gets it, 2048 x 2048: see-through is the car's own paint
 *   decals\<id>\share.webp   the same, small, for a friend's PC
 *   decals\<id>\thumb.png    for the lists
 *   decals\<id>\layers.json  what the editor drew (missing for a picture that was only uploaded)
 *   decals\friends\<hash>.png   decals friends wear in matches together; not in the lists
 *   decals\game\<hash>.rlw      a worn decal unpacked for Rocket League (bakkesmod/src/wraps.h), so the game does not
 *                               wait for that; the last few, made again when they are needed
 *
 * A preset names a decal by its id, which stays when the decal is painted on; `hash` is the picture itself: Rocket
 * League and friends go by it, so a changed decal is a new picture to them.
 *
 * No game access here: tested on its own (test/car-presets-wraps.test.js).
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const png = require("./png");
const { WRAP_ID } = require("./model");

const SIDE = 2048;
const MAX = 200;
const NAME_MAX = 32;
const FROM = ["editor", "upload", "reward"];
const MAX_LAYERS = 30 * 1024 * 1024;
const MAX_SHARE = 4 * 1024 * 1024;
const FRIENDS = 40;
const UNPACKED = 12; // 16 MB each

const hashOf = (buf) => crypto.createHash("sha256").update(buf).digest("hex").slice(0, 20);
const HASH = /^[a-f0-9]{20}$/;
const cleanName = (v) => String(v == null ? "" : v).replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, NAME_MAX);

/** a file written so nobody ever sees half of it */
function put(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}
/** is this what a canvas makes of a picture for the web ("RIFF….WEBP")? */
const isWebp = (b) => Buffer.isBuffer(b) && b.length > 16 && b.length <= MAX_SHARE && b.toString("latin1", 0, 4) === "RIFF" && b.toString("latin1", 8, 12) === "WEBP";

/** dir: the library's folder, or a function that says it (asked for when it is needed) */
function create({ dir, log = console, now = Date.now }) {
  const home = () => (typeof dir === "function" ? dir() : dir);
  const at = (id, name) => path.join(home(), id, name);
  /** @type {Map<string, any> | null} */ let all = null;

  function read(id) {
    try {
      const m = JSON.parse(fs.readFileSync(at(id, "decal.json"), "utf8"));
      if (!m || m.id !== id || !HASH.test(String(m.hash)) || !(Number(m.body) > 0) || !fs.existsSync(at(id, "decal.png"))) return null;
      return { id, name: cleanName(m.name) || "Decal", body: Number(m.body), hash: m.hash, at: Number(m.at) || 0, made: Number(m.made) || 0, from: FROM.includes(m.from) ? m.from : "upload", grant: typeof m.grant === "string" ? m.grant : undefined, layers: !!m.layers };
    } catch (e) {
      return null;
    }
  }
  function load() {
    if (all) return all;
    all = new Map();
    let names = [];
    try {
      names = fs.readdirSync(home()).filter((n) => WRAP_ID.test(n));
    } catch (e) {
      /* none yet */
    }
    for (const id of names) {
      const m = read(id);
      if (m) all.set(id, m);
      else log.warn(`decal ${id}: its files are damaged, it is not shown`);
    }
    return all;
  }
  /** the newest first */
  const list = () => [...load().values()].sort((a, b) => b.at - a.at || a.name.localeCompare(b.name));
  const get = (id) => load().get(String(id || "")) || null;

  /**
   * A new decal, or an old one painted on (`id`). picture: the PNG; share, thumb, layers: see above.
   * Throws when the picture is none Rocket League can take, or the library is full.
   */
  function save({ id, name, body, picture, share, thumb, layers, from, grant }) {
    const had = id ? get(id) : null;
    if (id && !had) throw new Error("gone");
    if (!had && load().size >= MAX) throw new Error("full");
    if (!(Number.isInteger(body) && body > 0)) throw new Error("no car");
    png.check(picture, SIDE);
    const key = had ? had.id : crypto.randomBytes(8).toString("hex");
    const label = cleanName(name) || (had && had.name) || "Decal";
    const file = png.withNote(picture, { v: 1, name: label, body });
    fs.mkdirSync(path.join(home(), key), { recursive: true });
    put(at(key, "decal.png"), file);
    if (isWebp(share)) put(at(key, "share.webp"), share);
    else fs.rmSync(at(key, "share.webp"), { force: true });
    if (thumb && png.size(thumb)) put(at(key, "thumb.png"), thumb);
    else fs.rmSync(at(key, "thumb.png"), { force: true });
    const text = layers ? JSON.stringify(layers) : "";
    const keep = !!text && text.length <= MAX_LAYERS;
    if (keep) put(at(key, "layers.json"), text);
    else fs.rmSync(at(key, "layers.json"), { force: true });
    const meta = { id: key, name: label, body, hash: hashOf(file), at: now(), made: had ? had.made : now(), from: had ? had.from : FROM.includes(from) ? from : "upload", layers: keep };
    if (had ? had.grant : grant) meta.grant = had ? had.grant : String(grant).slice(0, 80);
    put(at(key, "decal.json"), JSON.stringify(meta));
    load().set(key, meta);
    return meta;
  }
  function rename(id, name) {
    const m = get(id);
    const label = cleanName(name);
    if (!m || !label) return null;
    const next = { ...m, name: label };
    put(at(m.id, "decal.json"), JSON.stringify(next));
    load().set(m.id, next);
    return next;
  }
  function remove(id) {
    const m = get(id);
    if (!m) return false;
    fs.rmSync(path.join(home(), m.id), { recursive: true, force: true });
    load().delete(m.id);
    return true;
  }
  function layers(id) {
    const m = get(id);
    if (!m || !m.layers) return null;
    try {
      return JSON.parse(fs.readFileSync(at(m.id, "layers.json"), "utf8"));
    } catch (e) {
      return null;
    }
  }
  const file = (id, name) => {
    const m = get(id);
    const f = m && at(m.id, name);
    return f && fs.existsSync(f) ? f : null;
  };

  // ---- friends' decals

  const friendFile = (hash) => (HASH.test(String(hash)) ? path.join(home(), "friends", hash + ".png") : null);
  /** a friend's decal by its picture: ours when we have the same one, else what came */
  function byHash(hash) {
    for (const m of load().values()) if (m.hash === hash) return at(m.id, "decal.png");
    const f = friendFile(hash);
    return f && fs.existsSync(f) ? f : null;
  }
  /** a friend's decal, made a PNG by the window. It is kept under the friend's own hash: the picture went small and back */
  function keepFriend(hash, picture, small) {
    const f = friendFile(hash);
    if (!f) throw new Error("no hash");
    png.check(picture, SIDE);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    put(f, png.withNote(picture, null));
    if (isWebp(small)) put(f.replace(/png$/, "webp"), small);
    prune(path.dirname(f), ".webp", FRIENDS);
    prune(path.dirname(f), ".png", FRIENDS); // a friend's decal is asked for again when they wear it again
    return f;
  }

  /** a friend's decal as it came, to hand on to another friend */
  const friendSmall = (hash) => {
    const f = friendFile(hash);
    const w = f && f.replace(/png$/, "webp");
    return w && fs.existsSync(w) ? w : null;
  };
  /** a decal's picture (ours or a friend's) unpacked for Rocket League; null when there is no such picture */
  function unpacked(hash) {
    const from = byHash(hash);
    if (!from) return null;
    const box = path.join(home(), "game");
    const f = path.join(box, hash + ".rlw");
    try {
      if (fs.statSync(f).size === 12 + SIDE * SIDE * 4) return fs.utimesSync(f, new Date(), new Date()), f;
    } catch (e) {
      /* not made yet */
    }
    try {
      const head = Buffer.alloc(12);
      head.write("RLW1", 0, "latin1");
      head.writeUInt32LE(SIDE, 4);
      head.writeUInt32LE(SIDE, 8);
      const px = png.pixels(fs.readFileSync(from), SIDE);
      fs.mkdirSync(box, { recursive: true });
      put(f, Buffer.concat([head, px]));
      prune(box, ".rlw", UNPACKED);
      return f;
    } catch (e) {
      log.warn(`decal ${hash}: not made ready for Rocket League: ${(e && e.message) || e}`);
      return null;
    }
  }
  /** only the files used last stay */
  function prune(box, ext, keep) {
    const all = fs.readdirSync(box).filter((n) => n.endsWith(ext)).map((n) => path.join(box, n)).map((p) => ({ p, t: fs.statSync(p).mtimeMs }));
    for (const x of all.sort((a, b) => b.t - a.t).slice(keep)) {
      try {
        fs.rmSync(x.p, { force: true });
      } catch (e) {
        /* Rocket League reads it right now: next time */
      }
    }
  }

  return { list, get, save, rename, remove, layers, file, byHash, keepFriend, friendSmall, unpacked };
}

module.exports = { create, hashOf, isWebp, SIDE, MAX, HASH, MAX_SHARE };
