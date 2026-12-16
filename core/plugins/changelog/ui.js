"use strict";

/**
 * Update logs in the window: a button in the game's main menu, next to "Setup & community bots" (the game's own
 * langButtonHtml, the flag button that sits there, gets ours in front of it), and a dialog with four views:
 *   Versionen     every release, newest first: the list on the left, the chosen one on the right
 *   In Arbeit     what is built and not released yet
 *   Geplant       the plans
 *   Alle Features the feature list by area, each with its mark: ✅ done, 🛠️ built but still being tested, 📋 planned
 * The texts are the changelog's own (English, like the repository); the frame is German or English.
 */
module.exports = function activate(ctx) {
  const ui = ctx.ui;
  const { h } = ctx.dom;
  const L = (de, en) => ({ de, en });
  const t = (de, en, vars) => ctx.t(L(de, en), vars);

  ui.addStyle(`
    .cl-btn { display: inline-flex; align-items: center; gap: 8px; }
    .cl { display: grid; gap: 16px; min-width: 0; }
    .cl-top { display: flex; align-items: center; gap: 18px; flex-wrap: wrap; }
    .cl-top small { margin-left: auto; color: var(--rlc-text-faint); font-size: 13px; }
    .cl-switch { display: inline-flex; gap: 4px; padding: 4px; border-radius: 999px; background: rgba(12,14,20,.72); border: 1px solid rgba(255,255,255,.08); }
    .cl-switch button { height: 38px; padding: 0 16px; border: 0; border-radius: 999px; background: transparent; color: var(--rlc-text); font: inherit; font-size: 14px; font-weight: 650; cursor: pointer; }
    .cl-switch button:hover, .cl-switch button.gp-focus, .cl-switch button:focus-visible { background: rgba(255,255,255,.06); }
    .cl-switch button.on { background: linear-gradient(180deg, #f0c768, #d9a943); color: #17130a; }
    .cl-cols { display: grid; grid-template-columns: minmax(220px, 300px) minmax(0, 1fr); gap: 22px; min-height: 0; }
    .cl-list { display: grid; align-content: start; gap: 2px; max-height: 58vh; overflow-y: auto; scrollbar-width: thin; padding-right: 4px; }
    .cl-row { display: grid; gap: 2px; padding: 9px 12px; border: 1px solid transparent; border-radius: 12px; background: none; color: var(--rlc-text); font: inherit; text-align: left; cursor: pointer; }
    .cl-row:hover, .cl-row.gp-focus, .cl-row:focus-visible { background: var(--rlc-gold-soft); }
    .cl-row.on { border-color: rgba(240,199,104,.45); background: rgba(240,199,104,.08); }
    .cl-row b { display: flex; align-items: center; gap: 8px; font-family: var(--rlc-font-num); font-size: 14px; }
    .cl-row span { color: var(--rlc-text-dim); font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .cl-now { padding: 1px 8px; border-radius: 999px; background: rgba(240,199,104,.14); color: var(--rlc-gold); font: 700 10.5px var(--rlc-font); letter-spacing: .06em; text-transform: uppercase; }
    .cl-detail { min-width: 0; max-height: 58vh; overflow-y: auto; scrollbar-width: thin; padding-right: 6px; }
    .cl-detail h3 { margin: 0 0 2px; font-size: 20px; font-weight: 800; }
    .cl-meta { color: var(--rlc-text-faint); font-size: 13px; margin-bottom: 12px; }
    .cl-sec { margin: 14px 0 4px; color: var(--rlc-text-dim); font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; }
    .cl-item { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 8px; padding: 8px 0; border-top: 1px solid rgba(255,255,255,.06); font-size: 14px; line-height: 1.5; color: var(--rlc-text-dim); }
    .cl-item:first-of-type { border-top: 0; }
    .cl-item b, .cl-item strong { color: var(--rlc-text); }
    .cl-item code { padding: 0 5px; border-radius: 5px; background: rgba(255,255,255,.07); font-size: 12.5px; }
    .cl-item ul { margin: 4px 0 0; padding-left: 18px; }
    .cl-mark { font-size: 14px; line-height: 1.5; text-align: center; }
    .cl-entry { padding: 12px 0; border-top: 1px solid rgba(255,255,255,.07); }
    .cl-entry:first-child { border-top: 0; }
    .cl-entry > b { display: block; font-size: 16px; }
    .cl-entry > small { display: block; margin: 2px 0 4px; color: var(--rlc-text-faint); font-size: 12.5px; }
    .cl-count { display: flex; gap: 10px; color: var(--rlc-text-faint); font-size: 12px; }
    .cl-empty { color: var(--rlc-text-dim); font-size: 14px; padding: 12px 0; }
    .cl-legend { display: flex; flex-wrap: wrap; gap: 6px 16px; color: var(--rlc-text-faint); font-size: 12.5px; margin-bottom: 6px; }
  `);

  // ------------------------------------------------------------------ light markdown, safely (text nodes only)

  function md(text) {
    const out = [];
    const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\([^)]*\)/g;
    let last = 0;
    let m;
    const s = String(text || "");
    while ((m = re.exec(s))) {
      if (m.index > last) out.push(s.slice(last, m.index));
      if (m[1] != null) out.push(h("b", null, ...md(m[1])));
      else if (m[2] != null) out.push(h("code", null, m[2]));
      else out.push(m[3]);
      last = re.lastIndex;
    }
    if (last < s.length) out.push(s.slice(last));
    return out;
  }
  const MARK = { done: "✅", progress: "🛠️", planned: "📋" };
  const CAREER = { player: "👤", manager: "🧠" };
  const item = (mark, text, sub) =>
    h("div", { class: "cl-item" }, h("span", { class: "cl-mark" }, mark), h("div", null, ...md(text), sub && sub.length ? h("ul", null, sub.map((x) => h("li", null, ...md(x)))) : null));

  // ------------------------------------------------------------------ the dialog

  let data = null;
  let view = "versions";
  let pickedVersion = null;
  let pickedArea = 0;

  function draw(box) {
    box.textContent = "";
    if (!data || !data.ok) {
      box.append(h("p", { class: "cl-empty" }, t("Die Update-Logs liegen in dieser Installation nicht bei.", "The update logs are not part of this install.")));
      return;
    }
    const VIEWS = [
      ["versions", L("Versionen", "Versions")],
      ["progress", L("In Arbeit", "In progress")],
      ["planned", L("Geplant", "Planned")],
      ["features", L("Alle Features", "All features")],
    ];
    box.append(
      h(
        "div",
        { class: "cl-top" },
        h(
          "div",
          { class: "cl-switch", role: "tablist" },
          VIEWS.map(([k, label]) =>
            h("button", { class: k === view ? "on" : "", role: "tab", "aria-selected": String(k === view), "data-focus-key": `cl/view/${k}`, onclick: () => ((view = k), draw(box)) }, t(label.de, label.en))
          )
        ),
        h("small", null, t("Installiert: {v}", "Installed: {v}", { v: data.current || "?" }))
      )
    );
    if (view === "versions") drawVersions(box);
    else if (view === "progress") drawProgress(box);
    else if (view === "planned") drawPlanned(box);
    else drawFeatures(box);
  }

  function drawVersions(box) {
    const list = data.versions;
    if (!list.length) return box.append(h("p", { class: "cl-empty" }, t("Noch keine Versionen.", "No versions yet.")));
    const v = list.find((x) => x.version === pickedVersion) || list.find((x) => x.version === data.current) || list[0];
    pickedVersion = v.version;
    const detail = h(
      "div",
      { class: "cl-detail" },
      h("h3", null, v.title),
      h("div", { class: "cl-meta" }, [`v${v.version}`, v.date].filter(Boolean).join(" · ")),
      v.groups.map((g) => [g.head ? h("div", { class: "cl-sec" }, g.head) : null, ...g.items.map((i) => item("✅", i.text, i.sub))])
    );
    box.append(
      h(
        "div",
        { class: "cl-cols" },
        h(
          "div",
          { class: "cl-list" },
          list.map((x) =>
            h(
              "button",
              { class: ["cl-row", x === v && "on"], "data-focus-key": `cl/v/${x.version}`, onclick: () => ((pickedVersion = x.version), draw(box)) },
              h("b", null, `v${x.version}`, x.version === data.current ? h("span", { class: "cl-now" }, t("Installiert", "Installed")) : null),
              h("span", null, x.title)
            )
          )
        ),
        detail
      )
    );
  }

  function drawProgress(box) {
    const list = data.progress;
    box.append(
      h(
        "div",
        { class: "cl-detail" },
        list.length
          ? list.map((e) => h("div", { class: "cl-entry" }, h("b", null, "🛠️ ", ...md(e.title)), e.status ? h("small", null, e.status) : null, e.items.map((i) => item("•", i.text, i.sub))))
          : h("p", { class: "cl-empty" }, t("Gerade ist alles draussen: nichts Neues in Arbeit.", "Everything is out right now: nothing new in the works."))
      )
    );
  }

  function drawPlanned(box) {
    box.append(
      h(
        "div",
        { class: "cl-detail" },
        data.planned.length
          ? data.planned.map((g) => [h("div", { class: "cl-sec" }, g.head), ...g.items.map((x) => item("📋", x))])
          : h("p", { class: "cl-empty" }, t("Gerade ist nichts geplant.", "Nothing planned right now."))
      )
    );
  }

  function drawFeatures(box) {
    const areas = data.features;
    if (!areas.length) return box.append(h("p", { class: "cl-empty" }, t("Die Feature-Liste fehlt.", "The feature list is missing.")));
    const a = areas[Math.min(pickedArea, areas.length - 1)];
    const count = (x, mark) => x.items.filter((i) => i.mark === mark).length;
    box.append(
      h(
        "div",
        { class: "cl-cols" },
        h(
          "div",
          { class: "cl-list" },
          areas.map((x, i) =>
            h(
              "button",
              { class: ["cl-row", x === a && "on"], "data-focus-key": `cl/a/${i}`, onclick: () => ((pickedArea = i), draw(box)) },
              h("b", null, `${x.icon} ${x.head}`, x.career ? ` ${CAREER[x.career]}` : ""),
              h("span", { class: "cl-count" }, `✅ ${count(x, "done")}`, count(x, "progress") ? `🛠️ ${count(x, "progress")}` : null, count(x, "planned") ? `📋 ${count(x, "planned")}` : null)
            )
          )
        ),
        h(
          "div",
          { class: "cl-detail" },
          h("h3", null, `${a.icon} ${a.head}`),
          h(
            "div",
            { class: "cl-legend" },
            h("span", null, "✅ ", t("fertig", "done")),
            h("span", null, "🛠️ ", t("gebaut, wird noch getestet", "built, still being tested")),
            h("span", null, "📋 ", t("geplant", "planned")),
            h("span", null, "👤 ", t("Spielerkarriere", "player career")),
            h("span", null, "🧠 ", t("Managerkarriere", "manager career"))
          ),
          ["done", "progress", "planned"].flatMap((mark) => a.items.filter((i) => i.mark === mark).map((i) => item(MARK[mark] + (i.career && i.career !== a.career ? ` ${CAREER[i.career]}` : ""), i.text, i.sub)))
        )
      )
    );
  }

  async function open() {
    try {
      data = await ctx.invoke("view");
    } catch (e) {
      data = null;
    }
    ui.overlay({
      kind: "wide",
      kicker: L("BoostHub", "BoostHub"),
      title: L("Update-Logs", "Update logs"),
      dismiss: true,
      render: (body) => {
        const box = h("div", { class: "cl" });
        body.append(box);
        draw(box);
      },
    });
  }

  // ------------------------------------------------------------------ the button in the main menu

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  try {
    // the game's flag button sits right after "Setup & community bots": ours goes in front of it
    ctx.hooks.around("hub:langButtonHtml", (next, ...args) => {
      const flag = next(...args);
      return `<button class="btn ghost cl-btn" data-rlc-changelog="1" data-focus-key="changelog/open">${esc(t("Update-Logs", "Update logs"))}</button>${flag || ""}`;
    });
  } catch (e) {
    ctx.log.warn("main menu: the language button was not found, no Update logs button");
  }
  document.addEventListener("click", (e) => {
    const b = e.target && e.target.closest ? e.target.closest("[data-rlc-changelog]") : null;
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    open();
  });
};
