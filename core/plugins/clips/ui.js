"use strict";

/**
 * Clips (window): Career > Clips. The recording's switch on top; the clips as pictures, the chosen one played on the
 * right; several of them chosen: a montage with its size, picture rate, music and look.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const kit = ctx.ui.kit;
  const L = (de, en) => ({ de, en });
  const t = (x, vars) => ctx.t(x, vars);
  const TAB = "clips.main";

  let cache = null;
  /** what plays on the right: { id } a clip, { montage } a film, or null */
  let shown = null;
  /** the clips of the next montage, in the order they were chosen */
  let list = [];
  let part = "clips";
  let busy = false;
  const opts = { title: "", size: 0, fps: 0, slow: true, cinema: true, sound: false, music: "" };

  async function load() {
    try {
      const v = await ctx.invoke("view");
      cache = v && v.ok ? v : null;
    } catch (e) {
      ctx.log.warn("clips view failed:", e);
    }
    if (cache) list = list.filter((id) => cache.clips.some((c) => c.id === id));
    return cache;
  }
  const again = () => load().then(() => ctx.ui.page === TAB && ctx.ui.refresh());
  async function act(name, p, ok) {
    if (busy) return null;
    busy = true;
    let r = null;
    try {
      r = await ctx.invoke(name, p);
      if (!r || !r.ok) ctx.ui.toast((r && r.error) || t(L("Das hat nicht geklappt.", "That did not work.")), "error");
      else if (ok) ctx.ui.toast(ok(r));
    } catch (e) {
      ctx.ui.toast(e.message, "error");
    }
    busy = false;
    await again();
    return r;
  }
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
  const lineOf = (c) => [c.match, c.score ? `${c.score[0]}:${c.score[1]}` : "", mmss(c.dur)].filter(Boolean).join(" · ");

  // ------------------------------------------------------------------ the player: a clip can lie in two pieces

  /** plays the pieces one after the other and starts again at the end */
  function player(parts, o = {}) {
    const v = h("video", { class: "cl-video", "data-focus-key": "cl/video", tabindex: "0", playsinline: "", onclick: () => (v.paused ? v.play().catch(() => {}) : v.pause()) });
    v.volume = 0.7;
    let i = -1;
    const go = (n) => {
      const p = parts[n];
      const same = i >= 0 && parts[i].src === p.src;
      i = n;
      const from = () => {
        try {
          v.currentTime = p.in || 0;
        } catch (e) {
          /* not ready yet: it starts at its beginning */
        }
        if (o.play !== false) v.play().catch(() => {});
      };
      if (same) return from();
      v.onloadedmetadata = from;
      v.src = p.src;
    };
    v.addEventListener("timeupdate", () => {
      const p = parts[i];
      if (p && p.out && v.currentTime >= p.out) go((i + 1) % parts.length);
    });
    v.addEventListener("ended", () => parts[0].out && go((i + 1) % parts.length));
    v.addEventListener("error", () => o.failed && o.failed());
    go(0);
    return v;
  }

  // ------------------------------------------------------------------ the page

  function switchCard(v) {
    const state = !v.available ? L("Die Aufnahme geht nur im Hub selbst.", "Recording only works in the hub itself.") : v.recording ? L("Die Aufnahme läuft.", "Recording.") : v.on ? L("An: Das nächste Match des Hubs in Rocket League wird aufgenommen.", "On: the next match of the hub in Rocket League is recorded.") : L("Aus: Es wird nichts aufgenommen.", "Off: nothing is recorded.");
    return h(
      "div",
      { class: "rlc-card cl-switch" },
      h("span", { class: ["cl-dot", v.recording && "on"] }),
      h("div", { class: "cl-t" }, h("b", null, t(L("Matches im Hintergrund aufnehmen", "Record matches in the background"))), h("small", null, t(state)), v.problem ? h("small", { class: "cl-bad" }, v.problem) : null),
      h("small", { class: "cl-room" }, t(L("{a} von {b} GB · {h}p, {f} Bilder{s}", "{a} of {b} GB · {h}p, {f} fps{s}"), { a: v.used, b: v.maxGB, h: v.quality.h, f: v.quality.fps, s: v.sound ? t(L(", mit Ton", ", with sound")) : "" })),
      kit.toggle({ value: v.on, key: "cl/on", label: L("Aufnahme", "Recording"), disabled: !v.available, onChange: (on) => act("record", { on }) })
    );
  }

  function clipTile(c) {
    const n = list.indexOf(c.id);
    return h(
      "div",
      { class: ["cl-tile", shown && shown.id === c.id && "on"] },
      h(
        "button",
        { class: "cl-pic", "data-focus-key": `cl/c/${c.id}`, onclick: () => ((shown = { id: c.id }), ctx.ui.refresh()), style: c.thumb ? { backgroundImage: `url("${c.thumb}")` } : null, "aria-label": `${c.name} ${lineOf(c)}` },
        c.star ? h("span", { class: "cl-star" }, "★") : null,
        h("span", { class: "cl-len num" }, mmss(c.dur))
      ),
      h("div", { class: "cl-t" }, h("b", null, [c.name, c.player].filter(Boolean).join(" · ")), h("small", null, [c.match, c.date].filter(Boolean).join(" · "))),
      h("button", { class: ["cl-pick", n >= 0 && "on"], "data-focus-key": `cl/p/${c.id}`, title: t(L("Für die Montage", "For the montage")), onclick: () => (n >= 0 ? (list = list.filter((x) => x !== c.id)) : list.length < cache.limits.max && (list = list.concat(c.id)), ctx.ui.refresh()) }, n >= 0 ? String(n + 1) : "+")
    );
  }

  function side(v) {
    const film = shown && shown.montage ? v.montages.find((m) => m.id === shown.montage && m.there) : null;
    const c = shown && shown.id ? v.clips.find((x) => x.id === shown.id) : null;
    if (film) {
      return h(
        "div",
        { class: "rlc-card cl-side" },
        player([{ src: film.src }]),
        h("div", { class: "cl-t" }, h("b", null, film.title), h("small", null, film.file)),
        h("div", { class: "cl-act" }, kit.button(L("Im Ordner zeigen", "Show in folder"), { small: true, key: "cl/show", onClick: () => act("folder", { id: film.id }) }))
      );
    }
    if (!c) return h("div", { class: "rlc-card cl-side" }, kit.empty({ size: "inline", text: L("Wähle einen Clip aus, um ihn anzuschauen.", "Choose a clip to watch it.") }));
    return h(
      "div",
      { class: "rlc-card cl-side" },
      player(c.parts),
      h("div", { class: "cl-t" }, h("b", null, [c.name, c.player].filter(Boolean).join(" · ")), h("small", null, [lineOf(c), c.event, c.date].filter(Boolean).join(" · "))),
      h(
        "div",
        { class: "cl-act" },
        kit.button(c.star ? L("Markierung weg", "Unmark") : L("Markieren", "Mark"), { small: true, key: "cl/star", title: t(L("Markierte Clips werden nie von selbst gelöscht.", "Marked clips are never deleted by themselves.")), onClick: () => act("star", { id: c.id }) }),
        kit.button(L("Löschen", "Delete"), {
          small: true,
          kind: "ghost",
          key: "cl/del",
          onClick: async () => {
            if (await kit.confirm({ title: L("Clip löschen?", "Delete the clip?"), text: L("Er ist dann weg.", "It is gone then."), yes: L("Löschen", "Delete"), danger: true })) (shown = null), act("delete", { id: c.id }, () => t(L("Gelöscht", "Deleted")));
          },
        })
      )
    );
  }

  function montageCard(v) {
    if (v.job)
      return kit.card({
        title: v.job.title,
        icon: "play",
        chip: `${Math.round(v.job.p * 100)} %`,
        body: [kit.progress(v.job.p), h("p", { class: "cl-hint" }, t(L("Die Montage wird geschnitten. Das dauert so lange, wie sie lang ist; du kannst weiterspielen.", "The montage is being cut. It takes as long as the film is; you can go on playing."))), h("div", { class: "cl-act" }, kit.button(L("Abbrechen", "Cancel"), { small: true, kind: "ghost", key: "cl/cancel", onClick: () => act("cancel", {}) }))],
      });
    const ready = list.length >= v.limits.min;
    const pick = (key, label, options, value, set) => h("label", { class: "cl-field" }, h("span", null, t(label)), kit.select({ value: String(value), options: options.map(([val, text]) => ({ value: String(val), label: text })), key, onChange: (x) => (set(x), ctx.ui.refresh()) }));
    const flip = (key, label, k) => h("label", { class: "cl-field" }, h("span", null, t(label)), kit.toggle({ value: opts[k], key, label, onChange: (x) => (opts[k] = x) }));
    return kit.card({
      title: L("Neue Montage", "New montage"),
      icon: "star",
      chip: t(L("{n} Clips", "{n} clips"), { n: list.length }),
      body: [
        h(
          "div",
          { class: "cl-form" },
          h("label", { class: "cl-field" }, h("span", null, t(L("Titel", "Title"))), kit.input({ value: opts.title, placeholder: L("Meine besten Szenen", "My best plays"), maxLength: 60, key: "cl/title", onInput: (x) => (opts.title = x) })),
          pick("cl/size", L("Auflösung", "Resolution"), [[0, t(L("Automatisch ({n}p)", "Automatic ({n}p)"), { n: v.auto.size })], ...v.sizes.map((s) => [s, s === 2160 ? "4K" : `${s}p`])], opts.size, (x) => (opts.size = Number(x))),
          pick("cl/fps", L("Bilder pro Sekunde", "Frames per second"), [[0, t(L("Automatisch ({n})", "Automatic ({n})"), { n: v.auto.fps })], ...v.rates.map((r) => [r, String(r)])], opts.fps, (x) => (opts.fps = Number(x))),
          pick("cl/music", L("Musik", "Music"), [["", t(L("Keine", "None"))], ...v.music.map((m) => [m.id, m.title])], opts.music, (x) => (opts.music = x)),
          flip("cl/slow", L("Zeitlupe im besten Moment", "Slow motion at the best moment"), "slow"),
          flip("cl/cinema", L("Kinoformat", "Cinema picture"), "cinema"),
          v.sound ? flip("cl/sound", L("Ton der Clips", "Sound of the clips"), "sound") : null
        ),
        h(
          "div",
          { class: "cl-act" },
          kit.button(L("Montage schneiden", "Cut the montage"), { kind: ready ? "gold" : "", key: "cl/make", disabled: busy || !ready || !v.available, onClick: () => act("montage", { ...opts, clips: list }, (r) => ((list = []), t(L("Wird geschnitten, etwa {s}", "Being cut, about {s}"), { s: mmss(r.length) }))) }),
          kit.button(L("Beste auswählen", "Choose the best"), { small: true, key: "cl/best", disabled: v.clips.length < v.limits.min, onClick: () => ((list = v.best.slice()), ctx.ui.refresh()) }),
          list.length ? kit.button(L("Leeren", "Clear"), { small: true, kind: "ghost", key: "cl/clear", onClick: () => ((list = []), ctx.ui.refresh()) }) : null
        ),
        h("p", { class: "cl-hint" }, ready ? t(L("Sie kommt nach {f}.", "It goes to {f}."), { f: v.folder }) : t(L("Wähle mit + mindestens {n} Clips.", "Choose at least {n} clips with +."), { n: v.limits.min })),
      ],
    });
  }

  function films(v) {
    if (!v.montages.length) return kit.empty({ size: "inline", text: L("Noch keine Montage.", "No montage yet.") });
    return kit.list(v.montages.map((m) => kit.row({ title: m.title, text: m.there ? `${mmss(m.seconds)} · ${m.mb} MB · ${m.made.slice(0, 10)}` : t(L("Die Datei wurde verschoben oder gelöscht.", "The file was moved or deleted.")), key: `cl/m/${m.id}`, disabled: !m.there, onClick: () => ((shown = { montage: m.id }), ctx.ui.refresh()) })));
  }

  function draw(el, v, api) {
    const pills = kit.pills({ key: "cl/part", value: part, items: [{ id: "clips", title: `${t(L("Clips", "Clips"))} · ${v.clips.length}` }, { id: "films", title: `${t(L("Montagen", "Montages"))} · ${v.montages.length}` }], onSelect: (id) => ((part = id), ctx.ui.refresh()) });
    if (api && api.head) api.head({ center: pills });
    else el.append(pills);
    const main = part === "films" ? films(v) : v.clips.length ? h("div", { class: "cl-grid" }, v.clips.map(clipTile)) : kit.empty({ icon: "play", title: L("Noch keine Clips", "No clips yet"), text: v.on ? L("Spiel ein Match des Hubs in Rocket League: Deine Tore und Paraden landen hier.", "Play a match of the hub in Rocket League: your goals and saves land here.") : L("Schalte oben die Aufnahme ein und spiel ein Match.", "Switch the recording on above and play a match.") });
    el.append(switchCard(v), h("div", { class: "cl-stage" }, h("div", { class: "cl-main" }, main), h("div", { class: "cl-col" }, side(v), montageCard(v))));
  }

  ctx.ui.addTab({
    id: TAB,
    section: "career",
    order: 42,
    title: L("Clips", "Clips"),
    pageTitle: L("Clips und Montagen", "Clips and montages"),
    subtitle: L("Szenen aus Rocket League, als Video auf deinem PC.", "Scenes from Rocket League, as a video on your PC."),
    render(el, api) {
      const root = h("div", { class: "cl-root" });
      el.append(root);
      const before = JSON.stringify(cache);
      if (cache) draw(root, cache, api);
      else root.append(kit.empty({ size: "inline", text: L("Lädt …", "Loading …") }));
      load().then((v) => {
        if (!root.isConnected || !v || JSON.stringify(v) === before) return;
        ctx.dom.keepFocus(root, () => {
          root.textContent = "";
          draw(root, v, api);
        });
      });
      // a film that plays on behind another page would be heard
      return () => root.querySelectorAll("video").forEach((x) => (x.pause(), x.removeAttribute("src")));
    },
  });

  ctx.on("changed", (m) => {
    const last = m && m.last;
    if (last) {
      if (last.ok) ctx.ui.notify({ kicker: t(L("Clips", "Clips")), title: t(L("Deine Montage ist fertig", "Your montage is ready")), text: last.title, action: { label: t(L("Ansehen", "Watch")), run: () => ((part = "films"), (shown = { montage: last.id }), ctx.ui.select(TAB)) } });
      else ctx.ui.toast(last.error, "error");
    }
    // while a film plays, only the progress moves: drawing the page again would start it anew
    if (ctx.ui.page !== TAB) return void (cache = null);
    if (m && m.job && cache && cache.job) return void ((cache.job.p = m.job.p), bar(m.job.p));
    again();
  });
  function bar(p) {
    const el = ctx.ui.root ? ctx.ui.root() : null;
    const x = el && el.querySelector ? el.querySelector(".cl-col .rlc-progress i, .cl-col .rlc-progress > *") : null;
    if (x) x.style.width = Math.round(p * 100) + "%";
  }

  ctx.ui.addStyle(CSS);
  // the menu inside Rocket League draws it its own way
  if (typeof RLC !== "undefined") RLC.clips = { view: () => ctx.invoke("view"), call: (name, p) => ctx.invoke(name, p), player, mmss, lineOf, opts };
};

