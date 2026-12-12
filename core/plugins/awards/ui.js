"use strict";

/**
 * Awards (game window).
 *
 *  - the ceremony: a full-screen overlay that reveals the categories one by one
 *    (✕ / Enter / mouse = next, ○ / Esc = skip to the end; graphite and gold)
 *  - the tab "Awards" under Stats: every season's winners, the all-time ranking and the race for the
 *    Super Wheel d'Or; the ceremony can be played again from there
 *
 * The overlay lives in the page (not in the core's shadow root), styled by ceremony.css. While it is open it is the
 * "dialog" for the core's controller focus, so ✕ presses its button and ○ goes through ctx.ui.onBack.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const icon = ctx.icon;
  const t = ctx.t;
  const L = (de, en) => ({ de, en });

  ctx.i18n.add({
    de: { "awards.section.ceremony": "Zeremonie", "awards.section.career": "In der Karriere" },
    en: { "awards.section.ceremony": "Ceremony", "awards.section.career": "In the career" },
  });

  const snap = () => ctx.game.snapshot() || {};
  const inCareer = () => {
    const s = snap();
    return !!(s.career && Array.isArray(s.career.teams));
  };
  const info = () => {
    const s = snap();
    return (s.rlcCore && s.rlcCore.plugins && s.rlcCore.plugins[ctx.id]) || null;
  };
  const isDe = () => t(L("1", "0")) === "1";
  const nf = (n, digits) => {
    const d = digits || 0;
    return (Number(n) || 0).toLocaleString(isDe() ? "de-CH" : "en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  };

  // ------------------------------------------------------------------ texts

  const TX = {
    season: L("Saison {n}", "Season {n}"),
    category: L("Kategorie {i} von {n}", "Category {i} of {n}"),
    nominees: L("Die Nominierten", "The nominees"),
    nominated: L("Nominiert", "Nominated"),
    winner: L("Gewinner", "Winner"),
    you: L("Du", "You"),
    yourTeam: L("Dein Team", "Your team"),
    perGame: L("{v} pro Spiel", "{v} per game"),
    points: L("{v} Punkte", "{v} points"),
    plus: L("+{v} Punkte", "+{v} points"),
    resultPts: L("{v} Punkte aus den Turnieren", "{v} points from the events"),
    resultPt: L("{v} Punkt aus den Turnieren", "{v} point from the events"),
    honour: L("{v} Ehrenpunkte", "{v} honour points"),
    decadeLine: L("Saisons {a} bis {b}", "Seasons {a} to {b}"),
    stats: L("{g} Tore · {a} Vorlagen · {s} Paraden · {m} MVPs · {gp} Spiele", "{g} goals · {a} assists · {s} saves · {m} MVPs · {gp} games"),
    from: L("von {a} auf {b}", "from {a} to {b}"),
    firstTitle: L("inkl. Bonus für den ersten grossen Titel", "incl. bonus for the first big title"),
    needsHistory: L("Noch keine Vorsaison: dieser Preis wird ab der nächsten Saison vergeben.", "No previous season yet: this award starts next season."),
    nobody: L("Diese Saison erfüllt niemand die Bedingungen.", "Nobody qualifies this season."),
    youngNote: L("Erste Saison der Karriere: Spieler bis 21 Jahre", "First season of the career: players up to 21"),
    introEyebrow: L("RLC Awards", "RLC Awards"),
    introLine: L("{n} Kategorien. Eine Wheel d'Or.", "{n} categories. One Wheel d'Or."),
    introDecade: L("Dazu die Super Wheel d'Or: der Spieler des Jahrzehnts.", "Plus the Super Wheel d'Or: the player of the decade."),
    recap: L("Die Gewinner {year}", "The winners {year}"),
    notAwarded: L("Nicht vergeben: {list}", "Not awarded: {list}"),
    start: L("Zeremonie starten", "Start the ceremony"),
    reveal: L("Gewinner enthüllen", "Reveal the winner"),
    revealAll: L("Gewinner enthüllen", "Reveal the winners"),
    nextCat: L("Nächste Kategorie", "Next category"),
    toRecap: L("Zum Abschluss", "To the finale"),
    close: L("Schliessen", "Close"),
    skip: L("Überspringen", "Skip"),
    next: L("Weiter", "Next"),
  };
  const tx = (key, vars) => t(TX[key], vars);
  /** the trophy of a category (core/assets/awards/<key>.png); null without our pictures */
  const awardPic = (key, cls) => (key ? ctx.ui.picture(`awards/${key}.png`, { className: cls }) : null);

  /** the value of a nominee, as text */
  function valueOf(meta, cat, n) {
    if (!n) return "";
    if (cat.key === "squad") return tx(Number(n.v) === 1 ? "resultPt" : "resultPts", { v: nf(n.v) });
    if (cat.key === "superwheel") return tx("honour", { v: nf(n.v) });
    if (meta && meta.rate) return tx("perGame", { v: nf(n.r, 2) });
    if (cat.key === "ascent") return tx("plus", { v: nf(n.v, 1) });
    return tx("points", { v: nf(n.v, 1) });
  }
  const statLine = (n) => (n && n.gp != null ? tx("stats", { g: n.g, a: n.a, s: n.s, m: n.m, gp: n.gp }) : "");

  // ------------------------------------------------------------------ the ceremony

  const cer = { open: false, loading: false, root: null, data: null, meta: {}, slides: [], i: 0, season: null, popModal: null };
  let dismissed = null;

  function buildSlides(c) {
    const slides = [{ type: "intro" }];
    const cats = c.cats.filter((x) => cer.meta[x.key]);
    cats.forEach((cat, idx) => {
      const pos = { i: idx + 1, n: cats.length };
      const empty = cat.key === "regional" ? !(cat.regions || []).some((r) => r.nominees.length) : !(cat.nominees || []).length;
      if (empty) slides.push({ type: "empty", cat, ...pos });
      else slides.push({ type: "nominees", cat, ...pos }, { type: "winner", cat, ...pos });
    });
    slides.push({ type: "recap" });
    return slides;
  }

  async function openCeremony(season) {
    if (cer.open || cer.loading) return;
    cer.loading = true;
    try {
      const res = await ctx.invoke("ceremony", { season });
      cer.data = res.ceremony;
      cer.meta = Object.fromEntries(res.cats.map((c) => [c.key, c]));
      cer.slides = buildSlides(res.ceremony);
      cer.i = 0;
      cer.season = season;
      mount();
      paint();
    } catch (e) {
      ctx.log.error("could not open the ceremony:", e);
    } finally {
      cer.loading = false;
    }
  }

  function mount() {
    cer.open = true;
    cer.root = h("div", { class: "awc", role: "dialog", "aria-modal": "true" });
    document.body.appendChild(cer.root);
    document.documentElement.classList.add("awc-open");
    // the core's controller focus: this overlay is the open dialog
    cer.popModal = ctx.focus.pushModal(cer.root);
    window.addEventListener("keydown", onKey, true);
  }

  function unmount() {
    window.removeEventListener("keydown", onKey, true);
    if (cer.root) cer.root.remove();
    if (cer.popModal) cer.popModal();
    cer.popModal = null;
    document.documentElement.classList.remove("awc-open");
    cer.root = null;
    cer.open = false;
    ctx.focus.unmark();
  }

  function close() {
    const season = cer.season;
    dismissed = season;
    unmount();
    ctx.invoke("seen", { season })
      .then((r) => {
        if (r && r.changed) ctx.game.refresh().catch(() => {});
        if (ctx.ui.page === "awards.history") ctx.ui.refresh();
      })
      .catch((e) => ctx.log.error("seen failed:", e));
  }

  function next() {
    if (!cer.open) return;
    if (cer.i >= cer.slides.length - 1) return close();
    cer.i++;
    paint();
  }

  function skip() {
    if (!cer.open) return;
    if (cer.i >= cer.slides.length - 1) return close();
    cer.i = cer.slides.length - 1;
    paint();
  }

  // keys the core does not use go to the overlay, never to the game below it
  function onKey(e) {
    if (!cer.open || !e.isTrusted) return;
    e.stopPropagation();
    if (e.defaultPrevented) return; // the core used it (Esc, a press on the selected button)
    if (e.key === "Enter" || e.key === " ") {
      const a = document.activeElement;
      if (a && cer.root && cer.root.contains(a) && a.tagName === "BUTTON") return; // the browser presses it
      e.preventDefault();
      next();
    }
  }
  ctx.ui.onBack(() => {
    if (!cer.open) return false;
    skip();
    return true;
  });
  ctx.input.onMode(() => {
    if (cer.open) paintBar();
  });

  /** ✕ / ○ as the player's device shows them */
  function glyph(action) {
    const mode = ctx.input.mode;
    if (mode === "xbox") return action === "confirm" ? "A" : "B";
    if (mode === "ps") return action === "confirm" ? "✕" : "○";
    return action === "confirm" ? "Enter" : "Esc";
  }

  function nextLabel(slide) {
    const last = cer.i >= cer.slides.length - 2;
    switch (slide.type) {
      case "intro":
        return tx("start");
      case "nominees":
        return slide.cat.key === "regional" ? tx("revealAll") : tx("reveal");
      case "winner":
      case "empty":
        return last ? tx("toRecap") : tx("nextCat");
      default:
        return tx("close");
    }
  }

  let bar = null;
  function paintBar() {
    if (!bar || !cer.open) return;
    const slide = cer.slides[cer.i];
    const recap = slide.type === "recap";
    const parts = [
      recap
        ? null
        : h(
            "div",
            { class: "awc-slot" },
            h("button", { class: "awc-btn ghost", "data-focus-key": "awc/skip", onclick: skip }, h("span", { class: "awc-key" }, glyph("back")), tx("skip"))
          ),
      h(
        "div",
        { class: "awc-slot" },
        h("button", { class: "awc-btn gold active", "data-focus-key": "awc/next", onclick: next }, h("span", { class: "awc-key" }, glyph("confirm")), nextLabel(slide))
      ),
    ];
    bar.replaceChildren(...parts.filter(Boolean));
    const btn = bar.querySelector(".awc-btn.gold");
    if (btn && !ctx.input.pointer) ctx.focus.mark(btn, true, true);
  }

  function paint() {
    const root = cer.root;
    if (!root) return;
    const slide = cer.slides[cer.i];
    const c = cer.data;
    const steps = cer.slides.filter((s) => s.type !== "nominees").length - 2;
    const done = cer.slides.slice(0, cer.i + 1).filter((s) => s.type === "winner" || s.type === "empty").length;
    const head = h(
      "header",
      { class: "awc-top" },
      h("div", { class: "awc-brand" }, h("b", null, "RLC"), " Awards"),
      h("div", { class: "awc-sub" }, tx("season", { n: c.season }), c.year ? ` · ${c.year}` : ""),
      h(
        "div",
        { class: "awc-dots" },
        Array.from({ length: Math.max(0, steps) }, (_, i) => h("i", { class: [i < done && "on", i === done - 1 && slide.type === "winner" && "now"] }))
      )
    );
    // "awc-s-<type>": the plain "awc-<type>" names (awc-empty, awc-recap, awc-intro) belong to the slides' own boxes
    const stage = h("main", { class: ["awc-stage", "awc-s-" + slide.type] });
    try {
      stage.append(drawSlide(slide));
    } catch (e) {
      ctx.log.error("ceremony slide failed:", e);
    }
    bar = h("footer", { class: "awc-bar" });
    root.replaceChildren(h("div", { class: "awc-bg" }), h("div", { class: "awc-light" }), head, stage, bar);
    paintBar();
    if (slide.type === "winner" && slide.cat.key !== "regional") requestAnimationFrame(() => burst(root));
  }

  /** gold rings and sparks behind the winner card */
  function burst(root) {
    const card = root.querySelector(".awc-card.win");
    if (!card || !cer.root || document.documentElement.classList.contains("rlc-lite")) return;
    const r = card.getBoundingClientRect();
    const box = root.getBoundingClientRect();
    let dy = 0;
    try {
      dy = new DOMMatrix(getComputedStyle(card).transform).m42 || 0; // the card is still sliding in
    } catch (e) {
      dy = 0;
    }
    const el = h("div", { class: "awc-burst" }, h("i"), h("i"), sparks(18));
    el.style.left = Math.round(r.left + r.width / 2 - box.left) + "px";
    el.style.top = Math.round(r.top + r.height * 0.42 - dy - box.top) + "px";
    root.insertBefore(el, root.querySelector(".awc-top"));
  }

  function drawSlide(slide) {
    switch (slide.type) {
      case "intro":
        return drawIntro();
      case "recap":
        return drawRecap();
      case "empty":
        return h(
          "div",
          { class: "awc-cat" },
          catHead(slide),
          h("div", { class: "awc-empty" }, slide.cat.needsHistory ? tx("needsHistory") : tx("nobody"))
        );
      case "nominees":
        return slide.cat.key === "regional" ? drawRegions(slide, false) : drawNominees(slide);
      case "winner":
        return slide.cat.key === "regional" ? drawRegions(slide, true) : drawWinner(slide);
      default:
        return h("div");
    }
  }

  function drawIntro() {
    const c = cer.data;
    const n = c.cats.filter((x) => cer.meta[x.key] && x.key !== "superwheel").length;
    const decade = c.cats.some((x) => x.key === "superwheel");
    return h(
      "div",
      { class: "awc-intro" },
      h("div", { class: "awc-crest" }, crown(64)),
      h("div", { class: "awc-eyebrow" }, tx("introEyebrow")),
      h("h1", { class: "awc-year" }, String(c.year || tx("season", { n: c.season }))),
      h("div", { class: "awc-rule" }),
      h("p", { class: "awc-lead" }, tx("introLine", { n })),
      decade ? h("p", { class: "awc-lead gold" }, tx("introDecade")) : null
    );
  }

  function catHead(slide) {
    const meta = cer.meta[slide.cat.key];
    return h(
      "div",
      { class: "awc-cat-head" },
      awardPic(slide.cat.key, ["awc-trophy", (slide.cat.key === "wheel" || slide.cat.key === "superwheel") && "big"].filter(Boolean).join(" ")),
      h("div", { class: "awc-eyebrow" }, tx("category", { i: slide.i, n: slide.n })),
      h("h1", { class: ["awc-title", (slide.cat.key === "wheel" || slide.cat.key === "superwheel") && "big"] }, t(meta.label)),
      h("div", { class: "awc-desc" }, t(meta.desc), slide.cat.young ? h("span", { class: "awc-note" }, tx("youngNote")) : null),
      h("div", { class: "awc-rule" })
    );
  }

  const isMe = (n) => !!(n && n.u);
  const meChip = (n, team) => (isMe(n) ? h("span", { class: "awc-me" }, team ? tx("yourTeam") : tx("you")) : null);

  function drawNominees(slide) {
    const cat = slide.cat;
    const team = cat.key === "squad";
    // in alphabetical order: the order of the result stays secret
    const list = cat.nominees.slice().sort((a, b) => String(team ? a.tn : a.n).localeCompare(String(team ? b.tn : b.n)));
    return h(
      "div",
      { class: "awc-cat" },
      catHead(slide),
      h("div", { class: "awc-eyebrow dim" }, tx("nominees")),
      h(
        "div",
        { class: "awc-noms" },
        list.map((n, i) =>
          h(
            "div",
            { class: ["awc-card", "enter", isMe(n) && "me"], style: { animationDelay: 120 + i * 140 + "ms" } },
            h("div", { class: "awc-card-tag" }, tx("nominated")),
            h("div", { class: "awc-name" }, team ? n.tn : n.n),
            h("div", { class: "awc-team" }, team ? (n.ps || []).join(" · ") : n.tn || n.tm),
            meChip(n, team)
          )
        )
      )
    );
  }

  function drawWinner(slide) {
    const cat = slide.cat;
    const meta = cer.meta[cat.key];
    const team = cat.key === "squad";
    const [first, second, third] = cat.nominees;
    const side = (n, place) =>
      n
        ? h(
            "div",
            { class: ["awc-card", "side", isMe(n) && "me"] },
            h("div", { class: "awc-place" }, String(place)),
            h("div", { class: "awc-name" }, team ? n.tn : n.n),
            h("div", { class: "awc-team" }, team ? (n.tm !== n.tn ? n.tm : "") : n.tn || n.tm),
            h("div", { class: "awc-value" }, valueOf(meta, cat, n)),
            meChip(n, team)
          )
        : h("div", { class: "awc-card ghost" });
    const extra = [];
    if (!team) extra.push(h("div", { class: "awc-line" }, statLine(first)));
    if (team && first.ps) extra.push(h("div", { class: "awc-line" }, first.ps.join(" · ")));
    if (cat.key === "ascent" && first.from != null) extra.push(h("div", { class: "awc-line dim" }, tx("from", { a: nf(first.from, 1), b: nf(first.to, 1) }), first.ft ? " · " + tx("firstTitle") : ""));
    if (cat.key === "superwheel" && first.from != null) extra.push(h("div", { class: "awc-line dim" }, tx("decadeLine", { a: first.from, b: cer.data.season })));
    const win = h(
      "div",
      { class: ["awc-card", "win", isMe(first) && "me"] },
      h("div", { class: "awc-crown" }, crown(40)),
      h("div", { class: "awc-card-tag gold" }, tx("winner")),
      h("div", { class: "awc-name shine" }, team ? first.tn : first.n),
      h("div", { class: "awc-team" }, team ? (first.tm !== first.tn ? first.tm : "") : first.tn || first.tm),
      h("div", { class: "awc-value big" }, valueOf(meta, cat, first)),
      extra,
      meChip(first, team)
    );
    return h("div", { class: "awc-cat" }, catHead(slide), h("div", { class: "awc-podium" }, side(second, 2), win, side(third, 3)));
  }

  function drawRegions(slide, reveal) {
    const cat = slide.cat;
    const meta = cer.meta[cat.key];
    const regions = (cat.regions || []).filter((r) => r.nominees.length);
    return h(
      "div",
      { class: "awc-cat" },
      catHead(slide),
      h(
        "div",
        { class: ["awc-regions", regions.length > 4 && "many"] },
        regions.map((r, i) => {
          const w = r.nominees[0];
          return h(
            "div",
            { class: ["awc-region", reveal && "won", reveal && isMe(w) && "me"], style: { animationDelay: (reveal ? 200 + i * 260 : 80 + i * 90) + "ms" } },
            h("div", { class: "awc-region-name" }, r.name),
            reveal
              ? [
                  h("div", { class: "awc-name shine" }, w.n),
                  h("div", { class: "awc-team" }, w.tn || w.tm),
                  h("div", { class: "awc-value" }, valueOf(meta, cat, w)),
                  meChip(w),
                ]
              : h(
                  "div",
                  { class: "awc-region-noms" },
                  r.nominees
                    .slice()
                    .sort((a, b) => String(a.n).localeCompare(String(b.n)))
                    .map((n) => h("span", { class: isMe(n) ? "me" : null }, n.n))
                )
          );
        })
      )
    );
  }

  // ---- the finale: every winner of the season on one screen. The Wheel d'Or (and in a decade's last season the
  // Super Wheel d'Or) big on top, then one equal card per award, then one card per region; awards nobody won are
  // named in one line at the bottom.

  /** the winner's photo: the user's own picture, else the game's photo of the pro, else our silhouette */
  function winnerFace(s, n, cls) {
    let src = null;
    let pos = null;
    if (isMe(n)) src = (s.social && s.social.profile && s.social.profile.avatar) || (s.career && s.career.profile && s.career.profile.avatar) || null;
    const ph = !src && n && n.p != null && s.photoById ? s.photoById[n.p] : null;
    if (ph) {
      src = ph.src || (ph.file ? "players/" + encodeURI(ph.file) : null);
      pos = `${ph.x == null ? 50 : ph.x}% ${ph.y == null ? 50 : ph.y}%`;
    }
    const box = h("div", { class: cls });
    const fallback = () => {
      box.replaceChildren();
      const sil = ctx.ui.picture("misc/player-silhouette.png", { className: "awc-face-sil" });
      if (sil) box.append(sil);
      else box.classList.add("blank");
    };
    if (src) {
      const img = h("img", { src, alt: "", draggable: "false", decoding: "async", style: pos ? { objectPosition: pos } : null });
      img.addEventListener("error", fallback, { once: true });
      box.append(img);
    } else fallback();
    return box;
  }

  /** a team's logo (the game's own picture), else our empty shield; null when neither is there */
  function crestImg(s, teamId, cls) {
    const team = teamId != null && s.career && Array.isArray(s.career.teams) ? s.career.teams.find((x) => x && x.id === teamId) : null;
    let src = null;
    if (team && team.logo) {
      const fn = ctx.game.get("logoSrc");
      try {
        if (typeof fn === "function") src = fn(team.logo);
      } catch (e) {
        src = null;
      }
      if (!src) src = "logos/" + encodeURI(team.logo);
    }
    if (!src) return ctx.ui.picture("misc/org-placeholder.png", { className: cls });
    const img = h("img", { class: cls, src, alt: "", draggable: "false", decoding: "async" });
    img.addEventListener("error", () => img.remove(), { once: true });
    return img;
  }

  function recapHero(s, x, i) {
    const { cat, meta, w } = x;
    const stats = statLine(w);
    return h(
      "div",
      { class: ["awc-hero", isMe(w) && "me"], style: { animationDelay: 120 + i * 140 + "ms" } },
      awardPic(cat.key, "awc-hero-trophy"),
      winnerFace(s, w, "awc-hero-face"),
      h(
        "div",
        { class: "awc-hero-text" },
        h("div", { class: "awc-hero-cat" }, t(meta.label)),
        h("div", { class: "awc-hero-name" }, w.n),
        h("div", { class: "awc-hero-team" }, crestImg(s, w.t, "awc-crest-img"), h("span", null, w.tn || w.tm || "")),
        h("div", { class: "awc-hero-value" }, valueOf(meta, cat, w)),
        stats ? h("div", { class: "awc-hero-stats" }, stats) : null,
        cat.key === "superwheel" && w.from != null ? h("div", { class: "awc-hero-stats" }, tx("decadeLine", { a: w.from, b: cer.data.season })) : null,
        meChip(w)
      )
    );
  }

  /** one award (or one region) as an equal card: trophy, award, winner, team, the number it was won with */
  function recapCard(s, x, i) {
    const { cat, meta, w, region } = x;
    const squad = cat.key === "squad";
    return h(
      "div",
      { class: ["awc-win-card", isMe(w) && "me"], style: { animationDelay: 260 + i * 50 + "ms" } },
      awardPic(cat.key, "awc-win-trophy"),
      h("div", { class: "awc-win-cat" }, region ? region.name : t(meta.label)),
      h("div", { class: "awc-win-name" }, squad ? w.tn || w.tm : w.n),
      h(
        "div",
        { class: "awc-win-team" },
        crestImg(s, w.t, "awc-crest-img"),
        h("span", null, squad ? (w.ps || []).join(" · ") : w.tn || w.tm || "")
      ),
      h("div", { class: "awc-win-value" }, valueOf(meta, cat, w)),
      meChip(w, squad)
    );
  }

  function drawRecap() {
    const c = cer.data;
    const s = snap();
    const heroes = [];
    const cards = [];
    const regions = [];
    const missing = [];
    let regionLabel = null;
    for (const cat of c.cats) {
      const meta = cer.meta[cat.key];
      if (!meta) continue;
      if (cat.key === "regional") {
        regionLabel = t(meta.label);
        const before = regions.length;
        for (const r of cat.regions || []) if (r.nominees && r.nominees[0]) regions.push({ cat, meta, w: r.nominees[0], region: r });
        if (regions.length === before) missing.push(t(meta.label));
        continue;
      }
      const w = cat.nominees && cat.nominees[0];
      if (!w) missing.push(t(meta.label));
      else if (cat.key === "wheel" || cat.key === "superwheel") heroes.push({ cat, meta, w });
      else cards.push({ cat, meta, w });
    }
    // the Wheel d'Or first, the Super Wheel d'Or beside it
    heroes.sort((a, b) => (a.cat.key === "wheel" ? 0 : 1) - (b.cat.key === "wheel" ? 0 : 1));
    // even rows: all cards in one row up to 6 (7 for the regions), else two equal rows
    const cols = (n, max) => "cols-" + (n <= max ? n : Math.ceil(n / 2));
    return h(
      "div",
      { class: "awc-recap" },
      h("div", { class: "awc-eyebrow" }, tx("recap", { year: c.year || c.season })),
      heroes.length ? h("div", { class: ["awc-heroes", heroes.length > 1 && "two"] }, heroes.map((x, i) => recapHero(s, x, i))) : null,
      cards.length ? h("div", { class: ["awc-wins", cols(cards.length, 6)] }, cards.map((x, i) => recapCard(s, x, i))) : null,
      regions.length ? h("div", { class: "awc-recap-sub" }, regionLabel) : null,
      regions.length ? h("div", { class: ["awc-wins", "regions", cols(regions.length, 7)] }, regions.map((x, i) => recapCard(s, x, cards.length + i))) : null,
      missing.length ? h("div", { class: "awc-recap-note" }, tx("notAwarded", { list: missing.join(" · ") })) : null
    );
  }

  function sparks(n) {
    return h(
      "div",
      { class: "awc-sparks" },
      Array.from({ length: n }, (_, i) => {
        const el = h("span");
        el.style.setProperty("--a", Math.round((360 / n) * i + (i % 3) * 7) + "deg");
        el.style.setProperty("--d", 120 + ((i * 37) % 90) + "px");
        el.style.setProperty("--t", 260 + ((i * 53) % 220) + "ms");
        return el;
      })
    );
  }

  /** a crown, drawn for this plugin */
  function crown(size) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 48 48");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("aria-hidden", "true");
    svg.innerHTML =
      '<path d="M8 34 5.5 15l10 8.5L24 9l8.5 14.5 10-8.5L40 34Z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>' +
      '<path d="M9 39h30" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>' +
      '<circle cx="24" cy="9" r="2.3" fill="currentColor"/><circle cx="5.5" cy="15" r="2" fill="currentColor"/><circle cx="42.5" cy="15" r="2" fill="currentColor"/>';
    return svg;
  }

  // open by itself once per season, when the game shows the career and no match is running
  function maybeOpen() {
    if (cer.open || cer.loading) return;
    const i = info();
    if (!i || i.pending == null || !i.auto || dismissed === i.pending) return;
    const s = snap();
    if (!inCareer() || s.matchStatus || !document.querySelector("#app .navrow")) return;
    dismissed = i.pending;
    openCeremony(i.pending);
  }
  try {
    ctx.hooks.after("hub:render", () => {
      setTimeout(maybeOpen, 0);
    });
  } catch (e) {
    ctx.log.warn("render hook not available: the ceremony only starts from the Awards tab (" + e.message + ")");
  }
  ctx.on("ready", () => setTimeout(maybeOpen, 400));

  // ------------------------------------------------------------------ the Awards tab

  const page = { view: "seasons", season: null };

  ctx.ui.addTab({
    id: "awards.history",
    section: "stats",
    title: L("Awards", "Awards"),
    order: 30,
    visible: inCareer,
    render: (el) => renderPage(el),
  });

  function renderPage(el) {
    const root = h("div", { class: "aw-page" }, h("div", { class: "aw-wait" }, t(L("Wird geladen …", "Loading …"))));
    el.append(root);
    let alive = true;
    const onResize = () => fitAll(root);
    window.addEventListener("resize", onResize);
    ctx
      .invoke("overview")
      .then((data) => {
        if (!alive) return;
        drawPage(root, data);
      })
      .catch((e) => {
        root.replaceChildren(h("div", { class: "rlc-problem" }, String(e && e.message ? e.message : e)));
      });
    return () => {
      alive = false;
      window.removeEventListener("resize", onResize);
    };
  }

  /** the lists fill the screen down to the button bar */
  function fitAll(root) {
    requestAnimationFrame(() => {
      for (const box of root.querySelectorAll(".aw-fit")) {
        const r = box.getBoundingClientRect();
        // the button bar (50) and the page's bottom padding (40)
        box.style.height = Math.max(220, Math.floor(window.innerHeight - r.top - 50 - 40 - 6)) + "px";
      }
    });
  }

  function drawPage(root, data) {
    const meta = Object.fromEntries(data.cats.map((c) => [c.key, c]));
    if (page.season == null || !data.seasons.some((s) => s.season === page.season)) page.season = data.seasons.length ? data.seasons[0].season : null;

    const views = [
      { id: "seasons", label: L("Saisons", "Seasons") },
      { id: "alltime", label: L("Ewige Rangliste", "All-time ranking") },
      { id: "decade", label: L("Super Wheel d'Or", "Super Wheel d'Or") },
    ];
    const pills = h(
      "div",
      { class: "aw-pills" },
      views.map((v) =>
        h(
          "button",
          {
            class: ["aw-pill", page.view === v.id && "active"],
            "data-focus-key": "aw/view/" + v.id,
            onclick: () => {
              page.view = v.id;
              drawPage(root, data);
            },
          },
          t(v.label)
        )
      )
    );

    const banners = [];
    if (data.pending != null) {
      banners.push(
        h(
          "div",
          { class: "rlc-banner" },
          icon("trophy", 22),
          h("span", { class: "grow" }, t(L("Die Zeremonie der Saison {n} wartet auf dich.", "The ceremony of season {n} is waiting for you."), { n: data.pending })),
          h("button", { class: "rlc-btn gold", "data-focus-key": "aw/pending", onclick: () => openCeremony(data.pending) }, icon("play", 16), t(L("Jetzt ansehen", "Watch now")))
        )
      );
    } else if (data.seasonOver && !data.hasCurrent) {
      banners.push(
        h(
          "div",
          { class: "rlc-banner" },
          icon("trophy", 22),
          h("span", { class: "grow" }, t(L("Die Saison ist vorbei: Zeit für die Awards.", "The season is over: time for the awards."))),
          h(
            "button",
            {
              class: "rlc-btn gold",
              "data-focus-key": "aw/start",
              onclick: () =>
                ctx
                  .invoke("start")
                  .then((r) => {
                    if (r && r.season != null && ctx.settings.get("ceremony") !== false) openCeremony(r.season);
                    ctx.ui.refresh();
                  })
                  .catch((e) => ctx.ui.toast(String(e.message || e), "error")),
            },
            icon("play", 16),
            t(L("Awards vergeben", "Hand out the awards"))
          )
        )
      );
    }

    let body;
    if (page.view === "alltime") body = drawAllTime(data, meta);
    else if (page.view === "decade") body = drawDecade(data);
    else body = drawSeasons(data);

    root.replaceChildren(h("div", { class: "aw-top" }, pills), ...banners, body);
    fitAll(root);
  }

  function emptyCard() {
    return h(
      "div",
      { class: "rlc-empty aw-empty" },
      h("span", { class: "rlc-empty-icon" }, icon("trophy", 24)),
      h("b", null, t(L("Noch keine Awards", "No awards yet"))),
      h(
        "span",
        null,
        t(
          L(
            "Die Zeremonie findet am Ende jeder Saison statt, sobald die Worlds und alle anderen Turniere vorbei sind.",
            "The ceremony takes place at the end of every season, once Worlds and every other event are over."
          )
        )
      )
    );
  }

  // ---- seasons: list on the left, the winners of the selected season on the right

  function drawSeasons(data) {
    if (!data.seasons.length) return emptyCard();
    const detail = h("div", { class: "aw-detail aw-fit" });
    const items = data.seasons.map((s) =>
      h(
        "button",
        {
          class: ["aw-season", page.season === s.season && "active"],
          "data-focus-key": "aw/season/" + s.season,
          onclick: () => pick(s.season),
          onfocus: () => pick(s.season),
        },
        h("span", { class: "aw-season-n" }, tx("season", { n: s.season })),
        h("span", { class: "aw-season-y" }, s.year ? String(s.year) : ""),
        s.winners.some((w) => w.u) ? h("span", { class: "aw-dot", title: t(L("Mit Auszeichnung für dich", "With an award for you")) }) : null
      )
    );
    const list = h("div", { class: "aw-list aw-fit" }, items);
    function pick(season) {
      if (page.season === season && detail.firstChild) return;
      page.season = season;
      items.forEach((b, i) => b.classList.toggle("active", data.seasons[i].season === season));
      drawDetail(detail, data);
    }
    drawDetail(detail, data);
    return h("div", { class: "aw-md" }, list, detail);
  }

  function drawDetail(detail, data) {
    const s = data.seasons.find((x) => x.season === page.season);
    if (!s) return detail.replaceChildren();
    const byCat = (key) => s.winners.filter((w) => w.c === key);
    const cards = [];
    for (const c of data.cats) {
      const ws = byCat(c.key);
      if (!ws.length) continue;
      const big = c.key === "wheel" || c.key === "superwheel";
      if (c.key === "regional") {
        cards.push(
          h(
            "div",
            { class: ["aw-win", "wide", ws.some((w) => w.u) && "me"] },
            h("div", { class: "aw-win-cat" }, awardPic(c.key, "aw-win-pic small"), t(c.label)),
            h(
              "div",
              { class: "aw-win-regions" },
              ws.map((w) => h("div", { class: ["aw-win-region", w.u && "me"] }, h("span", null, regionName(s, w)), h("b", null, w.n), h("em", null, w.tm || "")))
            )
          )
        );
        continue;
      }
      const w = ws[0];
      const pic = awardPic(c.key, "aw-win-pic");
      cards.push(
        h(
          "div",
          { class: ["aw-win", big && "big", w.u && "me", pic && "has-pic"] },
          pic,
          h("div", { class: "aw-win-cat" }, big && !pic ? crownSmall() : null, t(c.label)),
          h("div", { class: "aw-win-name" }, w.n),
          h("div", { class: "aw-win-team" }, c.key === "squad" ? t(c.desc) : w.tm || ""),
          w.u ? h("span", { class: "rlc-chip gold" }, c.key === "squad" ? tx("yourTeam") : tx("you")) : null
        )
      );
    }
    detail.replaceChildren(
      h(
        "div",
        { class: "aw-detail-head" },
        h("div", null, h("h2", null, tx("season", { n: s.season })), h("span", { class: "aw-dim" }, s.year ? String(s.year) : "", s.imported ? " · First Touch Awards" : "")),
        h(
          "button",
          { class: "rlc-btn gold", "data-focus-key": "aw/replay", onclick: () => openCeremony(s.season) },
          icon("play", 16),
          t(L("Zeremonie abspielen", "Play the ceremony"))
        )
      ),
      h("div", { class: "aw-wins" }, cards)
    );
  }

  /** region names come with the ceremony; the winners list only has the id */
  const regionNames = {};
  function regionName(s, w) {
    const key = w.r || "";
    if (regionNames[key]) return regionNames[key];
    const r = (snap().career && snap().career.regions) || [];
    const found = r.find((x) => x && x.id === key);
    regionNames[key] = found ? found.name || found.short || key : String(key).toUpperCase();
    return regionNames[key];
  }

  function crownSmall() {
    const el = crown(16);
    el.classList.add("aw-crown");
    return el;
  }

  // ---- all-time ranking

  function trophies(row, meta) {
    return Object.entries(row.wins)
      .sort((a, b) => ((meta[b[0]] && meta[b[0]].weight) || 0) - ((meta[a[0]] && meta[a[0]].weight) || 0))
      .map(([k, n]) => h("span", { class: ["aw-trophy", (k === "wheel" || k === "superwheel") && "gold"] }, awardPic(k, "aw-trophy-pic"), (n > 1 ? n + "× " : "") + t((meta[k] && (meta[k].one || meta[k].label)) || k)));
  }

  function drawAllTime(data, meta) {
    const r = data.rankings;
    if (!r.allTime.length && !r.squads.length) return emptyCard();
    const rec = (label, x, unit) =>
      h(
        "div",
        { class: ["aw-rec", x && x.u && "me"] },
        h("span", { class: "aw-rec-label" }, t(label)),
        h("b", null, x ? x.n : "—"),
        h("span", { class: "aw-dim" }, x ? `${x.tm ? x.tm + " · " : ""}${t(unit, { n: x.v })}` : "")
      );
    const records = h(
      "div",
      { class: "aw-recs" },
      rec(L("Meiste Wheel d'Or", "Most Wheel d'Or"), r.records.wheel, L("{n}×", "{n}×")),
      rec(L("Meiste Golden Awards", "Most Golden awards"), r.records.golden, L("{n}×", "{n}×")),
      rec(L("Meiste Auszeichnungen", "Most awards"), r.records.total, L("{n} Auszeichnungen", "{n} awards"))
    );
    const rows = r.allTime.map((row, i) =>
      h(
        "div",
        { class: ["aw-rank", row.u && "me", i < 3 && "top"] },
        h("span", { class: "aw-rank-n num" }, String(i + 1)),
        h("span", { class: "aw-rank-name" }, h("b", null, row.n), h("em", null, row.tm || "")),
        h("span", { class: "aw-rank-wins" }, trophies(row, meta)),
        h("span", { class: "aw-rank-pts num" }, nf(row.pts), h("small", null, t(L(" Pkt.", " pts"))))
      )
    );
    const squads = r.squads.length
      ? h(
          "div",
          { class: "aw-side" },
          h("div", { class: "rlc-section-title" }, t(L("Team der Saison", "Squad of the Year"))),
          r.squads.map((s) => h("div", { class: ["aw-squad", s.u && "me"] }, h("b", null, s.n), h("span", { class: "num" }, s.wins + "×")))
        )
      : null;
    return h(
      "div",
      null,
      records,
      h(
        "div",
        { class: "aw-cols" },
        h(
          "div",
          { class: "aw-table" },
          h(
            "div",
            { class: "aw-rank head" },
            h("span", null, "#"),
            h("span", null, t(L("Spieler", "Player"))),
            h("span", null, t(L("Auszeichnungen", "Awards"))),
            h("span", null, t(L("Punkte", "Points")))
          ),
          h("div", { class: "aw-rows aw-fit" }, rows.length ? rows : h("div", { class: "aw-dim pad" }, t(L("Noch keine Spieler-Auszeichnungen.", "No player awards yet."))))
        ),
        squads
      )
    );
  }

  // ---- the race for the Super Wheel d'Or

  function drawDecade(data) {
    const d = data.rankings.decade;
    const top = d.rows[0] ? d.rows[0].pts : 0;
    const left = Math.max(0, d.end - d.season);
    const rows = d.rows.map((row, i) =>
      h(
        "div",
        { class: ["aw-race", row.u && "me", i === 0 && "lead"] },
        h("span", { class: "aw-rank-n num" }, String(i + 1)),
        h("span", { class: "aw-rank-name" }, h("b", null, row.n), h("em", null, row.tm || "")),
        h("div", { class: "rlc-progress" }, h("i", { style: { width: Math.max(3, top ? (row.pts / top) * 100 : 0) + "%" } })),
        h("span", { class: "aw-rank-pts num" }, nf(row.pts), h("small", null, t(L(" Pkt.", " pts"))))
      )
    );
    return h(
      "div",
      null,
      h(
        "div",
        { class: "aw-decade-head" },
        awardPic("superwheel", "aw-decade-pic") || crown(30),
        h(
          "div",
          null,
          h("b", null, t(L("Saisons {a} bis {b}", "Seasons {a} to {b}"), { a: d.start, b: d.end })),
          h(
            "span",
            { class: "aw-dim" },
            left
              ? t(L("Wer nach Saison {b} vorne liegt, gewinnt die Super Wheel d'Or. Noch {n} Saison(s).", "Whoever leads after season {b} wins the Super Wheel d'Or. {n} season(s) to go."), { b: d.end, n: left })
              : t(L("Die Super Wheel d'Or wird am Ende dieser Saison vergeben.", "The Super Wheel d'Or is handed out at the end of this season."))
          )
        )
      ),
      h(
        "div",
        { class: "aw-rows aw-fit" },
        rows.length ? rows : h("div", { class: "aw-dim pad" }, t(L("In diesem Jahrzehnt wurde noch nichts vergeben.", "Nothing has been handed out in this decade yet.")))
      )
    );
  }

  ctx.ui.addStyle(PAGE_CSS);
};

