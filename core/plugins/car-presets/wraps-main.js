"use strict";

/**
 * Decals of your own, the main part: the library (wraps.js) for the window, and what a car wears of it on its way to
 * our plugin in Rocket League. A decal travels with the look it belongs to: { hash, file, body } per team.
 *
 * The service "car-decals" is for the rest of BoostHub: grant() puts a decal somebody earned into the library (a
 * season's reward), once.
 */

const fs = require("fs");
const path = require("path");
const wraps = require("./wraps");
const png = require("./png");
const model = require("./model");

const PNG_URL = /^data:image\/png;base64,/;
const WEBP_URL = /^data:image\/webp;base64,/;
const bytes = (url, re) => (typeof url === "string" && re.test(url) ? Buffer.from(url.slice(url.indexOf(",") + 1), "base64") : null);
const dataUrl = (file, mime) => {
  try {
    return `data:${mime};base64,` + fs.readFileSync(file).toString("base64");
  } catch (e) {
    return null;
  }
};

module.exports = function wrapsMain(ctx, api) {
  const lib = wraps.create({ dir: () => path.join(ctx.filesDir, "decals"), log: ctx.log });

  const shown = (m) => {
    const f = lib.file(m.id, "thumb.png");
    return { id: m.id, name: m.name, body: m.body, at: m.at, from: m.from, layers: m.layers, thumb: f ? dataUrl(f, "image/png") : null };
  };
  const list = () => lib.list().map(shown);
  const told = () => {
    try {
      ctx.ui.push("presets", { kind: "decals", list: list() });
    } catch (e) {
      ctx.log.warn("the window was not told about the decals:", e);
    }
    api.changed();
  };

  /** a decal for our plugin in Rocket League, or null when it is gone */
  function forGame(id) {
    const m = lib.get(id);
    const file = m && lib.unpacked(m.hash);
    return file ? { hash: m.hash, file, body: m.body } : null;
  }
  /** is this decal there, and made for this car? */
  const fits = (id, body) => {
    const m = lib.get(id);
    return !!m && m.body === Number(body);
  };
  /** decals by their ids, { blue, orange }, as the plugin takes them; null for none */
  function refs(ids) {
    const blue = ids && ids.blue ? forGame(ids.blue) : null;
    const orange = ids && ids.orange ? forGame(ids.orange) : null;
    return blue || orange ? { blue, orange } : null;
  }
  /** what a preset wears of its own on both teams, whatever car it is on (the plugin looks at that) */
  const ofPreset = (preset) => refs({ blue: model.wrapOf(preset, "blue"), orange: model.wrapOf(preset, "orange") });

  const both = { duringMatch: true };
  ctx.actions.register("decals", () => ({ list: list(), max: wraps.MAX, side: wraps.SIDE }), both);
  ctx.actions.register("decal", (p) => {
    const m = lib.get(p && p.id);
    if (!m) return null;
    return { ...shown(m), layersData: lib.layers(m.id), picture: dataUrl(lib.file(m.id, "decal.png"), "image/png") };
  }, both);
  /** its picture for the 3D car of the garage: the small copy, or the picture itself */
  ctx.actions.register("decalPicture", (p) => {
    const m = lib.get(p && p.id);
    const f = m && lib.file(m.id, "share.webp");
    return m ? { hash: m.hash, url: f ? dataUrl(f, "image/webp") : dataUrl(lib.file(m.id, "decal.png"), "image/png") } : null;
  }, both);
  ctx.actions.register("decalSave", (p) => {
    const picture = bytes(p && p.picture, PNG_URL);
    if (!picture) return { ok: false, error: "picture" };
    try {
      const m = lib.save({ id: p.id || null, name: p.name, body: Math.floor(Number(p.body)), picture, share: bytes(p.share, WEBP_URL), thumb: bytes(p.thumb, PNG_URL), layers: p.layers && typeof p.layers === "object" ? p.layers : null, from: p.from === "editor" ? "editor" : "upload" });
      ctx.log.info(`decal "${m.name}" saved (${Math.round(picture.length / 1024)} KB, car ${m.body})`);
      told();
      return { ok: true, decal: shown(m), layersLost: !!p.layers && !m.layers };
    } catch (e) {
      const why = String((e && e.message) || e);
      ctx.log.warn("decal not saved: " + why);
      return { ok: false, error: ["full", "gone"].includes(why) ? why : "picture" };
    }
  }, both);
  ctx.actions.register("decalRename", (p) => {
    const m = lib.rename(p && p.id, p && p.name);
    if (m) told();
    return { ok: !!m };
  }, both);
  ctx.actions.register("decalRemove", (p) => {
    const ok = lib.remove(p && p.id);
    if (ok) {
      api.dropWrap(p.id);
      told();
    }
    return { ok };
  });
  /** which car a picture file is made for, when it is a decal somebody handed on ({ name, body }), or null */
  ctx.actions.register("decalNote", (p) => {
    const b = bytes(p && p.picture, PNG_URL);
    const n = b && png.note(b);
    return n && Number(n.body) > 0 ? { name: String(n.name || "").slice(0, 32), body: Number(n.body) } : null;
  }, both);
  /** a file for the player: a decal to hand on ({ id }), or a picture the window made ({ picture, name }: the template) */
  ctx.actions.register("decalExport", async (p) => {
    const m = p && p.id ? lib.get(p.id) : null;
    const text = p && typeof p.text === "string" ? Buffer.from(p.text.slice(0, 20000), "utf8") : null;
    const data = m ? fs.readFileSync(lib.file(m.id, "decal.png")) : text || bytes(p && p.picture, PNG_URL);
    if (!data) return { ok: false };
    const ext = text ? "txt" : "png";
    const name = String((m ? m.name : p.name) || "decal").replace(/[<>:"/\\|?*\x00-\x1f]+/g, " ").trim().slice(0, 60) || "decal";
    const { app, dialog } = require("electron");
    const r = await dialog.showSaveDialog({ defaultPath: path.join(app.getPath("downloads"), `${name}.${ext}`), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    if (!r || r.canceled || !r.filePath) return { ok: false, canceled: true };
    fs.writeFileSync(r.filePath, data);
    return { ok: true, file: path.basename(r.filePath) };
  }, both);

  // ---- friends (the coop plugin carries it): what they wear, and the pictures that are not here yet

  /** window-made pictures of friends' decals: hash -> done(file | null) */
  const waiting = new Map();
  ctx.actions.register("decalFriend", (p) => {
    const done = waiting.get(p && p.hash);
    if (!done) return { ok: false };
    let file = null;
    try {
      const b = bytes(p.picture, PNG_URL);
      if (b) file = lib.keepFriend(p.hash, b, done.small);
    } catch (e) {
      ctx.log.warn("a friend's decal is no picture: " + ((e && e.message) || e));
    }
    done(file);
    return { ok: !!file };
  }, both);
  /** the small picture of a friend's decal as Rocket League needs it: the window makes it (a canvas) */
  function takeFriend(hash, small) {
    const have = lib.byHash(hash);
    if (have) return Promise.resolve(have);
    if (!wraps.HASH.test(String(hash)) || !wraps.isWebp(small)) return Promise.resolve(null);
    return new Promise((resolve) => {
      const done = (file) => {
        clearTimeout(timer);
        waiting.delete(hash);
        resolve(file);
      };
      done.small = small; // goes on to the other friends as it came
      const timer = setTimeout(() => done(null), 20000);
      if (timer.unref) timer.unref();
      waiting.set(hash, done);
      ctx.ui.push("presets", { kind: "friend-decal", hash, picture: "data:image/webp;base64," + small.toString("base64"), side: wraps.SIDE });
    });
  }
  /** the small picture of one of our decals, or of a friend's, for another friend's PC */
  function small(hash) {
    const m = lib.list().find((x) => x.hash === hash);
    const f = (m && lib.file(m.id, "share.webp")) || lib.friendSmall(hash);
    return f ? fs.readFileSync(f) : null;
  }

  if (ctx.services && typeof ctx.services.provide === "function") {
    ctx.services.provide("car-decals", {
      list: () => lib.list(),
      /** for the people you play with (the coop plugin): the small copy of one of yours, a picture by its hash, one of theirs */
      small,
      fileOf: lib.unpacked,
      take: takeFriend,
      /** a decal somebody earned: { key, name, body, picture: Buffer (PNG, 2048 x 2048) }. The same key comes once. */
      grant({ key, name, body, picture, share, thumb }) {
        const had = lib.list().find((m) => m.grant === key);
        if (had) return had;
        const m = lib.save({ name, body, picture, share, thumb, from: "reward", grant: key });
        told();
        return m;
      },
    });
  }

  return { lib, list, ofPreset, refs, fits, forGame, takeFriend, small, byHash: lib.byHash };
};
