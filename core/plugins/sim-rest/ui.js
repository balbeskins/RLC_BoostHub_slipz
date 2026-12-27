"use strict";

/**
 * Sim the rest (game window): a button on the game's match screen while a career game is live in Rocket League.
 * It reads the score and the clock, shows them, and asks once more before the rest is simulated (that ends the
 * live game). Mouse, keys and pad: every control is a <button> with a data-action and a data-focus-key;
 * ○ / Esc closes the panel.
 */

const T = {
  open: { de: "Rest simulieren", en: "Sim the rest" },
  title: { de: "Rest dieses Spiels simulieren", en: "Sim the rest of this game" },
  reading: { de: "Stand wird aus Rocket League gelesen …", en: "Reading the score from Rocket League…" },
  left: { de: "noch {t}", en: "{t} left" },
  overtime: { de: "Verlängerung", en: "Overtime" },
  note: {
    de: "Das Spiel läuft weiter. Beim Bestätigen werden Stand und Uhr nochmals gelesen, dann spielt das Spielmodell den Rest.",
    en: "The game keeps going. When you confirm, the score and the clock are read again and the match model plays the rest.",
  },
  warn: {
    de: "Das beendet das laufende Spiel in Rocket League und wertet das Ergebnis. Das lässt sich nicht rückgängig machen.",
    en: "This ends the live game in Rocket League and records the result. It can't be undone.",
  },
  go: { de: "Jetzt simulieren", en: "Sim it now" },
  going: { de: "Wird simuliert …", en: "Simulating…" },
  back: { de: "Weiterspielen", en: "Keep playing" },
  retry: { de: "Nochmals lesen", en: "Read again" },
  you: { de: "Dein Team", en: "Your team" },
  opp: { de: "Gegner", en: "Opponent" },
  done: { de: "Spiel {n} simuliert: {a}–{b}", en: "Game {n} simulated: {a}–{b}" },
  doneOt: { de: "Spiel {n} simuliert: {a}–{b} n. V.", en: "Game {n} simulated: {a}–{b} (OT)" },
  lastFrom: { de: "Spiel {n} simuliert: von {a}–{b} ({when}) auf {c}–{d}", en: "Game {n} simulated: from {a}–{b} ({when}) to {c}–{d}" },
  failed: { de: "Der Rest konnte nicht simuliert werden.", en: "The rest could not be simulated." },
};

const ERRORS = {
  "not-live": { de: "Gerade läuft kein Karrierespiel.", en: "No career game is being played." },
  coop: { de: "Das geht nicht in einem Match mit Freunden.", en: "Not in a match with friends." },
  "not-started": { de: "Das Spiel hat in Rocket League noch nicht begonnen.", en: "The game has not started in Rocket League yet." },
  spectating: { de: "Ein Spiel, dem du zuschaust, kann nicht simuliert werden.", en: "A game you watch can't be simulated." },
  "read-failed": {
    de: "Rocket League konnte nicht gelesen werden. Läuft das Spiel? Dann gleich nochmals versuchen.",
    en: "Could not read Rocket League. Is the game running? Then try again in a moment.",
  },
  "no-python": { de: "Die Python-Umgebung des Hubs wurde nicht gefunden.", en: "The hub's Python was not found." },
  inactive: { de: "In Rocket League läuft gerade kein Spiel.", en: "No game is running in Rocket League." },
  ended: { de: "Dieses Spiel ist gerade zu Ende, das Ergebnis kommt gleich.", en: "This game has just ended, its result is on its way." },
  "ot-decided": { de: "Die Verlängerung ist entschieden, das Ergebnis kommt gleich.", en: "Overtime is decided, the result is on its way." },
  unlimited: { de: "Dieses Spiel hat kein Zeitlimit, es gibt nichts zu simulieren.", en: "This game has no time limit, there is nothing to simulate." },
  "no-human": { de: "Dein Auto wurde in Rocket League nicht gefunden.", en: "Your car was not found in Rocket League." },
  "no-model": { de: "Das Spielmodell des Hubs wurde nicht gefunden.", en: "The hub's match model was not found." },
  unsupported: { de: "Diese Version des Spiels wird nicht unterstützt.", en: "This version of the game is not supported." },
  "plugin-silent": {
    de: "Das Karriere-Plugin in Rocket League hat nicht geantwortet. Das Spiel läuft unverändert weiter, bitte gleich nochmals versuchen.",
    en: "The career plugin in Rocket League did not answer. The game goes on unchanged; try again in a moment.",
  },
  rejected: { de: "Das Spiel hat das Ergebnis nicht angenommen.", en: "The game did not take the result." },
  busy: { de: "Das Spiel wird schon simuliert.", en: "The game is already being simulated." },
  off: { de: "«Rest simulieren» ist ausgeschaltet.", en: "\"Sim the rest\" is turned off." },
};