const PAGE_CSS = `
.aw-page { display: flex; flex-direction: column; gap: 14px; }
.aw-wait { color: var(--rlc-text-dim); padding: 30px 0; }
.aw-top { display: flex; align-items: center; gap: 16px; }
.aw-pills { display: flex; gap: 6px; }
/* the same view switch as Archive and Records */
.aw-pill { height: 36px; padding: 0 16px; border: 1px solid var(--rlc-line); border-radius: 10px; background: rgba(255,255,255,.035); color: var(--rlc-text-dim); font-size: 13.5px; font-weight: 600; white-space: nowrap; }
.aw-pill:hover { color: var(--rlc-text); background: rgba(255,255,255,.07); }
.aw-pill.active { background: linear-gradient(180deg, #f0c773, #dca947); border-color: transparent; color: var(--rlc-gold-ink); }
.aw-pill.gp-focus { box-shadow: var(--rlc-focus) !important; }
.aw-page .rlc-banner { margin-bottom: 0; }
.aw-dim { color: var(--rlc-text-dim); font-size: 13px; }
.aw-dim.pad { padding: 24px 4px; }


/* seasons: master / detail */
.aw-md { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 22px; align-items: start; }
.aw-list { overflow: auto; display: flex; flex-direction: column; gap: 6px; padding: 4px; margin: -4px; }
.aw-season { display: flex; align-items: center; gap: 10px; width: 100%; padding: 13px 16px; border: 1px solid var(--rlc-line); border-radius: 12px; background: rgba(21,24,30,.72); text-align: left; color: var(--rlc-text); }
.aw-season:hover { background: rgba(255,255,255,.06); }
.aw-season.active { border-color: rgba(229,180,83,.7); background: linear-gradient(90deg, rgba(229,180,83,.16), rgba(229,180,83,.03)); }
.aw-season.gp-focus { box-shadow: var(--rlc-focus) !important; }
.aw-season-n { font-weight: 650; font-size: 15px; }
.aw-season-y { color: var(--rlc-text-dim); font-family: var(--rlc-font-num); font-size: 13.5px; }
.aw-dot { width: 8px; height: 8px; margin-left: auto; border-radius: 50%; background: var(--rlc-gold); box-shadow: 0 0 10px rgba(229,180,83,.6); }
.aw-detail { overflow: auto; padding-right: 6px; }
.aw-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
.aw-detail-head h2 { margin: 0 0 2px; font-size: 22px; font-weight: 720; }
.aw-wins { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 12px; }
.aw-win { position: relative; padding: 16px 18px; border: 1px solid var(--rlc-line); border-radius: 14px; background: var(--rlc-surface); min-width: 0; }
.aw-win.big { grid-column: span 2; border-color: rgba(229,180,83,.45); background: linear-gradient(180deg, rgba(229,180,83,.10), rgba(21,24,30,.9) 70%); }
.aw-win.wide { grid-column: 1 / -1; }
.aw-win.has-pic { padding-left: 92px; min-height: 96px; }
.aw-win.big.has-pic { padding-left: 128px; min-height: 124px; }
.aw-win-pic { position: absolute; left: 12px; top: 50%; width: 70px; height: 70px; transform: translateY(-50%); filter: drop-shadow(0 6px 12px rgba(0,0,0,.45)); }
.aw-win.big .aw-win-pic { left: 14px; width: 102px; height: 102px; }
.aw-win-pic.small { position: static; width: 26px; height: 26px; transform: none; margin: -4px 0; }
.aw-trophy { display: inline-flex; align-items: center; gap: 5px; }
.aw-trophy-pic { width: 18px; height: 18px; margin: -3px 0 -3px -4px; }
.aw-decade-pic { width: 64px; height: 64px; flex: none; margin: -8px 0; filter: drop-shadow(0 6px 12px rgba(0,0,0,.45)); }
.aw-win.me { box-shadow: inset 3px 0 0 var(--rlc-gold); }
.aw-win-cat { display: flex; align-items: center; gap: 8px; color: var(--rlc-text-faint); font-size: 11.5px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; }
.aw-win.big .aw-win-cat { color: var(--rlc-gold-2); }
.aw-crown { color: var(--rlc-gold); }
.aw-win-name { margin-top: 8px; font-size: 19px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aw-win.big .aw-win-name { font-size: 26px; }
.aw-win-team { margin-top: 2px; color: var(--rlc-text-dim); font-size: 13px; }
.aw-win .rlc-chip { position: absolute; top: 14px; right: 14px; }
.aw-win-regions { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 8px 18px; margin-top: 10px; }
.aw-win-region { display: flex; align-items: baseline; gap: 8px; min-width: 0; font-size: 14px; }
.aw-win-region span { color: var(--rlc-text-faint); font-size: 12px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aw-win-region em { color: var(--rlc-text-dim); font-style: normal; font-size: 12.5px; }
.aw-win-region.me b { color: var(--rlc-gold-2); }

/* rankings */
.aw-recs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 16px; }
.aw-rec { display: flex; flex-direction: column; gap: 3px; padding: 14px 18px; border: 1px solid var(--rlc-line); border-radius: 14px; background: var(--rlc-surface); min-width: 0; }
.aw-rec.me { border-color: rgba(229,180,83,.5); }
.aw-rec-label { color: var(--rlc-text-faint); font-size: 11.5px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; }
.aw-rec b { font-size: 18px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aw-cols { display: grid; grid-template-columns: minmax(0, 1fr) 260px; gap: 22px; align-items: start; }
.aw-cols > :only-child { grid-column: 1 / -1; }
.aw-rows { overflow: auto; padding-right: 6px; }
.aw-rank, .aw-race { display: grid; grid-template-columns: 44px minmax(150px, 1.1fr) minmax(0, 2fr) 90px; align-items: center; gap: 14px; padding: 11px 14px; border-bottom: 1px solid var(--rlc-line); }
.aw-race { grid-template-columns: 44px minmax(150px, 1fr) minmax(0, 2fr) 90px; }
.aw-rank.head { padding-top: 0; color: var(--rlc-text-faint); font-size: 11.5px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; }
.aw-rank.me, .aw-race.me { background: linear-gradient(90deg, rgba(229,180,83,.12), transparent 60%); }
.aw-rank-n { color: var(--rlc-text-dim); font-size: 15px; }
.aw-rank.top .aw-rank-n, .aw-race.lead .aw-rank-n { color: var(--rlc-gold); font-weight: 700; }
.aw-rank-name { display: flex; flex-direction: column; min-width: 0; }
.aw-rank-name b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.aw-rank-name em { color: var(--rlc-text-dim); font-style: normal; font-size: 12.5px; }
.aw-rank-wins { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; }
.aw-trophy { padding: 3px 9px; border-radius: 999px; background: rgba(255,255,255,.06); color: var(--rlc-text-dim); font-size: 12px; font-weight: 600; white-space: nowrap; }
.aw-trophy.gold { background: var(--rlc-gold-soft); color: var(--rlc-gold-2); }
.aw-rank-pts { text-align: right; font-size: 17px; font-weight: 700; }
.aw-rank-pts small { color: var(--rlc-text-dim); font-size: 12px; font-weight: 500; }
.aw-side .rlc-section-title { margin-top: 0; }
.aw-squad { display: flex; justify-content: space-between; gap: 10px; padding: 10px 0; border-bottom: 1px solid var(--rlc-line); }
.aw-squad.me b { color: var(--rlc-gold-2); }
.aw-decade-head { display: flex; align-items: center; gap: 16px; margin-bottom: 14px; padding: 16px 20px; border: 1px solid rgba(229,180,83,.35); border-radius: 14px; background: var(--rlc-gold-soft); }
.aw-decade-head svg { color: var(--rlc-gold); flex: none; }
.aw-decade-head b { display: block; font-size: 17px; margin-bottom: 2px; }
.aw-race .rlc-progress { height: 6px; }
`;
