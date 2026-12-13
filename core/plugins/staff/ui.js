"use strict";

/**
 * Staff (window): Team › Staff. Roles on the left, the selected role on the right with the people you employ
 * and its three tiers. Manager careers only: the tab hides itself in player careers.
 * All texts about roles and effects come from the main part (action "view"), so they exist only once.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const t = (de, en, vars) => ctx.t({ de, en }, vars);
  const TIER = ["I", "II", "III"];

  ctx.i18n.add({
    de: { "staff.section.difficulty": "Schwierigkeit", "staff.section.costs": "Kosten", "staff.section.reports": "Berichte" },
    en: { "staff.section.difficulty": "Difficulty", "staff.section.costs": "Costs", "staff.section.reports": "Reports" },
  });

  const isManager = () => {
    const s = ctx.game.snapshot();
    return !!(s && s.career && Array.isArray(s.career.teams) && s.career.mode !== "player");
  };

  let cache = null;
  let pick = "scout";
  let confirmFire = null;
  let busy = false;

  async function load() {
    try {
      const v = await ctx.invoke("view");
      cache = v && v.manager ? v : null;
    } catch (e) {
      ctx.log.warn("staff view failed:", e);
    }
    return cache;
  }
  function toast(msg, kind) {
    const st = ctx.game.get("showToast");
    if (typeof st === "function") st(msg, kind);
    else ctx.ui.toast(msg, kind);
  }
  async function reloadGame() {
    try {
      const api = window.hub;
      if (api && typeof api.getState === "function") ctx.game.set("S", await api.getState());
    } catch (e) {
      ctx.log.warn("could not refresh the game state:", e);
    }
    ctx.game.render();
    ctx.ui.update();
  }
  async function run(action, payload, ok) {
    if (busy) return;
    busy = true;
    try {
      const res = await ctx.invoke(action, payload);
      if (res && res.ok) toast(ok(res));
      else toast((res && res.error) || t("Das hat nicht geklappt.", "That did not work."), "error");
    } catch (e) {
      toast(t("Fehler: {msg}", "Error: {msg}", { msg: e.message }), "error");
    }
    busy = false;
    confirmFire = null;
    await reloadGame();
    await load();
    ctx.ui.refresh();
  }

  // ------------------------------------------------------------------ page

  ctx.ui.addTab({
    id: "staff.overview",
    section: "team",
    title: { de: "Staff", en: "Staff" },
    subtitle: { de: "Scouts, Trainer und Spezialisten deines Clubs.", en: "Your club's scouts, coaches and specialists." },
    order: 30,
    visible: isManager,
    render(el) {
      const root = h("div", { class: "stf-root" });
      el.append(root);
      if (cache) draw(root, cache);
      else root.append(h("div", { class: "stf-note" }, t("Lädt …", "Loading …")));
      const before = JSON.stringify(cache);
      load().then((v) => {
        if (!root.isConnected) return;
        if (!v) {
          root.textContent = "";
          root.append(h("div", { class: "rlc-card stf-note" }, t("Nur in einer Manager-Karriere.", "Only in a manager career.")));
          return;
        }
        if (JSON.stringify(v) === before) return;
        ctx.dom.keepFocus(root, () => {
          root.textContent = "";
          draw(root, v);
        });
        ctx.focus.ensure();
      });
    },
  });

  function draw(root, v) {
    const hired = v.roles.reduce((n, r) => n + r.hired.length, 0) + v.others.length;
    root.append(
      h(
        "div",
        { class: "stf-top" },
        tile(t("Im Budget", "In the bank"), money(v.budget)),
        tile(t("Spielraum Löhne", "Wage room"), money(v.wageRoom), null, v.wageRoom < 0),
        tile(t("Staff-Löhne", "Staff wages"), money(v.staffWages), t("{n} Personen", "{n} people", { n: hired })),
        tile(t("Hauptquartier", "Headquarters"), v.hq.tier ? v.hq.name : t("Keins", "None"), v.hq.tier ? t("Stufe {n}", "Level {n}", { n: v.hq.tier }) : t("Höhere Stufen brauchen ein HQ", "Higher tiers need an HQ"))
      )
    );

    const detail = h("div", { class: "stf-detail" });
    const items = [];
    const keys = v.roles.map((r) => r.key).concat(v.others.length ? ["others"] : []);
    if (!keys.includes(pick)) pick = "scout";
    const select = (key) => {
      if (pick === key && detail.firstChild) return;
      pick = key;
      confirmFire = null;
      for (const b of items) b.classList.toggle("active", b.dataset.key === key);
      detail.textContent = "";
      detail.append(...detailOf(v, key));
      detail.scrollTop = 0;
    };
    const entry = (key, iconName, name, line, chip) => {
      const btn = h(
        "button",
        { class: ["stf-item", key === pick && "active"], "data-key": key, "data-focus-key": "stf/role/" + key, onclick: () => select(key), onfocus: () => select(key) },
        h("span", { class: "stf-item-icon" }, ctx.icon(iconName, 22)),
        h("div", { class: "stf-item-text" }, h("b", null, name), h("span", null, line)),
        chip
      );
      items.push(btn);
      return btn;
    };
    const list = h(
      "div",
      { class: "stf-list" },
      v.roles.map((r) => {
        const top = r.hired.reduce((m, x) => Math.max(m, x.tier), 0);
        const line = r.hired.length ? r.hired.map((x) => x.name).join(", ") : t("Nicht besetzt", "Vacant");
        const chip = r.max > 1 ? h("span", { class: ["rlc-chip", r.hired.length ? "gold" : ""] }, `${r.hired.length} / ${r.max}`) : h("span", { class: ["rlc-chip", top ? "gold" : ""] }, top ? t("Stufe {n}", "Tier {n}", { n: TIER[top - 1] }) : "–");
        return entry(r.key, r.icon, ctx.t(r.name), line, chip);
      }),
      v.others.length ? entry("others", "users", t("Weitere", "Others"), t("Aus einer älteren Staff-Mod", "From an older staff mod"), h("span", { class: "rlc-chip warn" }, String(v.others.length))) : null
    );
    detail.append(...detailOf(v, pick));
    root.append(h("div", { class: "stf-split" }, list, detail));
  }

  function detailOf(v, key) {
    if (key === "others") return othersOf(v);
    const r = v.roles.find((x) => x.key === key);
    if (!r) return [];
    const out = [
      h(
        "div",
        { class: "stf-head" },
        h("span", { class: "stf-head-icon" }, ctx.icon(r.icon, 30)),
        h("div", { class: "stf-head-text" }, h("h2", null, ctx.t(r.name)), h("span", null, r.max > 1 ? t("Bis zu {n} Personen", "Up to {n} people", { n: r.max }) : t("Eine Person", "One person"))),
        r.hired.length ? h("span", { class: "rlc-chip ok" }, t("Besetzt", "Filled")) : h("span", { class: "rlc-chip" }, t("Frei", "Vacant"))
      ),
      h("p", { class: "stf-text" }, ctx.t(r.summary)),
    ];

    out.push(h("div", { class: "rlc-section-title" }, r.max > 1 ? t("Angestellt", "Employed") : t("Aktuell", "Current")));
    if (!r.hired.length) out.push(h("p", { class: "stf-note" }, t("Niemand. Wähle unten eine Stufe.", "Nobody. Pick a tier below.")));
    else
      out.push(
        h(
          "div",
          { class: "stf-rows" },
          r.hired.map((m) => {
            const next = r.max > 1 && m.tier < 3 ? r.tiers[m.tier] : null;
            const sure = confirmFire === m.id;
            return h(
              "div",
              { class: "stf-member" },
              h("span", { class: "rlc-chip gold stf-tier" }, TIER[m.tier - 1]),
              h(
                "div",
                { class: "stf-member-text" },
                h("b", null, m.name),
                h("span", null, ctx.t(m.effect)),
                busyLine(m)
              ),
              h("span", { class: "stf-wage num" }, money(m.wage)),
              next
                ? h(
                    "button",
                    { class: "rlc-btn small", "data-focus-key": "stf/up/" + m.id, disabled: busy || next.locked, onclick: () => hire(r, next, m.id) },
                    next.locked ? t("Stufe {n}: HQ fehlt", "Tier {n}: no HQ", { n: TIER[next.tier - 1] }) : t("Auf Stufe {n}", "To tier {n}", { n: TIER[next.tier - 1] })
                  )
                : null,
              h(
                "button",
                {
                  class: ["rlc-btn small", sure && "stf-danger"],
                  "data-focus-key": "stf/fire/" + m.id,
                  disabled: busy || !!m.busy,
                  onclick: (ev) => fire(m, ev.currentTarget),
                },
                sure ? t("Wirklich entlassen?", "Really let go?") : t("Entlassen", "Let go")
              )
            );
          })
        )
      );

    out.push(h("div", { class: "rlc-section-title" }, r.max > 1 ? t("Neu einstellen", "Hire") : t("Stufen", "Tiers")));
    const current = r.max === 1 && r.hired[0] ? r.hired[0].tier : 0;
    const full = r.max > 1 && r.hired.length >= r.max;
    out.push(
      h(
        "div",
        { class: "stf-tiers" },
        r.tiers.map((x) => {
          const isNow = current === x.tier;
          const label = isNow
            ? t("Aktuelle Stufe", "Current tier")
            : x.locked
              ? t("Braucht HQ «{hq}»", 'Needs the "{hq}" HQ', { hq: x.needName })
              : full
                ? t("Alle Plätze besetzt", "All places taken")
                : current
                  ? x.tier > current
                    ? t("Aufsteigen", "Upgrade")
                    : t("Zurückstufen", "Downgrade")
                  : t("Einstellen", "Hire");
          return h(
            "div",
            { class: ["stf-tiercard", isNow && "now", x.locked && "locked"] },
            h("div", { class: "stf-tiercard-head" }, h("b", null, t("Stufe {n}", "Tier {n}", { n: TIER[x.tier - 1] })), x.needHq ? h("span", { class: ["rlc-chip", x.locked ? "bad" : "ok"] }, x.needName) : h("span", { class: "rlc-chip" }, t("Ohne HQ", "No HQ"))),
            h("p", null, ctx.t(x.effect)),
            h(
              "dl",
              { class: "rlc-kv stf-kv" },
              h("dt", null, t("Lohn", "Wage")),
              h("dd", { class: "num" }, money(x.wage)),
              h("dt", null, t("Handgeld", "Signing fee")),
              h("dd", { class: "num" }, x.fee ? money(x.fee) : "–")
            ),
            h(
              "button",
              {
                class: ["rlc-btn", !isNow && !x.locked && !full && "gold"],
                "data-focus-key": `stf/hire/${r.key}/${x.tier}`,
                disabled: busy || isNow || x.locked || full,
                onclick: () => hire(r, x),
              },
              label
            )
          );
        })
      )
    );

    if (key === "assistant_coach" && r.hired.length) {
      const tier = r.hired[0].tier;
      out.push(
        h("div", { class: "rlc-section-title" }, t("Training", "Training")),
        h(
          "div",
          { class: "stf-toggles" },
          toggle("stf/auto", v.autoTrain, t("Auto-Training", "Auto training"), t("Trainiert, sobald die Pause von {n} Tagen vorbei ist.", "Trains as soon as the {n}-day break is over.", { n: v.cooldown }), () => run("autoTrain", { autoTrain: !v.autoTrain }, () => (v.autoTrain ? t("Auto-Training aus", "Auto training off") : t("Auto-Training an", "Auto training on")))),
          tier >= 2
            ? toggle("stf/fill", v.autoFill, t("Leere Plätze füllen", "Fill empty slots"), t("Setzt Spieler mit dem meisten Potenzial ein.", "Puts in the players with the most potential."), () => run("autoTrain", { autoFill: !v.autoFill }, () => t("Gespeichert", "Saved")))
            : h("p", { class: "stf-note" }, t("Ab Stufe II stellt er die Trainingsgruppe selbst zusammen.", "From tier II he picks the training group himself."))
        )
      );
    }
    if (key === "playstyle_coach") {
      out.push(h("div", { class: "rlc-section-title" }, t("Schwerpunkt", "Focus")));
      if (!v.stylesOn) out.push(h("p", { class: "stf-note" }, t("Spielstile gibt es nur mit dem Bot-System V2 oder V3 und den Community-Bots.", "Playstyles exist only with bot system V2 or V3 and the community bots.")));
      else
        out.push(
          h("p", { class: "stf-note" }, t("{n} Spieler im Kader passen zu diesem Stil.", "{n} players in the squad match this style.", { n: v.styleCount })),
          h(
            "div",
            { class: "stf-styles" },
            v.styles.map((st) =>
              h(
                "button",
                {
                  class: ["rlc-btn small", st.key === v.styleFocus && "gold"],
                  "data-focus-key": "stf/style/" + st.key,
                  disabled: busy || st.key === v.styleFocus,
                  onclick: () => run("styleFocus", { style: st.key }, () => t("Schwerpunkt: {name}", "Focus: {name}", { name: st.name })),
                },
                st.name
              )
            )
          )
        );
    }
    return out;
  }

  function othersOf(v) {
    return [
      h("div", { class: "stf-head" }, h("span", { class: "stf-head-icon" }, ctx.icon("users", 30)), h("div", { class: "stf-head-text" }, h("h2", null, t("Weitere", "Others")), h("span", null, t("Rollen, die dieses Plugin nicht kennt", "Roles this plugin does not know")))),
      h("p", { class: "stf-text" }, t("Diese Leute stammen aus einer älteren Staff-Mod. Sie kosten Lohn, haben hier aber keine Wirkung.", "These people come from an older staff mod. They cost wages but have no effect here.")),
      h(
        "div",
        { class: "stf-rows" },
        v.others.map((m) => {
          const sure = confirmFire === m.id;
          return h(
            "div",
            { class: "stf-member" },
            h("div", { class: "stf-member-text" }, h("b", null, m.name), h("span", null, m.role)),
            h("span", { class: "stf-wage num" }, money(m.wage)),
            h("button", { class: ["rlc-btn small", sure && "stf-danger"], "data-focus-key": "stf/fire/" + m.id, disabled: busy, onclick: (ev) => fire(m, ev.currentTarget) }, sure ? t("Wirklich entlassen?", "Really let go?") : t("Entlassen", "Let go"))
          );
        })
      ),
    ];
  }

  function busyLine(m) {
    if (m.busy === "job") return h("span", { class: "stf-busy" }, m.watching ? t("Beobachtet {name} bis {date}", "Watching {name} until {date}", { name: m.watching, date: fmtDate(m.until) }) : t("Unterwegs bis {date}", "Away until {date}", { date: fmtDate(m.until) }));
    if (m.busy === "reserved") return h("span", { class: "stf-busy" }, t("Talentsuche bis {date}", "Talent search until {date}", { date: fmtDate(m.until) }));
    return null;
  }

  function toggle(key, on, label, sub, onclick) {
    return h(
      "button",
      { class: ["stf-toggle", on && "on"], "data-focus-key": key, disabled: busy, onclick },
      h("span", { class: "stf-switch" }),
      h("div", { class: "stf-member-text" }, h("b", null, label), h("span", null, sub))
    );
  }

  function hire(role, tier, memberId) {
    const fee = tier.fee ? t(" · Handgeld {money}", " · signing fee {money}", { money: money(tier.fee) }) : "";
    run("hire", { role: role.key, tier: tier.tier, memberId }, (r) => t("{name} arbeitet jetzt auf Stufe {n}{fee}", "{name} now works at tier {n}{fee}", { name: r.name, n: TIER[tier.tier - 1], fee: r.fee ? fee : "" }));
  }
  function fire(m, btn) {
    if (confirmFire !== m.id) {
      confirmFire = m.id;
      btn.classList.add("stf-danger");
      btn.textContent = t("Wirklich entlassen?", "Really let go?");
      return;
    }
    run("fire", { id: m.id }, () => t("{name} wurde entlassen", "{name} was let go", { name: m.name }));
  }

  function tile(label, value, sub, bad) {
    return h("div", { class: ["stf-tile", bad && "bad"] }, h("span", { class: "stf-k" }, label), h("b", { class: "num" }, value), sub ? h("span", { class: "stf-sub" }, sub) : null);
  }
  function money(v) {
    return ctx.ui.money(v || 0);
  }
  function fmtDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
    if (!m) return iso || "";
    const lang = typeof RLC !== "undefined" && RLC.i18n ? RLC.i18n.language : "en";
    try {
      return new Intl.DateTimeFormat(lang === "de" ? "de-CH" : lang, { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])));
    } catch (e) {
      return iso.slice(0, 10);
    }
  }

  ctx.ui.addStyle(CSS);
};

const CSS = `
.stf-note { color: var(--rlc-text-dim); font-size: 13.5px; }
.stf-top { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 18px; }
.stf-tile { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 14px 18px; border-radius: 14px; background: var(--rlc-surface); border: 1px solid var(--rlc-line); }
.stf-tile.bad b { color: var(--rlc-bad); }
.stf-tile b { font-size: 24px; font-weight: 650; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.stf-k { color: var(--rlc-text-faint); font-size: 11.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.stf-sub { color: var(--rlc-text-dim); font-size: 12.5px; }

.stf-split { display: grid; grid-template-columns: minmax(280px, 380px) minmax(0, 1fr); gap: 18px;
  height: calc(100vh - var(--rlc-header-h) - var(--rlc-tabs-h) - var(--rlc-hints-h) - 290px); min-height: 400px; }
.stf-list, .stf-detail { min-height: 0; overflow: auto; }
.stf-list { display: flex; flex-direction: column; gap: 8px; padding: 2px 6px 2px 2px; }
.stf-detail { padding: 4px 22px 24px; border-radius: var(--rlc-radius); background: var(--rlc-surface); border: 1px solid var(--rlc-line); }
.stf-list::-webkit-scrollbar, .stf-detail::-webkit-scrollbar { width: 8px; }
.stf-list::-webkit-scrollbar-thumb, .stf-detail::-webkit-scrollbar-thumb { background: rgba(255,255,255,.1); border-radius: 4px; }

.stf-item { display: flex; align-items: center; gap: 14px; width: 100%; padding: 12px 14px; border-radius: 12px; text-align: left; border: 1px solid var(--rlc-line); background: rgba(21,24,30,.72); color: var(--rlc-text); }
.stf-item:hover { background: rgba(255,255,255,.05); }
.stf-item.active { border-color: rgba(229,180,83,.55); background: linear-gradient(90deg, rgba(229,180,83,.13), rgba(229,180,83,.02)); }
.stf-item-icon { width: 38px; height: 38px; display: grid; place-items: center; border-radius: 10px; background: rgba(255,255,255,.04); color: var(--rlc-gold); flex: none; }
.stf-item-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.stf-item-text b { font-size: 15px; font-weight: 650; }
.stf-item-text span { font-size: 12.5px; color: var(--rlc-text-dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.stf-head { display: flex; align-items: center; gap: 16px; padding: 18px 0 4px; }
.stf-head-icon { width: 54px; height: 54px; display: grid; place-items: center; border-radius: 14px; color: var(--rlc-gold); background: rgba(229,180,83,.08); border: 1px solid rgba(229,180,83,.22); flex: none; }
.stf-head-text { flex: 1; min-width: 0; }
.stf-head-text h2 { margin: 0; font-size: 24px; font-weight: 750; }
.stf-head-text span { color: var(--rlc-text-dim); font-size: 13.5px; }
.stf-text { margin: 12px 0 8px; color: #c4c7cf; font-size: 14px; line-height: 1.5; max-width: 760px; }

.stf-rows { display: flex; flex-direction: column; }
.stf-member { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--rlc-line); }
.stf-member:first-child { border-top: 0; }
.stf-tier { min-width: 34px; justify-content: center; }
.stf-member-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; text-align: left; }
.stf-member-text b { font-weight: 600; }
.stf-member-text span { color: var(--rlc-text-dim); font-size: 13px; }
.stf-busy { color: var(--rlc-gold) !important; }
.stf-wage { color: var(--rlc-text-dim); font-size: 13.5px; min-width: 80px; text-align: right; }
.rlc-btn.stf-danger { border-color: rgba(232,102,95,.6); color: var(--rlc-bad); }
.rlc-btn[disabled] { opacity: .5; cursor: default; }

.stf-tiers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.stf-tiercard { display: flex; flex-direction: column; gap: 8px; padding: 14px; border-radius: 12px; border: 1px solid var(--rlc-line); background: rgba(255,255,255,.02); }
.stf-tiercard.now { border-color: rgba(229,180,83,.55); box-shadow: inset 0 3px 0 var(--rlc-gold); }
.stf-tiercard.locked { opacity: .72; }
.stf-tiercard-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.stf-tiercard-head b { font-size: 16px; }
.stf-tiercard p { margin: 0; flex: 1; color: #c4c7cf; font-size: 13.5px; line-height: 1.45; }
.stf-kv { grid-template-columns: 1fr auto; font-size: 13px; }
.stf-tiercard .rlc-btn { width: 100%; }

.stf-styles { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.stf-toggles { display: flex; flex-direction: column; gap: 8px; }
.stf-toggle { display: flex; align-items: center; gap: 14px; padding: 12px 14px; border-radius: 12px; border: 1px solid var(--rlc-line); background: rgba(21,24,30,.72); color: var(--rlc-text); text-align: left; }
.stf-switch { width: 38px; height: 22px; border-radius: 11px; background: rgba(255,255,255,.12); position: relative; flex: none; }
.stf-switch::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #c4c7cf; transition: left .15s; }
.stf-toggle.on .stf-switch { background: rgba(229,180,83,.45); }
.stf-toggle.on .stf-switch::after { left: 19px; background: var(--rlc-gold); }
@media (max-width: 1250px) { .stf-tiers { grid-template-columns: 1fr; } .stf-top { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`;
