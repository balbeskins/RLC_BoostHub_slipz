"use strict";

const { restartBanner } = require("./page-settings");

/** the list and the detail as two cards that scroll inside, so the page fits the screen (DESIGN.md §5) */
const CSS = `
.rlc-pl-wrap { gap: 22px; }
.rlc-pl-list, .rlc-pl-detail { max-height: calc(100vh - var(--rlc-header-h) - var(--rlc-tabs-h) - var(--rlc-hints-h) - 230px); overflow-y: auto;
  background: linear-gradient(180deg, rgba(22,25,33,.86), rgba(14,16,22,.86)); border: 1px solid rgba(255,255,255,.08); border-radius: 22px;
  box-shadow: 0 18px 40px rgba(0,0,0,.25); }
.rlc-pl-list { gap: 2px; padding: 10px; }
.rlc-pl-row.sel { background: rgba(229,180,83,.12); border-color: transparent; box-shadow: inset 3px 0 0 var(--rlc-gold); }
.rlc-pl-list::-webkit-scrollbar, .rlc-pl-detail::-webkit-scrollbar { width: 8px; }
.rlc-pl-list::-webkit-scrollbar-thumb, .rlc-pl-detail::-webkit-scrollbar-thumb { background: rgba(255,255,255,.12); border-radius: 4px; }
`;

/**
 * Every plugin, its state and what it brings. A compact list on the left; the plugin you are on (pad, keys or mouse)
 * shows everything it does on the right: its features, its pages and home cards, what it changes in the game,
 * its settings and why it does not run (if it does not).
 */
function registerPluginsPage(RLC) {
  const { h, t } = { h: RLC.dom.h, t: RLC.t };
  if (typeof RLC.ui.addStyle === "function") RLC.ui.addStyle(CSS);

  RLC.ui.addPage({
    id: "core.plugins",
    section: "settings",
    order: 20,
    title: "page.plugins",
    render(el, api) {
      let alive = true;
      let list = [];
      let current = null;
      let detailEl = null;
      const offs = [];

      const show = (id) => {
        if (!alive || !detailEl || id === current) return;
        const p = list.find((x) => x.id === id);
        if (!p) return;
        current = id;
        el.querySelectorAll(".rlc-pl-row").forEach((r) => r.classList.toggle("sel", r.dataset.plugin === id));
        detailEl.replaceChildren(pluginDetail(RLC, p, toggle, remove));
        detailEl.scrollTop = 0;
      };

      const remove = async (p) => {
        if (await RLC.pluginInstall.remove(p)) load();
      };
      const install = async () => {
        if (await RLC.pluginInstall.install()) load();
      };

      const toggle = async (p) => {
        try {
          const r = (await RLC.invoke("core", "plugins.setEnabled", { id: p.id, enabled: !p.enabled })) || {};
          RLC.state.restartNeeded = true;
          // what it needs came with it (or what needed it went with it): say so
          const nameOf = (id) => (list.find((x) => x.id === id) || {}).name || id;
          const names = (ids) => ids.map(nameOf).join(", ");
          if (r.alsoOn && r.alsoOn.length) RLC.ui.toast(t("plugins.alsoOn", { names: names(r.alsoOn) }));
          if (r.alsoOff && r.alsoOff.length) RLC.ui.toast(t("plugins.alsoOff", { names: names(r.alsoOff) }));
          load();
        } catch (e) {
          RLC.ui.toast(t("core.error", { msg: e.message }), "error");
        }
      };

      const draw = () => {
        if (!alive) return;
        RLC.dom.keepFocus(el, () => {
          el.textContent = "";
          // the head: how many run (the page's state) and the plugin folder (its one secondary button)
          const on = list.filter((p) => p.enabled).length;
          const folder = h(
            "button",
            { class: "rlc-btn secondary big", "data-focus-key": "open-folder", onclick: () => RLC.invoke("core", "openFolder", { which: "plugins" }) },
            RLC.icon ? RLC.icon("plug", 18) : null,
            t("plugins.openFolder")
          );
          const add = h("button", { class: "rlc-btn secondary big", "data-focus-key": "install-plugin", onclick: install }, RLC.icon ? RLC.icon("save", 18) : null, t("plugins.install"));
          const actions = RLC.pluginInstall ? [add, folder] : [folder];
          if (api && typeof api.head === "function") api.head(list.length ? { sub: t("plugins.count", { on, all: list.length }), action: actions } : { action: actions });
          if (RLC.state.restartNeeded) el.append(restartBanner(RLC));
          if (!list.length) {
            el.append(RLC.ui.kit && RLC.ui.kit.empty ? RLC.ui.kit.empty({ size: "inline", text: t("plugins.empty") }) : h("div", { class: "rlc-empty inline" }, t("plugins.empty")));
            return;
          }
          const rows = h("div", { class: "rlc-pl-list" });
          for (const p of list) rows.append(pluginRow(RLC, p, toggle, show));
          detailEl = h("div", { class: "rlc-pl-detail" });
          // (el.append would write a null as the text "null")
          if (!(api && typeof api.head === "function")) el.append(h("div", { class: "rlc-pl-head" }, h("span", { class: "meta" }, t("plugins.count", { on, all: list.length })), ...actions));
          el.append(h("div", { class: "rlc-pl-wrap" }, rows, detailEl));
          const keep = current;
          current = null;
          show(list.some((p) => p.id === keep) ? keep : list[0].id);
        });
      };

      const load = () =>
        RLC.invoke("core", "plugins.list").then(
          (l) => {
            // the name in the window's language (a plugin's "title"), its plain name where it has none
            list = (Array.isArray(l) ? l : []).map((p) => (p && p.title && typeof p.title === "object" ? { ...p, name: String(t(p.title) || p.name) } : p));
            draw();
          },
          (e) => el.append(h("div", { class: "rlc-problem" }, t("core.error", { msg: e.message })))
        );

      // the pad and the keys move the focus: the plugin under it is shown
      if (RLC.focus && RLC.focus.onMark) {
        offs.push(
          RLC.focus.onMark((node) => {
            const row = node && node.closest && node.closest(".rlc-pl-row");
            if (row && el.contains(row)) show(row.dataset.plugin);
          })
        );
      }
      const onFocus = (e) => {
        const row = e.target && e.target.closest && e.target.closest(".rlc-pl-row");
        if (row) show(row.dataset.plugin);
      };
      el.addEventListener("focusin", onFocus);
      offs.push(() => el.removeEventListener("focusin", onFocus));

      load();
      return () => {
        alive = false;
        offs.forEach((f) => f());
      };
    },
  });
}

