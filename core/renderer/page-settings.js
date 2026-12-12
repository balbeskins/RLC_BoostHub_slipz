"use strict";

/**
 * The one settings page: the core's settings and every plugin's, drawn from their declarations.
 */
function registerSettingsPage(RLC) {
  const { h, t } = { h: RLC.dom.h, t: RLC.t };

  RLC.ui.addPage({
    id: "core.settings",
    section: "settings",
    order: 10,
    title: "page.settings",
    pageTitle: { de: "Einstellungen", en: "Settings" },
    render(el) {
      let alive = true;
      const draw = (groups) => {
        if (!alive) return;
        RLC.dom.keepFocus(el, () => drawGroups(groups));
      };
      const drawGroups = (groups) => {
        el.textContent = "";
        if (RLC.state.update) el.append(updateBanner(RLC));
        if (RLC.state.restartNeeded) el.append(restartBanner(RLC));
        // the core first, then the plugins in alphabetical order
        const sorted = [...groups].sort((a, b) => (a.owner === "core" ? -1 : b.owner === "core" ? 1 : String(a.info.name).localeCompare(b.info.name)));
        for (const g of sorted) {
          if (!g.settings.length) continue;
          el.append(h("div", { class: "rlc-section-title" }, g.owner === "core" ? "BoostHub" : g.info.name));
          const bySection = new Map();
          for (const s of g.settings) {
            // a section is a text or { de, en, ... }: same text, same card
            const key = !s.section ? "" : typeof s.section === "object" ? JSON.stringify(s.section) : String(s.section);
            if (!bySection.has(key)) bySection.set(key, { section: s.section, list: [] });
            bySection.get(key).list.push(s);
          }
          for (const { section, list } of bySection.values()) {
            const card = h("div", { class: "rlc-card" });
            if (section) card.append(h("h3", { style: "margin-bottom:8px" }, t(g.owner === "core" ? `settings.section.${section}` : section)));
            for (const s of list) card.append(settingRow(RLC, g.owner, s));
            el.append(card);
          }
        }
      };
      RLC.settings.describe().then(draw, (e) => el.append(h("div", { class: "rlc-problem" }, t("core.error", { msg: e.message }))));
      const off = RLC.events.on("settings:changed", () => RLC.settings.describe().then(draw));
      return () => {
        alive = false;
        off();
      };
    },
  });
}

function settingRow(RLC, owner, s) {
  const { h, t } = { h: RLC.dom.h, t: RLC.t };
  const save = async (value) => {
    try {
      await RLC.settings.set(owner, s.key, value);
      if (s.requiresRestart) {
        RLC.state.restartNeeded = true;
        RLC.ui.refresh();
      }
    } catch (e) {
      RLC.ui.toast(t("core.error", { msg: e.message }), "error");
      RLC.ui.refresh();
    }
  };

  let control;
  if (!s.available) {
    control = h("span", { class: "rlc-chip" }, t("settings.careerOnly"));
  } else if (s.type === "action") {
    // a button: calls the plugin's action (main part); it stores nothing. A text answer is shown as a toast.
    control = h(
      "button",
      {
        class: "rlc-btn small",
        onclick: async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          try {
            const r = await RLC.invoke(owner, s.action || s.key);
            if (r && typeof r.toast !== "undefined") RLC.ui.toast(t(r.toast));
          } catch (err) {
            RLC.ui.toast(t("core.error", { msg: err.message }), "error");
          } finally {
            b.disabled = false;
          }
        },
      },
      t(s.button || { de: "Starten", en: "Run" })
    );
  } else if (s.type === "boolean") {
    control = h("button", {
      class: ["rlc-toggle", s.value && "on"],
      role: "switch",
      "aria-checked": String(!!s.value),
      onclick: (e) => {
        const on = !e.currentTarget.classList.contains("on");
        e.currentTarget.classList.toggle("on", on);
        save(on);
      },
    });
  } else if (s.type === "select") {
    control = h(
      "select",
      { class: "rlc-select", onchange: (e) => save(s.options[e.currentTarget.selectedIndex].value) },
      s.options.map((o) => h("option", { selected: o.value === s.value }, t(o.label ?? String(o.value))))
    );
  } else if (s.type === "number" && s.min !== undefined && s.max !== undefined) {
    const out = h("span", { class: "rlc-value" }, String(s.value));
    control = h(
      "span",
      { style: "display:flex;align-items:center;gap:10px" },
      h("input", {
        class: "rlc-range",
        type: "range",
        min: String(s.min),
        max: String(s.max),
        step: String(s.step || 1),
        value: String(s.value),
        oninput: (e) => (out.textContent = e.currentTarget.value),
        onchange: (e) => save(Number(e.currentTarget.value)),
      }),
      out
    );
  } else if (s.type === "number") {
    control = h("input", { class: "rlc-input", type: "number", value: String(s.value), onchange: (e) => save(Number(e.currentTarget.value)) });
  } else if (s.type === "color") {
    control = h("input", { class: "rlc-input", type: "color", value: s.value, style: "min-width:0;width:60px;padding:2px", onchange: (e) => save(e.currentTarget.value) });
  } else if (s.secret) {
    // never shown again: empty field, a dot row says it is set; typing replaces it, emptying it clears it
    control = h("input", {
      class: "rlc-input",
      type: "password",
      autocomplete: "off",
      value: "",
      placeholder: s.value ? s.value : "",
      onchange: (e) => save(e.currentTarget.value),
    });
  } else {
    control = h("input", { class: "rlc-input", type: "text", value: s.value ?? "", onchange: (e) => save(e.currentTarget.value) });
  }

  control.setAttribute("data-focus-key", `${owner}/${s.key}`);
  return h(
    "div",
    { class: ["rlc-row", !s.available && "disabled"] },
    h("div", { class: "label" }, h("b", null, t(s.label ?? s.key)), s.description ? h("span", null, t(s.description)) : null),
    control
  );
}

function restartBanner(RLC) {
  const { h, t } = { h: RLC.dom.h, t: RLC.t };
  return h(
    "div",
    { class: "rlc-banner" },
    h("span", { class: "grow" }, t("core.restartNeeded")),
    h("button", { class: "rlc-btn primary small", "data-focus-key": "restart", onclick: () => RLC.invoke("core", "app.restart") }, t("core.restart"))
  );
}

function updateBanner(RLC) {
  const { h, t } = { h: RLC.dom.h, t: RLC.t };
  const u = RLC.state.update;
  return h(
    "div",
    { class: "rlc-banner" },
    h("span", { class: "grow" }, t("update.banner", { version: u.available, current: u.current })),
    h(
      "button",
      {
        class: "rlc-btn primary small",
        onclick: () => RLC.invoke("core", "update.run").catch((e) => RLC.ui.toast(t("core.error", { msg: e.message }), "error")),
      },
      t("update.run")
    )
  );
}

module.exports = { registerSettingsPage, restartBanner, updateBanner };
