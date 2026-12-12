"use strict";

/**
 * Archive (game window): every season, region and event of the career, the RLCS ranking of each season
 * and a page per team. Reads the career the game window already has (S.career); writes nothing.
 *
 *   events   list of events (left) · the selected event: standings and series (right)
 *   ranking  RLCS points of the season (left) · the selected club's season (right)
 *   teams    every club as a tile
 *   team     one club through all seasons (from any team name; ○ / Esc goes back to where you were)
 */
module.exports = function activate(ctx) {
  const lib = ctx.archivesLib;
  if (!lib) {
    ctx.log.error("lib.js did not load: the archive stays off");
    return;
  }
  const { h, clear, keepFocus } = ctx.dom;
  const icon = ctx.icon;
  const t = (x, vars) => ctx.t(x, vars);
  const L = (de, en) => ({ de, en });
  const TAB = "archives.main";

  ctx.i18n.add({ de: { "archives.view": "Ansicht" }, en: { "archives.view": "View" } });

  // ------------------------------------------------------------------ data (cached per career day)

  const career = () => {
    const s = ctx.game.snapshot();
    return s && s.career && s.career.teams ? s.career : null;
  };
  let cacheKey = "";
  let cache = new Map();
  function sig(c) {
    return [c.season, c.currentDate, (c.seasonHistory || []).length, c.userTeamId, (c.events || []).filter((e) => e && e.stage === "done").length].join("|");
  }
  function shaped(n) {
    const c = career();
    if (!c) return null;
    const k = sig(c);
    if (k !== cacheKey) {
      cacheKey = k;
      cache = new Map();
    }
    const key = n == null ? c.season : n;
    if (!cache.has(key)) {
      try {
        cache.set(key, lib.season(c, key));
      } catch (e) {
        ctx.log.error("season " + key + " could not be read:", e);
        cache.set(key, null);
      }
    }
    return cache.get(key);
  }
  function seasonList() {
    const c = career();
    return c ? lib.seasons(c) : [];
  }

  // ------------------------------------------------------------------ page state

  const A = {
    view: null, // events | ranking | teams | team
    season: null,
    region: null,
    event: null,
    rankTeam: null,
    team: null,
    stack: [], // where "back" returns to
  };
  let root = null; // the drawn page
  const setting = (k, d) => {
    const v = ctx.settings.get(k);
    return v === undefined ? d : v;
  };
  const duelsOn = () => setting("duels", true) !== false;

  function startState() {
    const c = career();
    A.view = ["events", "ranking", "teams"].includes(setting("startView", "events")) ? setting("startView", "events") : "events";
    A.season = c ? c.season : null;
    A.region = setting("region", "all") === "mine" && c ? c.userRegion : "all";
    A.event = null;
    A.rankTeam = null;
    A.team = null;
    A.stack = [];
  }

  function snapshotState(focusKey) {
    const list = root && root.querySelector(".arc-list");
    const detail = root && root.querySelector(".arc-detail, .arc-scroll");
    return {
      view: A.view,
      season: A.season,
      region: A.region,
      event: A.event,
      rankTeam: A.rankTeam,
      team: A.team,
      focusKey,
      listTop: list ? list.scrollTop : 0,
      detailTop: detail ? detail.scrollTop : 0,
    };
  }

  /** go somewhere and remember where we came from */
  function go(change, fromEl) {
    const key = fromEl && fromEl.closest && fromEl.closest("[data-focus-key]") ? fromEl.closest("[data-focus-key]").getAttribute("data-focus-key") : null;
    A.stack.push(snapshotState(key));
    if (A.stack.length > 30) A.stack.shift();
    Object.assign(A, change);
    draw();
    const scroller = root && root.querySelector(".arc-scroll");
    if (scroller) scroller.scrollTop = 0;
  }

  function back() {
    const prev = A.stack.pop();
    if (!prev) return false;
    Object.assign(A, { view: prev.view, season: prev.season, region: prev.region, event: prev.event, rankTeam: prev.rankTeam, team: prev.team });
    draw();
    const list = root && root.querySelector(".arc-list");
    const detail = root && root.querySelector(".arc-detail, .arc-scroll");
    if (list) list.scrollTop = prev.listTop || 0;
    if (detail) detail.scrollTop = prev.detailTop || 0;
    // the core clears the selection after "back": put it on what opened the team page again
    if (prev.focusKey) {
      setTimeout(() => {
        const el = root && [...root.querySelectorAll("[data-focus-key]")].find((x) => x.getAttribute("data-focus-key") === prev.focusKey);
        if (el && el.isConnected && !ctx.input.pointer) ctx.focus.mark(el, true);
      }, 0);
    }
    return true;
  }

  ctx.ui.onBack(() => {
    if (ctx.ui.page !== TAB || !A.stack.length || !root || !root.isConnected) return false;
    if (document.documentElement.classList.contains("rlc-overlay")) return false;
    return back();
  });

  // ------------------------------------------------------------------ helpers

  const lang = () => (t(L("de", "en")) === "de" ? "de" : "en");
  const MONTHS = {
    de: ["Jan.", "Feb.", "März", "Apr.", "Mai", "Juni", "Juli", "Aug.", "Sep.", "Okt.", "Nov.", "Dez."],
    en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  };
  function parts(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
    return m ? { y: +m[1], m: +m[2] - 1, d: +m[3] } : null;
  }
  function day(iso, withYear) {
    const p = parts(iso);
    if (!p) return "";
    const mo = MONTHS[lang()][p.m];
    const s = lang() === "de" ? `${p.d}. ${mo}` : `${p.d} ${mo}`;
    return withYear ? `${s} ${p.y}` : s;
  }
  function range(a, b) {
    const p = parts(a);
    const q = parts(b);
    if (!p) return "";
    if (!q || (p.y === q.y && p.m === q.m && p.d === q.d)) return day(a, true);
    if (p.y === q.y && p.m === q.m) return lang() === "de" ? `${p.d}.–${day(b, true)}` : `${p.d}–${day(b, true)}`;
    return `${day(a, p.y !== q.y)} – ${day(b, true)}`;
  }
  function money(n) {
    return n == null ? "" : ctx.ui.money(n);
  }
  const evName = (name) => t({ en: String(name || "") });
  function kindLabel(ev) {
    if (ev.mode !== 3) return ev.mode === 2 ? "2v2" : "1v1";
    return { open: "Open", major: "Major", lcq: "LCQ", worlds: "Worlds" }[ev.kind] || String(ev.kind || "").toUpperCase();
  }
  /** the trophy of the event's kind (core/assets/misc/trophy-*.png), or null */
  function trophyOf(ev) {
    const k = String((ev && ev.kind) || "");
    const which = /worlds|finals/.test(k) ? "worlds" : k === "major" ? "major" : k === "open" ? "regional" : null;
    return which ? ctx.ui.picture(`misc/trophy-${which}.png`, { className: "arc-champ-pic" }) : null;
  }
  function regionShort(d, id) {
    if (id == null) return t(L("International", "International"));
    const r = d && d.regions.find((x) => x.id === id);
    return r ? r.short : String(id).toUpperCase();
  }
  function regionName(d, id) {
    if (id == null) return t(L("International", "International"));
    const r = d && d.regions.find((x) => x.id === id);
    return r ? t({ en: r.name }) : String(id).toUpperCase();
  }
  const STAGE = { done: L("Beendet", "Finished"), live: L("Läuft", "Running"), pending: L("Geplant", "Upcoming"), skipped: L("Ausgefallen", "Cancelled") };
  function placeClass(p) {
    return p === 1 ? "p1" : p === 2 ? "p2" : p != null && p <= 4 ? "p3" : "";
  }

  function logoUrl(logo) {
    const f = ctx.game.get("logoSrc");
    try {
      if (typeof f === "function") return f(logo);
    } catch (e) {
      /* plain path below */
    }
    return "logos/" + encodeURI(logo);
  }
  function crest(team, size) {
    const box = h("span", { class: "arc-crest", style: { width: size + "px", height: size + "px" } });
    const text = () => {
      clear(box);
      box.classList.add("txt");
      // our empty shield behind the short name (core/assets/misc), when the pictures are there
      if (ctx.ui.asset("misc")) box.classList.add("rlc-ph-org");
      box.style.fontSize = Math.max(9, Math.round(size * 0.32)) + "px";
      box.textContent = String((team && (team.abbrev || team.name)) || "?").slice(0, 3).toUpperCase();
    };
    if (team && team.logo) {
      const img = h("img", { src: logoUrl(team.logo), alt: "", draggable: "false" });
      img.addEventListener("error", text);
      box.append(img);
    } else text();
    return box;
  }

  /** a club (or a 1v1/2v2 side) as a button that opens its team page */
  function teamLink(d, id, key, opts) {
    const o = opts || {};
    const x = lib.who(d, id);
    if (!x) return h("span", { class: "arc-team dim" }, "?");
    const club = x.duel ? (x.club != null ? d.teams[x.club] : null) : x;
    const mine = (x.duel ? x.club : x.id) === d.userTeamId;
    const label = [h("span", { class: "arc-tn" }, o.name || x.name)];
    if (x.duel && club && !o.noClub) label.push(h("small", null, club.name));
    const inner = [o.crest === false ? null : crest(x.duel ? club || x : x, o.size || 22), h("span", { class: "arc-tlabel" }, label)];
    if (!club) return h("span", { class: ["arc-team", mine && "mine"] }, inner);
    return h(
      "button",
      {
        class: ["arc-team", mine && "mine", o.cls],
        "data-focus-key": key,
        title: t(L("Teamseite öffnen", "Open team page")),
        onclick: (e) => {
          e.stopPropagation();
          go({ view: "team", team: club.id }, e.currentTarget);
        },
      },
      inner
    );
  }

  function pills(items, on, onPick, keyPrefix, cls) {
    return h(
      "div",
      { class: ["arc-pills", cls] },
      items.map(([value, label]) =>
        h(
          "button",
          {
            class: ["arc-pill", String(value) === String(on) && "active"],
            "data-focus-key": keyPrefix + "/" + value,
            onclick: () => {
              if (String(value) !== String(on)) onPick(value);
            },
          },
          label
        )
      )
    );
  }

  // ------------------------------------------------------------------ drawing

  let host = null; // the tab's element
  function draw() {
    if (!host || !host.isConnected) return;
    keepFocus(host, () => {
      clear(host);
      root = h("div", { class: "arc-root" });
      host.append(root);
      const c = career();
      if (!c) {
        root.append(h("div", { class: "rlc-empty arc-empty" }, t(L("Keine Karriere geladen.", "No career loaded."))));
        return;
      }
      if (A.view === "team") drawTeam();
      else drawSeason();
    });
    hints();
  }

  function toolbar(d) {
    const ss = seasonList();
    const seasonPills = pills(
      ss.map((s) => [s.season, h("span", null, t(L("Saison {n}", "Season {n}"), { n: s.season }), s.years ? h("small", null, s.years) : null, s.current ? h("i", { class: "arc-live" }) : null)]),
      A.season,
      (v) => {
        A.season = Number(v);
        A.event = null;
        A.rankTeam = null;
        draw();
      },
      "arc/season",
      "seasons"
    );
    const views = pills(
      [
        ["events", t(L("Turniere", "Events"))],
        ["ranking", t(L("RLCS-Ranking", "RLCS ranking"))],
        ["teams", t(L("Teams", "Teams"))],
      ],
      A.view,
      (v) => {
        if (A.region === "intl" && v !== "events") A.region = "all";
        A.view = v;
        draw();
      },
      "arc/view",
      "views"
    );
    const regions = (d ? d.regions : []).map((r) => [r.id, r.short]);
    const regionItems = A.view === "events" ? [["all", t(L("Alle", "All"))], ["intl", t(L("International", "International"))], ...regions] : [["all", t(L("Welt", "World"))], ...regions];
    const regionPills = pills(
      regionItems,
      A.region,
      (v) => {
        A.region = v;
        A.event = null;
        A.rankTeam = null;
        draw();
      },
      "arc/region",
      "regions"
    );
    return h("div", { class: "arc-toolbar" }, h("div", { class: "arc-tool-row" }, seasonPills), h("div", { class: "arc-tool-row" }, views, h("span", { class: "arc-tool-sep" }), regionPills));
  }

  function drawSeason() {
    const d = shaped(A.season);
    if (!d) {
      A.season = (career() || {}).season;
      root.append(h("div", { class: "rlc-empty arc-empty" }, t(L("Diese Saison ist nicht im Spielstand.", "This season is not in the save."))));
      return;
    }
    if (A.region !== "all" && A.region !== "intl" && !d.regions.some((r) => r.id === A.region)) A.region = "all";
    if (A.region === "intl" && A.view !== "events") A.region = "all";
    root.append(toolbar(d));
    if (A.view === "ranking") drawRanking(d);
    else if (A.view === "teams") drawTeams(d);
    else drawEvents(d);
  }

  // ---- events

  function pickDefaultEvent(evs, d) {
    if (A.event && evs.some((e) => e.key === A.event)) return A.event;
    const played = evs.filter((e) => e.stage === "done" || e.stage === "live");
    const own = played.filter((e) => e.region === d.userRegion || e.region == null);
    const pool = own.length ? own : played;
    return pool.length ? pool[pool.length - 1].key : evs[0] ? evs[0].key : null;
  }

  function drawEvents(d) {
    const evs = lib.filterEvents(d, A.region, { duels: duelsOn() });
    if (!evs.length) {
      root.append(h("div", { class: "rlc-empty arc-empty" }, t(L("Hier gibt es noch kein Turnier.", "No event here yet."))));
      return;
    }
    A.event = pickDefaultEvent(evs, d);
    const listEl = h("div", { class: "arc-list", role: "list" }, evs.map((ev) => eventRow(d, ev)));
    const detail = h("div", { class: "arc-detail" });
    root.append(h("div", { class: "arc-split" }, h("div", { class: "arc-master" }, listHead(evs.length, L("Turniere", "Events")), listEl), detail));
    fillEvent(detail, d, evs.find((e) => e.key === A.event));
    requestAnimationFrame(() => {
      const on = listEl.querySelector(".arc-row.active");
      if (on && !A.stack.length) on.scrollIntoView({ block: "nearest" });
    });
  }

  function listHead(n, label) {
    return h("div", { class: "arc-list-head" }, h("span", null, t(label)), h("span", { class: "num" }, String(n)));
  }

  function eventRow(d, ev) {
    const champ = ev.champion != null ? lib.who(d, ev.champion) : null;
    const champClub = champ && champ.duel ? (champ.club != null ? d.teams[champ.club] : null) : champ;
    let right;
    if (ev.stage === "done" && champ) {
      right = h("span", { class: "arc-row-champ" }, crest(champClub || champ, 26), h("span", { class: "arc-row-cn" }, ev.mode === 3 ? champ.abbrev || champ.name : ev.championName || champ.name));
    } else right = h("span", { class: ["arc-stage", ev.stage] }, t(STAGE[ev.stage] || STAGE.pending));
    return h(
      "button",
      {
        class: ["arc-row", "k-" + (ev.mode === 3 ? ev.kind : "duel"), ev.key === A.event && "active"],
        role: "listitem",
        "data-focus-key": "arc/ev/" + ev.key,
        "data-arc-pick": "event:" + ev.key,
        onclick: (e) => pickEvent(ev.key, e.currentTarget, true),
      },
      h("span", { class: "arc-row-mark" }),
      h(
        "span",
        { class: "arc-row-main" },
        h("span", { class: "arc-row-name" }, evName(ev.name), h("span", { class: ["arc-kind", ev.mode !== 3 && "duel", (ev.kind === "worlds" || ev.kind === "major") && "big"] }, kindLabel(ev))),
        h("span", { class: "arc-row-sub" }, range(ev.start, ev.end), h("b", null, "·"), regionShort(d, ev.region))
      ),
      right
    );
  }

  /** a row was chosen (click, or keys/pad moved onto it) */
  function pickEvent(key, el, clicked) {
    if (A.event === key) {
      // a second ✕ on the chosen event: into its details
      if (clicked && !ctx.input.pointer) {
        const first = root && root.querySelector(".arc-detail button");
        if (first) ctx.focus.mark(first, true);
      }
      return;
    }
    A.event = key;
    const d = shaped(A.season);
    const ev = d && d.events.find((x) => x.key === key);
    if (!ev || !root) return;
    for (const r of root.querySelectorAll(".arc-row.active")) r.classList.remove("active");
    if (el) el.classList.add("active");
    const detail = root.querySelector(".arc-detail");
    if (detail) {
      fillEvent(detail, d, ev);
      detail.scrollTop = 0;
    }
  }

  function fillEvent(el, d, ev) {
    clear(el);
    if (!ev) return;
    const champ = ev.champion != null ? lib.who(d, ev.champion) : null;
    const facts = [
      h("span", null, icon("calendar", 16), range(ev.start, ev.end)),
      h("span", null, icon("globe", 16), regionName(d, ev.region)),
      ev.size ? h("span", null, icon("users", 16), t(ev.mode === 3 ? L("{n} Teams", "{n} teams") : L("{n} Teilnehmer", "{n} entrants"), { n: ev.size })) : null,
      h("span", { class: ["arc-stage", ev.stage] }, t(STAGE[ev.stage] || STAGE.pending)),
    ];
    const head = h(
      "div",
      { class: "arc-ev-head" },
      h("div", { class: "arc-ev-text" }, h("div", { class: "arc-eyebrow" }, kindLabel(ev) + " · " + (ev.mode === 1 ? t(L("Einzelturnier", "Solo event")) : ev.mode === 2 ? t(L("Doppelturnier", "Duo event")) : regionName(d, ev.region))), h("h2", null, evName(ev.name)), h("div", { class: "arc-facts" }, facts)),
      champ
        ? h(
            "div",
            { class: ["arc-champ", trophyOf(ev) && "has-pic"] },
            trophyOf(ev),
            h(
              "div",
              { class: "arc-champ-body" },
              h("div", { class: "arc-champ-label" }, icon("trophy", 16), t(L("Sieger", "Champion"))),
              teamLink(d, ev.champion, "arc/champ/" + ev.key, { size: 44, name: ev.mode === 3 ? null : ev.championName, cls: "big" })
            )
          )
        : null
    );
    el.append(head);

    if (ev.stage === "pending") {
      el.append(h("div", { class: "arc-empty small" }, t(L("Noch nicht gespielt. Beginnt am {d}.", "Not played yet. Starts on {d}."), { d: day(ev.start, true) })));
      return;
    }
    const cols = h("div", { class: "arc-ev-cols" });
    // final standings
    const st = h("section", { class: "arc-block" }, h("div", { class: "arc-block-h" }, t(L("Endstand", "Final standings"))));
    if (ev.standings.length) {
      const hasPrize = ev.standings.some((p) => p.prize);
      const hasPts = ev.standings.some((p) => p.points);
      // only the columns this event has
      const cols = ["52px", "minmax(0, 1fr)"].concat(hasPts ? ["54px"] : [], hasPrize ? ["78px"] : []).join(" ");
      st.append(
        h(
          "div",
          { class: "arc-table", style: "--arc-cols: " + cols },
          h("div", { class: "arc-tr head" }, h("span", null, t(L("Platz", "Place"))), h("span", null, ev.mode === 3 ? t(L("Team", "Team")) : t(L("Spieler", "Players"))), hasPts ? h("span", { class: "r" }, t(L("Punkte", "Points"))) : null, hasPrize ? h("span", { class: "r" }, t(L("Preisgeld", "Prize money"))) : null),
          ev.standings.map((p, i) =>
            h(
              "div",
              { class: ["arc-tr", placeClass(p.from), (lib.who(d, p.teamId) || {}).id === d.userTeamId && "mine", i > 0 && ev.standings[i - 1].from !== p.from && "gap"] },
              h("span", { class: "arc-place num" }, p.label),
              teamLink(d, p.teamId, "arc/st/" + ev.key + "/" + i, { name: ev.mode === 3 ? null : p.name }),
              hasPts ? h("span", { class: "r num dim" }, p.points ? String(p.points) : "") : null,
              hasPrize ? h("span", { class: "r num" }, p.prize ? money(p.prize) : "") : null
            )
          )
        )
      );
    } else st.append(h("div", { class: "arc-empty small" }, t(L("Der Endstand folgt, wenn das Turnier fertig ist.", "The final standings follow when the event is over."))));
    cols.append(st);

    // series
    const se = h("section", { class: "arc-block" }, h("div", { class: "arc-block-h" }, t(L("Serien", "Series")), h("span", { class: "num dim" }, String(ev.series.length))));
    if (ev.series.length) {
      let last = null;
      for (const x of ev.series.slice().reverse()) {
        const label = roundLabel(x);
        if (label !== last) {
          se.append(h("div", { class: "arc-round" }, label));
          last = label;
        }
        const score = x.wa == null ? "–" : `${x.wa} : ${x.wb}`;
        se.append(
          h(
            "div",
            { class: "arc-series" },
            h("span", { class: ["side", "a", x.winner === x.a && "won"] }, teamLink(d, x.a, "arc/se/" + x.id + "/a", { size: 20, noClub: true })),
            h("span", { class: "arc-score num" }, score),
            h("span", { class: ["side", "b", x.winner === x.b && "won"] }, teamLink(d, x.b, "arc/se/" + x.id + "/b", { size: 20, noClub: true }))
          )
        );
      }
    } else se.append(h("div", { class: "arc-empty small" }, t(L("Keine gespielten Serien.", "No series played."))));
    cols.append(se);
    el.append(cols);
  }

  function roundLabel(x) {
    if (x.round === "group") return t(L("Gruppe {g}", "Group {g}"), { g: x.group });
    return t(
      {
        upper: L("Upper Bracket", "Upper bracket"),
        lower: L("Lower Bracket", "Lower bracket"),
        quarter: L("Viertelfinal", "Quarter-finals"),
        semi: L("Halbfinal", "Semi-finals"),
        final: L("Final", "Final"),
      }[x.round] || L("Playoffs", "Playoffs")
    );
  }

  // ---- ranking

  function drawRanking(d) {
    const rows = d.ranking.filter((r) => A.region === "all" || r.region === A.region);
    if (!rows.length) {
      root.append(h("div", { class: "rlc-empty arc-empty" }, t(L("Keine Teams in dieser Region.", "No teams in this region."))));
      return;
    }
    if (A.rankTeam == null || !rows.some((r) => r.teamId === A.rankTeam)) A.rankTeam = (rows.find((r) => r.teamId === d.userTeamId) || rows[0]).teamId;
    const max = Math.max(1, ...rows.map((r) => r.points));
    const listEl = h(
      "div",
      { class: "arc-list", role: "list" },
      rows.map((r, i) => {
        const tm = d.teams[r.teamId];
        return h(
          "button",
          {
            class: ["arc-rank", r.teamId === d.userTeamId && "mine", r.teamId === A.rankTeam && "active"],
            role: "listitem",
            "data-focus-key": "arc/rank/" + r.teamId,
            "data-arc-pick": "rank:" + r.teamId,
            onclick: (e) => pickRank(r.teamId, e.currentTarget, true),
          },
          h("span", { class: "arc-rank-n num" }, String(i + 1)),
          crest(tm, 28),
          h("span", { class: "arc-rank-name" }, h("b", null, tm.name), h("small", null, regionShort(d, tm.region) + (A.region === "all" ? "" : ` · #${r.worldRank} ${t(L("Welt", "world"))}`))),
          h("span", { class: "arc-rank-titles" }, r.titles ? [icon("trophy", 15), h("span", { class: "num" }, String(r.titles))] : null),
          h("span", { class: "arc-rank-pts" }, h("b", { class: "num" }, String(r.points)), h("i", { class: "arc-bar" }, h("i", { style: { width: Math.round((r.points / max) * 100) + "%" } })))
        );
      })
    );
    const detail = h("div", { class: "arc-detail" });
    root.append(
      h(
        "div",
        { class: "arc-split rank" },
        h("div", { class: "arc-master" }, h("div", { class: "arc-list-head" }, h("span", null, "#  " + t(L("Team", "Team"))), h("span", null, t(L("Titel · Punkte", "Titles · Points")))), listEl),
        detail
      )
    );
    fillRank(detail, d, A.rankTeam);
    requestAnimationFrame(() => {
      const on = listEl.querySelector(".arc-rank.active");
      if (on && !A.stack.length) on.scrollIntoView({ block: "nearest" });
    });
  }

  function pickRank(id, el, clicked) {
    if (A.rankTeam === id) {
      if (clicked) go({ view: "team", team: id }, el);
      return;
    }
    A.rankTeam = id;
    for (const r of root.querySelectorAll(".arc-rank.active")) r.classList.remove("active");
    if (el) el.classList.add("active");
    const detail = root.querySelector(".arc-detail");
    if (detail) {
      fillRank(detail, shaped(A.season), id);
      detail.scrollTop = 0;
    }
  }

  function fillRank(el, d, id) {
    clear(el);
    const tm = d && d.teams[id];
    if (!tm) return;
    const r = d.ranking.find((x) => x.teamId === id) || {};
    const res = [];
    for (const ev of d.events) {
      if (ev.mode !== 3) continue;
      const p = ev.standings.find((x) => x.teamId === id);
      if (p) res.push({ ev, p });
    }
    el.append(
      h(
        "div",
        { class: "arc-team-head small" },
        crest(tm, 64),
        h("div", null, h("div", { class: "arc-eyebrow" }, regionName(d, tm.region) + " · " + t(L("Saison {n}", "Season {n}"), { n: d.season })), h("h2", null, tm.name)),
        h(
          "button",
          { class: "rlc-btn gold arc-open", "data-focus-key": "arc/rank-open/" + id, onclick: (e) => go({ view: "team", team: id }, e.currentTarget) },
          t(L("Teamseite", "Team page")),
          icon("chevron", 16)
        )
      ),
      h(
        "div",
        { class: "arc-stats" },
        stat(String(r.points || 0), L("RLCS-Punkte", "RLCS points")),
        stat(r.regionRank ? "#" + r.regionRank : "–", L("in der Region", "in the region")),
        stat(r.worldRank ? "#" + r.worldRank : "–", L("weltweit", "worldwide")),
        stat(String(r.titles || 0), L("Titel", "Titles"), r.titles ? "gold" : "")
      ),
      h("div", { class: "arc-block-h" }, t(L("Resultate der Saison", "Results of the season")))
    );
    if (!res.length) el.append(h("div", { class: "arc-empty small" }, t(L("Noch keine Resultate.", "No results yet."))));
    else
      el.append(
        h(
          "div",
          { class: "arc-results" },
          res.map(({ ev, p }) =>
            h(
              "button",
              { class: ["arc-result", placeClass(p.from)], "data-focus-key": "arc/rres/" + ev.key, onclick: (e) => go({ view: "events", event: ev.key, region: "all" }, e.currentTarget) },
              h("span", { class: "arc-result-place num" }, p.label),
              h("span", { class: "arc-result-name" }, h("b", null, evName(ev.name)), h("small", null, `${kindLabel(ev)} · ${day(ev.start, true)}`)),
              p.prize ? h("span", { class: "arc-result-prize num" }, money(p.prize)) : null
            )
          )
        )
      );
    // the club over all seasons of the save
    let past = null;
    try {
      past = lib.team(career(), id, shaped);
    } catch (e) {
      past = null;
    }
    if (past && past.seasons.length) {
      el.append(
        h("div", { class: "arc-block-h" }, t(L("Alle Saisons", "All seasons"))),
        h(
          "div",
          { class: "arc-table arc-past" },
          h("div", { class: "arc-tr head" }, h("span", null, t(L("Saison", "Season"))), h("span", { class: "r" }, t(L("Punkte", "Points"))), h("span", { class: "r" }, t(L("Region", "Region"))), h("span", { class: "r" }, t(L("Welt", "World"))), h("span", { class: "r" }, t(L("Titel", "Titles")))),
          past.seasons.map((s) =>
            h(
              "div",
              { class: ["arc-tr", s.season === d.season && "mine"] },
              h("span", null, h("b", null, String(s.season)), h("small", { class: "dim" }, "  " + (s.years || ""))),
              h("span", { class: "r num" }, String(s.points)),
              h("span", { class: "r num" }, s.regionRank ? "#" + s.regionRank : "–"),
              h("span", { class: "r num" }, s.worldRank ? "#" + s.worldRank : "–"),
              h("span", { class: ["r num", s.titles && "gold"] }, String(s.titles))
            )
          )
        )
      );
    }
  }

  function stat(value, label, cls) {
    return h("div", { class: ["arc-stat", cls] }, h("b", { class: "num" }, value), h("span", null, t(label)));
  }

  // ---- teams

  function drawTeams(d) {
    const c = career();
    const titles = lib.allTitles(c, shaped);
    const list = Object.values(d.teams)
      .filter((tm) => A.region === "all" || tm.region === A.region)
      .sort((a, b) => (titles[b.id] || 0) - (titles[a.id] || 0) || a.name.localeCompare(b.name));
    if (!list.length) {
      root.append(h("div", { class: "rlc-empty arc-empty" }, t(L("Keine Teams in dieser Region.", "No teams in this region."))));
      return;
    }
    root.append(
      h(
        "div",
        { class: "arc-scroll" },
        h(
          "div",
          { class: "arc-tiles" },
          list.map((tm) =>
            h(
              "button",
              { class: ["arc-tile", tm.id === d.userTeamId && "mine"], "data-focus-key": "arc/tile/" + tm.id, onclick: (e) => go({ view: "team", team: tm.id }, e.currentTarget) },
              crest(tm, 40),
              h("span", { class: "arc-tile-text" }, h("b", null, tm.name), h("small", null, regionShort(d, tm.region))),
              titles[tm.id] ? h("span", { class: "arc-tile-titles" }, icon("trophy", 15), h("span", { class: "num" }, String(titles[tm.id]))) : null
            )
          )
        )
      )
    );
  }

  // ---- one team through the seasons

  function drawTeam() {
    const c = career();
    let data = null;
    try {
      data = lib.team(c, A.team, shaped);
    } catch (e) {
      ctx.log.error("team page failed:", e);
    }
    const backBtn = h(
      "button",
      { class: "rlc-btn small arc-back", "data-focus-key": "arc/back", onclick: () => back() },
      icon("back", 16),
      t(L("Zurück", "Back"))
    );
    root.append(h("div", { class: "arc-toolbar team" }, h("div", { class: "arc-tool-row" }, backBtn, h("span", { class: "arc-crumb" }, t(L("Archiv", "Archive")), h("b", null, "/"), data ? data.name : "?"))));
    if (!data || !data.seasons.length) {
      root.append(h("div", { class: "rlc-empty arc-empty" }, t(L("Zu diesem Team gibt es nichts im Archiv.", "Nothing about this team in the archive."))));
      return;
    }
    const cur = shaped(null);
    const kinds = ["worlds", "major", "open"].filter((k) => data.titleKinds[k]).map((k) => h("span", { class: "rlc-chip gold" }, `${data.titleKinds[k]}× ${{ worlds: "Worlds", major: "Major", open: "Open" }[k]}`));
    const page = h(
      "div",
      { class: "arc-scroll" },
      h(
        "div",
        { class: "arc-team-head" },
        crest(data, 84),
        h(
          "div",
          null,
          h("div", { class: "arc-eyebrow" }, regionName(cur, data.region) + (data.teamId === (cur && cur.userTeamId) ? " · " + t(L("Dein Team", "Your team")) : "")),
          h("h2", { class: "big" }, data.name),
          kinds.length ? h("div", { class: "arc-chips" }, kinds) : null
        )
      ),
      h(
        "div",
        { class: "arc-stats" },
        stat(String(data.titles), L("Titel", "Titles"), data.titles ? "gold" : ""),
        stat(String(data.finals), L("Finals", "Finals")),
        stat(String(data.seasons.length), L("Saisons im Archiv", "Seasons in the archive")),
        stat(data.bestWorldRank ? "#" + data.bestWorldRank : "–", L("Bester Weltrang", "Best world rank")),
        stat(String(data.duelTitles), L("1v1/2v2-Titel", "1v1/2v2 titles"))
      ),
      data.seasons.map((s) => seasonCard(s, data))
    );
    root.append(page);
  }

  function seasonCard(s, data) {
    const d = shaped(s.season);
    const head = h(
      "div",
      { class: "arc-season-h" },
      h("b", null, t(L("Saison {n}", "Season {n}"), { n: s.season })),
      s.years ? h("span", { class: "dim" }, s.years) : null,
      s.name !== data.name ? h("span", { class: "rlc-chip" }, s.name) : null,
      s.current ? h("span", { class: "rlc-chip warn" }, t(L("läuft", "in progress"))) : null,
      s.titles ? h("span", { class: "arc-season-titles" }, icon("trophy", 15), t(s.titles === 1 ? L("1 Titel", "1 title") : L("{n} Titel", "{n} titles"), { n: s.titles })) : null,
      h(
        "span",
        { class: "arc-season-pts" },
        h("b", { class: "num" }, String(s.points)),
        t(L(" Punkte", " points")),
        h("i", null, "·"),
        "#" + (s.regionRank || "–") + " " + t(L("Region", "region")),
        h("i", null, "·"),
        "#" + (s.worldRank || "–") + " " + t(L("Welt", "world"))
      )
    );
    const res = s.results.length
      ? h(
          "div",
          { class: "arc-results wrap" },
          s.results.map((x, i) =>
            h(
              "button",
              {
                class: ["arc-result", placeClass(x.place), x.mode !== 3 && "duel"],
                "data-focus-key": `arc/tres/${s.season}/${x.key}/${i}`,
                onclick: (e) => go({ view: "events", season: s.season, event: x.key, region: "all" }, e.currentTarget),
              },
              h("span", { class: "arc-result-place num" }, x.label || "…"),
              h(
                "span",
                { class: "arc-result-name" },
                h("b", null, evName(x.name)),
                h("small", null, [x.mode !== 3 ? (x.mode === 2 ? "2v2" : "1v1") : kindLabel(x), x.region ? regionShort(d, x.region) : null, x.names].filter(Boolean).join(" · "))
              )
            )
          )
        )
      : h("div", { class: "arc-empty small" }, t(L("Noch keine Resultate.", "No results yet.")));
    return h("section", { class: "arc-season" }, head, res);
  }

  // ------------------------------------------------------------------ controller extras

  /** keys or the pad moved onto a list entry: it is the choice (no extra ✕) */
  ctx.focus.onMark((el) => {
    const pick = el && el.getAttribute && el.getAttribute("data-arc-pick");
    if (!pick || !root || !root.contains(el)) return;
    const [kind, value] = [pick.slice(0, pick.indexOf(":")), pick.slice(pick.indexOf(":") + 1)];
    if (kind === "event") pickEvent(value, el, false);
    else if (kind === "rank") pickRank(Number(value), el, false);
  });

  /** □ / S: next season, △ / R: next region */
  function cycleSeason() {
    const ss = seasonList();
    if (ss.length < 2 || A.view === "team") return;
    const i = ss.findIndex((s) => s.season === A.season);
    A.season = ss[(i + 1) % ss.length].season;
    A.event = null;
    A.rankTeam = null;
    draw();
  }
  function cycleRegion() {
    const d = shaped(A.season);
    if (!d || A.view === "team") return;
    const items = (A.view === "events" ? ["all", "intl"] : ["all"]).concat(d.regions.map((r) => r.id));
    const i = items.indexOf(A.region);
    A.region = items[(i + 1) % items.length];
    A.event = null;
    A.rankTeam = null;
    draw();
  }
  function hints() {
    if (ctx.ui.page !== TAB || A.view === "team") {
      ctx.ui.setContextHints(TAB, []);
      return;
    }
    const list = [{ action: "aux2", key: "R", label: L("Region", "Region"), run: cycleRegion }];
    if (seasonList().length > 1) list.unshift({ action: "aux", key: "S", label: L("Saison", "Season"), run: cycleSeason });
    ctx.ui.setContextHints(TAB, list);
  }
  window.addEventListener(
    "keydown",
    (e) => {
      if (ctx.ui.page !== TAB || !root || !root.isConnected || e.ctrlKey || e.altKey || e.metaKey || e.repeat) return;
      const a = e.composedPath()[0];
      if (a && a.matches && a.matches("input, textarea, select, [contenteditable]")) return;
      const k = e.key.toLowerCase();
      if (k === "s") cycleSeason();
      else if (k === "r") cycleRegion();
      else return;
      e.preventDefault();
    },
    true
  );

  // ------------------------------------------------------------------ the tab

  ctx.ui.addTab({
    id: TAB,
    section: "stats",
    title: L("Archiv", "Archive"),
    order: 20,
    visible: () => !!career(),
    render(el) {
      host = el;
      if (A.view == null || !seasonList().some((s) => s.season === A.season)) startState();
      draw();
      return () => {
        ctx.ui.setContextHints(TAB, []);
        host = null;
        root = null;
      };
    },
  });

  ctx.ui.addStyle(CSS);
};

