"use strict";

/**
 * Editor (window): Settings › Editor. Your player and your money at the top, then a team (a list to pick from) with
 * its budget and followers, its players, and the player you picked with every value he has. Sliders move with
 * left/right on a controller; big numbers (followers, money, budget) have steps and a field for the exact value.
 * Every change goes to the main part at once and is saved there.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const kit = ctx.ui.kit;
  const L = (de, en) => ({ de, en });
  const t = (de, en, vars) => ctx.t(L(de, en), vars);
  const TAB = "editor.main";

  const inCareer = () => {
    const s = ctx.game.snapshot();
    return !!(s && s.career && Array.isArray(s.career.teams));
  };

  const st = { teams: null, teamId: null, players: null, pid: null, busy: false, loading: false, q: "", found: null, picked: null };

  /** the search over every team: a moment after the last key, the results instead of the team's players */
  let searchTimer = 0;
  let searchSeq = 0;
  function searchFor(q) {
    st.q = q;
    clearTimeout(searchTimer);
    if (!String(q).trim()) {
      st.found = null;
      drawList();
      return;
    }
    const seq = ++searchSeq;
    searchTimer = setTimeout(async () => {
      try {
        const r = await ctx.invoke("search", { q });
        if (seq !== searchSeq) return;
        st.found = r && r.ok ? r.players : [];
      } catch (e) {
        st.found = [];
      }
      drawList();
    }, 220);
  }

  /** the list and its title, drawn again in place (the search field keeps its cursor while you type) */
  let listEl = null;
  let titleEl = null;
  let drawRowsInto = null;
  function drawList() {
    if (listEl && listEl.isConnected && drawRowsInto) drawRowsInto();
    else ctx.ui.refresh();
  }

  async function loadTeams() {
    st.loading = true;
    try {
      const r = await ctx.invoke("teams");
      if (r && r.ok) {
        st.teams = r;
        if (st.teamId == null) st.teamId = r.own != null ? r.own : r.teams[0] ? r.teams[0].id : -1;
      }
    } catch (e) {
      ctx.log.warn("editor teams:", e.message);
    }
    st.loading = false;
  }
  async function loadPlayers() {
    try {
      const r = await ctx.invoke("players", { teamId: st.teamId });
      st.players = r && r.ok ? r.players : [];
    } catch (e) {
      st.players = [];
    }
  }

  let redrawGame = 0;
  /** the game's own screens show the new numbers too (once the changes stop for a moment) */
  function gameLater() {
    clearTimeout(redrawGame);
    redrawGame = setTimeout(() => ctx.game.refresh().catch(() => ctx.game.render()), 600);
  }

  async function set(kind, id, field, value) {
    try {
      const r = await ctx.invoke("set", { kind, id, field, value });
      if (!r || !r.ok) return ctx.ui.toast(t("Das ging nicht.", "That did not work."), "error");
      if (r.player) {
        if (st.teams && st.teams.user && st.teams.user.id === r.player.id) st.teams.user = r.player;
        if (st.players) st.players = st.players.map((p) => (p.id === r.player.id ? r.player : p));
        if (st.found) st.found = st.found.map((p) => (p.id === r.player.id ? Object.assign({}, p, r.player) : p));
        if (st.picked && st.picked.id === r.player.id) st.picked = Object.assign({}, st.picked, r.player);
      }
      if (r.team && st.teams) st.teams.teams = st.teams.teams.map((x) => (x.id === r.team.id ? r.team : x));
      if (r.wallet != null && st.teams) st.teams.wallet = r.wallet;
      gameLater();
      ctx.ui.refresh();
    } catch (e) {
      ctx.ui.toast(t("Fehler: {m}", "Error: {m}", { m: e.message }), "error");
    }
  }

  const fmt = (n) => Number(n).toLocaleString(ctx.i18n.language() === "de" ? "de-CH" : "en-US");

  /** a slider row for one value */
  function slide(kind, p, field, label, min, max, text) {
    return kit.field({
      label,
      text,
      control: kit.slider({ value: p[field], min, max, step: 1, key: `ed/${kind}/${p.id}/${field}`, format: (v) => (field === "form" && v > 0 ? `+${v}` : String(v)), onChange: (v) => set(kind, p.id, field, v) }),
    });
  }

  /** a big number: steps down and up, and the exact value in a field */
  function amount(kind, id, field, label, value, steps, money) {
    const show = (v) => (money ? ctx.ui.money(v, { full: true }) : fmt(v));
    const btn = (d) =>
      h(
        "button",
        { class: "rlc-btn small", "data-focus-key": `ed/${kind}/${id}/${field}/${d}`, onclick: () => set(kind, id, field, Math.max(0, value + d)) },
        `${d > 0 ? "+" : "−"}${money ? ctx.ui.money(Math.abs(d)) : fmt(Math.abs(d))}`
      );
    // two lines: the label, its value and the exact field; below it the steps (they wrap on a narrow card)
    return h(
      "div",
      { class: "ed-amount" },
      h(
        "div",
        { class: "ed-amount-top" },
        h("div", { class: "label" }, h("b", null, label), h("span", null, show(value))),
        kit.input({ value: String(value), type: "number", key: `ed/${kind}/${id}/${field}/exact`, onChange: (v) => set(kind, id, field, Number(v)) })
      ),
      h("div", { class: "ed-steps" }, ...steps.map((d) => btn(-d)).reverse(), ...steps.map((d) => btn(d)))
    );
  }

  function playerCard(p, manager, title) {
    const top = manager ? 95 : 99;
    return kit.card({
      title: title || p.name,
      chip: p.isUser ? t("Du", "You") : `${p.rating}`,
      chipKind: "gold",
      body: [
        slide("player", p, "rating", t("Rating", "Rating"), 40, top, t("Die Stärke im Spiel und in Rocket League", "The strength in the game and in Rocket League")),
        slide("player", p, "potential", t("Potenzial", "Potential"), 40, top, t("Bis wohin er sich entwickeln kann", "How far he can develop")),
        slide("player", p, "age", t("Alter", "Age"), 16, 40),
        slide("player", p, "form", t("Form", "Form"), -5, 5),
        slide("player", p, "morale", t("Moral", "Morale"), 0, 100),
        amount("player", p.id, "followers", t("Follower", "Followers"), p.followers, [1000, 10000, 100000]),
      ],
    });
  }

  function render(el) {
    if (!st.teams) {
      el.append(kit.empty({ icon: "gear", text: st.loading ? L("Lädt …", "Loading …") : L("Lädt …", "Loading …") }));
      if (!st.loading) loadTeams().then(() => loadPlayers()).then(() => ctx.ui.refresh());
      return;
    }
    const v = st.teams;
    const out = [];
    out.push(kit.banner(t("Was du hier änderst, gilt sofort und wird mit der Karriere gespeichert.", "What you change here counts at once and is saved with the career."), { icon: "info" }));
    // first: find a player (search or team) and edit him; below: your own player, your money, the team
    const own = [];
    if (v.user) own.push(playerCard(v.user, v.manager, t("Dein Spieler: {n}", "Your player: {n}", { n: v.user.name })));
    const side = [];
    if (v.wallet != null) side.push(kit.card({ title: t("Dein Geld", "Your money"), icon: "coin", body: [amount("wallet", 0, "balance", t("Kontostand", "Balance"), v.wallet, [1000, 10000, 100000], true)] }));
    // a team: pick it, its budget and followers, its players
    const options = [{ value: -1, label: t("Free Agents ({n})", "Free agents ({n})", { n: v.free }) }].concat(v.teams.map((x) => ({ value: x.id, label: `${x.name}${x.id === v.own ? " ★" : ""}` })));
    const team = v.teams.find((x) => x.id === st.teamId) || null;
    const search = kit.input({ value: st.q, placeholder: L("Spieler suchen (alle Teams)", "Search players (every team)"), key: "ed/search", onInput: (v) => searchFor(v), onChange: (v) => searchFor(v) });
    search.classList.add("ed-search");
    const teamBody = [
      h("div", { class: "ed-search-row" }, ctx.icon ? ctx.icon("users", 18) : null, search),
      kit.field({
        text: L("Oder ein Team und seine Spieler", "Or a team and its players"),
        label: t("Team", "Team"),
        control: kit.select({
          value: st.teamId,
          options,
          key: "ed/team",
          onChange: (id) => {
            st.teamId = id;
            st.pid = null;
            st.players = null;
            loadPlayers().then(() => ctx.ui.refresh());
          },
        }),
      }),
    ];
    if (team)
      side.push(
        kit.card({
          title: team.name,
          icon: "users",
          body: [amount("team", team.id, "budget", t("Budget", "Budget"), team.budget, [10000, 100000, 1000000], true), amount("team", team.id, "followers", t("Follower", "Followers"), team.followers, [1000, 10000, 100000])],
        })
      );
    // the search over every team, else the picked team's players
    const searchingNow = () => st.found != null && String(st.q).trim() !== "";
    const searching = searchingNow();
    const players = searching ? st.found : st.players || [];
    const picked = (st.picked && st.picked.id === st.pid ? st.picked : null) || players.find((p) => p.id === st.pid) || null;
    const rowsOf = (players, searching) => players.map((p) =>
      kit.row({
        title: p.isUser ? `${p.name} (${t("du", "you")})` : p.name,
        text: [searching ? p.team || t("Free Agent", "Free agent") : null, t("Rating {r} · Potenzial {p} · {a} Jahre", "Rating {r} · potential {p} · age {a}", { r: p.rating, p: p.potential, a: p.age })].filter(Boolean).join(" · "),
        key: `ed/p/${p.id}`,
        className: p.id === st.pid ? "active" : "",
        onClick: () => {
          st.pid = p.id;
          st.picked = p;
          ctx.ui.refresh();
        },
      })
    );
    const titleOf = (searching) => (searching ? t("Suche: «{q}»", "Search: \"{q}\"", { q: String(st.q).trim() }) : team ? t("Spieler von {t}", "Players of {t}", { t: team.name }) : t("Free Agents", "Free agents"));
    const listBody = (searching, players) => {
      const rows = rowsOf(players, searching);
      return rows.length ? h("div", { class: "ed-list" }, rows) : kit.empty({ size: "small", text: searching ? L("Kein Spieler mit diesem Namen", "No player with that name") : st.players ? L("Keine Spieler", "No players") : L("Lädt …", "Loading …") });
    };
    out.push(
      kit.grid(
        [
          (() => {
            listEl = h("div", { class: "ed-results" }, listBody(searching, players));
            const card = kit.card({ title: titleOf(searching), icon: "users", body: [...teamBody, listEl] });
            titleEl = card.querySelector(".rlc-card-head h3");
            drawRowsInto = () => {
              const now = searchingNow();
              listEl.textContent = "";
              listEl.append(listBody(now, now ? st.found : st.players || []));
              if (titleEl) titleEl.textContent = titleOf(now);
            };
            return card;
          })(),
          picked ? playerCard(picked, v.manager) : kit.card({ title: t("Spieler", "Player"), body: [kit.empty({ size: "small", icon: "user", text: L("Wähle links einen Spieler.", "Pick a player on the left.") })] }),
        ],
        { min: 460, className: "ed-grid" }
      )
    );
    if (own.length || side.length) out.push(kit.grid([...own, h("div", { class: "ed-side" }, side)], { min: 460, className: "ed-grid" }));
    el.append(h("div", { class: "ed" }, out));
  }

  ctx.ui.addStyle(`
    .ed { display: flex; flex-direction: column; gap: 18px; }
    .ed-side { display: flex; flex-direction: column; gap: 18px; min-width: 0; }
    .ed-search-row { display: flex; align-items: center; gap: 10px; padding-bottom: 12px; color: var(--rlc-text-dim); }
    .ed-search-row .rlc-input { flex: 1; width: auto; }
    .ed-list { overflow-x: hidden; }
    .ed-list { display: flex; flex-direction: column; gap: 2px; max-height: 520px; overflow: auto; margin-top: 8px; }
    .ed-list .rlc-row.active { border-color: rgba(229,180,83,.6); background: rgba(229,180,83,.08); }
    .ed .rlc-grid { align-items: start; }
    .ed-amount { display: flex; flex-direction: column; gap: 10px; padding: 12px 0; border-top: 1px solid var(--rlc-line); }
    .ed-amount-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .ed-amount-top .label { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .ed-amount-top .label span { color: var(--rlc-text-dim); font-size: 13px; }
    .ed-amount .rlc-input { width: 150px; flex: none; }
    .ed-steps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
    .ed-steps .rlc-btn { justify-content: center; min-width: 0; }
    .ed .ed-grid { grid-template-columns: repeat(auto-fit, minmax(460px, 1fr)) !important; }
  `);

  ctx.ui.addTab({
    id: TAB,
    section: "settings",
    order: 50,
    title: L("Editor", "Editor"),
    subtitle: L("Spieler, Teams und Geld deiner Karriere ändern", "Change the players, teams and money of your career"),
    visible: () => inCareer() && ctx.settings.get("enabled") !== false,
    activate: () => {
      st.teams = null;
      st.players = null;
    },
    render,
  });
};