function statusChip(RLC, p) {
  const { h, t } = { h: RLC.dom.h, t: RLC.t };
  return p.removed ? h("span", { class: "rlc-chip warn" }, t("plugins.removedChip"))
    : p.status === "active" && !p.enabled ? h("span", { class: "rlc-chip warn" }, t("plugins.stopping"))
    : p.status === "active" ? h("span", { class: "rlc-chip ok" }, t("plugins.on"))
    : p.status === "error" ? h("span", { class: "rlc-chip bad" }, t("plugins.error"))
    : p.enabled ? h("span", { class: "rlc-chip warn" }, t("plugins.pending"))
    : h("span", { class: "rlc-chip" }, t("plugins.off"));
}

function switchFor(RLC, p, toggle, key) {
  const { h, t } = { h: RLC.dom.h, t: RLC.t };
  return h("button", {
    class: ["rlc-toggle", p.enabled && "on"],
    role: "switch",
    "aria-checked": String(!!p.enabled),
    "aria-label": `${p.name}: ${p.enabled ? t("plugins.disable") : t("plugins.enable")}`,
    "data-focus-key": key,
    title: p.enabled ? t("plugins.disable") : t("plugins.enable"),
    onclick: () => toggle(p),
  });
}

/** one line of the list: name, a short line, the state and the switch (the switch takes the focus) */
function pluginRow(RLC, p, toggle, show) {
  const { h, t } = { h: RLC.dom.h, t: RLC.t };
  const pages = contrib(RLC, p.id).tabs.length;
  const sub = [
    p.features.length ? t("plugins.nFeatures", { n: p.features.length }) : null,
    pages ? t(pages === 1 ? "plugins.onePage" : "plugins.nPages", { n: pages }) : null,
    p.careers.length === 1 ? t("career." + p.careers[0]) : null,
  ].filter(Boolean);
  const row = h(
    "div",
    { class: ["rlc-pl-row", !p.enabled && "off", p.problems.length && "bad"], "data-plugin": p.id, onmouseenter: () => show(p.id) },
    h("span", { class: "rlc-pl-dot " + dotKind(p) }),
    h(
      "div",
      { class: "rlc-pl-name" },
      h("b", null, p.name),
      // a plugin from the plugins folder says so first, with its author: it was not made or checked by BoostHub
      h("span", null, (community(p) ? [t("plugins.community"), p.author || null, ...sub] : sub).filter(Boolean).join(" · ") || t("plugins.builtin"))
    ),
    p.removed ? null : switchFor(RLC, p, toggle, `plugin/${p.id}`)
  );
  return row;
}

/** a plugin the player put into the plugins folder (not one that ships with BoostHub) */
const community = (p) => p.source !== "builtin";

const dotKind = (p) => (p.status === "error" ? "bad" : p.status === "active" && p.enabled ? "ok" : p.enabled ? "warn" : "");

/** pages, home cards and sections a plugin's window part added (counted by the core while it ran) */
function contrib(RLC, id) {
  const c = RLC.contrib && RLC.contrib.get(id);
  return {
    tabs: c ? [...c.tabs.values()] : [],
    cards: c ? [...c.cards.values()] : [],
    sections: c ? [...c.sections.values()] : [],
  };
}

