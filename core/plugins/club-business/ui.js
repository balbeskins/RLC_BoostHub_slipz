"use strict";

/**
 * Club business (window): Career › Club business, and the answer buttons in the bootcamp mails.
 * Manager careers only: the tab hides itself in player careers.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const L = (de, en) => ({ de, en });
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

  ctx.i18n.add({
    de: { "club-business.sec.income": "Einnahmen", "club-business.sec.bootcamp": "Bootcamp" },
    en: { "club-business.sec.income": "Income", "club-business.sec.bootcamp": "Bootcamp" },
  });

  const INFO = {
    store: {
      name: L("Fanshop", "Club store"),
      short: L("Trikots, Merch und Fan-Events", "Jerseys, merch and fan events"),
      icon: "coin",
      text: L(
        "Ein eigener Shop für Trikots, Merch und Fan-Events. Er verkauft jede Woche, mehr je mehr Follower der Club hat und nach gewonnenen Serien.",
        "A store of the club's own for jerseys, merch and fan events. It sells every week, more the more followers the club has and after series won."
      ),
    },
    studio: {
      name: L("Stream-Studio", "Stream studio"),
      short: L("Streams, Videos und neue Follower", "Streams, videos and new followers"),
      icon: "play",
      text: L(
        "Ein Content-Haus mit Streaming-Plätzen. Jede Woche Einnahmen aus Streams und neue Follower für den Club und die Spieler, mehr in Wochen mit Spielen.",
        "A content house with streaming setups. Stream revenue every week and new followers for the club and the players, more in weeks with matches."
      ),
    },
    bootcamp: {
      name: L("Bootcamp", "Bootcamp facility"),
      short: L("Vor LANs an Rivalen vermietet", "Rented to rivals before LANs"),
      icon: "home",
      text: L(
        "Eine Trainingsanlage in deiner Region. Vor einem Major oder der WM fragen Clubs aus deiner Region an, ob sie sich hier vorbereiten dürfen. Je besser sie im RLCS-Ranking stehen, desto mehr zahlen sie.",
        "A training facility in your region. Before a Major or the Worlds, clubs from your region ask to prepare here. The higher they are in the RLCS ranking, the more they pay."
      ),
    },
  };
  const ERRORS = {
    "manager-only": L("Nur in einer Manager-Karriere.", "Only in a manager career."),
    owned: L("Der Club hat das schon.", "The club already has it."),
    money: L("Zu wenig Geld im Budget.", "Not enough money in the budget."),
    "no-club": L("Kein Club.", "No club."),
    unknown: L("Dieses Gebäude gibt es nicht.", "There is no such building."),
    "no-bootcamp": L("Der Club hat kein Bootcamp.", "The club has no bootcamp."),
    closed: L("Diese Anfrage ist nicht mehr offen.", "This request is no longer open."),
    full: L("Das Bootcamp ist diese Saison schon ausgebucht.", "The bootcamp is fully booked this season."),
  };

  let pick = "store";
  let busy = false;

  function toast(msg, kind) {
    const st = ctx.game.get("showToast");
    if (typeof st === "function") st(msg, kind);
    else ctx.ui.toast(msg, kind);
  }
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
  async function run(action, payload, ok) {
    if (busy) return;
    busy = true;
    try {
      const res = await ctx.invoke(action, payload);
      if (res && res.ok) toast(ok(res));
      else toast(ctx.t(ERRORS[res && res.error] || L("Das hat nicht geklappt.", "That did not work.")), "error");
    } catch (e) {
      toast(t("Fehler: {msg}", "Error: {msg}", { msg: e.message }), "error");
    }
    busy = false;
    await reload();
  }
  const build = (key) => run("buy", key, () => t("{name} ist eröffnet", "{name} is open", { name: ctx.t(INFO[key].name) }));
  const answer = (id, yes) => run("answer", { id, yes }, (r) => (yes ? t("Gebucht: {money} für den Club", "Booked: {money} for the club", { money: money(r.price || 0) }) : t("Anfrage abgelehnt", "Request declined")));

  // ------------------------------------------------------------------ page

  ctx.ui.addTab({
    id: "club-business.main",
    section: "career",
    title: { de: "Vereinsgeschäft", en: "Club business" },
    subtitle: { de: "Gebäude, die dem Club jede Woche Geld bringen.", en: "Buildings that bring the club money every week." },
    order: 7,
    visible: isManager,
    badge: () => {
      const v = view();
      return v ? v.requests.length : 0;
    },
    render(el) {
      const v = view();
      if (!v) {
        el.append(h("div", { class: "rlc-card cb-note" }, t("Nicht verfügbar.", "Not available.")));
        return;
      }
      draw(el, v);
    },
  });

  function draw(el, v) {
    el.append(
      h(
        "div",
        { class: "cb-top" },
        tile(t("Im Budget", "In the bank"), money(v.budget)),
        tile(t("Pro Woche", "A week"), (v.week ? "+" : "") + money(v.week), v.week ? null : t("Noch nichts gebaut", "Nothing built yet")),
        tile(t("Bisher verdient", "Earned so far"), money(v.earned)),
        tile(t("Offene Anfragen", "Open requests"), String(v.requests.length), null, v.requests.length > 0)
      )
    );
    const detail = h("div", { class: "cb-detail" });
    const items = [];
    const select = (key) => {
      if (pick === key && detail.firstChild) return;
      pick = key;
      for (const b of items) b.classList.toggle("active", b.dataset.key === key);
      detail.textContent = "";
      detail.append(...detailOf(v, key));
      detail.scrollTop = 0;
    };
    if (!v.buildings.some((b) => b.key === pick)) pick = "store";
    const list = h(
      "div",
      { class: "cb-list" },
      v.buildings.map((b) => {
        const info = INFO[b.key];
        const btn = h(
          "button",
          { class: ["cb-item", b.key === pick && "active"], "data-key": b.key, "data-focus-key": "cb/" + b.key, onclick: () => select(b.key), onfocus: () => select(b.key) },
          h("span", { class: "cb-item-icon" }, ctx.icon(info.icon, 22)),
          h("div", { class: "cb-item-text" }, h("b", null, ctx.t(info.name)), h("span", null, ctx.t(info.short))),
          b.owned ? h("span", { class: "rlc-chip ok" }, t("Gehört dir", "Yours")) : h("span", { class: ["rlc-chip", b.affordable ? "warn" : ""] }, money(b.price))
        );
        items.push(btn);
        return btn;
      })
    );
    detail.append(...detailOf(v, pick));
    el.append(h("div", { class: "cb-split" }, list, detail));
  }

  function detailOf(v, key) {
    const b = v.buildings.find((x) => x.key === key);
    if (!b) return [];
    const info = INFO[key];
    const out = [
      h(
        "div",
        { class: "cb-head" },
        h("span", { class: "cb-head-icon" }, ctx.icon(info.icon, 30)),
        h("div", { class: "cb-head-text" }, h("h2", null, ctx.t(info.name)), h("span", null, b.owned ? t("Offen seit {date}", "Open since {date}", { date: fmtDate(b.since) }) : t("Einmal gebaut, bringt es jede Woche etwas.", "Built once, it pays every week."))),
        b.owned ? h("span", { class: "rlc-chip ok" }, t("Gehört dir", "Yours")) : h("span", { class: "rlc-chip" }, money(b.price))
      ),
      h("p", { class: "cb-text" }, ctx.t(info.text)),
    ];
    const rows = [];
    const row = (k, val) => rows.push(h("dt", null, k), h("dd", null, val));
    if (key === "bootcamp") {
      row(t("Eine Woche Bootcamp", "A week of bootcamp"), t("bis zu {money}", "up to {money}", { money: money(b.max) }));
      if (b.best) row(t("Bestes Team deiner Region", "Top team of your region"), `${b.best.team} · ${money(b.best.price)}`);
      if (b.low) row(t("Schwächstes Team deiner Region", "Lowest team of your region"), `${b.low.team} · ${money(b.low.price)}`);
      if (b.owned) {
        row(t("Vermietungen diese Saison", "Bookings this season"), `${b.used} / ${b.perSeason}`);
        row(t("Bisher verdient", "Earned so far"), money(b.earned));
        if (b.next && b.used < b.perSeason) row(t("Nächste Anfrage", "Next request"), t("vor {event}, um den {date}", "before {event}, around {date}", { event: b.next.name, date: fmtDate(b.next.date) }));
      }
    } else {
      row(t("Einnahmen pro Woche", "Revenue a week"), h("span", null, money(b.est.money), b.est.moneyBusy > b.est.money ? h("small", null, key === "store" ? t("{money} nach zwei Siegen", "{money} after two wins", { money: money(b.est.moneyBusy) }) : t("{money} mit zwei Spielen", "{money} with two matches", { money: money(b.est.moneyBusy) })) : null));
      if (key === "studio" && b.est.club) {
        row(t("Club-Follower pro Woche", "Club followers a week"), h("span", null, "+" + count(b.est.club), h("small", null, t("+{n} mit zwei Spielen", "+{n} with two matches", { n: count(b.est.clubBusy) }))));
        row(t("Spieler-Follower pro Woche", "Player followers a week"), "+" + (b.est.player * 100).toFixed(1) + " %");
      }
      if (b.owned) {
        row(t("Bisher verdient", "Earned so far"), t("{money} in {n} Wochen", "{money} in {n} weeks", { money: money(b.earned), n: b.weeks }));
        if (key === "studio") row(t("Neue Follower", "New followers"), t("Club +{a} · Spieler +{b}", "Club +{a} · players +{b}", { a: count(b.followers), b: count(b.playerFollowers) }));
        if (b.last) row(t("Letzte Woche", "Last week"), `${money(b.last.money)} · ${t("{n} Serien", "{n} series", { n: b.last.matches || 0 })}`);
      }
    }
    out.push(h("dl", { class: "rlc-kv cb-kv" }, rows));

    if (key === "bootcamp" && b.owned && b.offers.length) {
      out.push(
        h("div", { class: "rlc-section-title" }, t("Anfragen", "Requests")),
        h(
          "div",
          { class: "cb-rows" },
          b.offers.map((o) =>
            h(
              "div",
              { class: "cb-offer" },
              h("div", { class: "cb-offer-text" }, h("b", null, `${o.team} · ${o.lan}`), h("span", null, `${fmtDate(o.from)} – ${fmtDate(o.to)} · ${money(o.price)}`)),
              h("button", { class: "rlc-btn gold small", "data-focus-key": "cb/yes/" + o.id, disabled: busy, onclick: () => answer(o.id, true) }, t("Annehmen", "Accept")),
              h("button", { class: "rlc-btn small", "data-focus-key": "cb/no/" + o.id, disabled: busy, onclick: () => answer(o.id, false) }, t("Ablehnen", "Decline"))
            )
          )
        ),
        h("p", { class: "cb-note" }, t("Antworte, bevor der Aufenthalt beginnt, sonst verfällt die Anfrage.", "Answer before the stay begins, or the request is lost."))
      );
    }
    if (key === "bootcamp" && b.owned && b.rentals.length) {
      out.push(
        h("div", { class: "rlc-section-title" }, t("Vermietungen", "Past bookings")),
        h(
          "div",
          { class: "cb-rows" },
          b.rentals.map((r) => h("div", { class: "cb-line" }, h("span", null, t("Saison {n}", "Season {n}", { n: r.season })), h("b", null, r.team), h("span", { class: "cb-dim" }, r.lan), h("span", { class: "cb-right num" }, money(r.price))))
        )
      );
    }

    out.push(
      h(
        "div",
        { class: "cb-act" },
        b.owned
          ? h("span", { class: "cb-note" }, key === "bootcamp" ? (b.offers.length ? "" : t("Anfragen kommen per Mail, etwa zwei Wochen vor jeder LAN.", "Requests arrive by mail about two weeks before each LAN.")) : t("Der Club betreibt es. Das Geld kommt jede Woche.", "The club runs it. The money comes in every week."))
          : h(
              "button",
              { class: ["rlc-btn", b.affordable ? "gold" : ""], "data-focus-key": "cb/build/" + key, disabled: !b.affordable || busy, onclick: () => build(key) },
              b.affordable ? t("Für {money} bauen", "Build for {money}", { money: money(b.price) }) : t("Zu wenig Geld ({money})", "Not enough money ({money})", { money: money(b.price) })
            )
      )
    );
    return out;
  }

  function tile(label, value, sub, hot) {
    return h("div", { class: ["cb-tile", hot && "hot"] }, h("span", { class: "cb-k" }, label), h("b", { class: "num" }, value), sub ? h("span", { class: "cb-sub" }, sub) : null);
  }

  // ------------------------------------------------------------------ bootcamp mails in the game's inbox

  const mailOffer = (m) => {
    const id = m && m.data && m.data.clubBusiness && m.data.clubBusiness.offer;
    if (id == null || m.resolved) return null;
    const v = view();
    return (v && v.requests.find((o) => o.id === id)) || null;
  };
  try {
    ctx.hooks.after("hub:msgNeedsYou", (result, args) => (isManager() && mailOffer(args[0]) ? true : result));
  } catch (e) {
    ctx.log.warn("inbox marker not found:", e.message);
  }
  try {
    ctx.hooks.around("hub:msgActionsHtml", (next, m, ...rest) => {
      const o = isManager() ? mailOffer(m) : null;
      if (!o) return next(m, ...rest);
      return (
        '<div class="cb-mail" style="margin-top:10px">' +
        `<div style="font-size:13px"><b>${esc(o.team)}</b> · ${esc(o.lan)} · ${esc(fmtDate(o.from))} – ${esc(fmtDate(o.to))} · <b>${esc(money(o.price))}</b></div>` +
        '<div class="btnrow" style="justify-content:flex-start;margin-top:8px;">' +
        `<button class="btn primary sm" data-action="club-business-answer" data-id="${o.id}" data-yes="1">${esc(t("Annehmen", "Accept"))}</button>` +
        `<button class="btn ghost sm" data-action="club-business-answer" data-id="${o.id}" data-yes="0">${esc(t("Ablehnen", "Decline"))}</button>` +
        "</div>" +
        `<div style="margin-top:6px;font-size:12px;opacity:.7">${esc(t("Antworte vor dem {date}, sonst verfällt die Anfrage.", "Answer before {date}, or the request is lost.", { date: fmtDate(o.from) }))}</div>` +
        "</div>"
      );
    });
  } catch (e) {
    ctx.log.warn("inbox buttons not found:", e.message);
  }
  document.addEventListener(
    "click",
    (ev) => {
      const el = ev.target && ev.target.closest ? ev.target.closest('[data-action="club-business-answer"]') : null;
      if (!el) return;
      ev.preventDefault();
      ev.stopPropagation();
      answer(Number(el.getAttribute("data-id")), el.getAttribute("data-yes") === "1");
    },
    true
  );

  // ------------------------------------------------------------------ helpers

  function money(v) {
    return ctx.ui.money(v || 0);
  }
  function count(n) {
    const fn = ctx.game.get("fmtFollowers");
    return typeof fn === "function" ? fn(n) : String(Math.round(n || 0));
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
.cb-note { color: var(--rlc-text-dim); font-size: 13.5px; }
.cb-top { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 18px; }
.cb-tile { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 14px 18px; border-radius: 14px; background: var(--rlc-surface); border: 1px solid var(--rlc-line); }
.cb-tile.hot { border-color: rgba(229,180,83,.35); box-shadow: inset 3px 0 0 var(--rlc-gold); }
.cb-tile b { font-size: 26px; font-weight: 650; line-height: 1.1; }
.cb-k { color: var(--rlc-text-faint); font-size: 11.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.cb-sub { color: var(--rlc-text-dim); font-size: 12.5px; }

.cb-split { display: grid; grid-template-columns: minmax(300px, 400px) minmax(0, 1fr); gap: 18px;
  height: calc(100vh - var(--rlc-header-h) - var(--rlc-tabs-h) - var(--rlc-hints-h) - 300px); min-height: 380px; }
.cb-list, .cb-detail { min-height: 0; overflow: auto; }
.cb-list { display: flex; flex-direction: column; gap: 8px; padding: 2px 6px 2px 2px; }
.cb-detail { padding: 4px 22px 24px; border-radius: var(--rlc-radius); background: var(--rlc-surface); border: 1px solid var(--rlc-line); }
.cb-list::-webkit-scrollbar, .cb-detail::-webkit-scrollbar { width: 8px; }
.cb-list::-webkit-scrollbar-thumb, .cb-detail::-webkit-scrollbar-thumb { background: rgba(255,255,255,.1); border-radius: 4px; }

.cb-item { display: flex; align-items: center; gap: 14px; width: 100%; padding: 14px; border-radius: 12px; text-align: left; border: 1px solid var(--rlc-line); background: rgba(21,24,30,.72); color: var(--rlc-text); }
.cb-item:hover { background: rgba(255,255,255,.05); }
.cb-item.active { border-color: rgba(229,180,83,.55); background: linear-gradient(90deg, rgba(229,180,83,.13), rgba(229,180,83,.02)); }
.cb-item-icon { width: 38px; height: 38px; display: grid; place-items: center; border-radius: 10px; background: rgba(255,255,255,.04); color: var(--rlc-gold); flex: none; }
.cb-item-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.cb-item-text b { font-size: 15px; font-weight: 650; }
.cb-item-text span { font-size: 12.5px; color: var(--rlc-text-dim); }

.cb-head { display: flex; align-items: center; gap: 16px; padding: 18px 0 4px; }
.cb-head-icon { width: 54px; height: 54px; display: grid; place-items: center; border-radius: 14px; color: var(--rlc-gold); background: rgba(229,180,83,.08); border: 1px solid rgba(229,180,83,.22); flex: none; }
.cb-head-text { flex: 1; min-width: 0; }
.cb-head-text h2 { margin: 0; font-size: 24px; font-weight: 750; }
.cb-head-text span { color: var(--rlc-text-dim); font-size: 13.5px; }
.cb-text { margin: 12px 0 16px; color: #c4c7cf; font-size: 14px; line-height: 1.5; max-width: 760px; }
.cb-kv { grid-template-columns: 240px 1fr; }
.cb-kv dd small { margin-left: 10px; color: var(--rlc-text-faint); font-size: 12.5px; }
.cb-rows { display: flex; flex-direction: column; }
.cb-offer { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-top: 1px solid var(--rlc-line); }
.cb-offer:first-child { border-top: 0; }
.cb-offer-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.cb-offer-text b { font-weight: 600; }
.cb-offer-text span { color: var(--rlc-text-dim); font-size: 13px; }
.cb-line { display: grid; grid-template-columns: 90px minmax(0, 1fr) auto 110px; gap: 12px; align-items: center; padding: 9px 0; border-top: 1px solid var(--rlc-line); font-size: 14px; }
.cb-line:first-child { border-top: 0; }
.cb-dim { color: var(--rlc-text-dim); font-size: 13px; }
.cb-right { text-align: right; }
.cb-act { margin-top: 22px; display: flex; align-items: center; gap: 14px; }
.cb-act .rlc-btn[disabled] { opacity: .5; cursor: default; }
`;
