"use strict";

/** the game parts the core looks for (game/adapter.js), in words */
const PART_NAMES = {
  "engine:advance": { de: "Kalender weiterschalten", en: "Calendar advance" },
  "main:snapshot": { de: "Spielstand ans Fenster", en: "State sent to the window" },
  "main:playMatch": { de: "Matchstart", en: "Match start" },
  "main:writeSave": { de: "Spielstand speichern", en: "Save writing" },
};

/** where players report bugs and ideas (shown as text: the page has no browser) */
const FEEDBACK_URL = "github.com/imikwy/RLC_BoostHub/issues";

/** three columns that each fit the screen: the lists and the log scroll inside their card (DESIGN.md §5) */
const CSS = `
.rlc-sys { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px; align-items: start; }
.rlc-sys-col { display: flex; flex-direction: column; gap: 22px; min-width: 0; }
.rlc-sys .rlc-card { margin: 0; }
.rlc-sys-scroll { max-height: calc(100vh - var(--rlc-header-h) - var(--rlc-tabs-h) - var(--rlc-hints-h) - 330px); overflow-y: auto; }
.rlc-sys-scroll::-webkit-scrollbar { width: 8px; }
.rlc-sys-scroll::-webkit-scrollbar-thumb { background: rgba(255,255,255,.12); border-radius: 4px; }
.rlc-sys .rlc-log { padding: 0; border: 0; border-radius: 0; background: none; }
.rlc-sys-sub { margin: 18px 0 4px; font-size: 12.5px; font-weight: 650; letter-spacing: .06em; text-transform: uppercase; color: var(--rlc-text-dim); }
.rlc-sys-note { margin-top: 12px; color: var(--rlc-text-faint); font-size: 13px; line-height: 1.5; }
@media (max-width: 1300px) { .rlc-sys { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 1100px) { .rlc-sys { grid-template-columns: minmax(0, 1fr); } }
`;

/** Versions, the link to the game, who changes what, and the log. For players reporting bugs and for plugin makers. */
function registerSystemPage(RLC) {
  const { h, t } = { h: RLC.dom.h, t: RLC.t };
  if (typeof RLC.ui.addStyle === "function") RLC.ui.addStyle(CSS);
  const icon = (name) => (RLC.icon ? RLC.icon(name, 20) : null);
  /** a card like the kit's: an icon and a title in the head, then the body */
  const card = (title, ic, ...body) => h("div", { class: "rlc-card" }, h("div", { class: "rlc-card-head" }, icon(ic), h("h3", null, t(title))), ...body);

  RLC.ui.addPage({
    id: "core.system",
    section: "settings",
    order: 90,
    title: "page.system",
    render(el, api) {
      let alive = true;
      const logs = h(
        "button",
        { class: "rlc-btn secondary big", "data-focus-key": "system/logs", onclick: () => RLC.invoke("core", "openFolder", { which: "logs" }) },
        RLC.icon ? RLC.icon("news", 18) : null,
        t("system.openLogs")
      );
      const hasHead = !!(api && typeof api.head === "function");
      if (hasHead) api.head({ action: logs });
      Promise.all([RLC.invoke("core", "overview"), RLC.invoke("core", "log.tail", { n: 150 })]).then(
        ([o, log]) => {
          if (!alive) return;
          const career = o.career ? t("career." + o.career.type) : t("system.noCareer");
          const probes = o.game ? o.game.probes : [];
          const missing = probes.filter((p) => !p.ok).length;
          // the page's state in the head: is the link to the game whole
          if (hasHead)
            api.head({
              sub: !probes.length
                ? null
                : missing
                  ? t({ de: "{n} von {all} Teilen der Spiel-Anbindung fehlen", en: "{n} of {all} parts of the game link are missing" }, { n: missing, all: probes.length })
                  : t({ de: "Mit dem Spiel verbunden: alle {all} Teile gefunden", en: "Linked to the game: all {all} parts found" }, { all: probes.length }),
            });
          const logBox = h(
            "div",
            { class: "rlc-log rlc-sys-scroll" },
            log.map((e) => h("div", { class: e.level }, `${e.t.slice(11, 19)} ${e.level.toUpperCase()} [${e.scope}] ${e.msg}`))
          );
          RLC.dom.append(el, [
            h(
              "div",
              { class: "rlc-sys" },
              h(
                "div",
                { class: "rlc-sys-col" },
                card(
                  "BoostHub",
                  "info",
                  h(
                    "dl",
                    { class: "rlc-kv" },
                    h("dt", null, t("system.core")), h("dd", null, "v" + o.version),
                    h("dt", null, t("system.game")), h("dd", null, "RL Career Hub " + o.gameVersion),
                    h("dt", null, t("system.career")), h("dd", null, career)
                  ),
                  h("div", { class: "rlc-sys-note" }, t("system.about"), h("br"), t("system.feedback", { url: FEEDBACK_URL }))
                ),
                card(
                  "system.parts",
                  "plug",
                  probes.map((p) =>
                    h(
                      "div",
                      { class: "rlc-row" },
                      h("div", { class: "label" }, h("b", null, PART_NAMES[p.id] ? t(PART_NAMES[p.id]) : p.what), h("span", null, p.id)),
                      h("span", { class: ["rlc-chip", p.ok ? "ok" : p.required ? "bad" : "warn"] }, t(p.ok ? "system.found" : "system.missing"))
                    )
                  )
                )
              ),
              h(
                "div",
                { class: "rlc-sys-col" },
                card(
                  "system.hooks",
                  "pulse",
                  h(
                    "div",
                    { class: "rlc-sys-scroll" },
                    o.hooks.length
                      ? o.hooks.map((x) =>
                          h(
                            "div",
                            { class: "rlc-row" },
                            h("div", { class: "label" }, h("b", null, x.id)),
                            h("span", { class: "meta" }, x.handlers.map((hd) => hd.owner).join(", ") || t("system.nobody"))
                          )
                        )
                      : h("div", { class: "meta" }, t("system.nobody")),
                    o.services.length
                      ? [
                          h("div", { class: "rlc-sys-sub" }, t("system.services")),
                          o.services.map((s) => h("div", { class: "rlc-row" }, h("div", { class: "label" }, h("b", null, s.name)), h("span", { class: "meta" }, s.owner))),
                        ]
                      : null
                  )
                )
              ),
              h("div", { class: "rlc-sys-col" }, card("system.log", "news", logBox, hasHead ? null : h("div", { style: "margin-top:12px" }, logs)))
            ),
          ]);
          logBox.scrollTop = logBox.scrollHeight;
        },
        (e) => el.append(h("div", { class: "rlc-problem" }, t("core.error", { msg: e.message })))
      );
      return () => {
        alive = false;
      };
    },
  });
}

module.exports = { registerSystemPage };
