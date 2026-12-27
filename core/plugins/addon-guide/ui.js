"use strict";

/** Add-ons from the Addon Manager (window): Settings > Addon Manager. Hidden while there is nothing to tell. */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const kit = ctx.ui.kit;
  const L = (de, en) => ({ de, en });
  const t = (x, vars) => ctx.t(x, vars);

  const WORD = { yes: L("In BoostHub", "In BoostHub"), part: L("Zum Teil", "Partly"), no: L("Nicht in BoostHub", "Not in BoostHub"), unknown: L("Unbekannt", "Unknown") };
  const TONE = { yes: "ok", part: "warn", no: "", unknown: "" };

  let cache = null;
  async function load() {
    let plugins = [];
    try {
      plugins = ((await RLC.invoke("core", "plugins.list")) || []).map((p) => ({ id: p.id, title: p.title || p.name, name: p.name, enabled: p.enabled }));
    } catch (e) {
      ctx.log.warn("the plugin list is not there:", e);
    }
    cache = await ctx.invoke("view", { plugins });
    return cache;
  }
  /** the one line that says what to do with it */
  function advice(r) {
    if (r.has === "yes" && r.by) return r.by.on ? t(L("Macht in BoostHub: {name}", "In BoostHub this is: {name}"), { name: t(r.by.title) }) : t(L("Macht in BoostHub: {name}. Das Plugin ist gerade aus.", "In BoostHub this is: {name}. That plugin is switched off."), { name: t(r.by.title) });
    if (r.has === "part" && r.by) return t(L("Ein Teil davon steckt in: {name}", "A part of it is in: {name}"), { name: t(r.by.title) });
    if (r.has === "unknown") return t(L("Dieses Addon kennt BoostHub nicht.", "BoostHub does not know this add-on."));
    return t(L("Das gibt es in BoostHub nicht.", "BoostHub does not have this."));
  }
  const counts = (v) => ({ yes: v.rows.filter((r) => r.has === "yes").length, all: v.rows.length });

  ctx.ui.addTab({
    id: "addon-guide.main",
    section: "settings",
    order: 88,
    title: L("Addon Manager", "Addon Manager"),
    pageTitle: L("Deine Addons", "Your add-ons"),
    subtitle: L("Was BoostHub für die Addons deiner Karriere hat.", "What BoostHub has for the add-ons of your career."),
    visible: () => !!(cache && cache.rows.length),
    render(el, api) {
      let alive = true;
      const draw = (v) => {
        el.textContent = "";
        const n = counts(v);
        if (api && api.head) api.head({ sub: t(L("{yes} von {all} macht BoostHub selbst", "BoostHub does {yes} of {all} itself"), n) });
        el.append(
          h(
            "div",
            { class: "ag-grid" },
            v.rows.map((r) =>
              h(
                "div",
                { class: "rlc-card ag-card" },
                h("div", { class: "ag-top" }, h("b", null, r.name), h("span", { class: ["rlc-chip", TONE[r.has]] }, t(WORD[r.has]))),
                h("small", null, [r.version ? "v" + r.version : null, r.author, r.career ? t(L("in dieser Karriere", "in this career")) : null].filter(Boolean).join(" · ")),
                h("p", null, advice(r)),
                r.data === "yes" ? h("p", { class: "ag-data" }, t(L("Die Daten aus deiner Karriere sind übernommen.", "Its data in your career came along."))) : null,
                r.note ? h("p", { class: "ag-note" }, t(r.note)) : null
              )
            )
          ),
          h("p", { class: "ag-foot" }, t(L("BoostHub startet keine fremden Addons: Sie gehören ihren Autoren, und zwei Mods an derselben Stelle des Spiels können Spielstände beschädigen.", "BoostHub does not run other people's add-ons: they belong to their authors, and two mods in the same place of the game can damage saves.")))
        );
      };
      if (cache) draw(cache);
      else el.append(kit.empty({ size: "inline", text: L("Lädt …", "Loading …") }));
      load().then(
        (v) => alive && draw(v),
        (e) => alive && (el.textContent = "", el.append(h("div", { class: "rlc-problem" }, String((e && e.message) || e))))
      );
      return () => {
        alive = false;
      };
    },
  });

  ctx.ui.addStyle(CSS);
  // whether there is anything to show at all: looked at once, and with every other career
  const look = () => load().then(() => ctx.ui.update(), () => {});
  look();
  ctx.events.on("game:career-loaded", () => setTimeout(look, 400));
  // the menu inside Rocket League draws it its own way
  if (typeof RLC !== "undefined") RLC.addonGuide = { load, advice, WORD, has: () => !!(cache && cache.rows.length) };
};

const CSS = `
.ag-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 16px; }
.ag-card.rlc-card { margin: 0; display: flex; flex-direction: column; gap: 6px; }
.ag-top { display: flex; align-items: center; gap: 12px; }
.ag-top b { flex: 1; min-width: 0; font-size: 16px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; }
.ag-card small { color: var(--rlc-text-faint); font-size: 12.5px; }
.ag-card p { margin: 0; color: var(--rlc-text-dim); font-size: 14px; line-height: 1.45; }
.ag-card .ag-data { color: var(--rlc-good, #7fd1a0); }
.ag-card .ag-note, .ag-foot { color: var(--rlc-text-faint); font-size: 13px; }
.ag-foot { margin: 18px 0 0; max-width: 900px; line-height: 1.5; }
`;
