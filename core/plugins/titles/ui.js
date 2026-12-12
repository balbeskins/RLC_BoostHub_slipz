"use strict";

/**
 * Titles (game window): the page Team → Titles.
 * Left your club's players (you first), right a preview of the name plate and the titles to choose from.
 * Selecting a player shows his titles at once; moving over a title previews it, ✕ / click keeps it.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const t = ctx.t;
  const L = (de, en) => ({ de, en });

  // section names of the settings page (by English text, so language packs can translate them too)
  ctx.i18n.add({ de: { "Your choice": "Deine Wahl", "New titles": "Neue Titel" } });

  const snap = () => ctx.game.snapshot() || {};
  const inCareer = () => {
    const c = snap().career;
    return !!(c && Array.isArray(c.teams));
  };

  ctx.ui.addTab({
    id: "titles.pick",
    section: "team",
    title: L("Titel", "Titles"),
    subtitle: L("Welcher Titel in Rocket League über dem Auto steht. Gilt ab dem nächsten Match.", "Which title shows above the car in Rocket League. Applies from the next match."),
    order: 90,
    visible: () => inCareer() && ctx.settings.get("pick") !== false,
    render: (el) => renderPage(el),
  });

  // ---------------------------------------------------------------- page

  function renderPage(el) {
    let alive = true;
    const page = h("div", { class: "titles-page" }, h("div", { class: "rlc-empty titles-empty" }, t(L("Lädt …", "Loading …"))));
    el.append(page);
    ctx
      .invoke("view")
      .then((v) => {
        if (!alive) return;
        page.textContent = "";
        if (!v || !v.ok || !v.players.length) {
          page.append(h("div", { class: "rlc-empty titles-empty" }, t(L("Keine Karriere geladen.", "No career loaded."))));
          return;
        }
        build(page, v);
      })
      .catch((e) => {
        if (!alive) return;
        page.textContent = "";
        page.append(h("div", { class: "rlc-problem" }, t("core.error", { msg: e.message })));
      });
    return () => {
      alive = false;
    };
  }

  function build(page, view) {
    const players = view.players;
    let current = players[0];
    const items = new Map(); // player id -> list button

    const list = h("div", { class: "titles-list" });
    for (const p of players) {
      const item = h(
        "button",
        {
          type: "button",
          class: "titles-player",
          "data-focus-key": "titles/player/" + p.id,
          onfocus: () => select(p.id),
          onclick: () => select(p.id),
        },
        face(p, 44),
        h("span", { class: "titles-player-text" }, h("b", null, p.name), h("span", { class: "titles-player-sub" })),
        p.isUser ? h("span", { class: "rlc-chip gold" }, t(L("Du", "You"))) : null
      );
      items.set(p.id, item);
      list.append(item);
    }
    const detail = h("div", { class: "titles-detail" });
    page.append(
      h(
        "div",
        { class: "titles-wrap" },
        h("div", { class: "titles-col" }, h("div", { class: "rlc-section-title titles-head" }, t(L("Spieler", "Players")), h("span", { class: "titles-count num" }, String(players.length))), list),
        detail
      )
    );
    for (const p of players) drawItem(p);
    select(current.id);

    function drawItem(p) {
      const item = items.get(p.id);
      if (!item) return;
      const sub = item.querySelector(".titles-player-sub");
      const shown = shownTitle(p);
      sub.textContent = shown ? shown.display + (p.pick ? "" : " · " + t(L("automatisch", "automatic"))) : t(L("Kein Titel", "No title"));
      item.classList.toggle("on", p === current);
    }

    function select(id) {
      const p = players.find((x) => x.id === id);
      if (!p || (p === current && detail.firstChild)) return;
      current = p;
      for (const x of players) drawItem(x);
      drawDetail();
    }

    function drawDetail() {
      const p = current;
      detail.textContent = "";
      const plate = h("div", { class: "titles-plate" });
      const drawPlate = (title) => {
        plate.textContent = "";
        plate.append(
          face(p, 72),
          h(
            "div",
            { class: "titles-plate-text" },
            h("span", { class: "titles-plate-club" }, (view.club || "").toUpperCase()),
            h("b", { class: "titles-plate-name" }, p.name),
            h("span", { class: ["titles-plate-title", tone(title)] }, title ? title.display.toUpperCase() : t(L("Kein Titel", "No title")).toUpperCase())
          )
        );
      };
      drawPlate(shownTitle(p));

      const options = h("div", { class: "titles-options" });
      const choices = [{ key: null, auto: true }].concat(p.choices);
      const buttons = choices.map((c) => {
        const title = c.auto ? p.auto : c;
        const b = h(
          "button",
          {
            type: "button",
            class: ["titles-opt", (c.key || null) === (p.pick || null) ? "on" : ""],
            "data-focus-key": "titles/opt/" + (c.key || "auto"),
            onfocus: () => drawPlate(title),
            onmouseenter: () => drawPlate(title),
            onclick: () => choose(c.key || null),
          },
          h("span", { class: "titles-radio" }),
          // one column of trophies (empty for titles of other events), only when our pictures are there
          ctx.ui.asset("misc") ? h("span", { class: "titles-trophy-slot" }, c.auto ? null : trophyOf(c)) : null,
          h(
            "span",
            { class: "titles-opt-text" },
            h("b", null, c.auto ? t(L("Automatisch", "Automatic")) : c.display),
            h(
              "span",
              null,
              c.auto
                ? p.auto
                  ? t(L("Das Spiel wählt den besten: {title}", "The game picks the best: {title}"), { title: p.auto.display })
                  : t(L("Noch kein Titel", "No title yet"))
                : kindLabel(c)
            )
          ),
          c.auto ? null : toneTag(c)
        );
        b.dataset.key = c.key || "";
        return b;
      });
      options.append(...buttons);
      // leaving the list (or the mouse leaving it): the preview shows what is chosen again
      const back = () => drawPlate(shownTitle(current));
      options.addEventListener("focusout", (e) => {
        if (!options.contains(/** @type {any} */ (e.relatedTarget))) back();
      });
      options.addEventListener("mouseleave", back);

      ctx.dom.append(
        detail,
        [h("div", { class: "rlc-section-title titles-head" }, t(L("Vorschau", "Preview"))),
        plate,
        h(
          "p",
          { class: "titles-note" },
          t(p.isUser ? L("So steht der Titel in Rocket League über deinem Auto.", "This is how the title shows above your car in Rocket League.") : L("So steht der Titel in Rocket League über seinem Auto.", "This is how the title shows above the car in Rocket League."))
        ),
        h("div", { class: "rlc-section-title titles-head" }, t(L("Titel wählen", "Choose a title")), h("span", { class: "titles-count num" }, String(p.choices.length))),
        p.choices.length ? null : h("p", { class: "titles-note" }, t(L("Noch keine Titel verdient. Gewinne ein Open, ein Major oder die WM.", "No titles earned yet. Win an Open, a Major or the Worlds."))),
        options]
      );

      function choose(key) {
        const who = current;
        ctx
          .invoke("pick", { playerId: who.id, key })
          .then((res) => {
            if (!res || !res.ok) {
              ctx.ui.toast(t("core.error", { msg: (res && res.error) || "?" }), "error");
              return;
            }
            Object.assign(who, res.player);
            drawItem(who);
            if (who !== current) return;
            for (const b of buttons) b.classList.toggle("on", (b.dataset.key || null) === (who.pick || null));
            ctx.ui.toast(t(key ? L("Titel gespeichert. Ab dem nächsten Match zu sehen.", "Title saved. Shown from the next match.") : L("Wieder automatisch.", "Back to automatic.")));
          })
          .catch((e) => ctx.ui.toast(t("core.error", { msg: e.message }), "error"));
      }
    }
  }

  // ---------------------------------------------------------------- helpers

  /** the title the player shows now: his pick, else the game's choice */
  function shownTitle(p) {
    const picked = p.pick ? p.choices.find((c) => c.key === p.pick) : null;
    return picked || p.auto || null;
  }

  /** gold for the big titles (Worlds, Majors, world titles in 1v1/2v2), light for the others */
  /** how the title looks over the car in Rocket League: gold and glowing (champion titles) or white */
  function toneTag(c) {
    const k = tone(c);
    return h("span", { class: ["titles-tone", k] }, h("i", { class: ["titles-dot", k] }), t(k === "gold" ? L("Goldene Schrift", "Gold lettering") : L("Weisse Schrift", "White lettering")));
  }
  function tone(title) {
    if (!title) return "none";
    return /^(worlds|major|season|solo)_champion$|^multi_worlds$|_worlds$/.test(title.kind || "") ? "gold" : "light";
  }

  /** the trophy of the event a title comes from (core/assets/misc/trophy-*.png), or null */
  function trophyOf(c) {
    const k = (c && c.kind) || "";
    const which = /world_?cup/.test(k) ? "worldcup" : /worlds/.test(k) ? "worlds" : /major/.test(k) ? "major" : /regional|_open$/.test(k) ? "regional" : null;
    return which ? ctx.ui.picture(`misc/trophy-${which}.png`, { className: "titles-trophy" }) : null;
  }

  function kindLabel(c) {
    const k = c.kind || "";
    if (k === "multi_worlds") return t(L("Mehrfacher Weltmeister", "Multiple world champion"));
    if (/champion$|_worlds$|_open$/.test(k)) return t(L("Sieg", "Win")) + (c.year ? " · " + c.year : "");
    if (/finalist$/.test(k)) return t(L("Finale", "Final")) + (c.year ? " · " + c.year : "");
    return c.year ? String(c.year) : "";
  }

  function face(p, size) {
    const s = snap();
    const avatar = p.isUser ? (s.social && s.social.profile && s.social.profile.avatar) || (s.career && s.career.profile && s.career.profile.avatar) : null;
    const ph = !avatar && s.photoById ? s.photoById[p.id] : null;
    const src = avatar || (ph ? ph.src || "players/" + encodeURI(ph.file) : null);
    const box = h("span", { class: "titles-face", style: { width: size + "px", height: size + "px" } });
    // no photo: our silhouette (core/assets/misc) when the pictures are there, else the initials
    if (ctx.ui.asset("misc")) box.classList.add("rlc-ph-player");
    else box.append(h("span", { class: "titles-initials" }, initialsOf(p.name)));
    if (src) {
      const img = h("img", { src, alt: "", style: ph ? { objectPosition: `${ph.x == null ? 50 : ph.x}% ${ph.y == null ? 50 : ph.y}%` } : null });
      img.addEventListener("error", () => img.remove());
      box.append(img);
    }
    return box;
  }

  function initialsOf(name) {
    const parts = String(name || "?").trim().split(/\s+/);
    return (parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2)).toUpperCase();
  }

  ctx.ui.addStyle(`
.titles-page { min-height: 0; }
.titles-wrap {
  display: grid; grid-template-columns: minmax(300px, 400px) minmax(0, 1fr); gap: 34px;
  height: calc(100vh - var(--rlc-header-h) - var(--rlc-tabs-h) - var(--rlc-hints-h) - 170px); min-height: 420px;
}
.titles-col, .titles-detail { display: flex; flex-direction: column; min-height: 0; min-width: 0; }
.titles-head { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; }
.titles-detail .titles-head:not(:first-child) { margin-top: 26px; }
.titles-count { padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,.06); color: var(--rlc-text-dim); letter-spacing: 0; }
.titles-list, .titles-options { flex: 1 1 auto; min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 6px; padding: 4px; margin: -4px; }
.titles-list::-webkit-scrollbar, .titles-options::-webkit-scrollbar { width: 8px; }
.titles-list::-webkit-scrollbar-thumb, .titles-options::-webkit-scrollbar-thumb { background: rgba(255,255,255,.1); border-radius: 4px; }

.titles-player {
  display: flex; align-items: center; gap: 14px; width: 100%; flex: none; padding: 10px 14px; text-align: left;
  border: 1px solid transparent; border-radius: 12px; background: rgba(255,255,255,.03); color: var(--rlc-text);
}
.titles-player:hover { background: rgba(255,255,255,.06); }
.titles-player.on { border-color: rgba(229,180,83,.55); background: linear-gradient(90deg, rgba(229,180,83,.14), rgba(229,180,83,.03)); }
.titles-player-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.titles-player-text b { font-size: 15.5px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.titles-player-sub { color: var(--rlc-text-dim); font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.titles-player.on .titles-player-text b { color: var(--rlc-gold-2); }

.titles-face { position: relative; flex: none; display: grid; place-items: center; overflow: hidden; border-radius: 10px; background: var(--rlc-surface-3); border: 1px solid var(--rlc-line-2); }
.titles-face img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.titles-initials { font: 700 14px/1 var(--rlc-font-num); color: var(--rlc-text-dim); }

.titles-plate {
  display: flex; align-items: center; gap: 20px; flex: none; padding: 18px 22px; border-radius: 14px;
  background: linear-gradient(180deg, rgba(27,30,37,.94), rgba(18,20,26,.94)); border: 1px solid var(--rlc-line);
  box-shadow: inset 3px 0 0 var(--rlc-gold);
}
.titles-plate-text { min-width: 0; display: flex; flex-direction: column; gap: 4px; }
.titles-plate-club { color: var(--rlc-text-faint); font-size: 11.5px; font-weight: 700; letter-spacing: .12em; }
.titles-plate-name { font-size: 24px; font-weight: 750; letter-spacing: -.01em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.titles-plate-title { font: 800 13px/1.25 var(--rlc-font-num); letter-spacing: .07em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.titles-plate-title.gold { color: #f6d58f; text-shadow: 0 0 10px rgba(229,180,83,.45); }
.titles-plate-title.light { color: #e8e8eb; text-shadow: 0 0 10px rgba(255,255,255,.18); }
.titles-plate-title.none { color: var(--rlc-text-faint); }
.titles-note { margin: 10px 0 0; color: var(--rlc-text-dim); font-size: 13px; }

.titles-opt {
  display: flex; align-items: center; gap: 14px; width: 100%; flex: none; padding: 11px 16px; text-align: left;
  border: 1px solid transparent; border-radius: 12px; background: rgba(255,255,255,.03); color: var(--rlc-text);
}
.titles-opt:hover { background: rgba(255,255,255,.06); }
.titles-opt-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.titles-opt-text b { font-size: 14.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.titles-opt-text span { color: var(--rlc-text-dim); font-size: 12.5px; }
.titles-radio { flex: none; width: 18px; height: 18px; border-radius: 50%; border: 2px solid var(--rlc-line-2); }
.titles-trophy-slot { flex: none; width: 40px; height: 40px; margin: -6px 0; }
.titles-trophy { width: 40px; height: 40px; filter: drop-shadow(0 4px 8px rgba(0,0,0,.45)); }
.titles-opt.on { border-color: rgba(229,180,83,.45); background: rgba(229,180,83,.08); }
.titles-opt.on .titles-radio { border-color: var(--rlc-gold); background: radial-gradient(circle, var(--rlc-gold) 0 4px, transparent 5px); }
.titles-opt.on .titles-opt-text b { color: var(--rlc-gold-2); }
.titles-tone { flex: none; display: inline-flex; align-items: center; gap: 7px; color: var(--rlc-text-faint); font-size: 12px; font-weight: 600; }
.titles-tone.gold { color: var(--rlc-gold-2); }
.titles-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: rgba(255,255,255,.35); }
.titles-dot.gold { background: var(--rlc-gold); box-shadow: 0 0 8px rgba(229,180,83,.7); }
`);
};
