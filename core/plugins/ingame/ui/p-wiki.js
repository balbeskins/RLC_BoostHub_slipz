"use strict";

/**
 * Who went where, and everybody to look up: "Moves" and "Wiki" (plugin profiles: data, words and filters come from
 * RLC.profiles.page). A manager has the moves as a part of the transfers (p-team.js), a player as a page of the team.
 * A profile opens as everywhere here (windows.js), with the history and the word to the org in it; the wiki has that
 * word itself too, so nobody waits for a match against a club to suggest one of its players.
 */
module.exports = function activate(ctx) {
  const ig = ctx.ig;
  if (!ig) return;
  const { h, L, t, safe } = ig;
  const R = () => RLC.profiles;
  const P = () => R() && R().page;
  const num = (n) => ctx.ui.number(n);
  const isPlayer = () => (ig.career() || {}).mode === "player";
  const team = (id) => ig.team(ig.career() || {}, id);
  const crest = (id, name) => ig.crest(ig.logo(team(id)), name || "");
  const face = (id) => (ig.face ? ig.face(id) : ig.photo(""));
  const showPlayer = (id) => ig.act({ action: "player-detail", pid: id });
  const showClub = (id) => ig.act({ action: "club-detail", team: id });
  const STEP = 60;

  const filter = (key, action, value, run) => h("button", { class: "g-btn2 st-filter", "data-focus-key": key, onclick: run }, action ? ig.keys(action) : null, h("span", null, ig.text(value)), h("i"));
  async function choose(title, list, now) {
    const i = await ctx.ui.choice({ title, options: list.map((x, k) => ({ label: x.title, tag: x.id === now ? L("Aktuell", "Current") : null, value: k + 1 })) });
    return i ? list[i - 1] : null;
  }
  const regions = () => [{ id: "", title: P().WORD.allRegions }, ...P().regions()];
  const titleOf = (list, id) => (list.find((x) => x.id === id) || list[0]).title;

  /** the search field above a list; the page is drawn again shortly after the last letter */
  let typing = /** @type {any} */ (0);
  function find() {
    const f = ig.root.querySelector(".ig-screen:not(.out) .st-find");
    if (!f || document.activeElement === f) return;
    f.focus();
    f.setSelectionRange(f.value.length, f.value.length);
  }
  const input = (key, F, page) =>
    h("input", {
      class: "ig-in st-find", type: "text", maxlength: 40, value: F.query, placeholder: t(P().WORD.find), "data-focus-key": key,
      oninput: (/** @type {any} */ e) => {
        F.query = e.target.value;
        F.limit = STEP;
        clearTimeout(typing);
        typing = setTimeout(() => (page.draw(), find()), 240);
      },
    });
  /** a list with "show more" at its end */
  const listOf = (id, rows, total, F, page, o) => {
    const items = rows.slice();
    if (total > rows.length) items.push({ more: Math.min(STEP, total - rows.length) });
    return ig.listDetail({
      id,
      items,
      key: (x) => (x.more ? "more" : o.key(x)),
      row: (x) => (x.more ? { title: t(L("Weitere {n} zeigen", "Show {n} more"), { n: x.more }), side: ctx.icon("chevron", 24) } : o.row(x)),
      detail: (x) => (x.more ? null : o.detail(x)),
      run: (x) => (x.more ? ((F.limit += STEP), page.draw()) : o.run(x)),
    });
  };
  /** a head of the right side: picture, name, lines */
  const who = (art, name, ...lines) => h("div", { class: "st-who" }, h("span", { class: "st-pic" }, art), h("span", { class: "st-t" }, h("b", null, name), lines.filter(Boolean).map((x) => h("small", null, x))));
  const btns = (...x) => h("div", { class: "g-btns" }, x.filter(Boolean));

  // ------------------------------------------------------------------ moves

  const M = { season: 0, kind: "all", region: "", mine: false, query: "", limit: STEP };
  let got = { key: "", r: /** @type {any} */ (null) };
  let asking = "";
  /** the moves for these filters, or the last ones while the new ones are on their way (null: nothing yet) */
  function movesNow(page) {
    const c = ig.career();
    P().regionStill(M);
    const q = { season: M.season || undefined, kind: M.kind, region: M.region, mine: M.mine, query: M.query.trim(), limit: M.limit };
    const key = JSON.stringify([q, c.startDate, c.currentDate, (team(c.userTeamId) || {}).playerIds]);
    if (got.key !== key && asking !== key) {
      asking = key;
      P().moves(q).then(
        (r) => asking === key && ((asking = ""), (got = { key, r }), page.draw()),
        (e) => (ctx.log.warn("moves:", e), asking === key && ((asking = ""), (got = { key, r: got.r }), page.draw()))
      );
    }
    return got.r;
  }
  const setM = (page, x) => (Object.assign(M, { limit: STEP }, x), page.draw());
  const pickRegion = async (page, F, set) => {
    const to = await choose(P().WORD.region, regions(), F.region);
    if (to) set(page, { region: to.id });
  };
  /** @param {any} page @param {boolean} inside a part of the transfers: which moves is a filter there, not the parts of the page */
  function movesView(page, inside) {
    const W = P().WORD;
    const r = movesNow(page);
    const tools = h(
      "div",
      { class: "st-tools" },
      r && r.seasons.length > 1
        ? filter("mv/season", null, R().seasonText(r.seasons.find((s) => s.season === r.season) || r), async () => {
            const to = await choose(L("Saison", "Season"), r.seasons.map((s) => ({ id: s.season, title: R().seasonText(s) })), r.season);
            // (the running season is no choice that stays: the next one follows it by itself)
            if (to) setM(page, { season: to.id === r.seasons[0].season ? 0 : to.id });
          })
        : null,
      inside
        ? filter("mv/kind", null, titleOf(W.kinds, M.kind), async () => {
            const to = await choose(W.moves, W.kinds, M.kind);
            if (to) setM(page, { kind: to.id });
          })
        : null,
      filter("mv/region", "aux2", titleOf(regions(), M.region), () => pickRegion(page, M, setM)),
      filter("mv/mine", null, M.mine ? W.mine : W.everybody, () => setM(page, { mine: !M.mine }))
    );
    const field = input("mv/find", M, page);
    if (!r) return { tools, left: { nodes: [field] } };
    if (!r.rows.length) return { tools, sub: P().summary(r), left: { nodes: [field, ig.empty("search", W.noMoves, M.kind !== "all" || M.region || M.mine || M.query ? null : W.noMovesYet)] } };
    const from = (m) => R().clubText(m.from, m.fromName);
    const to = (m) => R().clubText(m.to, m.toName);
    const ld = listOf("mv", r.rows, r.total, M, page, {
      key: (m) => `${m.pid}/${m.date}/${m.to}`,
      row: (m) => ({ cls: m.mine ? "st-me" : "", art: m.to >= 0 ? crest(m.to, to(m)) : crest(m.from, from(m)), title: m.name, sub: `${from(m)} → ${to(m)}`, side: R().feeText(m) }),
      detail: (m) => [
        ig.panel(null, who(m.here ? face(m.pid) : ig.photo(""), m.name, m.here ? "OVR " + P().ratingOf(m.pid) : null, R().whenText(m)), h("div", { class: "st-under" }, ig.kv([[R().WORD.from, from(m)], [R().WORD.to, to(m)], [R().WORD.fee, R().feeText(m)]]))),
        btns(m.here ? ig.btn2("mv/who", "user", L("Profil öffnen", "Open profile"), () => showPlayer(m.pid)) : null, m.to >= 0 ? ig.btn2("mv/to", "users", to(m), () => showClub(m.to)) : null, m.from >= 0 ? ig.btn2("mv/from", "users", from(m), () => showClub(m.from)) : null),
      ],
      run: (m) => (m.here ? showPlayer(m.pid) : m.to >= 0 && showClub(m.to)),
    });
    return { tools, sub: P().summary(r), left: { nodes: [field, h("div", { class: "st-short" }, ig.scroll("mv", ld.list))] }, right: { nodes: ld.detail } };
  }
  const movesKeys = (a, page) => (a === "aux" ? (find(), true) : a === "aux2" ? (pickRegion(page, M, setM), true) : false);
  const HINTS = () => [["aux", L("Suchen", "Search")], ["aux2", L("Region", "Region")]];
  const wipe = (F, page) => (F.query ? ((F.query = ""), page.draw(), true) : false);

  ig.own("profiles.moves", {
    place: "team",
    title: () => P().WORD.moves,
    // (a manager finds them in the transfers)
    when: () => !!P() && !!ig.career() && isPlayer(),
    load: () => ({}),
    sig: () => [M, got.key, got.r && got.r.total, (ig.career() || {}).currentDate],
    parts: () => P().WORD.kinds,
    view(_v, part, page) {
      M.kind = part || "all";
      return movesView(page, false);
    },
    action: movesKeys,
    back: (page) => wipe(M, page),
    hints: HINTS,
  });
  /** for the transfers of a manager (p-team.js) */
  ig.moves = { on: () => !!P(), title: () => P().WORD.moves, view: (page) => movesView(page, true), action: movesKeys, hints: HINTS, sig: () => [M, got.key, got.r && got.r.total] };

  // ------------------------------------------------------------------ wiki

  const Q = { region: "", query: "", limit: STEP };
  const setQ = (page, x) => (Object.assign(Q, { limit: STEP }, x), page.draw());
  /** what the user may say about somebody to their club (squad-voice), or null */
  function suggest(id) {
    const v = safe(() => ctx.game.snapshot().rlcCore.plugins["squad-voice"], null);
    if (!v || !v.on || !ig.pressed || id === v.userId || (v.mates || []).some((/** @type {any} */ m) => m.id === id)) return null;
    return { why: (v.why && v.why.sign) || "", run: () => ig.pressed({ sv: "sign", svId: String(id) }) };
  }
  const VIEW = {
    players: {
      key: (p) => String(p.id),
      row: (p) => ({ cls: p.me ? "st-me" : "", art: face(p.id), title: p.name, sub: [p.clubName || t(p.retired ? P().WORD.retired : P().WORD.free), P().nationText(p.nation)].join(" · "), side: h("b", null, P().ratingOf(p.id)) }),
      detail(p) {
        const W = P().WORD;
        const s = p.retired || p.out ? null : suggest(p.id);
        return [
          ig.panel(null, who(face(p.id), p.name, p.clubName || t(p.retired ? W.retired : W.free)), h("div", { class: "st-under" }, ig.kv([["OVR", P().ratingOf(p.id)], p.age ? [W.age, String(p.age)] : null, [W.nation, P().nationText(p.nation)], p.region ? [W.region, P().regionName(p.region)] : null]))),
          btns(
            ig.btn2("wk/who", "user", L("Profil öffnen", "Open profile"), () => showPlayer(p.id)),
            s && !s.why ? ig.btn2("wk/say", "chat", L("Der Org vorschlagen", "Suggest to the org"), s.run) : null,
            p.club != null ? ig.btn2("wk/club", "users", p.clubName, () => showClub(p.club)) : null
          ),
          s && s.why ? ig.line(s.why, "dim") : null,
        ];
      },
      run: (p) => showPlayer(p.id),
    },
    clubs: {
      key: (c) => String(c.id),
      row: (c) => ({ cls: c.me ? "st-me" : "", art: crest(c.id, c.name), title: c.name, sub: [P().regionName(c.region), c.coach].filter(Boolean).join(" · "), side: c.points ? h("b", null, num(c.points)) : "" }),
      detail(c) {
        const W = P().WORD;
        const squad = ((team(c.id) || {}).playerIds || []).map((/** @type {number} */ id) => ((ig.career() || {}).players || []).find((/** @type {any} */ p) => p && p.id === id)).filter(Boolean);
        return [
          ig.panel(null, who(crest(c.id, c.name), c.name, P().regionName(c.region)), h("div", { class: "st-under" }, ig.kv([c.place ? [R().WORD.world, "#" + c.place] : null, [R().WORD.points, num(c.points)], c.coach ? [W.coach, c.coach] : null]))),
          squad.length ? ig.panel(W.squad, ig.kv(squad.map((/** @type {any} */ p) => [p.name, P().ratingOf(p.id)]))) : null,
          btns(ig.btn2("wk/open", "users", L("Profil öffnen", "Open profile"), () => showClub(c.id))),
        ];
      },
      run: (c) => showClub(c.id),
    },
    coaches: {
      key: (c) => String(c.id),
      row: (c) => ({ cls: c.me ? "st-me" : "", art: crest(c.club, c.clubName), title: c.name, sub: [c.clubName, P().regionName(c.region)].join(" · "), side: "" }),
      detail(c) {
        const W = P().WORD;
        return [
          ig.panel(null, who(crest(c.club, c.clubName), c.name, c.clubName), P().styleText(c.style) ? ig.line(P().styleText(c.style)) : null, h("div", { class: "st-under" }, ig.kv([[W.region, P().regionName(c.region)], c.since ? [W.since, R().date(c.since)] : null]))),
          btns(ig.btn2("wk/open", "users", c.clubName, () => showClub(c.club))),
        ];
      },
      run: (c) => showClub(c.club),
    },
  };
  /** the lists are made anew only when something in them can have changed */
  let made = { key: "", list: /** @type {any[]} */ ([]) };
  function lookUp(part) {
    const c = ig.career();
    P().regionStill(Q);
    const key = JSON.stringify([part, Q.query.trim(), Q.region, c.startDate, c.currentDate, c.userTeamId, (team(c.userTeamId) || {}).playerIds, ctx.i18n.language()]);
    if (made.key !== key) made = { key, list: P().people[part]({ query: Q.query, region: Q.region }) };
    return made.list;
  }
  ig.own("profiles.wiki", {
    place: "stats",
    title: () => P().WORD.wiki,
    when: () => !!P() && !!ig.career(),
    load: () => ({}),
    sig: (_v, part) => [part, Q, (ig.career() || {}).currentDate, safe(() => suggest(-1), null)],
    parts: () => P().parts(),
    view(_v, part, page) {
      const W = P().WORD;
      const all = lookUp(part);
      const tools = h("div", { class: "st-tools" }, filter("wk/region", "aux2", titleOf(regions(), Q.region), () => pickRegion(page, Q, setQ)));
      const field = input("wk/find", Q, page);
      const sub = `${num(all.length)} ${t(W.parts.find((x) => x.id === part).title)}`;
      if (!all.length) return { tools, sub, left: { nodes: [field, ig.empty("search", W.nobody)] } };
      const ld = listOf("wk/" + part, all.slice(0, Q.limit), all.length, Q, page, VIEW[part]);
      return { tools, sub, left: { nodes: [field, h("div", { class: "st-short" }, ig.scroll("wk/" + part, ld.list))] }, right: { nodes: ld.detail } };
    },
    action: (a, page) => (a === "aux" ? (find(), true) : a === "aux2" ? (pickRegion(page, Q, setQ), true) : false),
    back: (page) => wipe(Q, page),
    hints: HINTS,
  });

  ctx.events.on("game:career-loaded", () => {
    Object.assign(M, { season: 0, kind: "all", region: "", mine: false, query: "", limit: STEP });
    Object.assign(Q, { region: "", query: "", limit: STEP });
    got = { key: "", r: null };
    made = { key: "", list: [] };
  });
};