/** "simrest:<code>" → text; anything else (e.g. the game's own match lock) as it came */
function errorText(t, err) {
  const msg = String((err && err.message) || err || "");
  const m = /^simrest:([\w-]+)$/.exec(msg);
  if (m && ERRORS[m[1]]) return t(ERRORS[m[1]]);
  return msg ? `${t(T.failed)} ${msg}` : t(T.failed);
}

function clock(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** the career game running in Rocket League right now (from the window's snapshot), or null */
function liveFixture(S) {
  const c = S && S.career;
  if (!c || c.pendingMatch == null) return null;
  if (!(S.matchStatus && S.matchStatus.phase === "inmatch")) return null;
  const f = (c.fixtures || []).find((x) => x.id === c.pendingMatch);
  return f && !f.spectating && !f.played ? f : null;
}

const gameKey = (f) => `${f.id}:${(f.games || []).length + 1}`;

/**
 * The panel that replaces the match screen's buttons while it is open.
 * @param {(x: any, v?: any) => string} t
 * @param {{ reading: boolean, error: string|null, live: any, busy: boolean, names: { mine: string, opp: string } }} v
 */
function panelHtml(t, v) {
  let body = "";
  if (v.reading) {
    body = `<div class="simrest-reading"><span class="pulse"></span>${esc(t(T.reading))}</div>
      <div class="ml-actions"><button class="btn ghost" data-action="simrest-close" data-focus-key="simrest.close">${esc(t(T.back))}</button></div>`;
  } else if (v.error) {
    body = `<div class="simrest-err">${esc(v.error)}</div>
      <div class="ml-actions">
        <button class="btn simrest-btn" data-action="simrest-open" data-focus-key="simrest.retry">${esc(t(T.retry))}</button>
        <button class="btn ghost" data-action="simrest-close" data-focus-key="simrest.close">${esc(t(T.back))}</button>
      </div>`;
  } else if (v.live) {
    const l = v.live;
    body = `<div class="simrest-now">
        <span class="simrest-team mine">${esc(v.names.mine)}</span>
        <b class="simrest-score">${l.us}<span class="simrest-dash">–</span>${l.them}</b>
        <span class="simrest-team">${esc(v.names.opp)}</span>
      </div>
      <div class="simrest-clock">${esc(l.overtime ? t(T.overtime) : t(T.left, { t: clock(l.secondsLeft) }))}</div>
      <div class="simrest-note">${esc(t(T.note))}</div>
      <div class="simrest-warn">${esc(t(T.warn))}</div>
      <div class="ml-actions">
        <button class="btn simrest-btn" data-action="simrest-go" data-focus-key="simrest.go"${v.busy ? " disabled" : ""}>${esc(v.busy ? t(T.going) : t(T.go))}</button>
        <button class="btn ghost" data-action="simrest-close" data-focus-key="simrest.close"${v.busy ? " disabled" : ""}>${esc(t(T.back))}</button>
      </div>`;
  }
  return `<div class="simrest-panel"><div class="simrest-title">${esc(t(T.title))}</div>${body}</div>`;
}

/** "Game 1 simulated: from 1–0 (3:12 left) to 3–1", while that series goes on */
function lastLineHtml(t, last) {
  if (!last || !Array.isArray(last.final)) return "";
  const f = last.from || {};
  const when = f.overtime ? t(T.overtime) : t(T.left, { t: clock(f.secondsLeft) });
  const text = t(T.lastFrom, { n: last.gameNo, a: f.us, b: f.them, when, c: last.final[0], d: last.final[1] });
  return `<div class="simrest-last">${esc(text)}${last.ot ? ` ${esc(t({ de: "n. V.", en: "(OT)" }))}` : ""}</div>`;
}

/** put our button first into the game's row of match buttons */
function withButton(t, html) {
  const button = `<button class="btn simrest-btn" data-action="simrest-open" data-focus-key="simrest.open">${esc(t(T.open))}</button>`;
  const at = html.indexOf('<div class="ml-actions">');
  if (at < 0) return html;
  const cut = at + '<div class="ml-actions">'.length;
  return html.slice(0, cut) + button + html.slice(cut);
}

module.exports = function activate(ctx) {
  const t = ctx.t;
  const ui = { open: false, reading: false, live: null, error: null, busy: false, key: null };
  /** @type {any} */
  let last = null;
  let lastAsked = null;

  const on = () => ctx.settings.get("enabled") !== false;
  const S = () => ctx.game.snapshot();
  const reset = () => Object.assign(ui, { open: false, reading: false, live: null, error: null });
  const draw = () => ctx.game.render();
  const toast = (msg, kind) => {
    const show = ctx.game.get("showToast");
    if (typeof show === "function") show(msg, kind === "error" ? "error" : "ok");
    else ctx.ui.toast(msg, kind);
  };

  function names(f) {
    let mine = null;
    let opp = null;
    try {
      const sideOf = ctx.game.get("sideOf");
      const mySideTeam = ctx.game.get("mySideTeam");
      const teamById = ctx.game.get("teamById");
      const home = f.homeId === sideOf(f);
      mine = mySideTeam(f);
      opp = teamById(home ? f.awayId : f.homeId);
    } catch (e) {
      /* only labels */
    }
    return { mine: mine && mine.name ? mine.name : t(T.you), opp: opp && opp.name ? opp.name : t(T.opp) };
  }

  function focusSoon(key) {
    requestAnimationFrame(() => {
      if (ctx.focus.pointer) return;
      const el = document.querySelector(`[data-focus-key="${key}"]`);
      if (el && ctx.focus.mark) ctx.focus.mark(el, true);
    });
  }

  ctx.hooks.after("hub:matchExitHtml", (html) => {
    try {
      if (!on() || typeof html !== "string") return html;
      const snap = S();
      const pending = snap && snap.career ? snap.career.pendingMatch : null;
      if (pending == null) last = null;
      else if (lastAsked !== pending) {
        lastAsked = pending;
        ctx.invoke("last").then((x) => {
          if (x && !last) {
            last = x;
            draw();
          }
        }, () => {});
      }
      const lastHtml = last && pending != null && String(last.fixtureId) === String(pending) ? lastLineHtml(t, last) : "";
      const f = liveFixture(snap);
      if (!f || ctx.game.get("matchCancelling") || ctx.game.get("matchExitIntent")) {
        if (!ui.busy) reset();
        return lastHtml + html;
      }
      if (ui.key !== gameKey(f)) {
        ui.key = gameKey(f);
        if (!ui.busy) reset();
      }
      if (ui.open) return lastHtml + panelHtml(t, { reading: ui.reading, error: ui.error, live: ui.live, busy: ui.busy, names: names(f) });
      return lastHtml + withButton(t, html);
    } catch (e) {
      ctx.log.error("match screen:", e);
      return html;
    }
  });

  async function peek() {
    if (ui.reading || ui.busy) return;
    Object.assign(ui, { open: true, reading: true, error: null, live: null });
    draw();
    focusSoon("simrest.close");
    try {
      ui.live = await ctx.invoke("peek");
    } catch (e) {
      ui.error = errorText(t, e);
    }
    ui.reading = false;
    if (!ui.open) return; // closed while reading
    draw();
    focusSoon(ui.live ? "simrest.go" : "simrest.retry");
  }

  async function go() {
    if (ui.busy) return;
    ui.busy = true;
    draw();
    try {
      const r = await ctx.invoke("finish");
      if (r && r.snapshot) {
        try {
          ctx.game.set("S", r.snapshot);
        } catch (e) {
          /* the game refreshes itself as well */
        }
      }
      last = r;
      toast(t(r.overtime ? T.doneOt : T.done, { n: r.gameNo, a: r.final[0], b: r.final[1] }));
      reset();
    } catch (e) {
      ui.error = errorText(t, e);
      ui.live = null;
      toast(ui.error, "error");
    }
    ui.busy = false;
    draw();
  }

  document.addEventListener(
    "click",
    (ev) => {
      const el = ev.target && ev.target.closest ? ev.target.closest("[data-action^='simrest-']") : null;
      if (!el) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (ui.busy || el.disabled) return;
      const a = el.dataset.action;
      if (a === "simrest-open") peek();
      else if (a === "simrest-go") go();
      else if (a === "simrest-close") {
        reset();
        draw();
        focusSoon("simrest.open");
      }
    },
    true
  );

  // ○ / Esc closes the panel first (instead of the game's own "back")
  ctx.ui.onBack(() => {
    if (!ui.open || ui.busy) return false;
    reset();
    draw();
    focusSoon("simrest.open");
    return true;
  });
};

module.exports.panelHtml = panelHtml;
module.exports.lastLineHtml = lastLineHtml;
module.exports.withButton = withButton;
module.exports.liveFixture = liveFixture;
module.exports.errorText = errorText;
module.exports.clock = clock;
