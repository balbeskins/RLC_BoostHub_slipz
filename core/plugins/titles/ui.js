"use strict";

/**
 * Titles (game window): the page Garage → Title.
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

  // a title earned (a ranked season, an event): a notice that leads to the title page
  ctx.on("earned", (m) => {
    if (!m || !m.text) return;
    ctx.ui.notify({
      kicker: L("Neuer Titel", "New title"),
      title: m.text,
      text: m.src ? t(m.src) : "",
      action: { label: L("Titel wählen", "Pick title"), run: () => ctx.ui.select("titles.pick") },
      timeout: 12000,
    });
  });

  ctx.ui.addTab({
    id: "titles.pick",
    section: "garage",
    title: L("Titel", "Title"),
    subtitle: L("Welcher Titel in Rocket League über dem Auto steht. Gilt ab dem nächsten Match.", "Which title shows above the car in Rocket League. Applies from the next match."),
    order: 20,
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
    let mode = "earned";
    let customs = view.custom || [];
    let editing = null;
    const allQ = { q: "", group: null, offset: 0 };
    let allTicket = 0;
    let searchTimer = null;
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
            h("span", { class: ["titles-plate-title", tone(title)], style: look(title) }, title ? title.display.toUpperCase() : t(L("Kein Titel", "No title")).toUpperCase())
          )
        );
      };
      drawPlate(shownTitle(p));

      // three lists: the titles he has won, every title of Rocket League, your own titles
      const tabs = [["earned", L("Verdient", "Earned"), p.choices.length + 1]];
      if (view.settings.all) tabs.push(["all", L("Alle Titel", "All titles"), view.total]);
      if (view.settings.custom) tabs.push(["custom", L("Eigene", "Own"), customs.length]);
      if (!tabs.some((x) => x[0] === mode)) mode = "earned";
      const tabRow = h(
        "div",
        { class: "titles-tabs" },
        tabs.map(([id, label, n]) =>
          h(
            "button",
            {
              type: "button",
              class: ["titles-tab", id === mode ? "on" : ""],
              "data-focus-key": "titles/tab/" + id,
              onclick: () => {
                if (mode === id) return;
                mode = id;
                drawDetail();
              },
            },
            t(label),
            h("span", { class: "titles-count num" }, n.toLocaleString("de-CH"))
          )
        )
      );
      const options = h("div", { class: "titles-options" });
      // leaving the list (or the mouse leaving it): the preview shows what is chosen again
      const back = () => drawPlate(shownTitle(current));
      options.addEventListener("focusout", (e) => {
        if (!options.contains(/** @type {any} */ (e.relatedTarget))) back();
      });
      options.addEventListener("mouseleave", back);

      /** one title to pick: radio, text (in its colour), what it is */
      const optRow = (c, sub, extra) => {
        const b = h(
          "button",
          {
            type: "button",
            class: ["titles-opt", (c.key || null) === (p.pick || null) ? "on" : ""],
            "data-focus-key": "titles/opt/" + (c.key || "auto"),
            onfocus: () => drawPlate(c.auto ? p.auto : c),
            onmouseenter: () => drawPlate(c.auto ? p.auto : c),
            onclick: () => choose(c.key || null),
          },
          h("span", { class: "titles-radio" }),
          extra && extra.trophy !== undefined ? extra.trophy : null,
          h("span", { class: "titles-opt-text" }, h("b", { style: c.auto ? null : look(c) }, c.auto ? t(L("Automatisch", "Automatic")) : c.display), h("span", null, sub)),
          extra && extra.tail ? extra.tail : null
        );
        b.dataset.key = c.key || "";
        return b;
      };

      function earnedList() {
        const choices = [{ key: null, auto: true }].concat(p.choices);
        for (const c of choices) {
          const sub = c.auto
            ? p.auto
              ? t(L("Das Spiel wählt den besten: {title}", "The game picks the best: {title}"), { title: p.auto.display })
              : t(L("Noch kein Titel", "No title yet"))
            : kindLabel(c);
          // one column of trophies (empty for titles of other events), only when our pictures are there
          const trophy = ctx.ui.asset("misc") ? h("span", { class: "titles-trophy-slot" }, c.auto ? null : trophyOf(c)) : undefined;
          options.append(optRow(c, sub, { trophy, tail: c.auto ? null : toneTag(c) }));
        }
        if (!p.choices.length) options.append(h("p", { class: "titles-note" }, t(L("Noch keine Titel verdient. Gewinne ein Open, ein Major oder die WM, hol dir eine Ranked-Saison-Belohnung oder schalte einen Zähler frei.", "No titles earned yet. Win an Open, a Major or the Worlds, earn a ranked season reward or unlock a tracker."))));
        // your own player: what the trackers still give (the next step of each)
        if (p.isUser && (view.trackers || []).length) {
          options.append(h("div", { class: "rlc-section-title titles-head" }, t(L("Zähler: nächste Stufe", "Trackers: next step"))));
          const grid = h("div", { class: "titles-track" });
          for (const x of view.trackers) {
            if (x.next == null && x.step >= 0) continue;
            const goal = x.next != null ? x.next : 0;
            const pct = goal ? Math.min(100, Math.round((x.value / goal) * 100)) : 100;
            grid.append(
              h(
                "div",
                { class: "titles-track-row" },
                h("b", null, x.label),
                h("span", { class: "num" }, `${x.value.toLocaleString("en-US")} / ${goal.toLocaleString("en-US")}`),
                h("i", { class: "titles-track-bar" }, h("i", { style: { width: pct + "%" } }))
              )
            );
          }
          options.append(grid);
        }
      }

      function allList() {
        const search = h("input", {
          type: "search",
          class: "titles-search",
          placeholder: t(L("Titel suchen, z. B. Grand Champion, RLCS, Season 5 …", "Search titles, e.g. Grand Champion, RLCS, Season 5 …")),
          "data-focus-key": "titles/search",
          value: allQ.q,
          oninput: (e) => {
            allQ.q = e.target.value;
            allQ.offset = 0;
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => loadAll(false), 180);
          },
        });
        const groups = h(
          "div",
          { class: "titles-groups" },
          [null, ...view.groups].map((g) =>
            h(
              "button",
              {
                type: "button",
                class: ["titles-group", (allQ.group || null) === g ? "on" : ""],
                "data-focus-key": "titles/group/" + (g || "all"),
                onclick: () => {
                  allQ.group = g;
                  allQ.offset = 0;
                  groups.querySelectorAll(".titles-group").forEach((x) => x.classList.toggle("on", x.dataset.g === String(g)));
                  loadAll(false);
                },
                dataset: { g: String(g) },
              },
              t(GROUP_NAME[g || "all"])
            )
          )
        );
        const rows = h("div", { class: "titles-rows" });
        options.append(search, groups, rows);
        loadAll(false);

        function loadAll(more) {
          const ask = { q: allQ.q, group: allQ.group, offset: more ? allQ.offset : 0, limit: 60 };
          const ticket = ++allTicket;
          ctx.invoke("catalog", ask).then((r) => {
            if (ticket !== allTicket || !rows.isConnected) return;
            if (!more) rows.textContent = "";
            const old = rows.querySelector(".titles-more");
            if (old) old.remove();
            if (!r || !r.ok) {
              rows.append(h("p", { class: "titles-note" }, t(L("Die Titelliste ist ausgeschaltet.", "The list of titles is off."))));
              return;
            }
            if (!r.items.length && !more) rows.append(h("p", { class: "titles-note" }, t(L("Kein Titel gefunden.", "No title found."))));
            for (const c of r.items) rows.append(optRow(c, t(GROUP_NAME[c.group] || GROUP_NAME.other), { tail: colorDot(c) }));
            allQ.offset = ask.offset + r.items.length;
            if (allQ.offset < r.total)
              rows.append(
                h(
                  "button",
                  { type: "button", class: "rlc-btn small titles-more", "data-focus-key": "titles/more", onclick: () => loadAll(true) },
                  t(L("Mehr zeigen ({n} von {all})", "Show more ({n} of {all})"), { n: allQ.offset.toLocaleString("de-CH"), all: r.total.toLocaleString("de-CH") })
                )
              );
          });
        }
      }

      function customList() {
        const form = h("div", { class: "titles-form" });
        const draft = { n: editing ? editing.n : null, text: editing ? editing.text : "", color: editing ? editing.colorIndex : Math.max(0, view.colors.findIndex((c) => /^BF5FFF$/i.test(c.c) && c.g)) };
        const previewOf = () => ({ display: draft.text || t(L("Dein Titel", "Your title")), color: (view.colors[draft.color] || {}).c, glow: (view.colors[draft.color] || {}).g, kind: "custom" });
        const input = h("input", {
          type: "text",
          class: "titles-search",
          maxlength: String(view.maxText),
          placeholder: t(L("Dein Titel (bis {n} Zeichen)", "Your title (up to {n} characters)"), { n: view.maxText }),
          "data-focus-key": "titles/custom/text",
          value: draft.text,
          oninput: (e) => {
            draft.text = e.target.value;
            drawPlate(previewOf());
          },
        });
        const swatches = h(
          "div",
          { class: "titles-swatches" },
          view.colors.map((c) =>
            h(
              "button",
              {
                type: "button",
                class: ["titles-swatch", c.i === draft.color ? "on" : ""],
                title: t(L(c.de, c.en)),
                "aria-label": t(L(c.de, c.en)),
                "data-focus-key": "titles/color/" + c.i,
                onfocus: () => drawPlate({ ...previewOf(), color: c.c, glow: c.g }),
                onclick: () => {
                  draft.color = c.i;
                  swatches.querySelectorAll(".titles-swatch").forEach((x, k) => x.classList.toggle("on", k === c.i));
                  colorName.textContent = t(L(c.de, c.en));
                  drawPlate(previewOf());
                },
              },
              h("span", { style: look({ color: c.c, glow: c.g }) }, "Aa")
            )
          )
        );
        const colorName = h("span", { class: "titles-color-name" }, view.colors[draft.color] ? t(L(view.colors[draft.color].de, view.colors[draft.color].en)) : "");
        const save = () =>
          ctx.invoke("customSave", { n: draft.n, text: draft.text, color: draft.color }).then((r) => {
            if (!r || !r.ok) {
              const why = r && r.error;
              ctx.ui.toast(t(why === "text" ? L("Schreib zuerst einen Text.", "Write a text first.") : why === "full" ? L("Höchstens {n} eigene Titel.", "At most {n} own titles.") : L("Das ging nicht.", "That did not work."), { n: view.maxCustom }), "error");
              return;
            }
            customs = r.custom;
            editing = null;
            ctx.ui.toast(t(L("Eigener Titel gespeichert. Wähle ihn für einen Spieler aus.", "Own title saved. Pick it for a player.")));
            drawDetail();
          });
        form.append(
          h("div", { class: "titles-form-row" }, input),
          h("div", { class: "titles-form-row" }, h("span", { class: "titles-form-k" }, t(L("Farbe", "Colour"))), colorName),
          swatches,
          h(
            "div",
            { class: "titles-form-row" },
            h("button", { type: "button", class: "rlc-btn gold small", "data-focus-key": "titles/custom/save", onclick: save }, t(draft.n != null ? L("Änderung speichern", "Save the change") : L("Titel anlegen", "Create title"))),
            draft.n != null
              ? h(
                  "button",
                  {
                    type: "button",
                    class: "rlc-btn small",
                    "data-focus-key": "titles/custom/cancel",
                    onclick: () => {
                      editing = null;
                      drawDetail();
                    },
                  },
                  t(L("Abbrechen", "Cancel"))
                )
              : null
          )
        );
        options.append(form);
        if (!customs.length) options.append(h("p", { class: "titles-note" }, t(L("Noch keine eigenen Titel. Sie gelten für alle deine Spieler.", "No own titles yet. They work for all your players."))));
        for (const c of customs) {
          const edit = h(
            "button",
            {
              type: "button",
              class: "rlc-btn small titles-mini",
              "data-focus-key": "titles/custom/edit/" + c.n,
              onclick: (e) => {
                e.stopPropagation();
                editing = c;
                drawDetail();
              },
            },
            t(L("Ändern", "Edit"))
          );
          const del = h(
            "button",
            {
              type: "button",
              class: "rlc-btn small titles-mini",
              "data-focus-key": "titles/custom/del/" + c.n,
              onclick: (e) => {
                e.stopPropagation();
                ctx.invoke("customDelete", { n: c.n }).then((r) => {
                  if (!r || !r.ok) return;
                  customs = r.custom;
                  for (const x of players) if (x.pick === c.key) Object.assign(x, { pick: null, picked: null });
                  for (const x of players) drawItem(x);
                  drawDetail();
                });
              },
            },
            t(L("Löschen", "Delete"))
          );
          const name = view.colors[c.colorIndex];
          options.append(optRow(c, name ? t(L(name.de, name.en)) : "", { tail: h("span", { class: "titles-mini-row" }, edit, del) }));
        }
        drawPlate(previewOf());
      }

      if (mode === "all") allList();
      else if (mode === "custom") customList();
      else earnedList();

      ctx.dom.append(
        detail,
        [h("div", { class: "rlc-section-title titles-head" }, t(L("Vorschau", "Preview"))),
        plate,
        h(
          "p",
          { class: "titles-note" },
          t(p.isUser ? L("So steht der Titel in Rocket League über deinem Auto.", "This is how the title shows above your car in Rocket League.") : L("So steht der Titel in Rocket League über seinem Auto.", "This is how the title shows above the car in Rocket League."))
        ),
        h("div", { class: "rlc-section-title titles-head" }, t(L("Titel wählen", "Choose a title"))),
        tabRow,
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
            for (const b of options.querySelectorAll(".titles-opt")) b.classList.toggle("on", (b.dataset.key || null) === (who.pick || null));
            drawPlate(shownTitle(who));
            ctx.ui.toast(t(key ? L("Titel gespeichert. Ab dem nächsten Match zu sehen.", "Title saved. Shown from the next match.") : L("Wieder automatisch.", "Back to automatic.")));
          })
          .catch((e) => ctx.ui.toast(t("core.error", { msg: e.message }), "error"));
      }
    }
  }

  // ---------------------------------------------------------------- helpers

  /** the title the player shows now: his pick, else the game's choice */
  function shownTitle(p) {
    const picked = p.pick ? p.picked || p.choices.find((c) => c.key === p.pick) : null;
    return picked || p.auto || null;
  }

  const GROUP_NAME = {
    all: L("Alle", "All"),
    ranked: L("Ranked & Saisons", "Ranked & seasons"),
    esports: L("RLCS & Esports", "RLCS & esports"),
    tournaments: L("Turniere", "Tournaments"),
    community: L("Community", "Community"),
    other: L("Events, Rocket Pass & mehr", "Events, Rocket Pass & more"),
  };
  const hexOk = (x) => /^[0-9A-Fa-f]{6}$/.test(x || "");
  /** a title in its Rocket League colours: text colour and glow (only for titles that carry them) */
  function look(title) {
    if (!title || (!hexOk(title.color) && !hexOk(title.glow))) return null;
    const st = {};
    if (hexOk(title.color)) st.color = "#" + title.color;
    if (hexOk(title.glow) && title.glow !== "000000") {
      st.textShadow = `0 0 8px #${title.glow}, 0 0 2px #${title.glow}`;
      st["--t-glow"] = "#" + title.glow;
      st.animation = "titles-glow 2.4s ease-in-out infinite";
    }
    return st;
  }
  function colorDot(c) {
    const st = look(c) || {};
    return h("i", { class: "titles-cdot", style: { background: st.color || "#e8e8eb", boxShadow: hexOk(c.glow) ? `0 0 8px #${c.glow}` : "none" } });
  }

  /** gold for the big titles (Worlds, Majors, world titles in 1v1/2v2), light for the others */
  /** how the title looks over the car in Rocket League: gold and glowing (champion titles) or white */
  function toneTag(c) {
    const k = tone(c);
    return h("span", { class: ["titles-tone", k] }, h("i", { class: ["titles-dot", k] }), t(k === "gold" ? L("Goldene Schrift", "Gold lettering") : L("Weisse Schrift", "White lettering")));
  }
  function tone(title) {
    if (!title) return "none";
    if (title.kind === "rl" || title.kind === "custom" || title.kind === "earned") return look(title) ? "own" : "light";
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
    if (k === "earned") {
      const src = c.src ? t(c.src) : "";
      if (!c.live) return src;
      return [src, t(L("zählt mit", "keeps counting")), c.next ? t(L("nächste Stufe bei {n}", "next step at {n}"), { n: Number(c.next).toLocaleString("en-US") }) : null].filter(Boolean).join(" · ");
    }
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
.titles-tabs { display: flex; flex-wrap: wrap; gap: 6px; flex: none; margin: 0 0 10px; }
@keyframes titles-glow { 50% { text-shadow: 0 0 14px var(--t-glow), 0 0 4px var(--t-glow); } }
@media (prefers-reduced-motion: reduce) { .titles-opt-text b, .titles-plate-title { animation: none !important; } }
.titles-track { display: grid; gap: 6px; }
.titles-track-row { display: grid; grid-template-columns: 1fr auto; gap: 2px 10px; align-items: center; font-size: 12.5px; }
.titles-track-row b { font-weight: 800; letter-spacing: .05em; }
.titles-track-row .num { color: var(--rlc-text-dim); }
.titles-track-bar { grid-column: 1 / -1; display: block; height: 4px; border-radius: 3px; background: rgba(255,255,255,.08); overflow: hidden; }
.titles-track-bar > i { display: block; height: 100%; background: var(--rlc-gold); }
.titles-tab { display: inline-flex; align-items: center; gap: 8px; padding: 7px 14px; border-radius: 999px; border: 1px solid var(--rlc-line); background: rgba(255,255,255,.03); color: var(--rlc-text-dim); font-weight: 650; }
.titles-tab.on { color: var(--rlc-text); border-color: rgba(229,180,83,.55); background: rgba(229,180,83,.1); }
.titles-search { width: 100%; box-sizing: border-box; flex: none; padding: 10px 14px; border-radius: 10px; border: 1px solid var(--rlc-line-2); background: rgba(0,0,0,.25); color: var(--rlc-text); font: inherit; }
.titles-search:focus { outline: none; border-color: var(--rlc-gold); }
.titles-groups { display: flex; flex-wrap: wrap; gap: 6px; flex: none; margin: 4px 0; }
.titles-group { padding: 5px 11px; border-radius: 999px; border: 1px solid var(--rlc-line); background: transparent; color: var(--rlc-text-dim); font-size: 12.5px; font-weight: 600; }
.titles-group.on { color: var(--rlc-text); border-color: rgba(229,180,83,.55); background: rgba(229,180,83,.1); }
.titles-rows { display: flex; flex-direction: column; gap: 6px; }
.titles-more { align-self: center; margin: 6px 0; }
.titles-cdot { flex: none; width: 10px; height: 10px; border-radius: 50%; }
.titles-plate-title.own { text-transform: uppercase; }
.titles-form { display: flex; flex-direction: column; gap: 10px; flex: none; padding: 14px; border-radius: 12px; border: 1px solid var(--rlc-line); background: rgba(255,255,255,.02); }
.titles-form-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.titles-form-k { color: var(--rlc-text-faint); font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.titles-color-name { color: var(--rlc-text-dim); font-size: 13px; }
.titles-swatches { display: grid; grid-template-columns: repeat(auto-fill, minmax(52px, 1fr)); gap: 6px; }
.titles-swatch { height: 38px; border-radius: 9px; border: 1px solid var(--rlc-line); background: #0d0f14; font: 800 14px/1 var(--rlc-font-num); letter-spacing: .04em; }
.titles-swatch.on { border-color: var(--rlc-gold); box-shadow: 0 0 0 2px rgba(229,180,83,.35); }
.titles-mini-row { display: inline-flex; gap: 6px; flex: none; }
.titles-mini { padding: 4px 10px; font-size: 12px; }
`);
};
