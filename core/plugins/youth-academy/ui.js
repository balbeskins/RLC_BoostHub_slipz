"use strict";

/**
 * Youth academy (window): Team › Academy. Building, talent searches and loans on top,
 * the prospects as master/detail below. Manager careers only: the tab hides itself in player careers.
 */
module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  const t = (de, en, vars) => ctx.t({ de, en }, vars);

  ctx.i18n.add({
    de: { "academy.section.difficulty": "Talente", "academy.section.costs": "Kosten und Mails" },
    en: { "academy.section.difficulty": "Prospects", "academy.section.costs": "Costs and mails" },
  });

  const isManager = () => {
    const s = ctx.game.snapshot();
    return !!(s && s.career && Array.isArray(s.career.teams) && s.career.mode !== "player");
  };

  let cache = null;
  let filter = "academy";
  let pick = null;
  let focus = "balanced";
  let confirm = null;
  let busy = false;
  /** scroll position of the prospect list per filter, kept over redraws */
  const scrollMem = {};
  /** after an action: focus keys to try on the next draw (the same button on the next prospect, else its row) */
  let want = null;

  async function load() {
    try {
      const v = await ctx.invoke("view");
      cache = v && v.manager ? v : null;
    } catch (e) {
      ctx.log.warn("academy view failed:", e);
    }
    return cache;
  }
  function toast(msg, kind) {
    const st = ctx.game.get("showToast");
    if (typeof st === "function") st(msg, kind);
    else ctx.ui.toast(msg, kind);
  }
  /** @param {(res: any) => void} [after] runs when the action worked, before the page is drawn again */
  async function run(action, payload, ok, after) {
    if (busy) return;
    busy = true;
    let res = null;
    try {
      res = await ctx.invoke(action, payload);
      if (res && res.ok) {
        toast(ok(res));
        if (after) after(res);
      } else toast((res && res.error) || t("Das hat nicht geklappt.", "That did not work."), "error");
    } catch (e) {
      toast(t("Fehler: {msg}", "Error: {msg}", { msg: e.message }), "error");
    }
    busy = false;
    confirm = null;
    try {
      const api = window.hub;
      if (api && typeof api.getState === "function") ctx.game.set("S", await api.getState());
    } catch (e) {
      ctx.log.warn("could not refresh the game state:", e);
    }
    ctx.game.render();
    ctx.ui.update();
    await load();
    ctx.ui.refresh();
    return res;
  }

  // ------------------------------------------------------------------ page

  ctx.ui.addTab({
    id: "youth-academy.main",
    section: "team",
    title: { de: "Akademie", en: "Academy" },
    pageTitle: { de: "Nachwuchs-Akademie", en: "Youth academy" },
    subtitle: { de: "Talente finden, ausbilden, unter Vertrag nehmen und verleihen.", en: "Find, develop, sign and loan out young talent." },
    order: 31,
    visible: isManager,
    badge: () => (cache ? cache.prospects.filter((p) => p.status === "report").length : 0),
    render(el) {
      const root = h("div", { class: "ya-root" });
      el.append(root);
      if (cache) {
        draw(root, cache);
        settle(root);
      } else root.append(h("div", { class: "ya-note" }, t("Lädt …", "Loading …")));
      const before = JSON.stringify(cache);
      load().then((v) => {
        if (!root.isConnected) return;
        if (!v) {
          root.textContent = "";
          root.append(h("div", { class: "rlc-card ya-note" }, t("Nur in einer Manager-Karriere.", "Only in a manager career.")));
          return;
        }
        if (JSON.stringify(v) === before) return;
        ctx.dom.keepFocus(root, () => {
          root.textContent = "";
          draw(root, v);
        });
        settle(root);
        ctx.focus.ensure();
      });
    },
  });

  /**
   * After a draw: the prospect list scrolls back to where it was, and after an action the focus goes to the
   * next prospect (same button if it can be pressed, else its row), so going through a list never jumps to the top.
   */
  function settle(root) {
    const list = root.querySelector(".ya-list");
    if (list && scrollMem[filter] != null) list.scrollTop = scrollMem[filter];
    if (!want) return;
    const keys = want;
    want = null;
    const all = [...root.querySelectorAll("[data-focus-key]")];
    for (const key of keys) {
      const el = all.find((x) => x.getAttribute("data-focus-key") === key);
      if (!el || el.disabled) continue;
      el.focus({ preventScroll: true });
      break;
    }
    // keep the picked row visible inside the list (only the list scrolls, not the page)
    const row = list && pick ? list.querySelector(`[data-key="${pick}"]`) : null;
    if (row) {
      const top = row.offsetTop - list.offsetTop;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (top + row.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top + row.offsetHeight - list.clientHeight;
      scrollMem[filter] = list.scrollTop;
    }
  }

  /**
   * Before an action that takes a prospect out of the shown list: pick its neighbour (the next one, else the
   * one before) and ask for the focus on the same button there.
   */
  function moveOn(list, key, button) {
    const keys = list.map((x) => (x.playerId != null ? "g" + x.playerId : "p" + x.id));
    const i = keys.indexOf(key);
    const next = i < 0 ? null : keys[i + 1] || keys[i - 1] || null;
    return () => {
      pick = next;
      confirm = null;
      want = next ? [button ? `${button}/${next.slice(1)}` : null, "ya/item/" + next].filter(Boolean) : ["ya/filter/" + filter];
    };
  }

  function draw(root, v) {
    const enrolled = v.prospects.filter((p) => p.status === "academy");
    root.append(
      h(
        "div",
        { class: "ya-top" },
        tile(t("Akademie", "Academy"), v.level ? t("Stufe {n}", "Level {n}", { n: v.level }) : t("Nicht gebaut", "Not built"), v.level ? t("{a} von {b} Plätzen belegt", "{a} of {b} places taken", { a: enrolled.length, b: v.places }) : null),
        tile(t("Im Budget", "In the bank"), money(v.budget), v.level ? t("Akademie: {money} pro Woche", "Academy: {money} a week", { money: money(v.upkeep.total) }) : null),
        tile(t("Kader", "Squad"), `${v.squad} / ${v.rosterMax}`, t("Spielraum Löhne {money}", "Wage room {money}", { money: money(v.wageRoom) })),
        tile(t("Leihen", "Loans"), v.loanManager ? `${v.loans.length} / ${v.loanManager.capacity}` : "–", v.loanManager ? null : t("Kein Leihmanager", "No loan manager"))
      )
    );
    if (!v.level) {
      root.append(buildCard(v));
      return;
    }
    root.append(h("div", { class: "ya-cards" }, levelCard(v), searchCard(v), loanCard(v)));
    root.append(prospects(v));
  }

  // ------------------------------------------------------------------ cards

  function buildCard(v) {
    const lv = v.levels[0];
    return h(
      "div",
      { class: "rlc-card ya-build" },
      h("span", { class: "ya-head-icon" }, ctx.icon("star", 34)),
      h(
        "div",
        { class: "ya-build-text" },
        h("h2", null, t("Eine eigene Nachwuchs-Akademie", "A youth academy of your own")),
        h(
          "p",
          null,
          t(
            "An {n} Sichtungstagen pro Saison bringen deine Scouts 15- und 16-Jährige aus deiner Region. Die besten nimmst du in die Akademie auf, wo sie jede Woche besser werden. Wenn sie so weit sind, bekommen sie einen Profivertrag. Mit einem Leihmanager sammeln Absolventen Spielpraxis bei anderen Clubs und entwickeln sich dort schneller. Plätze kaufst du so viele dazu, wie dein Budget hergibt.",
            "On {n} intake days a season your scouts bring 15 and 16 year olds from your region. You take the best into the academy, where they improve every week. When they are ready, they get a pro contract. With a loan manager, graduates get game time at other clubs and grow faster there. Buy as many places as your budget allows.",
            { n: v.intakeCount }
          )
        ),
        h(
          "dl",
          { class: "rlc-kv ya-kv" },
          h("dt", null, t("Plätze", "Places")),
          h("dd", null, t("{n} · weitere ab {money}", "{n} · more from {money}", { n: lv.places, money: money(v.placeFrom) })),
          h("dt", null, t("Unterhalt", "Upkeep")),
          h("dd", null, t("{money} pro Woche + {per} pro Talent", "{money} a week + {per} per prospect", { money: money(lv.upkeep), per: money(v.prospectUpkeep) })),
          h("dt", null, t("Entwicklung", "Development")),
          h("dd", null, t("{chance} Chance pro Woche · im Schnitt +{exp} pro Monat", "{chance} weekly chance · about +{exp} a month", { chance: pct(lv.chance), exp: (v.expectedWeek * 4).toFixed(2) })),
          v.discount ? h("dt", null, t("Ingenieur", "Engineer")) : null,
          v.discount ? h("dd", null, "−" + pct(v.discount)) : null
        ),
        h(
          "div",
          { class: "ya-act" },
          h(
            "button",
            { class: ["rlc-btn", v.budget >= v.nextPrice && "gold"], "data-focus-key": "ya/build", disabled: busy || v.budget < v.nextPrice, onclick: () => run("build", {}, () => t("Die Akademie ist gebaut", "The academy is built")) },
            v.budget >= v.nextPrice ? t("Für {money} bauen", "Build for {money}", { money: money(v.nextPrice) }) : t("Zu wenig Geld ({money})", "Not enough money ({money})", { money: money(v.nextPrice) })
          )
        )
      )
    );
  }

  function levelCard(v) {
    const next = v.level < v.maxLevel ? v.levels[v.level] : null;
    return h(
      "div",
      { class: "ya-card" },
      h("div", { class: "rlc-section-title" }, t("Ausbau", "Facility")),
      h(
        "dl",
        { class: "rlc-kv ya-kv" },
        h("dt", null, t("Stufe", "Level")),
        h("dd", null, `${v.level} / ${v.maxLevel}`),
        h("dt", null, t("Plätze", "Places")),
        h("dd", null, v.extraPlaces ? t("{n} ({base} der Stufe + {extra} gekauft)", "{n} ({base} of the level + {extra} bought)", { n: v.places, base: v.basePlaces, extra: v.extraPlaces }) : String(v.places)),
        h("dt", null, t("Entwicklung", "Development")),
        h(
          "dd",
          null,
          t("{chance} Chance pro Woche auf bis +{gain} · im Schnitt +{exp} pro Monat", "{chance} weekly chance of up to +{gain} · about +{exp} a month", { chance: pct(v.chance), gain: v.gain.toFixed(2), exp: (v.expectedWeek * 4).toFixed(2) }) +
            (v.coach ? t(" (mit Nachwuchstrainer)", " (with youth coach)") : "")
        ),
        h("dt", null, t("Beste Funde", "Best finds")),
        h("dd", null, t("Potenzial bis {cap} (mit Scout III)", "Potential up to {cap} (with a tier III scout)", { cap: v.potentialCap })),
        h("dt", null, t("Unterhalt", "Upkeep")),
        h(
          "dd",
          null,
          t("{total} pro Woche · Anlage {f} · Plätze {p} · Talente {k}", "{total} a week · facility {f} · places {p} · prospects {k}", {
            total: money(v.upkeep.total),
            f: money(v.upkeep.facility),
            p: money(v.upkeep.places),
            k: money(v.upkeep.prospects),
          })
        )
      ),
      h(
        "div",
        { class: "ya-act ya-act-tight" },
        next
          ? h(
              "button",
              { class: ["rlc-btn", v.budget >= v.nextPrice && "gold"], "data-focus-key": "ya/upgrade", disabled: busy || v.budget < v.nextPrice, onclick: () => run("build", {}, (r) => t("Akademie auf Stufe {n} ausgebaut", "Academy upgraded to level {n}", { n: r.level })) },
              t("Stufe {n} · {money}", "Level {n} · {money}", { n: v.level + 1, money: money(v.nextPrice) })
            )
          : h("span", { class: "rlc-chip gold" }, t("Voll ausgebaut", "Fully built")),
        v.placePrice != null
          ? h(
              "button",
              { class: ["rlc-btn", v.budget >= v.placePrice && "gold"], "data-focus-key": "ya/place", disabled: busy || v.budget < v.placePrice, onclick: () => run("addPlace", {}, (r) => t("Jetzt {n} Plätze", "Now {n} places", { n: r.places })) },
              t("+1 Platz · {money}", "+1 place · {money}", { money: money(v.placePrice) })
            )
          : null
      ),
      h(
        "p",
        { class: "ya-note" },
        next
          ? t("Stufe {n}: {places} Plätze der Stufe, {chance} Chance, im Schnitt +{exp} pro Monat, Unterhalt {upkeep} pro Woche. Jeder gekaufte Platz kostet {per} pro Woche.", "Level {n}: {places} level places, {chance} chance, about +{exp} a month, upkeep {upkeep} a week. Every bought place costs {per} a week.", {
              n: v.level + 1,
              places: next.places,
              chance: pct(next.chance),
              exp: ((v.expectedNext || 0) * 4).toFixed(2),
              upkeep: money(next.upkeep),
              per: money(v.upkeep.perPlace),
            })
          : t("Jeder gekaufte Platz kostet {per} pro Woche, jedes Talent {k}.", "Every bought place costs {per} a week, every prospect {k}.", { per: money(v.upkeep.perPlace), k: money(v.upkeep.perProspect) })
      )
    );
  }

  function searchCard(v) {
    const open = !!(v.plan && v.plan.open);
    return h(
      "div",
      { class: "ya-card" },
      h("div", { class: "rlc-section-title" }, t("Talentsuche", "Talent search")),
      h(
        "div",
        { class: "ya-pills" },
        v.focus.map((f) =>
          h("button", { class: ["ya-pill", focus === f.key && "active"], "data-focus-key": "ya/focus/" + f.key, onclick: (ev) => setFocus(f.key, ev.currentTarget) }, ctx.t(f.name))
        )
      ),
      v.scouts.length
        ? h(
            "div",
            { class: "ya-rows" },
            v.scouts.map((s) =>
              h(
                "div",
                { class: "ya-line" },
                h("span", { class: "rlc-chip gold" }, ["I", "II", "III"][s.tier - 1]),
                h("div", { class: "ya-line-text" }, h("b", null, s.name), h("span", null, scoutState(s))),
                s.search
                  ? h("button", { class: "rlc-btn small", "data-focus-key": "ya/cancel/" + s.search.id, disabled: busy, onclick: () => run("cancelSearch", { id: s.search.id }, () => t("Suche abgebrochen", "Search cancelled")) }, t("Abbrechen", "Cancel"))
                  : h(
                      "button",
                      { class: ["rlc-btn small", !s.busy && open && "gold"], "data-focus-key": "ya/search/" + s.id, disabled: busy || !!s.busy || !open, onclick: () => run("search", { scoutId: s.id, focus }, (r) => t("{name} sucht bis zur Sichtung am {date}", "{name} searches until the intake on {date}", { name: s.name, date: fmtDate(r.search.endDate) })) },
                      t("Suchen", "Search")
                    )
              )
            )
          )
        : h("p", { class: "ya-note" }, t("Du hast keine Scouts. Stelle unter Team › Staff welche ein.", "You have no scouts. Hire some under Team › Staff.")),
      h("p", { class: "ya-note" }, intakeText(v)),
      h("p", { class: "ya-note" }, t("{money} pro Suche · wer früh losgeht, findet eher zwei Talente · bessere Scouts schätzen genauer und finden mehr Talent.", "{money} a search · scouts sent early find two prospects more often · better scouts judge more precisely and find more talent.", { money: money(v.searchFee) }))
    );
  }
  /** the season's intake days and what the scouts can do now */
  function intakeText(v) {
    const days = (v.intakes || []).map((x) => (x.past ? "✓ " : "") + fmtDate(x.date)).join(" · ");
    const head = t("Sichtungen dieser Saison: {days}.", "Intakes this season: {days}.", { days: days || "–" });
    const p = v.plan;
    if (!p) return head + " " + t("Die nächste kommt in der neuen Saison.", "The next one comes next season.");
    if (p.open) return head + " " + t("Scouts können jetzt für die Sichtung am {date} los (noch {n} Tage).", "Scouts can go now for the intake on {date} ({n} days left).", { date: fmtDate(p.intake), n: p.days });
    return head + " " + t("Nächste Sichtung am {date}: Scouts können ab dem {from} los.", "Next intake on {date}: scouts can go from {from}.", { date: fmtDate(p.intake), from: fmtDate(p.opens) });
  }
  function setFocus(key, btn) {
    focus = key;
    for (const b of btn.parentNode.children) b.classList.toggle("active", b === btn);
  }
  function scoutState(s) {
    if (s.search) return t("Talentsuche bis zur Sichtung am {date}", "Talent search until the intake on {date}", { date: fmtDate(s.search.endDate) });
    if (s.busy === "job") return s.watching ? t("Beobachtet {name}", "Watching {name}", { name: s.watching }) : t("Unterwegs", "Away");
    if (s.busy) return t("Beschäftigt", "Busy");
    return t("Frei · schätzt auf ±{n}", "Free · estimates within ±{n}", { n: s.academy });
  }

  function loanCard(v) {
    const lm = v.loanManager;
    return h(
      "div",
      { class: "ya-card" },
      h("div", { class: "rlc-section-title" }, t("Leihen", "Loans")),
      !lm
        ? h("p", { class: "ya-note" }, t("Ohne Leihmanager keine Leihen. Stelle unter Team › Staff einen ein.", "No loans without a loan manager. Hire one under Team › Staff."))
        : h(
            "p",
            { class: "ya-note" },
            t(
              "Leihmanager Stufe {tier}: {n} gleichzeitig, {chance} Chance pro Spiel. Mit Spielpraxis wachsen Leihspieler schneller als in der Akademie.",
              "Loan manager tier {tier}: {n} at once, {chance} chance per game. With game time, loaned players grow faster than in the academy.",
              { tier: ["I", "II", "III"][lm.tier - 1], n: lm.capacity, chance: pct(lm.chance) }
            )
          ),
      v.loans.length
        ? h(
            "div",
            { class: "ya-rows" },
            v.loans.map((l) =>
              h(
                "div",
                { class: "ya-line" },
                h(
                  "div",
                  { class: "ya-line-text" },
                  h("b", null, `${l.name} → ${l.hostName}`),
                  h("span", null, t("bis {date} · {g} Spiele · +{gain}", "until {date} · {g} games · +{gain}", { date: fmtDate(l.endDate), g: l.games, gain: l.gained.toFixed(2) }))
                ),
                h("button", { class: "rlc-btn small", "data-focus-key": "ya/recall/" + l.playerId, disabled: busy, onclick: () => run("recall", { playerId: l.playerId }, () => t("{name} ist zurück", "{name} is back", { name: l.name })) }, t("Zurückholen", "Recall"))
              )
            )
          )
        : lm
          ? h("p", { class: "ya-note" }, t("Niemand verliehen. Wähle unten einen Absolventen.", "Nobody on loan. Pick a graduate below."))
          : null
    );
  }

  // ------------------------------------------------------------------ prospects: master/detail

  function prospects(v) {
    const groups = {
      academy: v.prospects.filter((p) => p.status === "academy"),
      report: v.prospects.filter((p) => p.status === "report"),
      graduates: v.graduates.filter((g) => g.here).reverse(),
    };
    const keyOf = (x) => (x.playerId != null ? "g" + x.playerId : "p" + x.id);
    const listEl = h("div", { class: "ya-list", onscroll: () => (scrollMem[filter] = listEl.scrollTop) });
    const detail = h("div", { class: "ya-detail" });
    const items = [];
    const select = (key) => {
      if (pick === key && detail.firstChild) return;
      pick = key;
      confirm = null;
      for (const b of items) b.classList.toggle("active", b.dataset.key === key);
      detail.textContent = "";
      detail.append(...detailOf(v, groups, key));
      detail.scrollTop = 0;
    };
    const fill = () => {
      listEl.textContent = "";
      items.length = 0;
      const list = groups[filter];
      if (!list.length) {
        listEl.append(h("p", { class: "rlc-empty small ya-empty" }, emptyText()));
        detail.textContent = "";
        pick = null;
        return;
      }
      if (!list.some((x) => keyOf(x) === pick)) pick = keyOf(list[0]);
      for (const x of list) {
        const key = keyOf(x);
        const btn = h(
          "button",
          { class: ["ya-item", key === pick && "active"], "data-key": key, "data-focus-key": "ya/item/" + key, onclick: () => select(key), onfocus: () => select(key) },
          h("div", { class: "ya-item-text" }, h("b", null, x.name), h("span", null, itemLine(x))),
          itemChip(x)
        );
        items.push(btn);
        listEl.append(btn);
      }
      detail.textContent = "";
      detail.append(...detailOf(v, groups, pick));
    };
    const tabs = h(
      "div",
      { class: "ya-pills" },
      [
        ["academy", t("Akademie", "Academy")],
        ["report", t("Berichte", "Reports")],
        ["graduates", t("Absolventen", "Graduates")],
      ].map(([key, label]) =>
        h(
          "button",
          {
            class: ["ya-pill", filter === key && "active"],
            "data-focus-key": "ya/filter/" + key,
            onclick: (ev) => {
              filter = key;
              for (const b of ev.currentTarget.parentNode.children) b.classList.toggle("active", b === ev.currentTarget);
              fill();
              listEl.scrollTop = scrollMem[filter] || 0;
            },
          },
          `${label} · ${groups[key].length}`
        )
      )
    );
    fill();
    return h("div", { class: "ya-prospects" }, tabs, h("div", { class: "ya-split" }, listEl, detail));
  }

  function emptyText() {
    if (filter === "report") return t("Keine offenen Berichte. Starte oben eine Talentsuche.", "No open reports. Start a talent search above.");
    if (filter === "graduates") return t("Noch keine Absolventen im Kader.", "No graduates in the squad yet.");
    return t("Die Akademie ist leer. Nimm Talente aus den Berichten auf.", "The academy is empty. Take prospects from the reports.");
  }
  function itemLine(x) {
    if (x.playerId != null) return x.loan ? t("Verliehen an {club}", "On loan at {club}", { club: x.loan.hostName }) : t("{age} Jahre · Rating {r}", "Age {age} · rating {r}", { age: x.age, r: fmtRating(x.rating) });
    if (x.status === "report") return t("{age} Jahre · Rating {a}–{b}", "Age {age} · rating {a}–{b}", { age: x.age, a: x.ratingLo, b: x.ratingHi });
    return t("{age} Jahre · Rating {r}", "Age {age} · rating {r}", { age: x.age, r: fmtRating(x.rating) });
  }
  function itemChip(x) {
    if (x.playerId != null) return x.loan ? h("span", { class: "rlc-chip warn" }, t("Leihe", "Loan")) : h("span", { class: "rlc-chip ok" }, t("Profi", "Pro"));
    return h("span", { class: "rlc-chip gold" }, `${x.estLo}–${x.estHi}`);
  }

  function detailOf(v, groups, key) {
    if (!key) return [];
    if (key[0] === "g") {
      const g = groups.graduates.find((x) => "g" + x.playerId === key);
      return g ? graduateDetail(v, g) : [];
    }
    const p = v.prospects.find((x) => "p" + x.id === key);
    if (!p) return [];
    const rows = [];
    const row = (k, val) => rows.push(h("dt", null, k), h("dd", null, val));
    row(t("Alter", "Age"), t("{n} Jahre · verlässt die Akademie mit {max}", "{n} · leaves the academy at {max}", { n: p.age, max: v.leaveAge }));
    if (p.nation) row(t("Nation", "Nation"), String(p.nation));
    row(t("Rating", "Rating"), p.status === "report" ? `${p.ratingLo}–${p.ratingHi}` : fmtRating(p.rating));
    row(t("Potenzial (Schätzung)", "Potential (estimate)"), `${p.estLo}–${p.estHi}`);
    row(t("Gefunden von", "Found by"), `${p.scoutName || "–"} · ${fmtDate(p.foundOn)}`);
    if (p.status === "academy") {
      row(t("In der Akademie", "In the academy"), t("{n} Wochen · seit {date}", "{n} weeks · since {date}", { n: p.week || 0, date: fmtDate(p.joinedOn) }));
      row(t("Fortschritt", "Progress"), `+${(p.gained || 0).toFixed(2)}` + (p.lastGain ? t(" · letzte Woche +{g}", " · last week +{g}", { g: p.lastGain.toFixed(2) }) : ""));
    }
    if (p.expectedWeek != null) {
      row(
        t("Erwartet", "Expected"),
        t("im Schnitt +{m} pro Monat · +{s} in einem halben Jahr", "about +{m} a month · +{s} in half a year", { m: (p.expectedWeek * 4).toFixed(2), s: (p.expectedWeek * 26).toFixed(1) })
      );
    }
    if (p.status === "academy") {
      if (p.wage != null) row(t("Lohn als Profi", "Wage as a pro"), money(p.wage));
    } else if (v.upkeep) row(t("Kosten in der Akademie", "Cost in the academy"), t("{money} pro Woche", "{money} a week", { money: money(v.upkeep.perProspect) }));
    const out = [
      h("div", { class: "ya-head" }, h("div", { class: "ya-head-text" }, h("h2", null, p.name), h("span", null, p.status === "report" ? t("Scout-Bericht", "Scout report") : t("In der Akademie", "In the academy")))),
      h("dl", { class: "rlc-kv ya-kv" }, rows),
    ];
    const act = h("div", { class: "ya-act" });
    if (p.status === "report") {
      const full = groups.academy.length >= v.places;
      act.append(
        h("button", { class: ["rlc-btn", !full && "gold"], "data-focus-key": "ya/enroll/" + p.id, disabled: busy || full, onclick: () => run("enroll", { id: p.id }, () => t("{name} ist in der Akademie", "{name} joined the academy", { name: p.name }), moveOn(groups.report, key, "ya/enroll")) }, full ? t("Akademie voll", "Academy full") : t("Aufnehmen", "Take in")),
        h("button", { class: "rlc-btn", "data-focus-key": "ya/reject/" + p.id, disabled: busy, onclick: () => run("release", { id: p.id }, () => t("Bericht abgelegt", "Report dismissed"), moveOn(groups.report, key, "ya/reject")) }, t("Ablehnen", "Dismiss"))
      );
    } else {
      const full = v.squad >= v.rosterMax;
      const sure = confirm === "rel" + p.id;
      act.append(
        h("button", { class: ["rlc-btn", !full && "gold"], "data-focus-key": "ya/sign/" + p.id, disabled: busy || full, onclick: () => run("sign", { id: p.id }, (r) => t("{name} hat einen Profivertrag", "{name} signed a pro contract", { name: r.name }), moveOn(groups.academy, key, "ya/sign")) }, full ? t("Kader voll", "Squad full") : t("Profivertrag", "Pro contract")),
        h(
          "button",
          {
            class: ["rlc-btn", sure && "ya-danger"],
            "data-focus-key": "ya/release/" + p.id,
            disabled: busy,
            onclick: (ev) => {
              if (!sure && confirm !== "rel" + p.id) {
                confirm = "rel" + p.id;
                ev.currentTarget.classList.add("ya-danger");
                ev.currentTarget.textContent = t("Wirklich entlassen?", "Really release?");
                return;
              }
              run("release", { id: p.id }, () => t("{name} hat die Akademie verlassen", "{name} left the academy", { name: p.name }), moveOn(groups.academy, key, "ya/release"));
            },
          },
          sure ? t("Wirklich entlassen?", "Really release?") : t("Entlassen", "Release")
        )
      );
    }
    out.push(act);
    return out;
  }

  function graduateDetail(v, g) {
    const rows = [];
    const row = (k, val) => rows.push(h("dt", null, k), h("dd", null, val));
    row(t("Alter", "Age"), String(g.age));
    row(t("Rating", "Rating"), `${fmtRating(g.rating)} · ${t("aus der Akademie mit {r}", "left the academy at {r}", { r: fmtRating(g.fromRating) })}`);
    if (g.wage != null) row(t("Lohn", "Wage"), money(g.wage));
    row(t("Profi seit", "Pro since"), fmtDate(g.signedOn));
    const out = [h("div", { class: "ya-head" }, h("div", { class: "ya-head-text" }, h("h2", null, g.name), h("span", null, t("Absolvent", "Graduate")))), h("dl", { class: "rlc-kv ya-kv" }, rows)];
    out.push(h("div", { class: "rlc-section-title" }, t("Leihe", "Loan")));
    if (g.loan) {
      const l = g.loan;
      out.push(
        h(
          "dl",
          { class: "rlc-kv ya-kv" },
          h("dt", null, t("Club", "Club")),
          h("dd", null, `${l.hostName} · ${ctx.t((v.loans.find((x) => x.playerId === l.playerId) || {}).playtimeName || { de: "", en: "" })}`),
          h("dt", null, t("Zeitraum", "Period")),
          h("dd", null, `${fmtDate(l.startDate)} – ${fmtDate(l.endDate)}`),
          h("dt", null, t("Spiele", "Games")),
          h("dd", null, t("{g} · {w} Siege", "{g} · {w} wins", { g: l.games, w: l.wins })),
          h("dt", null, t("Entwicklung", "Development")),
          h("dd", null, "+" + l.gained.toFixed(2))
        ),
        h("div", { class: "ya-act" }, h("button", { class: "rlc-btn", "data-focus-key": "ya/recall/" + g.playerId, disabled: busy, onclick: () => run("recall", { playerId: g.playerId }, () => t("{name} ist zurück", "{name} is back", { name: g.name })) }, t("Zurückholen", "Recall")))
      );
    } else if (!g.canLoan) {
      out.push(h("p", { class: "ya-note" }, g.loanBlock || t("Gerade keine Leihe möglich.", "No loan possible right now.")));
    } else {
      out.push(
        h(
          "p",
          { class: "ya-note" },
          t(
            "Angebote dieser Woche. Er bleibt bei dir unter Vertrag, fehlt aber im Kader. Er entwickelt sich jede Woche mit Spielpraxis und dazu mit jedem Spiel des Gastclubs, schneller als in der Akademie.",
            "This week's offers. He stays under contract with you but is out of the squad. He develops every week with game time and with every game of the host club, faster than in the academy."
          )
        ),
        h(
          "div",
          { class: "ya-rows" },
          g.offers.map((o) =>
            h(
              "div",
              { class: "ya-line" },
              h("div", { class: "ya-line-text" }, h("b", null, o.hostName), h(
                  "span",
                  null,
                  t("{w} Wochen · {role} · {g} Spiele geplant · erwartet +{exp}", "{w} weeks · {role} · {g} games scheduled · expected +{exp}", {
                    w: o.weeks,
                    role: ctx.t(o.playtimeName),
                    g: o.games || 0,
                    exp: (o.expected || 0).toFixed(2),
                  })
                )
              ),
              h("button", { class: "rlc-btn small gold", "data-focus-key": `ya/loan/${g.playerId}/${o.hostId}`, disabled: busy, onclick: () => run("loan", { playerId: g.playerId, hostId: o.hostId, weeks: o.weeks }, () => t("{name} geht für {w} Wochen zu {club}", "{name} joins {club} for {w} weeks", { name: g.name, w: o.weeks, club: o.hostName })) }, t("Verleihen", "Loan out"))
            )
          )
        )
      );
    }
    const past = v.history.filter((x) => x.name === g.name);
    if (past.length) {
      out.push(
        h("div", { class: "rlc-section-title" }, t("Frühere Leihen", "Past loans")),
        h("div", { class: "ya-rows" }, past.map((x) => h("div", { class: "ya-line" }, h("div", { class: "ya-line-text" }, h("b", null, x.hostName), h("span", null, `${fmtDate(x.startDate)} – ${fmtDate(x.endDate)} · ${t("{g} Spiele", "{g} games", { g: x.games })} · ${x.from.toFixed(2)} → ${x.to.toFixed(2)}`)))))
      );
    }
    return out;
  }

  // ------------------------------------------------------------------ helpers

  function tile(label, value, sub) {
    return h("div", { class: "ya-tile" }, h("span", { class: "ya-k" }, label), h("b", { class: "num" }, value), sub ? h("span", { class: "ya-sub" }, sub) : null);
  }
  const pct = (x) => Math.round((x || 0) * 100) + " %";
  const fmtRating = (r) => (r == null ? "–" : Number(r).toFixed(2));
  function money(v) {
    return ctx.ui.money(v || 0);
  }
  function fmtDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
    if (!m) return iso || "–";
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
.ya-note { color: var(--rlc-text-dim); font-size: 13.5px; line-height: 1.45; }
.ya-top { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; margin-bottom: 18px; }
.ya-tile { display: flex; flex-direction: column; gap: 4px; min-width: 0; padding: 14px 18px; border-radius: 14px; background: var(--rlc-surface); border: 1px solid var(--rlc-line); }
.ya-tile b { font-size: 24px; font-weight: 650; line-height: 1.1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ya-k { color: var(--rlc-text-faint); font-size: 11.5px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
.ya-sub { color: var(--rlc-text-dim); font-size: 12.5px; }

.ya-build { display: flex; gap: 22px; align-items: flex-start; max-width: 980px; }
.ya-build-text { flex: 1; min-width: 0; }
.ya-build-text h2 { margin: 2px 0 8px; font-size: 24px; font-weight: 750; }
.ya-build-text p { margin: 0 0 14px; color: #c4c7cf; font-size: 14px; line-height: 1.5; }
.ya-head-icon { width: 58px; height: 58px; display: grid; place-items: center; border-radius: 14px; color: var(--rlc-gold); background: rgba(229,180,83,.08); border: 1px solid rgba(229,180,83,.22); flex: none; }

.ya-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-bottom: 18px; }
.ya-card { display: flex; flex-direction: column; gap: 10px; min-width: 0; padding: 4px 18px 16px; border-radius: 14px; background: var(--rlc-surface); border: 1px solid var(--rlc-line); }
.ya-card > .rlc-btn { align-self: flex-start; }
.ya-card .ya-note { margin: 0; }
.ya-kv { grid-template-columns: minmax(150px, 210px) 1fr; font-size: 13.5px; }

.ya-pills { display: flex; flex-wrap: wrap; gap: 8px; }
.ya-pill { padding: 7px 14px; border-radius: 999px; border: 1px solid var(--rlc-line-2); background: transparent; color: var(--rlc-text-dim); font-size: 13px; font-weight: 600; }
.ya-pill:hover { color: var(--rlc-text); }
.ya-pill.active { border-color: rgba(229,180,83,.7); color: var(--rlc-gold); background: rgba(229,180,83,.08); }

.ya-rows { display: flex; flex-direction: column; max-height: 220px; overflow: auto; }
.ya-line { display: flex; align-items: center; gap: 10px; padding: 9px 0; border-top: 1px solid var(--rlc-line); }
.ya-line:first-child { border-top: 0; }
.ya-line-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ya-line-text b { font-weight: 600; font-size: 14px; }
.ya-line-text span { color: var(--rlc-text-dim); font-size: 12.5px; }

.ya-prospects { display: flex; flex-direction: column; gap: 12px; }
.ya-split { display: grid; grid-template-columns: minmax(260px, 360px) minmax(0, 1fr); gap: 18px; height: 460px; }
.ya-list, .ya-detail { min-height: 0; overflow: auto; }
.ya-list { display: flex; flex-direction: column; gap: 8px; padding: 2px 6px 2px 2px; }
.ya-detail { padding: 4px 22px 22px; border-radius: var(--rlc-radius); background: var(--rlc-surface); border: 1px solid var(--rlc-line); }
.ya-list::-webkit-scrollbar, .ya-detail::-webkit-scrollbar, .ya-rows::-webkit-scrollbar { width: 8px; }
.ya-list::-webkit-scrollbar-thumb, .ya-detail::-webkit-scrollbar-thumb, .ya-rows::-webkit-scrollbar-thumb { background: rgba(255,255,255,.1); border-radius: 4px; }

.ya-item { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; border-radius: 12px; text-align: left; border: 1px solid var(--rlc-line); background: rgba(21,24,30,.72); color: var(--rlc-text); }
.ya-item:hover { background: rgba(255,255,255,.05); }
.ya-item.active { border-color: rgba(229,180,83,.55); background: linear-gradient(90deg, rgba(229,180,83,.13), rgba(229,180,83,.02)); }
.ya-item-text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.ya-item-text b { font-size: 15px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ya-item-text span { font-size: 12.5px; color: var(--rlc-text-dim); }

.ya-head { display: flex; align-items: center; gap: 16px; padding: 18px 0 8px; }
.ya-head-text { flex: 1; min-width: 0; }
.ya-head-text h2 { margin: 0; font-size: 24px; font-weight: 750; }
.ya-head-text span { color: var(--rlc-text-dim); font-size: 13.5px; }
.ya-act { margin-top: 18px; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.ya-card .ya-act-tight { margin-top: 2px; gap: 10px; }
.rlc-btn.ya-danger { border-color: rgba(232,102,95,.6); color: var(--rlc-bad); }
.ya-root .rlc-btn[disabled] { opacity: .5; cursor: default; }
@media (max-width: 1250px) { .ya-cards { grid-template-columns: 1fr; } .ya-top { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
`;
