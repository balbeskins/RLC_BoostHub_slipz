"use strict";

/**
 * Two pages of the hub's window: "Player moves" (who went where, beside the transfers) and "Wiki" (every player, club and
 * coach of this career). Whoever is clicked opens in the game's own window for a player or a club, with the history
 * (ui.js) and, in a player's career, the suggestion to the org (squad-voice). The menu inside Rocket League draws both
 * for itself (ingame/ui/p-wiki.js) and takes data, words and filters from RLC.profiles.
 */
module.exports = function activate(ctx) {
  const L = (de, en) => ({ de, en });
  const t = (x, v) => ctx.t(x, v);
  let W = ctx.profilesWiki;
  if (!W && typeof require === "function") W = require("./wiki");
  const P = () => (typeof RLC !== "undefined" ? RLC.profiles : null);
  const get = (n) => (ctx.game.has(n) ? ctx.game.get(n) : undefined);
  const safe = (fn, or) => {
    try {
      const x = fn();
      return x === undefined ? or : x;
    } catch (e) {
      return or;
    }
  };
  const snap = () => safe(() => ctx.game.snapshot(), null) || {};
  const career = () => {
    const c = snap().career;
    return c && Array.isArray(c.players) && Array.isArray(c.teams) ? c : null;
  };

  // ------------------------------------------------------------------ what both menus say and ask

  const WORD = {
    moves: L("Wechsel", "Player moves"),
    wiki: L("Wiki", "Wiki"),
    kinds: [
      { id: "all", title: L("Alle Wechsel", "All moves") },
      { id: "clubs", title: L("Von Club zu Club", "Club to club") },
      { id: "signed", title: L("Vereinslose verpflichtet", "Free agents signed") },
      { id: "left", title: L("Ohne Club", "Left without a club") },
    ],
    parts: [
      { id: "players", title: L("Spieler", "Players") },
      { id: "clubs", title: L("Clubs", "Clubs") },
      { id: "coaches", title: L("Coaches", "Coaches") },
    ],
    mine: L("Nur dein Club", "Your club only"),
    everybody: L("Alle Clubs", "All clubs"),
    allRegions: L("Alle Regionen", "All regions"),
    find: L("Name oder Club", "Name or club"),
    noMoves: L("Kein Wechsel gefunden", "No move found"),
    noMovesYet: L("In dieser Saison hat noch niemand den Club gewechselt.", "Nobody has changed clubs this season yet."),
    nobody: L("Niemand gefunden", "Nobody found"),
    free: L("Vereinslos", "Free agent"),
    retired: L("Karriereende", "Retired"),
    coach: L("Coach", "Coach"),
    since: L("Seit", "Since"),
    age: L("Alter", "Age"),
    nation: L("Nation", "Nation"),
    region: L("Region", "Region"),
    squad: L("Kader", "Squad"),
  };
  /** how a coach picks his team (the game's four kinds) */
  const STYLE = { form: L("Setzt auf Spieler in Form", "Plays whoever is in form"), youth: L("Gibt jungen Spielern eine Chance", "Gives young players a chance"), experience: L("Vertraut erfahrenen Spielern", "Trusts experienced players"), stars: L("Stellt seine besten Spieler auf", "Picks his best players") };
  const styleText = (s) => (STYLE[s] ? t(STYLE[s]) : "");
  const regions = () => {
    const c = career() || {};
    const s = snap();
    const list = (Array.isArray(s.regions) && s.regions.length ? s.regions : c.regions) || [];
    return list.map((r) => ({ id: r.id, title: { en: r.name } }));
  };
  /** a filter for a region this season no longer has (RLCS History) is no filter @param {{ region: string }} F */
  const regionStill = (F) => {
    if (F.region && !regions().some((x) => x.id === F.region)) F.region = "";
  };
  const regionName = (id) => {
    const r = regions().find((x) => x.id === id);
    return r ? t(r.title) : "–";
  };
  /** the rating as the game shows it: { text, value }; a range or a question mark while nobody has scouted him */
  function rated(p) {
    let v = safe(() => get("viewOf")(p.id), null);
    // scouts have no entry for somebody who stopped, and the game answers "known, 0" for those: nobody knows it
    if (p.retired && v && v.ratingKnown && !v.rating) v = { ratingKnown: false };
    const known = !v || p.isUser || p.id === (career() || {}).userPlayerId || v.ratingKnown !== false;
    if (known) return { value: Number(p.rating) || 0, text: p.rating == null ? "?" : String(Math.round(p.rating)) };
    return v.est ? { value: (v.est.ratingLo + v.est.ratingHi) / 2, text: `${v.est.ratingLo}–${v.est.ratingHi}` } : { value: 0, text: "?" };
  }
  const nationOf = (p) => safe(() => get("nationOf")(p.id), "") || p.nation || "";
  const nationText = (n) => (n ? safe(() => get("nationText")(n), n) || n : "–");
  const people = {
    players: (q) => W.players(career(), { ...q, homes: snap().homes || {}, rating: (p) => rated(p).value, nation: nationOf }),
    clubs: (q) => W.clubs(career(), q),
    coaches: (q) => W.coaches(career(), q),
  };
  const ratingOf = (id) => {
    const p = ((career() || {}).players || []).find((x) => x && x.id === id);
    return p ? rated(p).text : "?";
  };
  /** a manager's career has no coaches: they are the user and his like */
  const parts = () => WORD.parts.filter((x) => x.id !== "coaches" || people.coaches({}).length > 0);

  if (P()) Object.assign(P(), { page: { WORD, regions, regionStill, regionName, people, parts, styleText, ratingOf, nationText, moves: (q) => ctx.invoke("moves", q) } });

  // ------------------------------------------------------------------ the window's pages

  const kit = ctx.ui && ctx.ui.kit;
  if (!kit || !ctx.ui.addTab || !ctx.dom) return;
  const { h, clear, keepFocus } = ctx.dom;

  /** one of the game's own buttons, pressed for it: its window for a player or a club */
  function press(action, data) {
    const b = document.createElement("button");
    b.type = "button";
    b.hidden = true;
    Object.assign(b.dataset, { action, ...data });
    (document.getElementById("app") || document.body).append(b);
    b.click();
    b.remove();
  }
  const openPlayer = (id) => press("player-detail", { pid: String(id) });
  const openClub = (id) => press("club-detail", { team: String(id) });
  const teamOf = (id) => ((career() || {}).teams || []).find((x) => x && x.id === id) || null;
  function crest(id) {
    const x = teamOf(id);
    const url = x && x.logo ? safe(() => get("logoSrc")(x.logo), "") : "";
    const box = h("span", { class: "pw-crest" });
    const letters = () => ((box.textContent = String((x && (x.abbrev || x.name)) || "–").slice(0, 3).toUpperCase()), box.classList.add("txt"));
    if (!url) return letters(), box;
    const img = h("img", { src: url, alt: "", draggable: "false" });
    img.addEventListener("error", letters);
    box.append(img);
    return box;
  }
  const select = (key, value, options, onChange) =>
    h("label", { class: "pw-dd" }, kit.select({ value, key, options: options.map((o) => ({ value: o.id, label: t(o.title) })), onChange }), ctx.icon("chevron", 16));
  const search = (key, value, onInput) => h("label", { class: "pw-search" }, kit.input({ value, key, maxLength: 40, placeholder: WORD.find, onInput }));
  const club = (id, name) => (id == null || id < 0 ? h("span", { class: "pw-club dim" }, name) : h("span", { class: "pw-club" }, crest(id), h("span", null, name)));
  const empty = (title, text) => kit.empty({ icon: "search", title, text });
  const STEP = 100;

  /**
   * A page that is a list: the filters on top stay, the lines below are drawn again.
   * @param {{ filters: (draw: (all?: boolean) => void) => any[], cls: string, heads: () => any[], rows: () => Promise<{ total: number, rows: any[], none?: any, sum?: string }>, more: () => void }} def
   */
  function listPage(def) {
    return (el, api) => {
      const top = h("div", { class: "pw-filters" });
      const body = h("div", { class: "pw-board" });
      el.append(h("div", { class: "pw-page" }, top, body));
      let alive = true;
      let round = 0;
      const rows = async () => {
        const mine = ++round;
        const r = await def.rows().catch((e) => (ctx.log.warn("page:", e), null));
        if (!alive || mine !== round) return; // (a newer search is on its way)
        keepFocus(body, () => {
          const at = body.querySelector(".pw-rows");
          const scroll = at ? at.scrollTop : 0;
          clear(body);
          if (!r || !r.rows.length) return void body.append(r && r.none ? r.none : empty(L("Das liess sich nicht laden", "This could not be loaded")));
          if (api && typeof api.head === "function") api.head({ sub: r.sum || "" });
          const list = h("div", { class: "pw-rows" }, r.rows);
          if (r.total > r.rows.length) list.append(h("div", { class: "pw-more" }, kit.button(t(L("Weitere {n} zeigen", "Show {n} more"), { n: Math.min(STEP, r.total - r.rows.length) }), { small: true, key: "pw/more", onClick: () => (def.more(), rows()) })));
          body.append(h("div", { class: ["pw-tr pw-th", def.cls] }, def.heads().map((x) => h("span", null, t(x)))), list);
          list.scrollTop = scroll;
        });
      };
      const draw = () => {
        keepFocus(top, () => (clear(top), top.append(...def.filters(draw, rows).filter(Boolean))));
        rows();
      };
      draw();
      return () => (alive = false);
    };
  }

  // ---- moves

  /** season 0: the running one, so the page goes on with the next by itself; shown: the one on the page */
  const M = { season: 0, shown: 0, kind: "all", region: "", mine: false, query: "", limit: STEP, seasons: [] };
  const setM = (x, then) => (Object.assign(M, { limit: STEP }, x), then());
  const movesPage = listPage({
    cls: "pw-moves",
    more: () => (M.limit += STEP),
    heads: () => [P().WORD.date, P().WORD.player, P().WORD.from, P().WORD.to, P().WORD.fee],
    filters: (draw, rows) => [
      M.seasons.length > 1 ? select("pw/m/season", String(M.shown), M.seasons.map((s) => ({ id: String(s.season), title: P().seasonText(s) })), (v) => setM({ season: Number(v) === M.seasons[0].season ? 0 : Number(v), shown: Number(v) }, draw)) : null,
      select("pw/m/kind", M.kind, WORD.kinds, (v) => setM({ kind: v }, rows)),
      select("pw/m/region", M.region, [{ id: "", title: WORD.allRegions }, ...regions()], (v) => setM({ region: v }, rows)),
      kit.pills({ key: "pw/m/mine", value: M.mine ? "mine" : "all", items: [{ id: "all", title: WORD.everybody }, { id: "mine", title: WORD.mine }], onSelect: (v) => setM({ mine: v === "mine" }, draw) }),
      search("pw/m/find", M.query, (v) => setM({ query: v }, rows)),
    ],
    rows: async () => {
      regionStill(M);
      const r = await ctx.invoke("moves", { season: M.season || undefined, kind: M.kind, region: M.region, mine: M.mine, query: M.query, limit: M.limit });
      if (!r) return { total: 0, rows: [] };
      const known = M.seasons.length;
      M.seasons = r.seasons;
      M.shown = r.season;
      if (known !== r.seasons.length && ctx.ui.page === "profiles.moves") setTimeout(() => ctx.ui.refresh(), 0); // the seasons to choose from
      const filtered = M.kind !== "all" || M.region || M.mine || M.query;
      return {
        total: r.total,
        sum: summary(r),
        none: empty(WORD.noMoves, filtered ? "" : WORD.noMovesYet),
        rows: r.rows.map((m, i) =>
          h(
            "button",
            { class: ["pw-tr pw-moves", m.mine && "mine"], "data-focus-key": `pw/m/${m.pid}/${m.date}/${i}`, onclick: () => (m.here ? openPlayer(m.pid) : m.to >= 0 && openClub(m.to)) },
            h("span", { class: "dim" }, P().whenText(m)),
            h("b", null, m.name),
            club(m.from, P().clubText(m.from, m.fromName)),
            club(m.to, P().clubText(m.to, m.toName)),
            h("span", { class: "num" }, P().feeText(m))
          )
        ),
      };
    },
  });
  /** "52 moves · $3.4M in fees" */
  function summary(r) {
    return [
      r.total === 1 ? t(L("1 Wechsel", "1 move")) : t(L("{n} Wechsel", "{n} moves"), { n: ctx.ui.number(r.total) }),
      r.spent ? t(L("{m} Ablösen", "{m} in transfer fees"), { m: ctx.ui.money(r.spent) }) : "",
      r.late ? t(L("festgehalten seit dem {d}", "written down since {d}"), { d: P().date(r.since) }) : "",
    ].filter(Boolean).join("  ·  ");
  }
  if (P()) P().page.summary = summary;

  // ---- wiki

  const Q = { part: "players", region: "", query: "", limit: STEP };
  const setQ = (x, then) => (Object.assign(Q, { limit: STEP }, x), then());
  const HEADS = {
    players: () => [P().WORD.player, P().WORD.club, WORD.nation, WORD.age, P().WORD.ovr],
    clubs: () => [P().WORD.club, WORD.region, WORD.coach, WORD.squad, P().WORD.points],
    coaches: () => [WORD.coach, P().WORD.club, WORD.region, WORD.since, ""],
  };
  const LINE = {
    players: (p) => [
      h("b", null, p.name),
      club(p.club, p.clubName || t(p.retired ? WORD.retired : WORD.free)),
      h("span", { class: "dim" }, nationText(p.nation)),
      h("span", { class: "num" }, p.age ? String(p.age) : "–"),
      h("b", { class: "num" }, ratingOf(p.id)),
    ],
    clubs: (c) => [club(c.id, c.name), h("span", { class: "dim" }, regionName(c.region)), h("span", { class: "dim" }, c.coach || "–"), h("span", { class: "num" }, String(c.players)), h("b", { class: "num" }, String(c.points))],
    coaches: (c) => [h("b", null, c.name), club(c.club, c.clubName), h("span", { class: "dim" }, regionName(c.region)), h("span", { class: "dim" }, c.since ? P().date(c.since) : "–"), h("span", { class: "dim" }, styleText(c.style))],
  };
  const wikiPage = listPage({
    get cls() {
      return "pw-" + Q.part;
    },
    more: () => (Q.limit += STEP),
    heads: () => HEADS[Q.part](),
    filters: (draw, rows) => [
      kit.pills({ key: "pw/w/part", value: Q.part, items: parts(), onSelect: (v) => setQ({ part: v }, draw) }),
      select("pw/w/region", Q.region, [{ id: "", title: WORD.allRegions }, ...regions()], (v) => setQ({ region: v }, rows)),
      search("pw/w/find", Q.query, (v) => setQ({ query: v }, rows)),
    ],
    rows: async () => {
      if (!career()) return { total: 0, rows: [] };
      regionStill(Q);
      if (!parts().some((x) => x.id === Q.part)) Q.part = "players";
      const all = people[Q.part]({ query: Q.query, region: Q.region });
      const title = t(WORD.parts.find((x) => x.id === Q.part).title);
      return {
        total: all.length,
        sum: `${ctx.ui.number(all.length)} ${title}`,
        none: empty(WORD.nobody),
        rows: all.slice(0, Q.limit).map((x) => h("button", { class: ["pw-tr", "pw-" + Q.part, x.me && "mine"], "data-focus-key": `pw/w/${Q.part}/${x.id}`, onclick: () => (Q.part === "players" ? openPlayer(x.id) : openClub(x.club != null ? x.club : x.id)) }, LINE[Q.part](x))),
      };
    },
  });

  ctx.ui.addStyle(CSS);
  ctx.ui.addTab({ id: "profiles.moves", section: "team", order: 13, title: WORD.moves, visible: () => !!career(), render: movesPage });
  ctx.ui.addTab({ id: "profiles.wiki", section: "stats", order: 46, title: WORD.wiki, visible: () => !!career(), render: wikiPage });
  ctx.events.on("game:career-loaded", () => {
    Object.assign(M, { season: 0, shown: 0, kind: "all", region: "", mine: false, query: "", limit: STEP, seasons: [] });
    Object.assign(Q, { part: "players", region: "", query: "", limit: STEP });
  });
};

