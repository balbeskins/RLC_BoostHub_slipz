"use strict";

/**
 * Sim the rest (game window): a button on the game's match screen while a career game is live in Rocket League.
 * It reads the score and the clock, shows them, and asks once more before the rest is simulated (that ends the
 * live game). Mouse, keys and pad: every control is a <button> with a data-action and a data-focus-key;
 * ○ / Esc closes the panel.
 */

const T = {
  open: { de: "Rest simulieren", en: "Sim the rest" },
  setOpen: { de: "Ergebnis setzen", en: "Set result" },
  setTitle: { de: "Spielergebnis festlegen", en: "Set match result" },
  setRealistic: { de: "Realistisch füllen", en: "Make realistic" },
  setRandom: { de: "Match zufällig", en: "Randomize match" },
  setApply: { de: "Ergebnis übernehmen", en: "Apply result" },
  setDrawWarn: { de: "Kein Unentschieden möglich — ein Team muss führen.", en: "A draw isn't allowed — one team must lead." },
  setInvalidOt: { de: "Verlängerung (OT) ist nur bei 1 Tor Unterschied möglich.", en: "Overtime (OT) is only valid with a 1-goal difference." },
  setScoreMismatch: { de: "Team-Tore stimmen nicht mit den Spieler-Toren überein.", en: "Team score does not match the sum of player goals." },
  setAssistsWarn: { de: "Vorlagen dürfen nicht höher sein als die Team-Tore ohne eigene Tore.", en: "Assists cannot exceed team goals (excluding own goals)." },
  setDone: { de: "Spiel {n} gesetzt: {a}–{b}", en: "Game {n} set: {a}–{b}" },
  setDoneOt: { de: "Spiel {n} gesetzt: {a}–{b} n. V.", en: "Game {n} set: {a}–{b} (OT)" },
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
  "invalid-ot": { de: "Verlängerung (OT) ist nur bei genau 1 Tor Unterschied möglich.", en: "Overtime (OT) is only valid with a 1-goal margin." },
  "draw": { de: "Kein Unentschieden möglich — ein Team muss führen.", en: "A draw isn't allowed — one team must lead." },
  "goals-exceed-score": { de: "Spieler-Tore überschreiten den Team-Score.", en: "Player goals exceed the team score." },
  "score-goals-mismatch": { de: "Team-Score und Summe der Spieler-Tore passen nicht zusammen.", en: "Team score does not match the sum of player goals." },
  "assists-invalid": { de: "Ein Spieler kann seine eigenen Tore nicht vorlegen.", en: "A player cannot assist their own goals." },
  "assists-exceed-goals": { de: "Zu viele Vorlagen für die erzielten Team-Tore.", en: "Team assists exceed team goals." },
  "shots-below-goals": { de: "Schüsse können nicht kleiner als Tore sein.", en: "Shots cannot be lower than goals." },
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

/** put our buttons into the game's row of match buttons */
function withButton(t, html) {
  const simBtn = `<button class="btn simrest-btn" data-action="simrest-open" data-focus-key="simrest.open">${esc(t(T.open))}</button>`;
  const setBtn = `<button class="btn ghost simrest-set-open" data-action="simrest-set-open" data-focus-key="simrest.setopen">${esc(t(T.setOpen))}</button>`;
  const at = html.indexOf('<div class="ml-actions">');
  if (at < 0) return html;
  const cut = at + '<div class="ml-actions">'.length;
  const withSim = html.slice(0, cut) + simBtn + html.slice(cut);
  const closeAt = withSim.indexOf("</div>", cut);
  if (closeAt < 0) return withSim + setBtn;
  return withSim.slice(0, closeAt) + setBtn + withSim.slice(closeAt);
}

/** Set Result interactive editor (zero double-click, synced goals->score, MMR-aware Make Realistic & Randomize) */
function setPanelHtml(t, v) {
  const d = v.draft;
  if (v.reading) {
    return `<div class="simrest-panel simrest-set"><div class="simrest-title">${esc(t(T.setTitle))}</div><div class="simrest-reading"><span class="pulse"></span>${esc(t(T.reading))}</div><div class="ml-actions"><button class="btn ghost" data-action="simrest-close" data-focus-key="simrest.close">${esc(t(T.back))}</button></div></div>`;
  }
  if (!d) return "";
  const myTeam = d.myTeam === 1 ? 1 : 0;
  const oppTeam = 1 - myTeam;
  const us = d.score[myTeam] || 0;
  const them = d.score[oppTeam] || 0;
  const isDraw = us === them;
  const canOt = Math.abs(us - them) === 1;
  const invalidOt = !!d.overtime && !canOt;
  const sumGoals = (tm) => d.players.filter((p) => p.team === tm).reduce((n, p) => n + (Number(p.goals) || 0), 0);
  const scoreMismatch = sumGoals(0) !== (d.score[0] || 0) || sumGoals(1) !== (d.score[1] || 0);
  const badAssists = d.players.some((p) => (Number(p.assists) || 0) > Math.max(0, (d.score[p.team] || 0) - (Number(p.goals) || 0)));
  const warnMsg = isDraw ? t(T.setDrawWarn) : invalidOt ? t(T.setInvalidOt) : scoreMismatch ? t(T.setScoreMismatch) : badAssists ? t(T.setAssistsWarn) : "";
  const invalid = isDraw || invalidOt || scoreMismatch || badAssists;
  const renderTeam = (teamIdx, label, mineCls) => {
    const rows = d.players.map((p, idx) => ({ p, idx })).filter((x) => x.p.team === teamIdx);
    const statCell = (idx, field, val) => `<div class="sr-step"><button type="button" class="sr-pm" data-action="simrest-stat" data-idx="${idx}" data-field="${field}" data-delta="-1"${val <= 0 || v.busy ? " disabled" : ""}>−</button><span class="sr-v">${val}</span><button type="button" class="sr-pm" data-action="simrest-stat" data-idx="${idx}" data-field="${field}" data-delta="1"${v.busy ? " disabled" : ""}>+</button></div>`;
    return `<div class="sr-side ${mineCls}">
      <div class="sr-side-h"><b>${esc(label)}</b><span class="sr-team-g">${d.score[teamIdx] || 0}</span></div>
      <div class="sr-tbl">
        <div class="sr-tr sr-th"><span>Player</span><span>G</span><span>A</span><span>SV</span><span>SH</span><span>PTS</span></div>
        ${rows.map(({ p, idx }) => `<div class="sr-tr${p.me ? " me" : ""}">
          <span class="sr-nm" title="${esc(p.name)}">${esc(p.name)}${p.mmr ? `<small>${Math.round(p.mmr)}</small>` : ""}</span>
          ${statCell(idx, "goals", p.goals || 0)}
          ${statCell(idx, "assists", p.assists || 0)}
          ${statCell(idx, "saves", p.saves || 0)}
          ${statCell(idx, "shots", p.shots || 0)}
          <span class="sr-pts">${p.score || 0}</span>
        </div>`).join("")}
      </div>
    </div>`;
  };
  return `<div class="simrest-panel simrest-set">
    <div class="simrest-title">${esc(t(T.setTitle))}</div>
    <div class="simrest-now">
      <span class="simrest-team mine">${esc(v.names.mine)}</span>
      <b class="simrest-score">${us}<span class="simrest-dash">–</span>${them}</b>
      <span class="simrest-team">${esc(v.names.opp)}</span>
    </div>
    <div class="sr-tools">
      <button type="button" class="btn simrest-btn" data-action="simrest-realistic" data-focus-key="simrest.realistic"${v.busy ? " disabled" : ""}>${esc(t(T.setRealistic))}</button>
      <button type="button" class="btn ghost" data-action="simrest-random" data-focus-key="simrest.random"${v.busy ? " disabled" : ""}>${esc(t(T.setRandom))}</button>
      <button type="button" class="btn ghost${d.overtime ? " on" : ""}" data-action="simrest-ot" data-focus-key="simrest.ot"${!canOt || v.busy ? " disabled" : ""}>OT${d.overtime ? " ✓" : ""}</button>
    </div>
    ${renderTeam(myTeam, v.names.mine, "mine")}
    ${renderTeam(oppTeam, v.names.opp, "opp")}
    ${v.error ? `<div class="simrest-err">${esc(v.error)}</div>` : warnMsg ? `<div class="simrest-note">${esc(warnMsg)}</div>` : ""}
    <div class="ml-actions">
      <button type="button" class="btn simrest-btn" data-action="simrest-set-apply" data-focus-key="simrest.apply"${invalid || v.busy ? " disabled" : ""}>${esc(v.busy ? t(T.going) : t(T.setApply))}</button>
      <button type="button" class="btn ghost" data-action="simrest-close" data-focus-key="simrest.close"${v.busy ? " disabled" : ""}>${esc(t(T.back))}</button>
    </div>
  </div>`;
}

module.exports = function activate(ctx) {
  const logic = ctx.simRestLogic || (typeof require === "function" ? require("./logic") : null);
  const t = ctx.t;
  const ui = { open: false, mode: "sim", reading: false, live: null, draft: null, error: null, busy: false, key: null };
  /** @type {any} */
  let last = null;
  let lastAsked = null;
  let lastStatClick = { key: "", at: 0 };
  let lastActionClick = { action: "", at: 0 };
  let igModalEl = null;

  const on = () => ctx.settings.get("enabled") !== false;
  const S = () => ctx.game.snapshot();
  const removeIgModal = () => {
    if (igModalEl && igModalEl.parentNode) igModalEl.parentNode.removeChild(igModalEl);
    igModalEl = null;
  };
  const reset = () => {
    Object.assign(ui, { open: false, mode: "sim", reading: false, live: null, draft: null, error: null });
    removeIgModal();
  };
  const renderIgModal = () => {
    if (typeof document === "undefined" || !document.body) return;
    if (!ui.open || !ui.igOverlay) {
      removeIgModal();
      return;
    }
    const f = liveFixture(S());
    const nm = f ? names(f) : { mine: t(T.you), opp: t(T.opp) };
    const html = ui.mode === "set"
      ? setPanelHtml(t, { reading: ui.reading, error: ui.error, draft: ui.draft, busy: ui.busy, names: nm })
      : panelHtml(t, { reading: ui.reading, error: ui.error, live: ui.live, busy: ui.busy, names: nm });
    if (!igModalEl) {
      igModalEl = document.createElement("div");
      igModalEl.id = "simrest-ig-modal";
      igModalEl.className = "simrest-ig-backdrop";
      document.body.appendChild(igModalEl);
    }
    igModalEl.innerHTML = `<div class="simrest-ig-card">${html}</div>`;
  };
  const draw = () => {
    renderIgModal();
    ctx.game.render();
  };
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
      if (ui.open) {
        if (ui.mode === "set") return lastHtml + setPanelHtml(t, { reading: ui.reading, error: ui.error, draft: ui.draft, busy: ui.busy, names: names(f) });
        return lastHtml + panelHtml(t, { reading: ui.reading, error: ui.error, live: ui.live, busy: ui.busy, names: names(f) });
      }
      return lastHtml + withButton(t, html);
    } catch (e) {
      ctx.log.error("match screen:", e);
      return html;
    }
  });

  async function peek(igOverlay = false) {
    if (ui.reading || ui.busy) return;
    Object.assign(ui, { open: true, mode: "sim", igOverlay: !!igOverlay, reading: true, error: null, live: null, draft: null });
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

  async function openSet(igOverlay = false) {
    if (ui.reading || ui.busy) return;
    Object.assign(ui, { open: true, mode: "set", igOverlay: !!igOverlay, reading: true, error: null, live: null, draft: null });
    draw();
    focusSoon("simrest.close");
    try {
      ui.draft = await ctx.invoke("read-set");
    } catch (e) {
      ui.error = errorText(t, e);
    }
    ui.reading = false;
    if (!ui.open) return;
    draw();
    focusSoon("simrest.realistic");
  }

  if (typeof window !== "undefined") {
    window.RLC = window.RLC || {};
    window.RLC.simRest = {
      openSim: () => peek(true),
      openSet: () => openSet(true),
      close: () => { reset(); draw(); },
      isOpen: () => !!ui.open,
    };
  }

  async function applySet() {
    if (ui.busy || !ui.draft) return;
    ui.busy = true;
    ui.error = null;
    draw();
    try {
      const r = await ctx.invoke("set-result", {
        score: ui.draft.score,
        overtime: !!ui.draft.overtime,
        players: ui.draft.players,
      });
      if (r && r.snapshot) {
        try {
          ctx.game.set("S", r.snapshot);
        } catch (e) {
          /* refreshed by game */
        }
      }
      last = r;
      toast(t(r.overtime ? T.setDoneOt : T.setDone, { n: r.gameNo, a: r.final[0], b: r.final[1] }));
      reset();
    } catch (e) {
      ui.error = errorText(t, e);
      toast(ui.error, "error");
    }
    ui.busy = false;
    draw();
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
      if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
      const a = el.dataset.action;
      if (a === "simrest-stat") {
        const now = Date.now();
        const ck = `${el.dataset.idx}:${el.dataset.field}:${el.dataset.delta}`;
        if (lastStatClick.key === ck && now - lastStatClick.at < 160) return;
        lastStatClick = { key: ck, at: now };
      }
      if (ui.busy || el.disabled) return;
      if (a === "simrest-open") peek(ui.igOverlay);
      else if (a === "simrest-set-open") openSet(ui.igOverlay);
      else if (a === "simrest-go") go();
      else if (a === "simrest-set-apply") applySet();
      else if (a === "simrest-stat" && ui.draft) {
        const idx = Number(el.dataset.idx);
        const field = el.dataset.field;
        const delta = Number(el.dataset.delta);
        if (Number.isInteger(idx) && ["goals", "assists", "saves", "shots"].includes(field) && (delta === 1 || delta === -1)) {
          ui.draft = logic.adjustPlayerStat(ui.draft, idx, field, delta);
          ui.error = null;
          draw();
        }
      } else if (a === "simrest-realistic" && ui.draft) {
        ui.draft = logic.makeRealisticStats(ui.draft, ui.draft.mmrMap || {});
        ui.error = null;
        draw();
      } else if (a === "simrest-random" && ui.draft) {
        ui.draft = logic.randomizeMatch(ui.draft, ui.draft.mmrMap || {});
        ui.error = null;
        draw();
      } else if (a === "simrest-ot" && ui.draft) {
        ui.draft = { ...ui.draft, overtime: !ui.draft.overtime };
        draw();
      } else if (a === "simrest-close") {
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
module.exports.setPanelHtml = setPanelHtml;
module.exports.lastLineHtml = lastLineHtml;
module.exports.withButton = withButton;
module.exports.liveFixture = liveFixture;
module.exports.errorText = errorText;
module.exports.clock = clock;
