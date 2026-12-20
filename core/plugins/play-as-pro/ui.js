"use strict";

/**
 * Play as a pro (game window).
 *
 * New-career screen (player career, after the club is chosen): a "Play as" row at the top of the form,
 * with "New player" and one card per pro of the club (photo, name, age, country). With a pro picked,
 * name, country, age and starting rating are his: those fields are filled from him and hidden. The pronouns
 * stay yours to choose.
 *
 * After the career started as a pro: his photo becomes your profile picture once (the game's own
 * "change your picture"), unless you have one already or switched that off.
 *
 * Game window names used: preStartHtml (hooked), preClubNow, preMode, preName, preNation, preNationSet,
 * preAge, preNationsList, render (hooked), S, window.hub.setProfileImage.
 */
module.exports = function activate(ctx) {
  const t = ctx.t;
  const L = (de, en) => ({ de, en });
  const G = (name) => ctx.game.get(name);

  ctx.i18n.add({ de: { "New career": "Neue Karriere" } });

  /** the pro picked: { club, name } (club = the club it belongs to), or null for a new player */
  let pick = null;
  /** the form as it was before a pro filled it, to put back when "New player" is picked again */
  let saved = null;
  let ageFilled = false;

  const playerMode = () => G("preMode") === "player";
  // Road to Pro (career-setup's mode tile): your own player from zero, never a pro of the club the game starts from
  const roadToPro = () => document.documentElement.getAttribute("data-rlc-road-to-pro") === "1";
  function clubNow() {
    const fn = G("preClubNow");
    try {
      return typeof fn === "function" ? fn() : null;
    } catch (e) {
      return null;
    }
  }
  /** the pro picked for this club (from the game's club list), or null */
  function pickedPro(club) {
    if (!pick || !club || pick.club !== club.name) return null;
    return (club.players || []).find((p) => p && p.name === pick.name) || null;
  }

  // ---------------------------------------------------------------- the form

  function setGame(name, value) {
    try {
      if (ctx.game.has(name)) ctx.game.set(name, value);
    } catch (e) {
      ctx.log.warn(`could not set ${name}: ${e.message}`);
    }
  }
  function fillFrom(pro) {
    if (!saved) saved = { preName: G("preName"), preNation: G("preNation"), preNationSet: G("preNationSet"), preAge: G("preAge") };
    const list = typeof G("preNationsList") === "function" ? G("preNationsList")() || [] : [];
    setGame("preName", String(pro.name || ""));
    // a country the game does not list becomes "a country from your region": it is the pro's own anyway
    setGame("preNation", pro.nation && list.includes(pro.nation) ? pro.nation : "");
    setGame("preNationSet", true);
    const age = Math.floor(Number(pro.age));
    ageFilled = Number.isFinite(age) && age >= 1;
    if (ageFilled) setGame("preAge", Math.min(99, age));
  }
  function restore() {
    if (!saved) return;
    for (const [name, value] of Object.entries(saved)) if (value !== undefined) setGame(name, value);
    saved = null;
    ageFilled = false;
  }

  function send(club) {
    const pro = pickedPro(club);
    ctx.invoke("pick", pro ? { club: club.name, name: pro.name } : null).catch((e) => ctx.log.warn("pick not sent: " + e.message));
  }

  // ---------------------------------------------------------------- the "Play as" row

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const initials = (name) => {
    const parts = String(name || "?").trim().split(/\s+/);
    return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
  };

  function card(p, on) {
    const name = p ? p.name : "";
    let faceHtml = '<span class="pap-plus">+</span>';
    if (p) {
      const src = p.src || (p.photo ? "players/" + encodeURI(p.photo) : null);
      faceHtml =
        // no photo: our silhouette (core/assets/misc, style.css) when the pictures are there, else the initials
        (ctx.ui.asset("misc") ? "" : `<span class="pap-initials">${esc(initials(p.name))}</span>`) +
        (src ? `<img src="${esc(src)}" alt="" style="object-position:${Number(p.x) || 50}% ${Number(p.y) || 50}%" onerror="this.remove()">` : "");
    }
    const sub = p
      ? [p.age ? t(L("{n} Jahre", "{n} years"), { n: p.age }) : null, p.nation].filter(Boolean).join(" · ")
      : t(L("Eigenen Spieler erstellen", "Make your own player"));
    return (
      `<button type="button" class="pap-card${on ? " on" : ""}" data-pap-pick="${esc(name)}" data-focus-key="pap/${esc(name || "new")}" aria-pressed="${on}">` +
      `<span class="pap-face${p ? (ctx.ui.asset("misc") ? " ph" : "") : " new"}">${faceHtml}</span>` +
      `<span class="pap-text"><b>${esc(p ? p.name : t(L("Neuer Spieler", "New player")))}</b><small>${esc(sub)}</small></span>` +
      `<span class="pap-check"></span>` +
      `</button>`
    );
  }

  function rowHtml(club, pro) {
    const pros = (club.players || []).filter((p) => p && p.name);
    const note = pro
      ? t(L("Du startest als {name}: mit seiner Wertung, seinem Alter, Land, Vertrag und seinen Followern. {club} behält die anderen Spieler.", "You start as {name}: with his rating, age, country, contract and followers. {club} keep their other players."), { name: pro.name, club: club.name })
      : t(L("Oder starte als einer der Profis von {club}, statt mit einem neuen Spieler.", "Or start as one of the pros of {club} instead of a new player."), { club: club.name });
    return (
      '<div class="pre-field pap-field">' +
      `<span id="pap-label">${esc(t(L("Spielen als", "Play as")))}</span>` +
      '<div class="pap-cards" role="group" aria-labelledby="pap-label">' +
      card(null, !pro) +
      pros.map((p) => card(p, !!pro && pro.name === p.name)).join("") +
      "</div>" +
      `<div class="pre-note pap-note" aria-live="polite">${esc(note)}</div>` +
      "</div>"
    );
  }

  function inject(html, club, pro) {
    const col = '<div class="pre-col">';
    let at = html.indexOf(col);
    if (at >= 0) at += col.length;
    else {
      const m = /<div class="pre-form[^"]*">/.exec(html);
      if (!m) return html;
      at = m.index + m[0].length;
    }
    html = html.slice(0, at) + rowHtml(club, pro) + html.slice(at);
    if (pro) html = html.replace('class="pre pre-start-screen"', `class="pre pre-start-screen pap-on${ageFilled ? " pap-age" : ""}"`);
    return html;
  }

  try {
    ctx.hooks.around("hub:preStartHtml", (next, ...args) => {
      if (roadToPro()) pick = null;
      const club = playerMode() && !roadToPro() ? clubNow() : null;
      const pro = pickedPro(club);
      try {
        if (pro) fillFrom(pro);
        else restore();
      } catch (e) {
        ctx.log.warn("form: " + e.message);
      }
      const html = next(...args);
      if (!club || !(club.players || []).length || typeof html !== "string") return html;
      try {
        return inject(html, club, pro);
      } catch (e) {
        ctx.log.warn("new-career screen: " + e.message);
        return html;
      }
    });
  } catch (e) {
    ctx.log.warn("the new-career screen was not found (preStartHtml): " + e.message);
  }

  document.addEventListener(
    "click",
    (ev) => {
      const target = /** @type {any} */ (ev.target);
      if (!target || !target.closest) return;
      const el = target.closest("#app [data-pap-pick]");
      if (el) {
        ev.preventDefault();
        ev.stopPropagation();
        const club = clubNow();
        const name = el.getAttribute("data-pap-pick") || null;
        pick = name && club ? { club: club.name, name } : null;
        send(club);
        ctx.game.render();
        return;
      }
      // the career starts: say once more who you play as (the pick may belong to another club by now)
      if (target.closest("#app [data-action='pre-start']") && playerMode()) send(clubNow());
    },
    true
  );

  // ---------------------------------------------------------------- the pro's photo as your picture

  let busy = false;
  /** the career whose picture is done (the snapshot may still say "pending" until the next one) */
  let doneFor = null;
  const careerKey = (S) => `${S.saveId || ""}:${S.career ? S.career.userPlayerId : ""}`;
  const pending = (S) => {
    const mine = S && S.rlcCore && S.rlcCore.plugins && S.rlcCore.plugins[ctx.id];
    return !!(mine && mine.avatarPending && S.career && careerKey(S) !== doneFor);
  };
  function squareFace(src, x, y) {
    return new Promise((done) => {
      const img = new Image();
      img.onerror = () => done(null);
      img.onload = () => {
        try {
          const side = Math.min(img.width, img.height);
          const sx = Math.max(0, Math.min(img.width - side, (img.width * x) / 100 - side / 2));
          const sy = Math.max(0, Math.min(img.height - side, (img.height * y) / 100 - side / 2));
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 256;
          canvas.getContext("2d").drawImage(img, sx, sy, side, side, 0, 0, 256, 256);
          let url = canvas.toDataURL("image/webp", 0.85);
          if (!url.startsWith("data:image/webp")) url = canvas.toDataURL("image/jpeg", 0.85);
          done(url);
        } catch (e) {
          done(null);
        }
      };
      img.src = src;
    });
  }
  async function givePhoto() {
    const S = ctx.game.snapshot();
    if (busy || !pending(S)) return;
    busy = true;
    const key = careerKey(S);
    try {
      const own = (S.social && S.social.profile && S.social.profile.avatar) || (S.career && S.career.profile && S.career.profile.avatar);
      const id = S.career ? S.career.userPlayerId : null;
      const ph = id == null ? null : (S.photoById || {})[id];
      const hub = /** @type {any} */ (window).hub;
      // never replace a picture you chose yourself
      if (!own && ph && hub && typeof hub.setProfileImage === "function") {
        const url = await squareFace(ph.src || "players/" + encodeURI(ph.file), ph.x == null ? 50 : ph.x, ph.y == null ? 50 : ph.y);
        if (url) {
          const next = await hub.setProfileImage("avatar", url);
          if (next && next.career) ctx.game.set("S", next);
        }
      }
      await ctx.invoke("avatar-done");
    } catch (e) {
      ctx.log.warn("profile picture: " + e.message);
    } finally {
      // once per career, also when it failed (no loop on every redraw)
      doneFor = key;
      busy = false;
    }
    ctx.game.render();
  }
  try {
    ctx.hooks.after("hub:render", () => {
      if (!busy && pending(ctx.game.snapshot()) && ctx.settings.get("avatar") !== false) setTimeout(givePhoto, 0);
    });
  } catch (e) {
    ctx.log.warn("render not found: the pro's photo is not set as your picture");
  }
};