/* the filters stay, only the lines scroll */
const CSS = `
.rlc-host:not(.hidden):has(.pw-page) { display: flex; flex-direction: column; overflow: hidden; padding-bottom: 14px; }
.rlc-host:has(.pw-page) > .rlc-page { flex: 1 1 auto; min-height: 0; max-width: none; display: flex; flex-direction: column; }
.pw-page { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 16px; }
.pw-filters { flex: none; display: flex; flex-wrap: wrap; align-items: center; gap: 12px 16px; }
.pw-filters .rlc-pills { margin-bottom: 0; }
.pw-dd { position: relative; display: inline-flex; align-items: center; }
.pw-dd .rlc-select { appearance: none; -webkit-appearance: none; min-width: 170px; height: 46px; padding: 0 44px 0 20px; border-radius: 999px; border: 1px solid rgba(255,255,255,.12); background: rgba(12,14,20,.72); color: var(--rlc-text); font: inherit; font-size: 15px; cursor: pointer; }
.pw-dd .rlc-select:hover, .pw-dd .rlc-select:focus-visible, .pw-dd .rlc-select.gp-focus { border-color: rgba(255,255,255,.3); }
.pw-dd .rlc-icon { position: absolute; right: 17px; pointer-events: none; transform: rotate(90deg); color: var(--rlc-text-dim); }
.pw-dd option { background: #12151c; color: var(--rlc-text); }
.pw-search { flex: 1 1 220px; min-width: 0; display: flex; justify-content: flex-end; }
.pw-search .rlc-input { width: 100%; max-width: 380px; height: 46px; padding: 0 20px; border-radius: 999px; border: 1px solid rgba(255,255,255,.12); background: rgba(12,14,20,.72); font-size: 15px; }
.pw-search .rlc-input:hover, .pw-search .rlc-input:focus, .pw-search .rlc-input.gp-focus { border-color: rgba(255,255,255,.3); outline: 0; }
.pw-board { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; padding: 4px 22px 10px; border-radius: 20px; background: linear-gradient(180deg, rgba(22,25,33,.86), rgba(14,16,22,.86)); border: 1px solid rgba(255,255,255,.07); overflow: hidden; }
.pw-rows { flex: 1 1 auto; min-height: 120px; display: flex; flex-direction: column; overflow-y: auto; }
.pw-rows::-webkit-scrollbar { width: 8px; }
.pw-rows::-webkit-scrollbar-thumb { background: rgba(255,255,255,.1); border-radius: 4px; }
.pw-tr { flex: none; display: grid; grid-template-columns: var(--pw); align-items: center; gap: 14px; width: 100%; min-height: 48px; padding: 6px 8px; border: 0; border-top: 1px solid rgba(255,255,255,.05); border-radius: 0; background: none; color: var(--rlc-text); text-align: left; font: inherit; font-size: 16px; }
.pw-moves { --pw: 120px minmax(140px, 1.1fr) minmax(150px, 1.2fr) minmax(150px, 1.2fr) 130px; }
.pw-players { --pw: minmax(160px, 1.3fr) minmax(160px, 1.3fr) minmax(120px, 1fr) 80px 90px; }
.pw-clubs { --pw: minmax(180px, 1.4fr) minmax(130px, 1fr) minmax(130px, 1fr) 90px 100px; }
.pw-coaches { --pw: minmax(140px, 1fr) minmax(160px, 1.2fr) minmax(120px, 1fr) 130px minmax(180px, 1.3fr); }
.pw-tr > * { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pw-tr b { font-weight: 650; }
.pw-tr.pw-th { min-height: 44px; border-top: 0; border-bottom: 1px solid rgba(255,255,255,.07); font-size: 13px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--rlc-text-faint); }
.pw-tr:is(.pw-moves, .pw-players, .pw-clubs) > :last-child, .pw-players > :nth-child(4), .pw-clubs > :nth-child(4) { text-align: right; }
.pw-rows > .pw-tr:first-child { border-top: 0; }
button.pw-tr { cursor: pointer; }
button.pw-tr:hover, button.pw-tr.gp-focus, button.pw-tr:focus-visible { background: var(--rlc-gold-soft); outline: 0; }
.pw-tr.mine { background: rgba(229,180,83,.12); box-shadow: inset 3px 0 0 var(--rlc-gold); }
.pw-tr .dim { color: var(--rlc-text-dim); }
.pw-tr .num { font-family: var(--rlc-font-num); font-variant-numeric: tabular-nums; }
.pw-club { display: flex; align-items: center; gap: 10px; }
.pw-club > span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.pw-crest { flex: none; width: 26px; height: 26px; display: inline-grid; place-items: center; }
.pw-crest img { max-width: 100%; max-height: 100%; object-fit: contain; filter: drop-shadow(0 0 1px rgba(255,255,255,.85)) drop-shadow(0 0 2px rgba(255,255,255,.25)); }
:host(.lite) .pw-crest img { filter: drop-shadow(0 0 1px rgba(255,255,255,.85)); }
.pw-crest.txt { border-radius: 6px; background: var(--rlc-surface-3); font-size: 9px; font-weight: 700; }
.pw-more { display: flex; justify-content: center; padding: 14px 0 6px; }
`;
