"use strict";

/**
 * Club offers (window): Career › Club offers, and the offers on the game's "Career over" screen.
 * Manager careers only: the tab hides itself in player careers.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const t = (de, en, vars) => ctx.t({ de, en }, vars);
  const lang = () => (typeof RLC !== "undefined" && RLC.i18n ? RLC.i18n.language : "en");
  const career = () => {
    const s = ctx.game.snapshot();
    return s && s.career && Array.isArray(s.career.teams) ? s.career : null;
  };
  const isManager = () => {
    const c = career();
    return !!c && c.mode !== "player";
  };
  const view = () => {
    const s = ctx.game.snapshot();
    return (s && s.rlcCore && s.rlcCore.plugins && s.rlcCore.plugins[ctx.id]) || null;
  };
  const teamOf = (id) => {
    const c = career();
    return c ? c.teams.find((x) => x.id === id) || null : null;
  };

  ctx.i18n.add({
    de: { "club-offers.sec.offers": "Angebote", "club-offers.sec.sacked": "Entlassung" },
    en: { "club-offers.sec.offers": "Offers", "club-offers.sec.sacked": "Sacked" },
  });

  const L = (de, en) => ({ de, en });
  const LEVELS = [L("Abstiegskandidat", "Bottom-of-the-table club"), L("Kleiner Club", "Small club"), L("Mittelfeld-Club", "Mid-table club"), L("Grosser Club", "Big club"), L("Weltklasse-Club", "World-class club")];
  const REPS = [L("Unbekannt", "Unknown"), L("Aufstrebend", "Rising"), L("Solide", "Solid"), L("Gefragt", "In demand"), L("Weltklasse", "World-class")];
  const level = (n) => ctx.t(LEVELS[n] || L("Club", "Club"));
  const repName = (n) => ctx.t(REPS[n] || REPS[0]);

  const ERRORS = {
    "manager-only": L("Nur in einer Manager-Karriere.", "Only in a manager career."),
    match: L("Spiele zuerst das laufende Match fertig.", "Finish the current match first."),
    gone: L("Dieses Angebot gibt es nicht mehr.", "This offer no longer exists."),
    club: L("Der Club wurde nicht gefunden.", "The club was not found."),
    game: L("Ein Teil des Spiels fehlt (siehe Log).", "A part of the game is missing (see the log)."),
  };

  let confirmId = null;
  let busy = false;

  // ------------------------------------------------------------------ actions

  function toast(msg, kind) {
    const st = ctx.game.get("showToast");
    if (typeof st === "function") st(msg, kind);
    else ctx.ui.toast(msg, kind);
  }
  /** the game's state changed in the main process: fetch it and draw again */
  async function reload() {
    try {
      const api = window.hub;
      if (api && typeof api.getState === "function") ctx.game.set("S", await api.getState());
    } catch (e) {
      ctx.log.warn("could not refresh the game state:", e);
    }
    ctx.game.render();
    ctx.ui.update();
    ctx.ui.refresh();
  }
  async function accept(id) {
    if (busy) return;
    if (confirmId !== id) {
      confirmId = id;
      ctx.game.render();
      ctx.ui.refresh();
      return;
    }
    busy = true;
    try {
      const res = await ctx.invoke("accept", id);
      if (res && res.ok) toast(t("Willkommen bei {club}!", "Welcome to {club}!", { club: res.club }));
      else toast(ctx.t(ERRORS[res && res.error] || L("Das hat nicht geklappt.", "That did not work.")), "error");
    } catch (e) {
      toast(t("Fehler: {msg}", "Error: {msg}", { msg: e.message }), "error");
    }
    busy = false;
    confirmId = null;
    await reload();
  }
  async function decline(id) {
    if (busy) return;
    busy = true;
    try {
      await ctx.invoke("decline", id);
    } catch (e) {
      toast(t("Fehler: {msg}", "Error: {msg}", { msg: e.message }), "error");
    }
    busy = false;
    confirmId = null;
    await reload();
  }

  // ------------------------------------------------------------------ page

  ctx.ui.addTab({
    id: "club-offers.main",
    section: "career",
    title: { de: "Vereinsangebote", en: "Club offers" },
    subtitle: { de: "Clubs, die dich als Manager wollen. Wechselst du, kommt dein Spieler mit.", en: "Clubs that want you as their manager. If you move, your player comes with you." },
    order: 6,
    visible: isManager,
    badge: () => {
      const v = view();
      return v && !v.sacked ? v.offers.length : 0;
    },
    render(el) {
      const v = view();
      if (v) return draw(el, v);
      el.append(h("div", { class: "co-note" }, t("Lädt …", "Loading …")));
      ctx.invoke("view").then((x) => {
        el.textContent = "";
        if (x) draw(el, x);
      });
    },
  });

  function draw(el, v) {
    const club = v.club || "";
    const w = v.window;
    const rep = v.rep;
    const top = h(
      "div",
      { class: "co-top" },
      h(
        "div",
        { class: "co-tile gold" },
        h("span", { class: "co-k" }, t("Dein Ruf als Manager", "Your reputation as a manager")),
        h("b", null, rep ? repName(rep.level) : t("Noch offen", "Not yet known")),
        rep ? h("div", { class: "rlc-progress" }, h("i", { style: { width: Math.max(3, Math.round(rep.value * 100)) + "%" } })) : null,
        h("span", { class: "co-sub" }, rep ? t("Clubs auf dem Niveau: {level}", "Clubs at the level of: {level}", { level: level(rep.level) }) : t("Wird nach den ersten Spielen gemessen.", "Measured after your first games."))
      ),
      h(
        "div",
        { class: "co-tile" },
        h("span", { class: "co-k" }, t("Transferfenster", "Transfer window")),
        h("b", null, w && w.open ? windowName(w.kind) : t("Geschlossen", "Closed")),
        h(
          "span",
          { class: "co-sub" },
          w && w.open ? (w.closesOn ? t("Offen bis {date}", "Open until {date}", { date: fmtDate(w.closesOn) }) : t("Offen", "Open")) : w && w.nextOpens ? t("Öffnet am {date}", "Opens on {date}", { date: fmtDate(w.nextOpens) }) : t("Angebote kommen nur in den Transferfenstern.", "Offers only come during the transfer windows.")
        )
      ),
      h(
        "div",
        { class: "co-tile" },
        h("span", { class: "co-k" }, t("Offene Angebote", "Open offers")),
        h("b", { class: "num" }, String(v.offers.length)),
        h("span", { class: "co-sub" }, club ? t("Dein Club: {club}", "Your club: {club}", { club }) : "")
      )
    );
    el.append(top);

    el.append(h("div", { class: "rlc-section-title" }, v.sacked ? t("Ein Neustart", "A new start") : t("Angebote", "Offers")));
    if (v.offers.length) {
      el.append(h("div", { class: "co-grid" }, v.offers.map((o) => offerCard(o, v.sacked))));
      if (!v.sacked) {
        el.append(
          h(
            "div",
            { class: "co-stay" },
            h("button", { class: "rlc-btn", "data-focus-key": "co/stay", onclick: () => decline(null) }, ctx.icon("check", 18), t("Bei {club} bleiben", "Stay at {club}", { club })),
            h("span", { class: "co-note" }, t("Lehnt alle Angebote ab. In diesem Fenster ruft dann niemand mehr an.", "Declines every offer. Nobody else calls in this window."))
          )
        );
      }
    } else {
      el.append(
        h(
          "div",
          { class: "rlc-empty co-empty" },
          h("span", { class: "rlc-empty-icon" }, ctx.icon("inbox", 24)),
          h(
            "span",
            null,
            w && w.open
              ? t("Im Moment kein Angebot. Neue Angebote kommen per Mail, solange das Fenster offen ist.", "No offer right now. New offers arrive by mail while the window is open.")
              : t("Kein Angebot. Clubs melden sich in den Transferfenstern, je nach deiner Saison und deinem Ruf.", "No offer. Clubs call during the transfer windows, depending on your season and your reputation.")
          )
        )
      );
    }

    if (v.history && v.history.length) {
      el.append(
        h("div", { class: "rlc-section-title" }, t("Deine Wechsel", "Your moves")),
        h(
          "div",
          { class: "rlc-card co-history" },
          v.history.map((m) =>
            h(
              "div",
              { class: "rlc-row" },
              h("span", { class: "co-gold" }, ctx.icon("forward", 18)),
              h("div", { class: "label" }, h("b", null, `${m.from} → ${m.to}`), h("span", null, `${fmtDate(m.date)} · ${t("Saison {n}", "Season {n}", { n: m.season })}`)),
              h("span", { class: ["rlc-chip", m.reason === "sacked" ? "bad" : "warn"] }, m.reason === "sacked" ? t("Nach Entlassung", "After a sacking") : t("Angebot angenommen", "Offer accepted"))
            )
          )
        )
      );
    }
  }

  function offerCard(o, sacked) {
    const team = teamOf(o.clubId);
    const confirming = confirmId === o.id;
    return h(
      "div",
      { class: ["co-card", confirming && "confirm"] },
      h(
        "div",
        { class: "co-card-head" },
        crest(team, o),
        h("div", { class: "co-card-title" }, h("b", null, o.name), h("span", null, `${o.regionName} · ${t("{pos}. von {n} in der Region", "{pos} of {n} in their region", { pos: o.regionPos, n: o.regionN })}`)),
        h("span", { class: "rlc-chip gold" }, level(o.level))
      ),
      h(
        "dl",
        { class: "co-kv" },
        h("dt", null, t("Transferbudget", "Transfer budget")),
        h("dd", { class: "num" }, money(o.budget)),
        h("dt", null, t("Lohnbudget", "Wage budget")),
        h("dd", { class: "num" }, t("{money} pro Woche", "{money} a week", { money: money(o.wageBudget) })),
        o.lineup && o.lineup.length ? [h("dt", null, t("Startformation", "Starters")), h("dd", null, o.lineup.join(", "))] : null,
        o.expires && !sacked ? [h("dt", null, t("Gilt bis", "Stands until")), h("dd", null, fmtDate(o.expires))] : null
      ),
      h("p", { class: "co-why" }, whyText(o.why)),
      h(
        "div",
        { class: "co-actions" },
        h(
          "button",
          { class: ["rlc-btn", "gold"], "data-focus-key": "co/accept/" + o.id, disabled: busy, onclick: () => accept(o.id) },
          ctx.icon("check", 18),
          confirming ? t("Wechsel zu {club} bestätigen", "Confirm: sign for {club}", { club: o.name }) : t("Annehmen", "Accept")
        ),
        sacked ? null : h("button", { class: "rlc-btn", "data-focus-key": "co/decline/" + o.id, disabled: busy, onclick: () => decline(o.id) }, t("Ablehnen", "Decline"))
      )
    );
  }

  // ------------------------------------------------------------------ the game's "Career over" screen

  try {
    ctx.hooks.after("hub:sackedHtml", (html) => {
      try {
        const v = view();
        if (!isManager() || !v || !v.sacked || !v.offers.length || typeof html !== "string") return html;
        const block =
          '<div class="co-sacked" style="text-align:left;margin:6px 0 18px;padding-top:16px;border-top:1px solid var(--line, rgba(255,255,255,.12))">' +
          `<div style="font-weight:800;text-transform:uppercase;letter-spacing:.08em;margin-bottom:4px">${esc(t("Neustart anderswo", "Bounce back elsewhere"))}</div>` +
          `<div style="opacity:.75;font-size:13px;line-height:1.45;margin-bottom:8px">${esc(t("Diese Clubs aus dem unteren Teil der Tabelle geben dir sofort eine neue Chance. Dein Spieler kommt mit.", "These clubs near the bottom of the table give you a new chance straight away. Your player comes with you."))}</div>` +
          v.offers.map(sackedCard).join("") +
          "</div>";
        const anchor = '<button class="btn primary" data-action="reset-career-confirm"';
        return html.includes(anchor) ? html.replace(anchor, block + anchor) : html + block;
      } catch (e) {
        ctx.log.error("sacked screen:", e);
        return html;
      }
    });
  } catch (e) {
    ctx.log.warn("the game's sacked screen was not found:", e.message);
  }

  function sackedCard(o) {
    const confirming = confirmId === o.id;
    return (
      '<div style="display:flex;align-items:center;gap:14px;padding:12px 14px;margin:8px 0;border:1px solid rgba(255,255,255,.12);border-radius:10px">' +
      `<div style="flex:1;min-width:0"><div style="font-weight:700;font-size:16px">${esc(o.name)}</div>` +
      `<div style="opacity:.7;font-size:12.5px">${esc(o.regionName)} · ${esc(level(o.level))} · ${esc(t("Transferbudget {money}", "Transfer budget {money}", { money: money(o.budget) }))}</div></div>` +
      `<button class="btn ${confirming ? "primary" : ""}" data-action="club-offers-accept" data-offer="${o.id}" data-focus-key="co/sacked/${o.id}">` +
      esc(confirming ? t("Bestätigen: {club}", "Confirm: {club}", { club: o.name }) : t("Annehmen", "Accept")) +
      "</button></div>"
    );
  }

  document.addEventListener(
    "click",
    (ev) => {
      const el = ev.target && ev.target.closest ? ev.target.closest('[data-action="club-offers-accept"]') : null;
      if (!el) return;
      ev.preventDefault();
      ev.stopPropagation();
      accept(Number(el.getAttribute("data-offer")));
    },
    true
  );

  // ------------------------------------------------------------------ helpers

  function whyText(why) {
    return (
      {
        "step-up": t("Deine Saison hat sie beeindruckt: Sie wollen dich an der Seitenlinie.", "Your season has impressed them: they want you in charge."),
        noticed: t("Deine Resultate sind ihnen aufgefallen.", "Your results have caught their eye."),
        project: t("Sie trauen dir zu, ihr Projekt wieder in Gang zu bringen.", "They think you can get their project going again."),
        restart: t("Nach deiner Entlassung wollen sie dir eine Chance geben.", "After your sacking, they are ready to give you a chance."),
      }[why] || ""
    );
  }
  function windowName(kind) {
    return { "pre-season": t("Vor der Saison", "Pre-season"), "mid-season": t("Mitte der Saison", "Mid-season"), "off-season": t("Nach der Saison", "Off-season") }[kind] || t("Offen", "Open");
  }
  function crest(team, o) {
    const logo = team && team.logo;
    let src = null;
    if (logo) {
      const fn = ctx.game.get("logoSrc");
      try {
        src = typeof fn === "function" ? fn(logo) : "logos/" + encodeURI(logo);
      } catch (e) {
        src = null;
      }
    }
    const c = (team && team.colors && team.colors[0]) || "#2a2e36";
    return h("span", { class: "co-crest" }, src ? h("img", { src, alt: "" }) : h("i", { class: ctx.ui.asset("misc") ? "rlc-ph-org" : null, style: { background: c } }, (o.name || "?").slice(0, 2).toUpperCase()));
  }
  function money(v) {
    return ctx.ui.money(v || 0);
  }
  function fmtDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
    if (!m) return iso || "";
    try {
      return new Intl.DateTimeFormat(lang() === "de" ? "de-CH" : lang(), { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])));
    } catch (e) {
      return iso.slice(0, 10);
    }
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }

  ctx.ui.addStyle(CSS);
};

