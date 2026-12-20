"use strict";

/**
 * Pictures of the packs (logos, photos) in the game.
 *
 * The game shows the pictures of its own world editor through "art keys": a club logo "custom:<key>" and a
 * custom player's photo "<key>" are the file <key>.png in its art folder (worlds().artFile(key)), which
 * worlds().materialize({ key: "data:image/png;base64,..." }) writes. Pack pictures go the same way, so the game
 * shows them everywhere it shows world-editor pictures, without any change to its window code.
 *
 * Keys are stable (made from the pack id and the file's path), so a career finds its pictures again after a
 * restart; pictures that are missing on disk are written again when a career loads. Nothing goes into the save.
 */

const fs = require("fs");
const path = require("path");
const { artKey } = require("./util");

const MAX_SIDE = 256;
const PER_TICK = 12;

const keyFor = (packId, rel) => artKey("world-plus", packId, String(rel).replace(/\\/g, "/"));
const PLACEHOLDER = { logo: artKey("world-plus", "placeholder", "org-placeholder.png"), silhouette: artKey("world-plus", "placeholder", "player-silhouette.png") };

class ArtBank {
  /**
   * @param {{ worlds: () => any, nativeImage?: any, log?: any, placeholders?: { logo?: string, silhouette?: string } }} deps
   *   worlds: the game's world store (materialize, artFile); nativeImage: Electron's, to turn JPEG into PNG and shrink
   */
  constructor(deps) {
    this.deps = deps;
    /** key -> absolute file */
    this.files = new Map();
    /** keys written (or found on disk) in this session */
    this.done = new Set();
    this.queue = [];
    this.timer = null;
    /** key -> crest spec (lib/crest.js): pictures drawn by the game window, not read from a file */
    this.crests = new Map();
    /** crests asked from the window and not written yet: key -> time asked */
    this.drawing = new Map();
    const ph = deps.placeholders || {};
    if (ph.logo) this.files.set(PLACEHOLDER.logo, ph.logo);
    if (ph.silhouette) this.files.set(PLACEHOLDER.silhouette, ph.silhouette);
  }

  /** the key of a pack picture (and remember where its file is) */
  register(entry, rel) {
    if (!entry || !entry.pack || !entry.assetDir || !rel) return null;
    const key = keyFor(entry.pack.manifest.id, rel);
    this.files.set(key, path.join(entry.assetDir, rel));
    return key;
  }

  knows(key) {
    return this.files.has(key) || this.crests.has(key);
  }

  /** a crest to draw for this key (its picture is made by the game window: deps.draw) */
  registerCrest(key, spec) {
    if (key && spec) this.crests.set(key, spec);
    return key;
  }

  /** a crest the window drew: { key, url } (a PNG data URL); false when it is not one we asked for */
  crestDrawn(key, url) {
    if (!this.crests.has(key) || typeof url !== "string" || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(url) || url.length > 600000) return false;
    this.drawing.delete(key);
    let store = null;
    try {
      store = this.deps.worlds();
    } catch (e) {
      store = null;
    }
    if (!store || typeof store.materialize !== "function") return false;
    store.materialize({ [key]: url });
    this.done.add(key);
    return true;
  }

  /** write these keys' pictures to the game's art folder, a few at a time (the window stays smooth) */
  ensure(keys) {
    for (const k of keys || []) if (k && (this.files.has(k) || this.crests.has(k)) && !this.done.has(k)) this.queue.push(k);
    if (!this.timer && this.queue.length) this.timer = setTimeout(() => this._tick(), 0);
  }

  /** every key of a world (logos "custom:<key>", photos "custom:<key>") or of a career (logos, customPhoto) */
  static keysOf(real, state) {
    const keys = new Set();
    const strip = (s) => (typeof s === "string" ? s.replace(/^custom:/, "") : null);
    for (const r of (real && real.regions) || []) {
      for (const t of r.teams || []) {
        if (typeof t.logo === "string" && t.logo.startsWith("custom:")) keys.add(strip(t.logo));
        for (const p of t.players || []) if (p && typeof p.photo === "string" && p.photo.startsWith("custom:")) keys.add(strip(p.photo));
      }
    }
    for (const p of (real && real.customFreeAgents) || []) if (p && typeof p.photo === "string" && p.photo.startsWith("custom:")) keys.add(strip(p.photo));
    for (const t of (state && state.teams) || []) if (t && typeof t.logo === "string" && t.logo.startsWith("custom:")) keys.add(strip(t.logo));
    for (const p of (state && state.players) || []) if (p && p.customPhoto) keys.add(strip(p.customPhoto));
    return [...keys].filter(Boolean);
  }

  _tick() {
    this.timer = null;
    let store = null;
    try {
      store = this.deps.worlds();
    } catch (e) {
      store = null;
    }
    if (!store || typeof store.materialize !== "function") {
      if (this.deps.log) this.deps.log.warn("the game's picture store (worlds) was not found: pack pictures are not shown");
      this.queue = [];
      return;
    }
    let n = 0;
    const toDraw = [];
    while (this.queue.length && n < PER_TICK) {
      const key = this.queue.shift();
      if (this.done.has(key)) continue;
      if (this.crests.has(key)) {
        // a crest: on disk already, else the window draws it (asked again after a minute without an answer)
        try {
          const target = typeof store.artFile === "function" ? store.artFile(key) : null;
          if (target && fs.existsSync(target)) {
            this.done.add(key);
            continue;
          }
        } catch (e) {
          /* drawn again */
        }
        const asked = this.drawing.get(key);
        if (!asked || Date.now() - asked > 60000) {
          this.drawing.set(key, Date.now());
          toDraw.push({ key, spec: this.crests.get(key) });
        }
        continue;
      }
      this.done.add(key);
      try {
        const target = typeof store.artFile === "function" ? store.artFile(key) : null;
        if (target && fs.existsSync(target)) continue;
        const url = this.dataUrl(this.files.get(key));
        if (url) {
          store.materialize({ [key]: url });
          n++;
        }
      } catch (e) {
        if (this.deps.log) this.deps.log.debug(`picture ${key}: ${e.message}`);
      }
    }
    if (toDraw.length && typeof this.deps.draw === "function") {
      try {
        this.deps.draw(toDraw);
      } catch (e) {
        if (this.deps.log) this.deps.log.debug(`crests: ${e.message}`);
      }
    }
    if (this.queue.length) this.timer = setTimeout(() => this._tick(), 30);
  }

  /** a PNG data URL of a picture file, at most 256 px on its longest side */
  dataUrl(file) {
    if (!file || !fs.existsSync(file)) return null;
    const ni = this.deps.nativeImage;
    if (ni) {
      let img = ni.createFromPath(file);
      if (!img || img.isEmpty()) return null;
      const size = img.getSize();
      if (size.width > MAX_SIDE || size.height > MAX_SIDE) {
        img = size.width >= size.height ? img.resize({ width: MAX_SIDE, quality: "best" }) : img.resize({ height: MAX_SIDE, quality: "best" });
      }
      return "data:image/png;base64," + img.toPNG().toString("base64");
    }
    // without Electron (tests): PNG files only, as they are
    const buf = fs.readFileSync(file);
    if (buf.length < 8 || buf.readUInt32BE(0) !== 0x89504e47) return null;
    return "data:image/png;base64," + buf.toString("base64");
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.queue = [];
  }
}

module.exports = { ArtBank, keyFor, PLACEHOLDER };
