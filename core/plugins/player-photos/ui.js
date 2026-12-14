// @ts-check
"use strict";

/**
 * Player photos (window).
 *
 *   hub:photoOf           the game's one way to a player's photo (its faces, the profile, the cards all ask it):
 *                         the user's own picture first, then the game's photo, then our pack's (model.js photoFor)
 *   hub:playerModalHtml   the player profile gets "Own picture" (and "Remove picture" once there is one)
 *
 * An own picture is shrunk here (at most 400 px, JPEG) and kept by the main part.
 */
/** @param {any} ctx */
module.exports = function activate(ctx) {
  // model.js runs first in the game window and leaves itself on ctx; in Node (tests) it is required
  const M = ctx.playerPhotosModel || (typeof require === "function" ? require("./model") : null);
  if (!M) {
    ctx.log.error("model.js did not load");
    return;
  }
  const L = (/** @type {string} */ de, /** @type {string} */ en) => ({ de, en });
  const t = (/** @type {any} */ x, /** @type {any} */ v) => ctx.t(x, v);
  const esc = (/** @type {any} */ v) =>
    String(v == null ? "" : v).replace(/[&<>"']/g, (ch) => /** @type {any} */ ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const game = (/** @type {string} */ name) => (ctx.game.has(name) ? ctx.game.get(name) : null);
  const call = (/** @type {string} */ name, /** @type {any[]} */ ...args) => {
    const f = game(name);
    if (typeof f !== "function") return null;
    try {
      return f(...args);
    } catch (e) {
      ctx.log.warn(`${name}: ${(e && e.message) || e}`);
      return null;
    }
  };

  /** the pack's files and the own pictures (from the main part, once, and again after a change) */
  const data = { pack: /** @type {Record<string, { file: string }>} */ ({}), own: /** @type {Record<string, string>} */ ({}) };
  let loaded = false;
  let lastLoad = 0;
  function load(/** @type {boolean} */ quiet) {
    lastLoad = Date.now();
    return ctx
      .invoke("list", {})
      .then((/** @type {any} */ res) => {
        data.pack = (res && res.pack) || {};
        data.own = (res && res.own) || {};
        loaded = true;
        if (!quiet) redraw();
      })
      .catch((/** @type {any} */ e) => ctx.log.warn("could not read the photos:", (e && e.message) || e));
  }
  function redraw() {
    try {
      ctx.game.render();
    } catch (e) {
      /* no screen to draw yet */
    }
  }
  const sources = () => ({
    own: data.own,
    pack: data.pack,
    ownOn: ctx.settings.get("own") !== false,
    packOn: ctx.settings.get("pack") !== false,
    url: (/** @type {string} */ file) => ctx.asset(file),
  });

  ctx.hooks.around("hub:photoOf", (/** @type {Function} */ next, /** @type {any} */ pid, /** @type {any[]} */ ...rest) => {
    if (!loaded || pid == null) return next(pid, ...rest);
    const p = call("playerById", pid);
    if (!p) return next(pid, ...rest);
    return M.photoFor(p, sources(), () => next(pid, ...rest));
  });

  // ------------------------------------------------------------------ the profile: own picture

  ctx.hooks.around("hub:playerModalHtml", (/** @type {Function} */ next, /** @type {any} */ p, /** @type {any[]} */ ...rest) => {
    const html = next(p, ...rest);
    // new files in the picture folder show the next time a profile opens
    if (Date.now() - lastLoad > 5000) load(true);
    if (typeof html !== "string" || !p || ctx.settings.get("own") === false) return html;
    const key = M.keyOf(p.name);
    if (!key) return html;
    const close = '<button class="btn ghost" data-action="close-modal">';
    const at = html.lastIndexOf(close);
    if (at < 0) return html;
    const buttons =
      `<button class="btn ghost pp-own-btn" data-pp-photo="pick" data-pid="${esc(p.id)}">${esc(t(L("Eigenes Bild", "Own picture")))}</button>` +
      (data.own[key] ? `<button class="btn ghost pp-own-btn" data-pp-photo="clear" data-pid="${esc(p.id)}">${esc(t(L("Bild entfernen", "Remove picture")))}</button>` : "");
    return html.slice(0, at) + buttons + html.slice(at);
  });

  /** a picture file -> a small JPEG data URL (at most 400 px on its longer side) */
  function shrink(/** @type {File} */ file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("could not read the file"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("not a picture"));
        img.onload = () => {
          const scale = Math.min(1, 400 / Math.max(img.width, img.height));
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const g = canvas.getContext("2d");
          if (!g) return reject(new Error("no canvas"));
          g.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.86));
        };
        img.src = String(reader.result);
      };
      reader.readAsDataURL(file);
    });
  }

  /** show the profile again (with the new picture) */
  function reopen(/** @type {any} */ pid) {
    const p = call("playerById", pid);
    const html = p ? call("playerModalHtml", p) : null;
    if (html) call("showModal", html);
    redraw();
  }

  function onClick(/** @type {MouseEvent} */ e) {
    const el = /** @type {HTMLElement|null} */ (e.target && /** @type {any} */ (e.target).closest ? /** @type {any} */ (e.target).closest("[data-pp-photo]") : null);
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();
    const pid = Number(el.getAttribute("data-pid"));
    const p = call("playerById", pid);
    if (!p) return;
    if (el.getAttribute("data-pp-photo") === "clear") {
      ctx.invoke("clearPicture", { name: p.name }).then(() => load(true)).then(() => reopen(pid));
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = "image/png,image/jpeg,image/webp";
    input.onchange = () => {
      const file = input.files && input.files[0];
      if (!file) return;
      shrink(file)
        .then((src) => ctx.invoke("setPicture", { name: p.name, src }))
        .then(() => load(true))
        .then(() => reopen(pid))
        .catch((/** @type {any} */ err) => ctx.log.warn("own picture:", (err && err.message) || err));
    };
    input.click();
  }
  document.addEventListener("click", onClick, true);
  ctx.events.on("settings:changed", (/** @type {any} */ e) => {
    if (e && e.owner === ctx.id) redraw();
  });

  load();
  return () => document.removeEventListener("click", onClick, true);
};