const CSS = `
/* the archive fills the page: its lists scroll, the page does not */
.rlc-host:not(.hidden):has(.arc-root) { display: flex; flex-direction: column; overflow: hidden; padding-bottom: 14px; }
.rlc-host:has(.arc-root) > .rlc-page { flex: 1 1 auto; min-height: 0; max-width: none; display: flex; flex-direction: column; }
.rlc-host:has(.arc-root) > .rlc-page > .rlc-page { flex: 1 1 auto; min-height: 0; max-width: none; display: flex; flex-direction: column; }
.arc-root { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; gap: 14px; }
.arc-root .dim { color: var(--rlc-text-dim); }
.arc-root ::-webkit-scrollbar { width: 8px; height: 8px; }
.arc-root ::-webkit-scrollbar-thumb { background: rgba(255,255,255,.1); border-radius: 4px; }

/* toolbar: seasons, views, regions */
.arc-toolbar { display: flex; flex-direction: column; gap: 10px; flex: none; }
.arc-tool-row { display: flex; align-items: center; gap: 14px; min-width: 0; flex-wrap: wrap; }
.arc-tool-sep { width: 1px; height: 26px; background: var(--rlc-line-2); }
.arc-pills { display: flex; gap: 6px; flex-wrap: wrap; }
.arc-pill { display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 15px; border-radius: 10px; border: 1px solid var(--rlc-line);
  background: rgba(255,255,255,.035); color: var(--rlc-text-dim); font-size: 13.5px; font-weight: 600; white-space: nowrap; }
.arc-pill:hover { color: var(--rlc-text); background: rgba(255,255,255,.07); }
.arc-pill small { margin-left: 6px; color: var(--rlc-text-faint); font-weight: 600; font-size: 12px; }
.arc-pill.active { background: var(--rlc-gold-soft); border-color: rgba(229,180,83,.55); color: var(--rlc-gold-2); }
.arc-pill.active small { color: rgba(242,207,131,.7); }
.arc-pills.views .arc-pill.active { background: linear-gradient(180deg, #f0c773, #dca947); border-color: transparent; color: var(--rlc-gold-ink); }
.arc-live { width: 7px; height: 7px; border-radius: 50%; background: var(--rlc-gold); box-shadow: 0 0 8px rgba(229,180,83,.7); }
.arc-crumb { display: flex; gap: 10px; align-items: center; color: var(--rlc-text-dim); font-size: 14px; }
.arc-crumb b { color: var(--rlc-text-faint); font-weight: 400; }

/* master / detail */
.arc-split { flex: 1 1 auto; min-height: 0; display: grid; grid-template-columns: minmax(420px, 34%) minmax(0, 1fr); gap: 22px; }
.arc-master { min-height: 0; display: flex; flex-direction: column; border-radius: var(--rlc-radius); background: rgba(16,18,23,.72); border: 1px solid var(--rlc-line); overflow: hidden; }
.arc-list-head { display: flex; justify-content: space-between; padding: 12px 18px 10px; font-size: 11.5px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; color: var(--rlc-text-faint); border-bottom: 1px solid var(--rlc-line); }
.arc-list { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 6px; display: flex; flex-direction: column; gap: 2px; }
.arc-detail { min-height: 0; overflow: auto; padding: 2px 4px 18px 0; }
.arc-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 2px 6px 18px 2px; }

.arc-row { position: relative; display: grid; grid-template-columns: 4px minmax(0, 1fr) auto; align-items: center; gap: 14px; width: 100%; min-height: 62px; padding: 8px 14px 8px 8px;
  border: 1px solid transparent; border-radius: 12px; background: none; text-align: left; color: var(--rlc-text); }
.arc-row:hover { background: rgba(255,255,255,.04); }
.arc-row.active { background: linear-gradient(90deg, rgba(229,180,83,.16), rgba(229,180,83,.03)); border-color: rgba(229,180,83,.4); }
.arc-row.gp-focus, .arc-rank.gp-focus { box-shadow: 0 0 0 2px var(--rlc-gold) !important; }
.arc-row-mark { align-self: stretch; border-radius: 3px; background: rgba(255,255,255,.08); }
.arc-row.k-major .arc-row-mark, .arc-row.k-worlds .arc-row-mark { background: var(--rlc-gold); }
.arc-row.k-lcq .arc-row-mark { background: rgba(229,180,83,.45); }
.arc-row-main { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.arc-row-name { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.arc-row-sub { display: flex; gap: 7px; color: var(--rlc-text-dim); font-size: 12.5px; white-space: nowrap; overflow: hidden; }
.arc-row-sub b { color: var(--rlc-text-faint); font-weight: 400; }
.arc-row-champ { display: flex; align-items: center; gap: 9px; max-width: 170px; }
.arc-row-cn { font-size: 13px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.arc-kind { flex: none; padding: 2px 7px; border-radius: 6px; font-size: 10.5px; font-weight: 750; letter-spacing: .05em; text-transform: uppercase; color: var(--rlc-text-dim); background: rgba(255,255,255,.07); }
.arc-kind.big { color: var(--rlc-gold-2); background: var(--rlc-gold-soft); }
.arc-kind.duel { color: var(--rlc-text); background: rgba(255,255,255,.12); }
.arc-stage { flex: none; padding: 3px 9px; border-radius: 999px; font-size: 11.5px; font-weight: 650; color: var(--rlc-text-dim); background: rgba(255,255,255,.06); white-space: nowrap; }
.arc-stage.live { color: var(--rlc-gold-2); background: var(--rlc-gold-soft); }
.arc-stage.done { color: var(--rlc-text-dim); }

/* crests and team names */
.arc-crest { flex: none; display: inline-grid; place-items: center; }
.arc-crest img { max-width: 100%; max-height: 100%; object-fit: contain; filter: drop-shadow(0 2px 6px rgba(0,0,0,.45)); }
.arc-crest.txt { border-radius: 8px; background: var(--rlc-surface-3); border: 1px solid var(--rlc-line-2); color: var(--rlc-text); font-family: var(--rlc-font-num); font-weight: 700; letter-spacing: .02em; }
.arc-team { display: inline-flex; align-items: center; gap: 10px; min-width: 0; max-width: 100%; padding: 3px 8px 3px 4px; margin: -3px 0; border: 0; border-radius: 8px; background: none; color: inherit; font: inherit; text-align: left; }
button.arc-team:hover { background: rgba(255,255,255,.06); }
button.arc-team:hover .arc-tn { color: var(--rlc-gold-2); }
.arc-tlabel { display: flex; flex-direction: column; min-width: 0; line-height: 1.2; }
.arc-tn { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.arc-tlabel small { color: var(--rlc-text-faint); font-size: 11.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.arc-team.mine .arc-tn { color: var(--rlc-gold-2); font-weight: 700; }
.arc-team.big { gap: 14px; }
.arc-team.big .arc-tn { font-size: 20px; font-weight: 750; }

/* event detail */
.arc-ev-head { display: flex; align-items: center; justify-content: space-between; gap: 24px; padding: 22px 26px; margin-bottom: 18px; border-radius: var(--rlc-radius);
  background: linear-gradient(180deg, rgba(27,30,37,.92), rgba(18,20,26,.92)); border: 1px solid var(--rlc-line); }
.arc-ev-text { min-width: 0; }
.arc-eyebrow { font-size: 11.5px; font-weight: 750; letter-spacing: .1em; text-transform: uppercase; color: var(--rlc-gold); }
.arc-root h2 { margin: 6px 0 10px; font-size: 28px; font-weight: 780; letter-spacing: -.015em; line-height: 1.1; }
.arc-root h2.big { font-size: 40px; margin-bottom: 12px; }
.arc-facts { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 18px; color: var(--rlc-text-dim); font-size: 13.5px; }
.arc-facts > span:not(.arc-stage) { display: inline-flex; align-items: center; gap: 7px; }
.arc-champ { flex: none; display: flex; flex-direction: column; gap: 10px; padding: 14px 18px 14px 16px; border-radius: 12px; border: 1px solid rgba(229,180,83,.35);
  background: radial-gradient(circle at 20% 0%, rgba(229,180,83,.16), rgba(229,180,83,.03) 70%); max-width: 46%; }
.arc-champ.has-pic { flex-direction: row; align-items: center; gap: 16px; }
.arc-champ-body { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.arc-champ-pic { width: 76px; height: 76px; flex: none; margin: -6px 0 -6px -6px; filter: drop-shadow(0 8px 14px rgba(0,0,0,.5)); }
.arc-champ-label { display: flex; align-items: center; gap: 7px; font-size: 11.5px; font-weight: 750; letter-spacing: .09em; text-transform: uppercase; color: var(--rlc-gold-2); }
.arc-ev-cols { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1fr); gap: 18px; align-items: start; }
.arc-block { padding: 16px 18px 12px; border-radius: var(--rlc-radius); background: var(--rlc-surface); border: 1px solid var(--rlc-line); min-width: 0; }
.arc-block-h { display: flex; justify-content: space-between; align-items: center; margin: 0 0 10px; font-size: 12px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; color: var(--rlc-text-faint); }
.arc-detail > .arc-block-h { margin-top: 20px; }
.arc-table { display: flex; flex-direction: column; }
.arc-tr { display: grid; grid-template-columns: var(--arc-cols, 52px minmax(0, 1fr) 54px 78px); align-items: center; gap: 10px; min-height: 40px; padding: 0 8px; border-radius: 8px; font-size: 14px; }
.arc-tr.head { min-height: 28px; font-size: 11.5px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--rlc-text-faint); }
.arc-tr.gap { border-top: 1px solid var(--rlc-line); }
.arc-tr .r { text-align: right; }
.arc-past { max-width: 720px; padding: 4px 10px; border-radius: 12px; background: var(--rlc-surface); border: 1px solid var(--rlc-line); }
.arc-past .arc-tr { grid-template-columns: minmax(0, 1fr) 80px 80px 80px 70px; border-top: 1px solid var(--rlc-line); }
.arc-past .arc-tr.head { border-top: 0; }
.arc-root .gold { color: var(--rlc-gold); font-weight: 700; }
.arc-tr.mine { background: linear-gradient(90deg, rgba(229,180,83,.13), rgba(229,180,83,0)); }
.arc-place { font-weight: 700; color: var(--rlc-text-dim); }
.arc-tr.p1 .arc-place { color: var(--rlc-gold); }
.arc-tr.p2 .arc-place, .arc-tr.p3 .arc-place { color: var(--rlc-text); }
.arc-round { margin: 12px 0 4px; font-size: 11.5px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: var(--rlc-gold); }
.arc-round:first-of-type { margin-top: 0; }
.arc-series { display: grid; grid-template-columns: minmax(0, 1fr) 62px minmax(0, 1fr); align-items: center; gap: 8px; min-height: 36px; font-size: 13.5px; color: var(--rlc-text-dim); }
.arc-series .side { display: flex; min-width: 0; }
.arc-series .side.a { justify-content: flex-end; }
.arc-series .side.won { color: var(--rlc-text); font-weight: 700; }
.arc-score { text-align: center; padding: 4px 0; border-radius: 7px; background: rgba(255,255,255,.05); color: var(--rlc-text); font-weight: 700; }

/* ranking */
.arc-rank { display: grid; grid-template-columns: 30px 28px minmax(0, 1fr) 48px 150px; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 6px 14px 6px 10px;
  border: 1px solid transparent; border-radius: 11px; background: none; text-align: left; color: var(--rlc-text); }
.arc-rank:hover { background: rgba(255,255,255,.04); }
.arc-rank.active { background: linear-gradient(90deg, rgba(229,180,83,.16), rgba(229,180,83,.03)); border-color: rgba(229,180,83,.4); }
.arc-rank-n { text-align: right; color: var(--rlc-text-dim); font-weight: 700; }
.arc-rank-name { display: flex; flex-direction: column; min-width: 0; }
.arc-rank-name b { font-size: 14.5px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.arc-rank-name small { color: var(--rlc-text-faint); font-size: 12px; }
.arc-rank.mine .arc-rank-name b, .arc-rank.mine .arc-rank-n { color: var(--rlc-gold-2); }
.arc-rank-titles { display: inline-flex; align-items: center; gap: 5px; color: var(--rlc-gold); font-weight: 700; font-size: 13px; }
.arc-rank-pts { display: flex; align-items: center; gap: 10px; }
.arc-rank-pts b { min-width: 34px; text-align: right; font-size: 15px; }
.arc-bar { flex: 1; height: 6px; border-radius: 3px; background: rgba(255,255,255,.07); overflow: hidden; }
.arc-bar i { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, #b98a35, #f2cf83); }

.arc-team-head { display: flex; align-items: center; gap: 22px; padding: 6px 2px 18px; }
.arc-team-head.small { padding-top: 4px; }
.arc-team-head > div { min-width: 0; flex: 1; }
.arc-team-head .arc-open { flex: none; align-self: center; }
.arc-chips { display: flex; flex-wrap: wrap; gap: 8px; }
.arc-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin-bottom: 18px; }
.arc-stat { display: flex; flex-direction: column; gap: 3px; padding: 14px 16px; border-radius: 12px; background: var(--rlc-surface); border: 1px solid var(--rlc-line); }
.arc-stat b { font-size: 26px; font-weight: 650; }
.arc-stat span { color: var(--rlc-text-dim); font-size: 12.5px; }
.arc-stat.gold b { color: var(--rlc-gold); }

.arc-results { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 8px; }
.arc-result { display: flex; align-items: center; gap: 12px; min-width: 0; padding: 9px 12px; border-radius: 10px; border: 1px solid var(--rlc-line); background: rgba(255,255,255,.03); color: var(--rlc-text); text-align: left; }
.arc-result:hover { background: rgba(255,255,255,.07); }
.arc-result-place { flex: none; min-width: 44px; padding: 5px 0; border-radius: 8px; text-align: center; font-weight: 750; font-size: 14px; color: var(--rlc-text-dim); background: rgba(255,255,255,.06); }
.arc-result.p1 { border-color: rgba(229,180,83,.45); background: linear-gradient(90deg, rgba(229,180,83,.12), rgba(229,180,83,.02)); }
.arc-result.p1 .arc-result-place { background: var(--rlc-gold); color: var(--rlc-gold-ink); }
.arc-result.p2 .arc-result-place, .arc-result.p3 .arc-result-place { color: var(--rlc-text); background: rgba(255,255,255,.12); }
.arc-result-name { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.arc-result-name b { font-size: 14px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.arc-result-name small { color: var(--rlc-text-faint); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.arc-result-prize { color: var(--rlc-text-dim); font-size: 13px; }

/* teams grid */
.arc-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 10px; }
.arc-tile { display: flex; align-items: center; gap: 14px; min-height: 68px; padding: 10px 14px; border-radius: 12px; border: 1px solid var(--rlc-line); background: var(--rlc-surface); color: var(--rlc-text); text-align: left; }
.arc-tile:hover { border-color: var(--rlc-line-2); background: var(--rlc-surface-2); }
.arc-tile.mine { border-color: rgba(229,180,83,.45); }
.arc-tile-text { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.arc-tile-text b { font-size: 15px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.arc-tile-text small { color: var(--rlc-text-faint); font-size: 12px; }
.arc-tile-titles { display: inline-flex; align-items: center; gap: 5px; color: var(--rlc-gold); font-weight: 700; font-size: 13px; }

/* team page */
.arc-season { padding: 16px 18px; margin-bottom: 12px; border-radius: var(--rlc-radius); background: var(--rlc-surface); border: 1px solid var(--rlc-line); }
.arc-season-h { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; margin-bottom: 12px; font-size: 15px; }
.arc-season-h > b { font-size: 17px; }
.arc-season-titles { display: inline-flex; align-items: center; gap: 6px; color: var(--rlc-gold); font-weight: 700; font-size: 13.5px; }
.arc-season-pts { margin-left: auto; display: inline-flex; align-items: center; gap: 8px; color: var(--rlc-text-dim); font-size: 13.5px; }
.arc-season-pts b { color: var(--rlc-text); font-size: 15px; }
.arc-season-pts i { font-style: normal; color: var(--rlc-text-faint); }

@media (max-width: 1500px) { .arc-ev-cols { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 1250px) { .arc-split { grid-template-columns: minmax(320px, 40%) minmax(0, 1fr); } .arc-ev-head { flex-wrap: wrap; } .arc-champ { max-width: none; } }
.arc-empty { margin: 6px; }
.arc-empty.small { padding: 16px 4px; text-align: left; font-size: 13.5px; }
`;
