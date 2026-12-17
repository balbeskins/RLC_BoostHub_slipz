"use strict";

/**
 * Menu music (window part): plays the player's own files from <RL Career Core>\music in the hub's menus.
 * It pauses while a match is played and while the window is in the background (Rocket League in front), each
 * unless its setting says to keep playing, and when switched off. A small player sits in the main menu next to
 * "Update logs" (pause/play, next); the quick navigation (hold L2) has a row to switch it on and off.
 */
module.exports = function activate(ctx) {
  const ui = ctx.ui;
  const L = (de, en) => ({ de, en });
  const t = (de, en, vars) => ctx.t(L(de, en), vars);
  const { h } = ctx.dom;

  ui.addStyle(`
    .mm-player { display: inline-flex; align-items: center; gap: 2px; }
    .mm-player .btn { display: inline-flex; align-items: center; gap: 8px; max-width: 260px; }
    .mm-player .mm-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mm-player svg { width: 14px; height: 14px; flex: none; fill: currentColor; }
    .mm-quick { display: flex; align-items: center; gap: 12px; }
    .mm-quick .rlc-quick-item { flex: 1; min-width: 0; }
    .mm-quick .mm-q-text { flex: 1; min-width: 0; display: grid; }
    .mm-quick .mm-q-text small { color: var(--rlc-text-dim); font-size: 12.5px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .mm-quick .mm-q-note { font-size: 18px; }
    .mm-quick .mm-q-state { padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; background: rgba(255,255,255,.07); color: var(--rlc-text-dim); }
    .mm-quick .mm-q-state.on { background: rgba(229,180,83,.18); color: var(--rlc-gold); }
  `);

  const audio = new Audio();
  audio.preload = "auto";
  let tracks = [];
  let order = [];
  let at = -1;
  let userPaused = false;
  let match = false;
  let away = document.hidden || !document.hasFocus();
  let fading = null;

  // the on/off just switched in the L2 row, until the stored setting reaches the window
  let playLocal = null;
  const setting = (k, d) => {
    const v = ctx.settings.get(k);
    if (k === "play" && playLocal !== null) {
      if ((v !== false) === playLocal) playLocal = null;
      else return playLocal;
    }
    return v === undefined || v === null ? d : v;
  };
  const volume = () => Math.max(0, Math.min(1, Number(setting("volume", 35)) / 100));
  const current = () => (at >= 0 && order.length ? tracks[order[at]] : null);

  function shuffled(n) {
    const a = [...Array(n).keys()];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  /** a new order for the list (the track playing stays where it is) */
  function reorder() {
    order = setting("shuffle", true) ? shuffled(tracks.length) : [...tracks.keys()];
  }

  async function load() {
    let r = null;
    try {
      r = await ctx.invoke("list");
    } catch (e) {
      r = null;
    }
    const next = (r && r.tracks) || [];
    const same = next.length === tracks.length && next.every((x, i) => x.url === tracks[i].url);
    if (same) return;
    const playing = current();
    tracks = next;
    reorder();
    at = playing ? order.findIndex((i) => tracks[i].url === playing.url) : -1;
    if (playing && at < 0) audio.removeAttribute("src");
    refresh();
  }

  /** may music play right now? */
  const allowed = () => setting("play", true) !== false && (!match || setting("inMatch", false) === true) && !userPaused && (!away || setting("background", false) === true) && tracks.length > 0;

  function fadeTo(target, done) {
    clearInterval(fading);
    const step = 0.05;
    fading = setInterval(() => {
      const v = audio.volume;
      if (Math.abs(v - target) <= step) {
        audio.volume = target;
        clearInterval(fading);
        fading = null;
        if (done) done();
      } else audio.volume = v + (target > v ? step : -step);
    }, 25);
  }

  function playAt(i) {
    if (!tracks.length) return;
    at = ((i % order.length) + order.length) % order.length;
    audio.src = tracks[order[at]].url;
    audio.volume = 0;
    audio.play().then(() => fadeTo(volume())).catch((e) => ctx.log.warn(`could not play ${tracks[order[at]].file}: ${e && e.message}`));
    refresh();
  }

  function next() {
    if (!tracks.length) return;
    if (at + 1 >= order.length) {
      reorder();
      playAt(0);
    } else playAt(at + 1);
  }

  /** start, resume or stop by the rules above */
  function apply() {
    if (allowed()) {
      if (!audio.getAttribute("src")) return next();
      if (audio.paused) {
        audio.volume = 0;
        audio.play().then(() => fadeTo(volume())).catch(() => {});
      } else if (!fading) audio.volume = volume();
    } else if (!audio.paused) fadeTo(0, () => audio.pause());
    refresh();
  }

  audio.addEventListener("ended", () => {
    load().then(next);
  });
  audio.addEventListener("error", () => {
    const c = current();
    ctx.log.warn(`skipping ${c ? c.file : "a track"}: it cannot be played`);
    setTimeout(next, 500);
  });

  window.addEventListener("blur", () => ((away = true), apply()));
  window.addEventListener("focus", () => ((away = false), apply()));
  document.addEventListener("visibilitychange", () => ((away = document.hidden || !document.hasFocus()), apply()));

  // the match state, the settings and new files: checked now and then
  let lastPlay = null;
  async function tick() {
    try {
      const s = await ctx.invoke("status");
      match = !!(s && s.match);
    } catch (e) {
      /* keep the last state */
    }
    const play = setting("play", true);
    if (play !== lastPlay) {
      lastPlay = play;
      userPaused = false;
    }
    apply();
  }
  setInterval(tick, 2500);
  setInterval(load, 60000);
  load().then(tick);

  // ------------------------------------------------------------------ the small player in the main menu

  const SVG = "http://www.w3.org/2000/svg";
  const PATH = { play: "M8 5v14l11-7z", pause: "M6 5h4v14H6zM14 5h4v14h-4z", next: "M6 6l8.5 6L6 18zM16 6h2v12h-2z" };
  function glyph(name) {
    const s = document.createElementNS(SVG, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    const p = document.createElementNS(SVG, "path");
    p.setAttribute("d", PATH[name]);
    s.appendChild(p);
    return s;
  }
  const playing = () => !audio.paused && !!audio.getAttribute("src");
  /** the small player for the main menu (null: no music or switched off) */
  function playerEl() {
    if (!tracks.length || setting("play", true) === false) return null;
    const c = current();
    return h(
      "span",
      { class: "mm-player", "data-rlc-music-player": "1" },
      h("button", { class: "btn ghost", "data-rlc-music": "toggle", "data-focus-key": "music/toggle", title: playing() ? t("Pause", "Pause") : t("Abspielen", "Play") }, glyph(playing() ? "pause" : "play"), h("span", { class: "mm-title" }, c ? c.title : t("Musik", "Music"))),
      h("button", { class: "btn ghost", "data-rlc-music": "next", "data-focus-key": "music/next", title: t("Nächstes Lied", "Next track") }, glyph("next"))
    );
  }
  /** redraw the player where the menu shows it, and the L2 row */
  let lastSig = "";
  function refresh() {
    const c = current();
    const sig = [tracks.length, setting("play", true), playing(), c ? c.url : "", match, userPaused].join("|");
    if (sig === lastSig) return;
    lastSig = sig;
    for (const el of document.querySelectorAll("[data-rlc-music-player]")) {
      const fresh = playerEl();
      if (!fresh) {
        el.remove();
        continue;
      }
      // in place, so a focused button keeps its focus
      const a = el.querySelector('[data-rlc-music="toggle"]');
      const b = fresh.querySelector('[data-rlc-music="toggle"]');
      a.replaceChildren(...b.childNodes);
      a.title = b.title;
    }
    if (quickApi && quickApi.open()) quickApi.refresh();
  }
  try {
    // the game's menu is built from text: the player goes in as its markup (titles are escaped by the DOM)
    ctx.hooks.around("hub:langButtonHtml", (nextFn, ...args) => {
      const el = playerEl();
      return (el ? el.outerHTML : "") + (nextFn(...args) || "");
    });
  } catch (e) {
    ctx.log.warn("main menu: the language button was not found, no music player there");
  }
  // ------------------------------------------------------------------ the row in the quick navigation (hold L2)

  let quickApi = null;
  /** what the music does right now, for the row */
  function stateText() {
    if (setting("play", true) === false) return [t("Aus", "Off"), false];
    if (!tracks.length) return [t("Keine Musik im Ordner", "No music in the folder"), false];
    if (match && setting("inMatch", false) !== true) return [t("Pause im Spiel", "Paused while playing"), false];
    if (userPaused) return [t("Pausiert", "Paused"), false];
    return [t("An", "On"), true];
  }
  if (typeof ui.addQuickFoot === "function") {
    ui.addQuickFoot({
      id: "menu-music",
      order: 10,
      render(el, api) {
        quickApi = { refresh: api.refresh, open: () => el.isConnected && !el.closest(".rlc-quick.hidden") };
        const c = current();
        const [state, on] = stateText();
        const sub = !tracks.length ? t("Lege Lieder in Documents\\RL Career Core\\music", "Put songs into Documents\\RL Career Core\\music") : c ? c.title : t("{n} Lieder", "{n} tracks", { n: tracks.length });
        el.append(
          h(
            "div",
            { class: "mm-quick" },
            h(
              "button",
              {
                class: "rlc-quick-item",
                "data-focus-key": "quick/music",
                onclick: () => {
                  const nowOn = setting("play", true) !== false;
                  userPaused = false;
                  lastPlay = !nowOn;
                  playLocal = !nowOn;
                  ctx.settings.set("play", !nowOn);
                  apply();
                },
              },
              h("span", { class: "mm-q-note" }, "♪"),
              h("span", { class: "mm-q-text" }, h("span", null, t("Musik", "Music")), h("small", null, sub)),
              h("span", { class: ["mm-q-state", on && "on"] }, state)
            )
          )
        );
      },
    });
  }

  document.addEventListener("click", (e) => {
    const b = e.target && e.target.closest ? e.target.closest("[data-rlc-music]") : null;
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    if (b.dataset.rlcMusic === "next") {
      userPaused = false;
      next();
    } else {
      userPaused = playing();
      apply();
    }
  });
};
