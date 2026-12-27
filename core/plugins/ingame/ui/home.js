"use strict";

/** The career's menu: a few big entries; each slides away to the left and brings its own list. Play is two presses. */
module.exports = function activate(ctx) {
  const ig = ctx.ig;
  if (!ig) return;
  const { h, L, t, safe, menuList, crest } = ig;
  const career = () => RLC.career;
  let level = "root";
  ig.level = (x) => (level = x);

  const go = (to) => {
    level = to;
    ig.sync();
  };
  const up = (to) => {
    ig.back = "home/" + to;
    level = to;
    ig.sync();
  };

  /** today's place in the calendar: the buttons of a match day, else the way to the next match */
  function day() {
    const d = safe(() => career().home(), null);
    const s = safe(() => career().state(), {});
    return { d, s, over: !!safe(() => career().seasonOver(), false), choices: (ig.notMine && ig.notMine() ? null : d && d.choices) || [], busy: !!(s.next || s.running) };
  }

  const brand = (f) =>
    h(
      "div",
      { class: "g-brand ig-id-line" },
      crest(f.crest, f.club),
      h(
        "div",
        { class: "ig-id-meta" },
        h("b", null, f.name),
        h("span", null, [f.club || t(L("Ohne Verein", "Free Agent")), f.ovr ? `OVR ${f.ovr}` : ""].filter(Boolean).join(" · "))
      )
    );

  // Lazy-cached Ranked snapshot for the right-hand Paddock Brief telemetry box
  let rkCache = null;
  let rkKey = "";
  let rkBusy = false;
  function warmRanked(f) {
    const rk = typeof RLC !== "undefined" ? RLC.ranked : null;
    if (!rk || typeof rk.view !== "function" || rkBusy) return;
    const k = `${f.name}|${f.date}`;
    if (rkKey === k && rkCache) return;
    rkBusy = true;
    rkKey = k;
    Promise.resolve(safe(() => rk.view(), null))
      .then((v) => {
        if (v) {
          rkCache = v;
          if (ig.state && ig.state.front === "home/root") ig.sync();
        }
      })
      .finally(() => (rkBusy = false));
  }

  function bestRanked(f) {
    const modes = rkCache && rkCache.modes ? rkCache.modes : null;
    if (modes) {
      let pick = null;
      for (const m of [2, 3, 1]) {
        const x = modes[m];
        if (!x || x.mmr == null) continue;
        const done = !!(x.placement && x.placement.done);
        if (!pick || (done && !pick.done) || (done === pick.done && Number(x.mmr) > Number(pick.mmr))) {
          pick = {
            mode: m,
            done,
            placement: x.placement || null,
            mmr: Math.round(Number(x.mmr)),
            tier: x.tier,
            div: x.div,
            nextMmr: x.next,
            rank: x.rankName || x.rank || (done && RLC.ranked && typeof RLC.ranked.rankLabel === "function" ? safe(() => RLC.ranked.rankLabel(x.tier, x.div), "") : ""),
            regionPos: x.regionPos || x.estRegionPos || null,
            worldPos: x.worldPos != null ? x.worldPos : (x.pos != null ? x.pos : x.estPos || null),
            region: x.region || rkCache.region || "",
            form: Array.isArray(x.form) ? x.form.slice(-5) : [],
          };
        }
      }
      if (pick) return pick;
    }
    const rsc = typeof RLC !== "undefined" && RLC.road && typeof RLC.road.scene === "function" ? safe(() => RLC.road.scene(), null) : null;
    if (rsc && (rsc.mmr2 || rsc.mmr3 || rsc.mmr)) {
      const m = rsc.mmr2 ? 2 : rsc.mmr3 ? 3 : 1;
      const mmr = Math.round(Number(rsc["mmr" + m] || rsc.mmr || 0));
      const label = RLC.road.rankLabelOfMmr ? safe(() => RLC.road.rankLabelOfMmr(mmr, m), "") : (rsc.rankInfo && rsc.rankInfo.full) || "";
      return { mode: m, done: true, placement: null, mmr, rank: label, regionPos: rsc.rankedRegionRank || rsc.regionPos || null, worldPos: rsc.rankedWorldRank || rsc.worldPos || null, region: rsc.region || "", form: [] };
    }
    return null;
  }

  function menuMeta(g, f, d) {
    const rb = typeof RLC !== "undefined" && RLC.road && typeof RLC.road.board === "function" ? safe(() => RLC.road.board(), null) : null;
    if (g.id === "play") return d.over ? t(L("SAISON", "SEASON")) : f.next ? t(L("MATCH", "MATCH")) : t(L("SPIELEN", "MATCH"));
    if (g.id === "road-to-pro") {
      const sp = rb && rb.chronicle && rb.chronicle.now && rb.chronicle.now.split;
      return sp ? `SPLIT ${sp}` : "PRO";
    }
    if (g.id === "career") return f.club ? f.tag : t(L("KARRIERE", "CAREER"));
    if (g.id === "team") return f.tag || "FA";
    if (g.id === "garage") return t(L("DESIGN", "DECALS"));
    if (g.id === "competitions") return f.next && f.next.event ? String(f.next.event).slice(0, 12).toUpperCase() : "OPEN 1";
    if (g.id === "wealth") return typeof f.money === "number" ? ctx.ui.money(f.money) : t(L("GELD", "WEALTH"));
    if (g.id === "stats") {
      const rk = bestRanked(f);
      return rk && rk.worldPos ? `#${rk.worldPos} WORLD` : t(L("DATEN", "STATS"));
    }
    return "";
  }

  /** Build a compact 7-day calendar strip under Hero CTAs with crisp '!' markers on days with events */
  function calendarStrip(c, f, rb, d) {
    if (!c || !c.currentDate) return null;
    const baseMs = Date.parse(c.currentDate + "T12:00:00Z");
    if (!Number.isFinite(baseMs)) return null;
    const DOW = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
    const eventMap = new Map();
    const mark = (iso, label) => {
      if (!iso || typeof iso !== "string") return;
      const k = iso.slice(0, 10);
      const arr = eventMap.get(k) || [];
      if (label && !arr.includes(label)) arr.push(label);
      eventMap.set(k, arr);
    };
    // 1. Career fixtures (player's club/duel side)
    const sides = new Set([c.userTeamId, ...ig.list(c.duels && c.duels.sides).filter((x) => x && x.entry).map((x) => x.id)]);
    for (const fx of ig.list(c.fixtures)) {
      if (!fx || fx.played || !fx.date) continue;
      if (sides.has(fx.homeId) || sides.has(fx.awayId)) mark(fx.date, t(L("Matchtag", "Matchday")));
    }
    // 2. Road to Pro entered cups & decision deadlines (tryout, offers, sessions)
    const road = typeof RLC !== "undefined" ? RLC.road : null;
    const X = (v) => (road && typeof road.X === "function" ? safe(() => road.X(v), String(v || "")) : String(v || ""));
    if (rb && Array.isArray(rb.mine)) {
      for (const cup of rb.mine) if (cup && cup.start) mark(cup.start, cup.title || t(L("Turnier", "Cup")));
    }
    if (rb && Array.isArray(rb.next)) {
      for (const item of rb.next) if (item && item.when) mark(item.when, X(item.title));
    }
    // 3. Hosted / Circuit tournaments where user is entered
    const snap = ctx.game && typeof ctx.game.snapshot === "function" ? safe(() => ctx.game.snapshot(), null) : null;
    const tourList = snap && snap.rlcCore && snap.rlcCore.plugins && snap.rlcCore.plugins.tournaments && snap.rlcCore.plugins.tournaments.list;
    if (Array.isArray(tourList)) {
      for (const tr of tourList) {
        if (!tr || (tr.status !== "announced" && tr.status !== "running")) continue;
        if (tr.userIn || tr.userInvite === "accepted" || tr.own || (tr.mixed && tr.mixed.me)) mark(tr.startDate, tr.name);
      }
    }
    const cells = [];
    for (let i = 0; i < 7; i++) {
      const dt = new Date(baseMs + i * 864e5);
      const iso = dt.toISOString().slice(0, 10);
      const evs = eventMap.get(iso) || [];
      const hasEv = evs.length > 0;
      cells.push(
        h(
          "div",
          {
            class: ["bos-cal-day", i === 0 && "today", hasEv && "has-ev"],
            title: hasEv ? evs.join(" · ") : iso,
          },
          h("small", null, DOW[dt.getUTCDay()]),
          h("b", null, String(dt.getUTCDate())),
          hasEv ? h("i", { class: "bos-cal-bang", "aria-label": evs.join(", ") }, "!") : null
        )
      );
    }
    return h("div", { class: ["bos-cal-strip", d && d.busy && "run"] }, ...cells);
  }

  /** Broadcast OS Bento — Lower 4-Tile Interactive Launcher Deck (also exports paddockCol compat) */
  function paddockCol(f, d) {
    const road = typeof RLC !== "undefined" ? RLC.road : null;
    const rb = road && typeof road.board === "function" ? safe(() => road.board(), null) : null;
    const rsc = road && typeof road.scene === "function" ? safe(() => road.scene(), null) : null;
    const X = (v) => (road && typeof road.X === "function" ? safe(() => road.X(v), String(v || "")) : String(v || ""));
    const nextItem = rb && Array.isArray(rb.next) && rb.next[0] ? rb.next[0] : null;
    const rk = bestRanked(f);
    const ctxInfo = ig.topContext ? ig.topContext() : { stageTag: `SEASON ${f.season || 1}`, rightTag: "", best: null };
    const bestEv = ctxInfo && ctxInfo.best ? ctxInfo.best : null;

    // Tile 1: Ranked & Competitive Ladder (Real placements pips OR Region/World Rank + Latest 5 W/L results)
    const rankModeLabel = rk
      ? `${rk.mode}v${rk.mode} ${rk.rank || (rk.done ? t(L("Ranked", "Ranked")) : t(L("Platzierung", "Unranked")))}`
      : f.ovr
        ? t(L("Gesamtwertung", "Overall Rating"))
        : t(L("Saison-Stand", "Season Standing"));
    const rankBigValue = rk ? rk.mmr.toLocaleString("en-US") : f.ovr ? `OVR ${f.ovr}` : `S${f.season || 1}`;
    const placesStr = rk ? ig.places(rk) : "";
    const rankSubLine = rk
      ? (placesStr ? (rk.done ? placesStr : `${placesStr} (${t(L("geschätzt", "est."))})`) : `${rk.mode}v${rk.mode} MMR`)
      : f.club || t(L("Ohne Verein", "Free Agent"));
    const rankEmblem = rk && typeof RLC !== "undefined" && RLC.ranked && typeof RLC.ranked.emblem === "function" && rk.tier != null
      ? safe(() => RLC.ranked.emblem(rk.done ? rk.tier : -1, 52), null)
      : rk && road && typeof road.rankIconUrlForMmr === "function"
        ? h("img", { class: "bos-rk-img", src: road.rankIconUrlForMmr(rk.mmr, rk.mode), alt: "" })
        : ctx.icon("medal", 40);
    const openRanked = () => (RLC.shell.tabs.has("ranked.play") ? ig.openPage("ranked.play") : toPlay());
    const formList = rk && Array.isArray(rk.form) ? rk.form.slice(-5) : [];
    const formWin = (x) => x === true || x === 1 || x === "W" || x === "w" || (x && x.won === true);
    const pl = rk && !rk.done && rk.placement ? rk.placement : null;
    const plOf = pl ? Math.max(1, Number(pl.of) || 10) : 0;
    const plPlayed = pl ? Math.max(0, Number(pl.played) || 0) : 0;

    const tileRanked = h(
      "div",
      { class: "bos-tile featured mv", style: { "--i": 0 } },
      h(
        "div",
        { class: "bos-t-head" },
        h("span", null, t(L("RANKED-RANGLISTE", "RANKED LADDER"))),
        h("span", { class: "gold" }, rk ? `${rk.mode}V${rk.mode} ${pl ? `${plPlayed}/${plOf}` : t(L("PEAK", "PEAK"))}` : `S${f.season || 1}`)
      ),
      h(
        "div",
        { class: "bos-t-main" },
        h(
          "div",
          { class: "bos-t-info" },
          h("div", { class: "bos-t-big tabular" }, rankBigValue),
          h("div", { class: "bos-t-sub" }, rankModeLabel),
          h("div", { class: "bos-t-mono" }, rankSubLine)
        ),
        h("div", { class: "bos-t-art" }, rankEmblem)
      ),
      pl
        ? h(
            "div",
            { class: "bos-place-row" },
            h("div", { class: "bos-place-pips" }, Array.from({ length: plOf }, (_, idx) => {
              const histItem = idx < plPlayed && formList.length ? formList[Math.max(0, formList.length - plPlayed + idx)] : null;
              return h("i", { class: [idx < plPlayed && "on", histItem != null && (formWin(histItem) ? "w" : "l")] });
            })),
            h("span", { class: "bos-place-lbl" }, `${plPlayed}/${plOf}`)
          )
        : null,
      h(
        "div",
        { class: "bos-t-foot" },
        formList.length
          ? h(
              "div",
              { class: "bos-wl-wrap" },
              h("span", { class: "bos-wl-lbl" }, t(L("LETZTE", "LATEST"))),
              h("div", { class: "bos-wl-pips" }, formList.map((x) => h("em", { class: formWin(x) ? "w" : "l" }, formWin(x) ? "W" : "L")))
            )
          : h("span", null, t(L("Noch keine Spiele", "No recent games"))),
        h("button", { class: "bos-mini-btn", "data-focus-key": "ig/root/bento-ranked", onclick: openRanked }, t(L("Spielen →", "Queue →")))
      )
    );

    // Tile 2: Road to Pro / Paddock Decision
    const briefTitle = nextItem
      ? X(nextItem.title)
      : f.next
        ? `vs ${f.next.name}`
        : d.over
          ? t(L("Saison beendet", "Season complete"))
          : t(L("Bereit für den Aufstieg", "Ready for the climb"));
    const briefCopy = nextItem && nextItem.text
      ? X(nextItem.text)
      : f.next
        ? [f.next.event, d.choices.length ? t(L("Heute ist Matchtag", "Today is match day")) : `${ig.when(f.next.days)} · ${f.next.date}`].filter(Boolean).join(" · ")
        : t(L("Spiele 6Mans, baue dein Team auf und qualifiziere dich für die RLCS.", "Grind 6Mans, build your stack and push into RLCS Opens."));
    const rlcsPts = rb && rb.race ? rb.race.points || 0 : null;
    const sixRank = rsc && rsc.six && rsc.six.rank ? `6Mans Rank ${rsc.six.rank}` : null;
    const actionLabel = nextItem && nextItem.button
      ? X(nextItem.button)
      : road
        ? t(L("Öffnen →", "Open →"))
        : t(L("Saison →", "Season →"));
    const runDecision = () => {
      if (nextItem && road) {
        if (nextItem.act) road.act(nextItem.act.action, nextItem.act.payload);
        else if (nextItem.go) road.go(nextItem.go);
        return;
      }
      if (RLC.shell.tabs.has("road-to-pro.page")) return ig.openPage("road-to-pro.page");
      ig.openPage("hub.season");
    };

    const tileRoad = h(
      "div",
      { class: ["bos-tile mv", nextItem && nextItem.level >= 2 && "urgent"], style: { "--i": 1 } },
      h(
        "div",
        { class: "bos-t-head" },
        h("span", null, road ? "ROAD TO PRO" : t(L("KARRIERE", "CAREER"))),
        h("span", { class: nextItem && nextItem.level >= 2 ? "gold" : "" }, nextItem && nextItem.level >= 2 ? t(L("AKTION OFFEN", "ACTION DUE")) : sixRank || `SPLIT ${(ctxInfo && ctxInfo.splitNo) || 1}`)
      ),
      h(
        "div",
        { class: "bos-t-main stack" },
        h("h3", { class: "bos-t-h" }, briefTitle),
        h("p", { class: "bos-t-copy" }, briefCopy)
      ),
      h(
        "div",
        { class: "bos-t-foot" },
        h("span", null, rlcsPts != null ? `${rlcsPts.toLocaleString("en-US")} RLCS PTS` : f.date),
        h("button", { class: ["bos-mini-btn", nextItem && nextItem.level >= 2 && "solid"], "data-focus-key": "ig/root/bento-road", onclick: runDecision }, actionLabel)
      )
    );

    // Tile 3: Next Registered / Auto-Registered Tournament with REAL Logo & Payout Split
    const openCup = () => {
      if (bestEv && (bestEv.source === "road" || bestEv.source === "road-auto") && road && typeof road.go === "function") {
        road.go({ tab: "cups", event: bestEv.id });
        return;
      }
      if (bestEv && bestEv.source === "tournaments" && RLC.shell.tabs.has("tournaments.main")) return ig.openPage("tournaments.main");
      if (RLC.shell.tabs.has("road-to-pro.cups")) return ig.openPage("road-to-pro.cups");
      ig.openPage("hub.season");
    };
    const evObj = bestEv && bestEv.ev ? bestEv.ev : { name: "RLCS Open", kind: "open", tier: "A" };
    const evLogoEl = ctx.ui && typeof ctx.ui.eventLogo === "function" ? safe(() => ctx.ui.eventLogo(evObj, { size: 50 }), null) : ctx.icon("trophy", 40);
    const evPrizeLine = bestEv && bestEv.ev && bestEv.ev.prizeBreakdown
      ? bestEv.ev.prizeBreakdown
      : bestEv && bestEv.ev && bestEv.ev.prize
        ? `${t(L("Preispool", "Prize pool"))}: ${ctx.ui.money(bestEv.ev.prize, { full: true })}`
        : bestEv
          ? (bestEv.live ? t(L("Heute live im Bracket", "Live in bracket today")) : `${t(L("Startet in", "Starts in"))} ${bestEv.days}d`)
          : t(L("Melde dich bei Community Cups, D-Tier oder RLCS Opens an.", "Enter Community Cups, D-Tier events or RLCS Opens."));

    const tileEvent = h(
      "div",
      { class: "bos-tile mv", style: { "--i": 2 } },
      h(
        "div",
        { class: "bos-t-head" },
        h("span", null, bestEv ? t(L("GEMELDETES EVENT", "REGISTERED EVENT")) : t(L("WETTBEWERBE", "COMPETITIONS"))),
        h("span", { class: bestEv ? (bestEv.live ? "gold" : "green") : "" }, bestEv ? (bestEv.live ? t(L("HEUTE", "MATCHDAY")) : t(L("GEMELDET", "ENTERED"))) : t(L("OFFEN", "OPEN")))
      ),
      h(
        "div",
        { class: "bos-t-main" },
        h(
          "div",
          { class: "bos-t-info" },
          h("h3", { class: "bos-t-h" }, bestEv ? bestEv.title : t(L("Kein Turnier gemeldet", "No event registered"))),
          h("p", { class: "bos-t-copy" }, evPrizeLine)
        ),
        h("div", { class: "bos-t-art ev-badge" }, evLogoEl)
      ),
      h(
        "div",
        { class: "bos-t-foot" },
        h("span", null, bestEv ? (bestEv.live ? t(L("Spieltag heute", "Matchday today")) : bestEv.days < 999 ? t(L("In {n} Tagen", "In {n} days"), { n: bestEv.days }) : f.date) : t(L("Cups & RLCS Kalender", "Cups & RLCS calendar"))),
        h("button", { class: "bos-mini-btn", "data-focus-key": "ig/root/bento-cup", onclick: openCup }, bestEv ? t(L("Turnier →", "Bracket →")) : t(L("Anmelden →", "Browse →")))
      )
    );

    // Tile 4: Broadcast Comms (Browser Alt+B) + Daily Stamina & Synced Wallet
    const slotsFree = rb && rb.today ? rb.today.free : null;
    const browserUnread = typeof RLC !== "undefined" && RLC.browser && typeof RLC.browser.unread === "function" ? safe(() => RLC.browser.unread(), 0) : 0;
    const mailUnread = RLC.shell.tabs.has("hub.inbox") ? safe(() => RLC.shell.tabBadge(RLC.shell.tabs.get("hub.inbox")), 0) : 0;
    const totalUnread = (Number(browserUnread) || 0) + (typeof mailUnread === "number" ? mailUnread : 0);
    const openBrowser = () => (RLC.browser && typeof RLC.browser.open === "function" ? RLC.browser.open() : ig.openPage("hub.inbox"));

    const tileComms = h(
      "div",
      { class: "bos-tile mv", style: { "--i": 3 } },
      h(
        "div",
        { class: "bos-t-head" },
        h("span", null, t(L("SOCIAL & COMMS", "SOCIAL & COMMS"))),
        h("span", { class: "bos-kbd" }, "ALT+B")
      ),
      h(
        "div",
        { class: "bos-t-main stack" },
        h("h3", { class: "bos-t-h" }, t(L("Discord, Y & Chats", "Discord, Y & Chats"))),
        h("p", { class: "bos-t-copy" }, totalUnread > 0 ? t(L("{n} ungelesene Nachrichten im Browser", "{n} unread messages in Browser"), { n: totalUnread }) : t(L("Discord-Server, Y-Feed, Twitch, YouTube & DMs.", "Discord servers, Y feed, Twitch, YouTube & DMs.")))
      ),
      slotsFree != null
        ? h(
            "div",
            { class: "bos-slots-row" },
            h("span", null, t(L("HEUTE FREI", "DAILY SLOTS"))),
            h("div", { class: "bos-slot-pips" }, [0, 1, 2].map((idx) => h("i", { class: idx < slotsFree ? "on" : "" }))),
            h("b", null, `${slotsFree}/3`)
          )
        : h(
            "div",
            { class: "bos-slots-row" },
            h("span", null, t(L("VERMÖGEN", "WEALTH"))),
            h("b", { class: "gold" }, typeof f.money === "number" ? ctx.ui.money(f.money, { full: true }) : "$0")
          ),
      h(
        "div",
        { class: "bos-t-foot" },
        h("span", null, "BoostHub Browser"),
        h("button", { class: "bos-mini-btn", "data-focus-key": "ig/root/bento-browser", onclick: openBrowser }, t(L("Öffnen →", "Open →")))
      )
    );

    return h("div", { class: "bos-bento" }, tileRanked, tileRoad, tileEvent, tileComms);
  }
  /** the week in five small days; it runs while the calendar moves */
  function week(d) {
    const days = (d.d && d.d.advance && d.d.advance.days) || [];
    if (!days.length) return null;
    return h("div", { class: ["ig-week g-glass mv", d.busy && "run"] }, days.map((x) => h("div", { class: [x.today && "today", x.match && "match", x.event && "event"] }, h("small", null, x.dow), h("b", null, x.num), x.crests.length ? h("span", null, x.crests.map((src) => h("img", { src, alt: "" }))) : null)));
  }

  const menuHints = (back) => () => [["confirm", L("Auswählen", "Select")], ["back", back], ...(RLC.shell.sideAvailable ? [["menuR", L("Freunde", "Friends")]] : [])];

  // ------------------------------------------------------------------ the first list

  /** one place for each menu: its list and all its pages stand there (Play has its own for ranked and training) */
  const PLACE = { "road-to-pro": "career", career: "career", team: "team", garage: "garage", competitions: "cups", wealth: "money", social: "social", stats: "stats" };
  /** the car keeps its spot in the picture from the list to every page of a menu; the garage has its own cameras */
  ig.midOf = (place) => (place && place !== "garage" ? 0.05 : null);
  /** the place of the menu a page belongs to, "" when the page decides @param {string} tab */
  ig.placeOf = (tab) => {
    const g = ig.groups().find((x) => x.tabs.some((y) => y.id === tab));
    return placeOf(g);
  };
  /** a group's place: the menu's own, or the one a plugin asked for with its section @param {any} g */
  const placeOf = (g) => (g && (PLACE[/** @type {keyof typeof PLACE} */ (g.id)] || g.place)) || "";

  /** Play: the car drives off and in again at the kickoff spot */
  function toPlay() {
    if (level !== "play") ig.car("go");
    go("play");
  }

  ig.screens.set("home/root", {
    // Championship Broadcast OS Bento layout (open upper arena + hero CTA + 4-tile bento dock)
    cls: "bos-home",
    shot: "home",
    sig: () => {
      const f = ig.facts();
      const d = day();
      const rb = typeof RLC !== "undefined" && RLC.road && typeof RLC.road.board === "function" ? safe(() => RLC.road.board(), null) : null;
      const ctxInfo = ig.topContext ? ig.topContext() : null;
      const browserUnread = typeof RLC !== "undefined" && RLC.browser && typeof RLC.browser.unread === "function" ? safe(() => RLC.browser.unread(), 0) : 0;
      return JSON.stringify([
        f ? [f.name, f.club, f.ovr, f.date, f.money, f.next && f.next.date, f.next && f.next.name] : null,
        ig.groups().map((g) => [g.id, ig.badgeOf(g.tabs)]),
        ig.entriesSig("root"),
        d.choices.length,
        d.busy,
        d.over,
        ig.companySig && ig.companySig(),
        ig.visitingSig && ig.visitingSig(),
        ig.clubBadge && ig.clubBadge(),
        ig.clubOn && ig.clubOn(),
        rb && rb.next && rb.next[0] && rb.next[0].id,
        rb && rb.today && rb.today.free,
        ctxInfo && ctxInfo.rightTag,
        browserUnread,
        typeof RLC !== "undefined" && RLC.settings && RLC.settings.get("core", "lite") === true,
        rkCache && rkCache.modes && Object.values(rkCache.modes).map((m) => m && [m.mmr, m.placement && m.placement.played, m.form && m.form.length]),
      ]);
    },
    draw(el) {
      const f = ig.facts();
      if (!f) return;
      warmRanked(f);
      const d = day();
      const road = typeof RLC !== "undefined" ? RLC.road : null;
      const rb = road && typeof road.board === "function" ? safe(() => road.board(), null) : null;
      const nextItem = rb && Array.isArray(rb.next) && rb.next[0] ? rb.next[0] : null;
      const ctxInfo = ig.topContext ? ig.topContext() : { stageTag: `SEASON ${f.season || 1}`, rightTag: "", best: null };
      const bestEv = ctxInfo && ctxInfo.best ? ctxInfo.best : null;
      const freeSlots = rb && rb.today ? rb.today.free : null;

      // Dynamic Broadcast OS Hero headline & copy
      const heroTitle = d.over
        ? t(L("SAISON BEENDET", "SEASON COMPLETE"))
        : d.choices.length
          ? (f.next ? `VS ${f.next.name}` : t(L("MATCHTAG IST LIVE", "MATCHDAY IS LIVE")))
          : nextItem && nextItem.level >= 2
            ? t(L("ENTSCHEIDUNG OFFEN", "ACTION ON THE GRID"))
            : t(L("BEREIT FÜR DIE ARENA", "READY FOR THE GRID"));

      const heroSub = d.choices.length && f.next
        ? [f.next.event, f.date, t(L("Heute ist Matchtag", "Matchday live now"))].filter(Boolean).join(" · ")
        : [
            f.date,
            freeSlots != null ? t(L("{n} von 3 Zeiten frei", "{n} of 3 daily slots open"), { n: freeSlots }) : null,
            bestEv ? bestEv.title : t(L("Kämpfe um Titel, steige im Ranking auf und erreiche die RLCS.", "Climb the ranked ladder, enter cups and push toward RLCS.")),
          ].filter(Boolean).join(" · ");

      const mainCtaLabel = d.over
        ? t(L("Neue Saison", "Next Season"))
        : d.choices.length
          ? t(L("Match spielen", "Play Match"))
          : d.s.running
            ? t(L("Anhalten", "Stop"))
            : t(L("Tag vor", "Advance Day"));
      const mainCtaRun = () => {
        if (d.over || d.choices.length) return quick();
        career().advance();
      };

      const openCupsPage = () => {
        if (RLC.shell.tabs.has("road-to-pro.cups")) return ig.openPage("road-to-pro.cups");
        ig.openPage("hub.season");
      };

      const heroPillLogo = bestEv && bestEv.ev && ctx.ui && typeof ctx.ui.eventLogo === "function"
        ? safe(() => ctx.ui.eventLogo(bestEv.ev, { size: 18 }), null)
        : null;

      const liteOn = !!(typeof RLC !== "undefined" && RLC.settings && RLC.settings.get("core", "lite") === true);
      const perfToggle = h(
        "button",
        {
          class: ["bos-perf-pill rlc-no-focus", liteOn && "on"],
          tabindex: "-1",
          title: t(L("Animationen reduzieren für maximale Leistung", "Reduce animations for smoother performance")),
          onclick: () => {
            if (typeof RLC !== "undefined" && RLC.settings && typeof RLC.settings.set === "function") {
              RLC.settings.set("core", "lite", !liteOn);
              document.documentElement.classList.toggle("rlc-lite", !liteOn);
              ig.sync();
            }
          },
        },
        h("span", null, t(L("Performance-Modus", "Performance Mode"))),
        h("i", { class: ["bos-perf-sw", liteOn && "on"] })
      );

      const hero = h(
        "section",
        { class: "bos-hero mv", style: { "--i": 0 } },
        h(
          "div",
          { class: "bos-hero-pill" },
          h("span", { class: "bos-pill-stage" }, ctxInfo.stageTag),
          h("i", { class: "bos-pill-sep", "aria-hidden": "true" }),
          heroPillLogo ? h("span", { class: "bos-pill-logo" }, heroPillLogo) : null,
          h("span", { class: "bos-pill-next" }, ctxInfo.rightTag)
        ),
        h("h1", { class: "bos-hero-title" }, heroTitle),
        h("p", { class: "bos-hero-sub" }, heroSub),
        h(
          "div",
          { class: "bos-hero-cta" },
          h(
            "button",
            { class: "bos-btn-primary", "data-focus-key": "ig/root/hero-main", "data-focus-default": "1", onclick: mainCtaRun },
            ctx.icon(d.choices.length ? "play" : d.over ? "trophy" : d.s.running ? "pause" : "calendar", 19),
            h("span", null, mainCtaLabel)
          ),
          h(
            "button",
            { class: "bos-btn-ghost", "data-focus-key": "ig/root/hero-play", onclick: toPlay },
            ctx.icon("medal", 17),
            h("span", null, t(L("Spielmodi", "Play Modes")))
          ),
          h(
            "button",
            { class: "bos-btn-ghost", "data-focus-key": "ig/root/hero-cups", onclick: openCupsPage },
            ctx.icon("trophy", 17),
            h("span", null, t(L("Cups & RLCS", "Cups & RLCS")))
          )
        ),
        calendarStrip(ig.career(), f, rb, d)
      );

      const partyBox = (ig.company && ig.company()) || (ig.visiting && ig.visiting()) || null;
      el.append(
        hero,
        perfToggle,
        partyBox ? h("div", { class: "bos-party-slot" }, partyBox) : null,
        paddockCol(f, d)
      );
    },
    back: () => ig.system(),
    // a card with a button of its own is up: the press is for it, as the hint says
    action: (a) => (a === "aux" && !RLC.shell.contextHints.has("rlc.note") ? (quick(), true) : false),
    hints: menuHints(L("Spielmenü", "Game menu")),
  });

  /** straight into what is next: today's match, else the way to the next one */
  function quick() {
    const d = day();
    const duo = ig.shared && ig.shared(!!d.choices.length, { run: () => kick(d.choices[0]) });
    if (d.over) return go("play");
    if (duo) return toPlay(), duo.main.busy || duo.main.off ? undefined : duo.main.run();
    if (d.choices.length) return kick(d.choices[0]);
    toPlay();
    career().next();
  }
  function kick(x) {
    ig.car("go");
    setTimeout(() => career().play(x.index), 420);
  }

  /** bottom right: the next match; a click goes to it */
  function nextCard(f, d) {
    const n = f.next;
    if (!n || d.over) return null;
    return h("button", { class: "ig-next g-glass rlc-no-focus", tabindex: "-1", onclick: () => toPlay() }, h("small", null, t(L("Nächstes Match", "Next match")) + (n.event ? " • " + n.event : "")), h("div", null, crest(f.crest, f.club), f.tag, h("i", null, "vs"), crest(n.logo, n.name), n.tag, h("span", { class: "d" }, d.choices.length ? t(L("Heute", "Today")) : n.date)));
  }

  // ------------------------------------------------------------------ Play: the ways to a match, today's one selected

  const ICON = { "ranked.play": "medal", "career-ui.training": "dumbbell" };
  ig.screens.set("home/play", {
    shot: "play",
    sig: () => {
      const d = day();
      return JSON.stringify([ig.facts(), d.choices.map((x) => [x.title, x.sub]), d.busy, d.over, ig.companySig && ig.companySig(), ig.roadToday ? (ig.roadToday() || {}).title : 0, d.s, d.d && d.d.advance && d.d.advance.days.map((x) => x.num + (x.today ? "*" : "")), (ig.groups()[0] || { tabs: [] }).tabs.map((x) => x.id), ig.entriesSig("play")]);
    },
    draw(el) {
      const f = ig.facts();
      if (!f) return;
      const d = day();
      const today = d.choices[0];
      const n = f.next;
      const alone = d.over
        ? { title: career().seasonLabel(), icon: "trophy", sub: t(L("Die Saison ist vorbei", "The season is over")), run: () => career().nextSeason() }
        : today
          ? { title: L("Match spielen", "Play match"), icon: "play", sub: n ? "vs " + n.name : "", run: () => kick(today) }
          : { title: d.s.next ? L("Anhalten", "Stop") : L("Zum Match", "To the match"), icon: d.s.next ? "pause" : "forward", busy: !!d.s.next, sub: d.s.note || (n ? `${ig.when(n.days)} · vs ${n.name}` : ""), run: () => career().next() };
      // friends are here: the match and the calendar are everybody's
      const duo = !d.over && ig.shared ? ig.shared(!!today, alone) : null;
      // the new season is the host's to start; it comes to everybody
      const main = duo ? duo.main : d.over && ig.guestOf && ig.guestOf() ? { title: alone.title, icon: "trophy", off: true, sub: t(L("{n} startet die neue Saison", "{n} starts the new season"), { n: ig.guestOf() }), run: () => {} } : alone;
      let cards = [];
      if (n || d.over) cards.push({ key: "play/next", on: true, first: true, art: d.over || !n ? ctx.icon("trophy", 80) : crest(n.logo, n.name), title: d.over ? L("Saison beendet", "Season complete") : "vs " + n.name, lines: d.over ? [t(L("Neue Saison, neue Titel", "New season, new titles"))] : [n.event, today ? t(L("Heute", "Today")) : `${ig.when(n.days)} · ${n.date}`], side: [ig.tag(today ? L("Matchtag", "Match day") : L("Als Nächstes", "Up next"))], run: main.run });
      // Road to Pro: the cup of the day
      const cup = ig.roadToday ? ig.roadToday() : null;
      if (cup) cards.push({ key: "play/road", on: !cards.length, first: !cards.length, art: ctx.icon("trophy", 78), title: cup.title, lines: [cup.sub], side: [ig.tag(L("Spieltag", "Match day"))], run: cup.run });
      for (const tab of (ig.groups()[0] || { tabs: [] }).tabs) cards.push({ key: "play/" + tab.id, art: ctx.icon(ICON[/** @type {keyof typeof ICON} */ (tab.id)] || (tab.ingame && tab.ingame.icon) || "medal", 78), title: ig.nameOf(tab), lines: [ig.subOf(tab)], side: [ctx.icon("chevron", 26)], run: () => ig.openPage(tab.id) });
      if (RLC.shell.sideTabs.has("coop.side")) cards.push({ key: "play/coop", art: ctx.icon("users", 78), title: L("Mit Freunden", "With friends"), lines: [t(L("Zusammen in eine Karriere", "One career together"))], side: t(L("Einladen", "Invite")), run: () => (ig.clubOn && ig.clubOn() ? ig.club("invite") : ctx.ui.openSide("coop.side")) });
      const own = cards.length;
      cards = ig.withEntries("play", cards, (x) => ({ key: "play/" + x.id, art: ctx.icon(x.icon, 78), title: x.title, lines: [x.sub], side: [x.badge ? ig.tag(x.badge === "dot" ? L("Neu", "New") : String(x.badge)) : ctx.icon("chevron", 26)], run: x.run }));
      el.classList.add("g-two");
      el.append(ig.head(L("Spielen", "Play"), [f.club, f.date].join(" • "), () => up("root")));
      el.append(h("div", { class: "g-left" }, ig.sec(L("Wie willst du spielen?", "How do you want to play?")), cards.length > 4 && cards.length > own ? ig.scroll("play/cards", h("div", { class: "g-cards g-tight" }, cards.map((c, i) => ig.card({ ...c, i })))) : h("div", { class: ["g-cards", cards.length > 3 && "g-tight"] }, cards.map((c, i) => ig.card({ ...c, i })))));
      const mates = today && ig.withYou ? ig.withYou() : null;
      if (mates) el.append(mates);
      const w = d.over || mates ? null : week(d);
      if (w) el.append(h("div", { class: "g-right g-low" }, ig.sec(L("Deine Woche", "Your week")), w));
      const sim = d.choices[1];
      const b = ig.bar(duo && duo.say ? duo.say : d.over ? [[t(L("Saison", "Season")) + " ", h("strong", null, String(f.season))], f.club] : [today ? [t(L("Heute gegen ", "Today against ")), h("strong", null, n ? n.name : "")] : n ? [t(L("Nächstes Match: ", "Next match: ")), h("strong", null, n.name)] : null, n && n.event ? [n.event] : null], { key: "play/go", ...main });
      if (duo && duo.more) for (const x of duo.more) b.insertBefore(x, b.lastChild);
      else if (sim) b.insertBefore(ig.btn2("play/sim", "forward", L("Simulieren", "Simulate"), () => career().play(sim.index)), b.lastChild);
      else if (!today && !d.over) b.insertBefore(ig.btn2("play/day", d.s.running ? "pause" : "calendar", d.s.running ? L("Anhalten", "Stop") : L("Tage", "Days"), () => career().advance()), b.lastChild);
      el.append(b);
    },
    back: () => up("root"),
    action: (a) => {
      if (a === "aux") return RLC.shell.contextHints.has("rlc.note") ? false : (quick(), true);
      // while the calendar runs, back stops it first
      if (a !== "back" || !day().busy) return false;
      const s = day().s;
      if (s.next) career().next();
      else career().advance();
      return true;
    },
    hints: () => (day().busy ? [["confirm", L("Auswählen", "Select")], ["back", L("Anhalten", "Stop")]] : menuHints(L("Zurück", "Back"))()),
  });

  /** the head of a second list: the way back and its name */
  ig.levelHead = (title, back) => ig.head(title, null, back, L("Zurück", "Back"));

  // ------------------------------------------------------------------ the other lists: the pages of a group

  function groupScreen(id) {
    const key = "home/" + id;
    if (ig.screens.has(key)) return;
    const group = () => ig.groups().find((g) => g.id === id);
    ig.screens.set(key, {
      shot: () => placeOf(group()) || "home",
      mid: () => ig.midOf(placeOf(group())),
      sig: () => JSON.stringify([(group() || { tabs: [] }).tabs.map((x) => [x.id, t(x.title), ig.tabBadge(x)]), ig.entriesSig(id)]),
      draw(el) {
        const g = group();
        if (!g) return;
        const last = RLC.shell.lastTabOf;
        const items = ig.withEntries(
          id,
          g.tabs.map((tab, idx) => ({
            id: tab.id,
            title: ig.nameOf(tab),
            sub: ig.subOf(tab),
            meta: String(idx + 1).padStart(2, "0"),
            badge: ig.tabBadge(tab),
            on: last.get(tab.section) === tab.id,
            run: () => ig.openPage(tab.id),
          })),
          (x) => ({ id: x.id, title: x.title, sub: x.sub, badge: x.badge, run: x.run })
        );
        el.append(
          ig.levelHead(g.title, () => up("root")),
          menuList(items, { id, fit: 10, cls: g.tabs.length > 9 ? "dense" : "" })
        );
      },
      back: () => up("root"),
      hints: menuHints(L("Zurück", "Back")),
    });
  }

  // ------------------------------------------------------------------ the game menu (back on the first list, or your picture)

  ig.system = () => {
    if (!ig.state.front) ig.home("system");
    else go("system");
  };
  ig.screens.set("home/system", {
    shot: "menu",
    sig: () => JSON.stringify(ig.entriesSig("system")),
    draw(el) {
      let items = [{ id: "on", icon: "play", hero: true, title: L("Weiterspielen", "Continue"), run: () => up("root") }];
      items.push({ id: "settings", icon: "gear", title: L("Einstellungen", "Settings"), run: () => ig.settings() });
      const ed = RLC.shell.tabs.get("editor.main");
      if (ed && !(ed.visible && !ed.visible())) items.push({ id: "editor", icon: "edit", title: L("Editor", "Editor"), sub: L("Spieler, Clubs und Regionen dieser Karriere", "Players, clubs and regions of this career"), run: () => ig.openPage("editor.main") });
      for (const it of [...RLC.shell.menuItems.values()].sort((a, b) => a.order - b.order)) {
        if (it.id === "career-ui.settings" || (it.visible && !safe(() => it.visible(), false))) continue;
        items.push({ id: it.id, icon: it.icon, title: it.title, quiet: !!it.danger, run: () => (it.id === "career-ui.quit" ? ig.quit() : safe(() => it.run(), null)) });
      }
      items.splice(items.length - 2, 0, { id: "window", icon: "globe", title: L("Zum Hub-Fenster wechseln", "Switch to the hub window"), sub: L("Das Menü läuft dann wieder in einem eigenen Fenster", "The menu then runs in a window of its own again"), run: () => ig.toWindow() });
      items = ig.withEntries("system", items, (x) => ({ id: x.id, icon: x.icon, title: x.title, sub: x.sub, badge: x.badge, run: x.run }));
      el.append(ig.levelHead(L("Spielmenü", "Game menu"), () => up("root")), menuList(items, { id: "system", cls: items.length > 11 ? "long" : "" }));
    },
    back: () => up("root"),
    hints: menuHints(L("Zurück", "Back")),
  });
  /** the end, as in every game: Rocket League closes, and the hub with it (the hub's own button is only in its window) */
  ig.quit = async () => {
    const ok = await ctx.ui.choice({
      title: L("Spiel beenden?", "Quit the game?"),
      text: L("Rocket League und BoostHub werden geschlossen.", "Rocket League and BoostHub close."),
      options: [{ label: L("Beenden", "Quit"), value: true, kind: "primary" }, { label: L("Abbrechen", "Cancel"), value: false }],
    });
    if (ok) ctx.invoke("quit").catch((e) => ctx.ui.toast(e.message, "error"));
  };

  /** out of Rocket League, back into the hub's own window (asks first: the hub restarts for it) */
  ig.toWindow = async () => {
    const ok = await ctx.ui.choice({
      title: L("Zum Hub-Fenster wechseln?", "Switch to the hub window?"),
      text: L("Der Hub startet kurz neu und zeigt sich dann in seinem eigenen Fenster. Zurück geht es dort jederzeit über das Menü.", "The hub restarts for a moment and then shows in its own window. You can come back from its menu at any time."),
      options: [{ label: L("Wechseln", "Switch"), value: true, kind: "primary" }, { label: L("Hier bleiben", "Stay here"), value: false }],
    });
    if (ok) ctx.invoke("window").catch((e) => ctx.ui.toast(e.message, "error"));
  };

  /** which front screen a career shows: the menu, unless a page or a window of the game is up */
  ig.homeFront = ({ win }) => {
    if (win) return "";
    const tab = RLC.shell.activeTab();
    if (tab && tab.section !== "home") return "";
    if (!["root", "play", "system"].includes(level)) groupScreen(level);
    return ig.screens.has("home/" + level) ? "home/" + level : "home/root";
  };
};