const CSS = `
.cl-switch.rlc-card { display: flex; align-items: center; gap: 16px; margin: 0 0 18px; padding: 14px 20px; }
.cl-dot { width: 12px; height: 12px; border-radius: 50%; background: var(--rlc-text-faint); flex: none; }
.cl-dot.on { background: #e5484d; box-shadow: 0 0 0 4px rgba(229,72,77,.22); }
.cl-t { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.cl-t b { font-size: 14.5px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.cl-t small { color: var(--rlc-text-dim); font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; }
.cl-t .cl-bad { color: var(--rlc-bad); }
.cl-room { color: var(--rlc-text-faint); font-size: 12.5px; }
.cl-stage { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(340px, 1fr); gap: 22px; align-items: start; }
.cl-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 16px; }
.cl-tile { position: relative; display: flex; flex-direction: column; gap: 8px; padding: 8px; border-radius: 14px; border: 1px solid var(--rlc-line); }
.cl-tile.on { border-color: var(--rlc-gold); }
.cl-pic { position: relative; aspect-ratio: 16 / 9; width: 100%; border: 0; border-radius: 9px; background: #14161d center / cover no-repeat; }
.cl-pic:focus-visible, .cl-pic.gp-focus { outline: 2px solid var(--rlc-gold); outline-offset: 2px; }
.cl-len { position: absolute; right: 6px; bottom: 6px; padding: 2px 6px; border-radius: 6px; background: rgba(0,0,0,.72); color: #fff; font-size: 12px; }
.cl-star { position: absolute; left: 8px; top: 5px; color: var(--rlc-gold); font-size: 16px; text-shadow: 0 1px 3px #000; }
.cl-pick { position: absolute; right: 14px; top: 14px; width: 30px; height: 30px; border-radius: 50%; border: 1px solid rgba(255,255,255,.5); background: rgba(0,0,0,.6); color: #fff; font: 700 15px var(--rlc-font-num); }
.cl-pick.on { background: var(--rlc-gold); border-color: var(--rlc-gold); color: #17130a; }
.cl-col { display: flex; flex-direction: column; gap: 18px; min-width: 0; }
.cl-col .rlc-card { margin: 0; }
.cl-side { display: flex; flex-direction: column; gap: 12px; }
.cl-switch .rlc-toggle { flex: none; }
.cl-video { width: 100%; max-height: 34vh; aspect-ratio: 16 / 9; border-radius: 10px; background: #000; }
.cl-act { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
.cl-form { display: flex; flex-direction: column; gap: 10px; }
.cl-field { display: flex; align-items: center; justify-content: space-between; gap: 14px; font-size: 14px; color: var(--rlc-text-dim); }
.cl-field > :last-child { flex: none; max-width: 60%; }
.cl-hint { margin: 10px 0 0; color: var(--rlc-text-faint); font-size: 13px; line-height: 1.45; overflow-wrap: anywhere; }
@media (max-width: 1150px) { .cl-stage { grid-template-columns: 1fr; } }
`;