/** the right side: everything one plugin brings */
function pluginDetail(RLC, p, toggle, remove) {
  const { h, t } = { h: RLC.dom.h, t: RLC.t };
  const block = (title, ...body) => h("section", { class: "rlc-pl-block" }, h("h4", null, t(title)), ...body);
  const out = [];

  out.push(
    h(
      "div",
      { class: "rlc-pl-top" },
      h(
        "div",
        { style: "flex:1;min-width:0" },
        h("h2", null, p.name),
        h(
          "div",
          { class: "meta" },
          [`v${p.version}`, p.author ? t("plugins.by", { author: p.author }) : null, t(community(p) ? "plugins.community" : "plugins.builtin"), p.license].filter(Boolean).join(" · ")
        )
      ),
      community(p) ? h("span", { class: "rlc-chip gold" }, t("plugins.community")) : null,
      statusChip(RLC, p)
    )
  );
  if (p.description) out.push(h("p", { class: "rlc-pl-desc" }, t(p.description)));
  // community plugins run with the same rights as BoostHub itself: say so where the player turns them on
  if (community(p)) out.push(h("div", { class: "rlc-banner rlc-pl-trust" }, h("span", { class: "grow" }, t("plugins.communityWarn"))));

  for (const x of p.problems) out.push(h("div", { class: "rlc-problem" }, "✕ " + x));
  for (const x of p.warnings) out.push(h("div", { class: "rlc-warning" }, "! " + x));

  if (p.features.length) {
    out.push(block("plugins.features", h("ul", { class: "rlc-pl-feats" }, p.features.map((f) => h("li", null, t(f))))));
  }

  // where you find it
  const c = contrib(RLC, p.id);
  const sectionTitle = (id) => {
    const s = RLC.shell && RLC.shell.sections && RLC.shell.sections.get(id);
    return s ? t(s.title) : id;
  };
  const where = [
    ...c.sections.map((s) => [t("plugins.whereSection"), t(s.title || s.id)]),
    ...c.tabs.map((tab) => [sectionTitle(tab.section), t(tab.title || tab.id)]),
    ...c.cards.map((card) => [t("plugins.whereHome"), t(card.title || card.id)]),
  ];
  if (where.length) {
    out.push(block("plugins.where", h("div", { class: "rlc-pl-where" }, where.map(([a, b]) => h("span", { class: "rlc-pl-pill" }, h("i", null, a), b)))));
  } else if (p.status === "active" && p.parts && p.parts.window === false) {
    out.push(block("plugins.where", h("p", { class: "meta" }, t("plugins.whereNone"))));
  }

  // what it changes now
  const use = p.use || { hooks: [], actions: [], effects: [] };
  const lines = [];
  for (const e of use.effects) lines.push(t("plugins.effect." + e.kind, { what: e.label || p.name }));
  if (use.hooks.length) lines.push(t("plugins.hooks", { n: use.hooks.length }));
  if (lines.length || use.hooks.length) {
    out.push(
      block(
        "plugins.changes",
        h("ul", { class: "rlc-pl-feats dim" }, lines.map((l) => h("li", null, l))),
        use.hooks.length ? h("div", { class: "rlc-pl-code" }, use.hooks.map((x) => x.replace(/^(league|engine):/, "")).join("  ·  ")) : null
      )
    );
  }

  // facts
  const facts = [];
  facts.push([t("plugins.careers"), (p.careers.length ? p.careers : ["player", "manager"]).map((x) => t("career." + x)).join(", ")]);
  if (p.settings) facts.push([t("plugins.settings"), t(p.settings === 1 ? "plugins.oneSetting" : "plugins.nSettings", { n: p.settings })]);
  if (p.provides.length) facts.push([t("plugins.provides"), p.provides.join(", ")]);
  const deps = Object.keys(p.dependsOn || {});
  if (deps.length) facts.push([t("plugins.needs"), deps.join(", ")]);
  out.push(h("dl", { class: "rlc-pl-facts" }, facts.map(([a, b]) => [h("dt", null, a), h("dd", null, b)])));

  out.push(
    h(
      "div",
      { class: "rlc-pl-actions" },
      h("span", { class: "meta" }, p.enabled ? t("plugins.offHint") : t("plugins.onHint")),
      community(p) && remove && RLC.pluginInstall && !p.removed ? h("button", { class: "rlc-btn secondary", "data-focus-key": `plugin-remove/${p.id}`, onclick: () => remove(p) }, t("plugins.remove")) : null,
      p.removed ? null : switchFor(RLC, p, toggle, `plugin-detail/${p.id}`)
    )
  );
  return h("div", { class: "rlc-pl-inner" }, ...out);
}

module.exports = { registerPluginsPage };