const CSS = `
.co-note { color: var(--rlc-text-dim); font-size: 13.5px; }
.co-top { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.co-tile { display: flex; flex-direction: column; gap: 6px; min-width: 0; padding: 16px 20px; border-radius: 14px; background: var(--rlc-surface); border: 1px solid var(--rlc-line); }
.co-tile.gold { border-color: rgba(229,180,83,.28); box-shadow: inset 3px 0 0 var(--rlc-gold); }
.co-tile b { font-size: 24px; font-weight: 700; letter-spacing: -.01em; }
.co-tile .rlc-progress { margin: 4px 0 2px; }
.co-k { color: var(--rlc-text-faint); font-size: 11.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.co-sub { color: var(--rlc-text-dim); font-size: 13px; }

.co-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(340px, 1fr)); gap: 16px; }
.co-card { display: flex; flex-direction: column; gap: 12px; padding: 18px 20px; border-radius: 16px; background: linear-gradient(180deg, rgba(27,30,37,.94), rgba(18,20,26,.94)); border: 1px solid var(--rlc-line); }
.co-card.confirm { border-color: rgba(229,180,83,.6); box-shadow: inset 3px 0 0 var(--rlc-gold); }
.co-card-head { display: flex; align-items: center; gap: 14px; }
.co-card-title { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.co-card-title b { font-size: 18px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.co-card-title span { color: var(--rlc-text-dim); font-size: 13px; }
.co-crest { width: 46px; height: 46px; display: grid; place-items: center; flex: none; }
.co-crest img { max-width: 100%; max-height: 100%; object-fit: contain; }
.co-crest i { width: 100%; height: 100%; display: grid; place-items: center; border-radius: 10px; font-style: normal; font-weight: 800; font-size: 13px; color: #fff; }
.co-kv { display: grid; grid-template-columns: 140px 1fr; gap: 6px 14px; margin: 0; font-size: 14px; }
.co-kv dt { color: var(--rlc-text-dim); }
.co-kv dd { margin: 0; min-width: 0; }
.co-why { margin: 0; color: var(--rlc-text-dim); font-size: 13.5px; }
.co-actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: auto; }
.co-actions .rlc-btn[disabled] { opacity: .5; }
.co-stay { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; margin-top: 16px; }
.co-gold { color: var(--rlc-gold); display: inline-flex; }
`;
