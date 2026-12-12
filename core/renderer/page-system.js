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

/** Versions, the link to the game, who changes what, and the log. For players reporting bugs and for plugin makers. */
function registerSystemPage(RLC) {
  const { h, t } = { h: RLC.dom.h, t: RLC.t };

  RLC.ui.addPage({
    id: "core.system",
    section: "settings",
    order: 90,
    title: "page.system",
    render(el) {
      let alive = true;
      Promise.all([RLC.invoke("core", "overview"), RLC.invoke("core", "log.tail", { n: 150 })]).then(
        ([o, log]) => {
          if (!alive) return;
          const career = o.career ? t("career." + o.career.type) : t("system.noCareer");
          RLC.dom.append(el, [
            h(
              "div",
              { class: "rlc-card" },
              h(
                "dl",
                { class: "rlc-kv" },
                h("dt", null, t("system.core")), h("dd", null, "v" + o.version),
                h("dt", null, t("system.game")), h("dd", null, "RL Career Hub " + o.gameVersion),
                h("dt", null, t("system.career")), h("dd", null, career)
              ),
              h("div", { class: "meta", style: "margin-top:10px" }, t("system.about")),
              h("div", { class: "meta" }, t("system.feedback", { url: FEEDBACK_URL }))
            ),
            h("div", { class: "rlc-section-title" }, t("system.parts")),
            h(
              "div",
              { class: "rlc-card" },
              (o.game ? o.game.probes : []).map((p) =>
                h(
                  "div",
                  { class: "rlc-row" },
                  h("div", { class: "label" }, h("b", null, PART_NAMES[p.id] ? t(PART_NAMES[p.id]) : p.what), h("span", null, p.id)),
                  h("span", { class: ["rlc-chip", p.ok ? "ok" : p.required ? "bad" : "warn"] }, t(p.ok ? "system.found" : "system.missing"))
                )
              )
            ),
            h("div", { class: "rlc-section-title" }, t("system.hooks")),
            h(
              "div",
              { class: "rlc-card" },
              o.hooks.length
                ? o.hooks.map((x) =>
                    h(
                      "div",
                      { class: "rlc-row" },
                      h("div", { class: "label" }, h("b", null, x.id)),
                      h("span", { class: "meta" }, x.handlers.map((hd) => hd.owner).join(", ") || t("system.nobody"))
                    )
                  )
                : h("div", { class: "meta" }, t("system.nobody"))
            ),
            o.services.length
              ? [
                  h("div", { class: "rlc-section-title" }, t("system.services")),
                  h(
                    "div",
                    { class: "rlc-card" },
                    o.services.map((s) => h("div", { class: "rlc-row" }, h("div", { class: "label" }, h("b", null, s.name)), h("span", { class: "meta" }, s.owner)))
                  ),
                ]
              : null,
            h(
              "div",
              { class: "rlc-section-title", style: "display:flex;align-items:center;gap:12px" },
              t("system.log"),
              h("button", { class: "rlc-btn small", onclick: () => RLC.invoke("core", "openFolder", { which: "logs" }) }, t("system.openLogs"))
            ),
            h(
              "div",
              { class: "rlc-log" },
              log.map((e) => h("div", { class: e.level }, `${e.t.slice(11, 19)} ${e.level.toUpperCase()} [${e.scope}] ${e.msg}`))
            )
          ]);
          const box = el.querySelector(".rlc-log");
          if (box) box.scrollTop = box.scrollHeight;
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
