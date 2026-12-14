// @ts-check
"use strict";

/**
 * Squad cards (window): Team -> Squad -> "Line up" with player cards in the style of a trading card.
 *
 *   hub:squadPitchHtml   the pitch: our arena floor, chemistry links between the starters, fixed card slots
 *   hub:playerCardHtml   inside the pitch only: the starters as big cards, the bench as compact cards. The game's
 *                        own card element stays (data-pid, data-action, draggable), so clicks, drag and drop and
 *                        the controller work as before; only what is inside changes.
 *   hub:sideTileHtml     the club tile beside the squad becomes "Match strength" (the next opponent, both
 *                        line-ups' strength and what moves ours); the club / national team switch stays in it
 *   hub:squadMoraleHtml  the squad's chemistry next to its morale
 *
 * The game's player data (rating, form, morale, playstyle, nation, photo) comes from the game window; tiers,
 * chemistry, condition and the match strength from our main part (ctx.snapshot()).
 */
/** @param {any} ctx */
module.exports = function activate(ctx) {
  const L = (/** @type {string} */ de, /** @type {string} */ en) => ({ de, en });
  const t = (/** @type {any} */ x, /** @type {any} */ v) => ctx.t(x, v);
  const esc = (/** @type {any} */ v) =>
    String(v == null ? "" : v).replace(/[&<>"']/g, (ch) => /** @type {any} */ ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
  const num = (/** @type {any} */ v) => typeof v === "number" && isFinite(v);
  const game = (/** @type {string} */ name) => (ctx.game.has(name) ? ctx.game.get(name) : null);
  const call = (/** @type {string} */ name, /** @type {any[]} */ ...args) => {
    const f = game(name);
    if (typeof f !== "function") return null;
    try {
      return f(...args);
    } catch (e) {
      warnOnce(name, e);
      return null;
    }
  };
  const warned = new Set();
  function warnOnce(/** @type {string} */ what, /** @type {any} */ e) {
    if (warned.has(what)) return;
    warned.add(what);
    ctx.log.warn(`${what}: ${(e && e.message) || e}`);
  }
  const view = () => {
    const v = ctx.snapshot();
    return v && v.on ? v : null;
  };
  const enabled = () => ctx.settings.get("enabled") !== false;
  const chemLinks = () => ctx.settings.get("chemLinks") !== false;
  const matchTile = () => ctx.settings.get("matchTile") !== false;

  // our pictures, for the styles in the game window
  const root = document.documentElement;
  for (const [k, f] of [
    ["pro", "card-pro.webp"],
    ["elite", "card-elite.webp"],
    ["signature", "card-signature.webp"],
    ["arena", "arena.webp"],
  ])
    root.style.setProperty(`--sc-img-${k}`, `url("${ctx.asset("img/" + f)}")`);

  // ------------------------------------------------------------------ texts

  const TIER = { pro: "PRO", elite: "ELITE", signature: "SIGNATURE" };
  const WHY = /** @type {Record<string, any>} */ ({
    form: L("In Form: {n} Siege mehr als Niederlagen zuletzt", "In form: {n} more wins than losses lately"),
    major_champion: L("Major-Sieger dieser Saison", "Major champion this season"),
    worlds_champion: L("Weltmeister dieser Saison", "World champion this season"),
    season_champion: L("Saisonsieger", "Season champion"),
    solo_champion: L("1v1-Champion dieser Saison", "1v1 champion this season"),
    "award:mvp": L("Event-MVP dieser Saison", "Event MVP this season"),
  });
  const MORALE = /** @type {Record<string, any>} */ ({
    happy: L("Glücklich", "Happy"),
    settled: L("Zufrieden", "Settled"),
    restless: L("Unruhig", "Restless"),
    angry: L("Verärgert", "Angry"),
    wantsout: L("Will weg", "Wants out"),
  });
  const moraleKey = (/** @type {number} */ m) => (m >= 70 ? "happy" : m >= 55 ? "settled" : m >= 40 ? "restless" : m >= 25 ? "angry" : "wantsout");
  const STYLE_CODE = /** @type {Record<string, string>} */ ({ bruiser: "BRU", relentless: "REL", tiki_taka: "TIK", anticipate: "ANT", technical: "TEC", trickster: "TRI" });
  const CHEM = /** @type {Record<string, any>} */ ({
    close: L("Eng", "Close"),
    good: L("Gut", "Good"),
    neutral: L("Neutral", "Neutral"),
    tense: L("Angespannt", "Tense"),
    broken: L("Zerrüttet", "Broken"),
  });
  const chemTier = (/** @type {number} */ c) => (c >= 50 ? "close" : c >= 20 ? "good" : c > -20 ? "neutral" : c > -50 ? "tense" : "broken");
  const signed = (/** @type {number} */ n, /** @type {number} */ d = 0) => {
    const v = Math.round((Number(n) || 0) * 10 ** d) / 10 ** d;
    return (v > 0 ? "+" : v < 0 ? "−" : "±") + Math.abs(v).toFixed(d);
  };

  // ------------------------------------------------------------------ one player's card data

  /** everything a card shows, from the game window and our snapshot */
  function cardData(/** @type {any} */ pid) {
    const p = call("playerById", pid);
    if (!p) return null;
    const v = view();
    const s = (v && v.players && v.players[pid]) || null;
    const S = ctx.game.snapshot() || {};
    const flag = (S.morale || {})[pid] || null;
    const form = s ? s.form : Number(p.form) || 0;
    const morale = s && num(s.morale) ? s.morale : num(p.morale) ? p.morale : null;
    const isUser = !!p.isUser || (v && v.userId === pid);
    const tier = s ? s.tier : form >= 3 ? "elite" : "pro";
    const team = call("teamById", p.teamId);
    const nation = call("nationOf", pid);
    const styles = call("playstylesOf", pid);
    const styleNames = styles ? [call("playstyleName", styles.main) + (styles.plus ? "+" : "")].concat((styles.extra || []).map((/** @type {any} */ x) => call("playstyleName", x))).filter(Boolean) : [];
    const viewOf = call("viewOf", pid) || {};
    return {
      pid,
      p,
      isUser,
      tier,
      why: s ? s.why : tier === "elite" ? "form" : null,
      pro: s ? !!s.pro : !!team && !p.freeAgent,
      form,
      morale,
      moraleLabel: morale != null ? t(MORALE[moraleKey(morale)]) : "",
      moraleKey: flag && flag.key ? flag.key : morale != null ? moraleKey(morale) : "settled",
      chem: s ? s.chem : null,
      stats: s && s.stats ? s.stats : null,
      cond: s ? s.cond : null,
      team,
      nation,
      style: styles ? (STYLE_CODE[styles.main] || String(styles.main).slice(0, 3).toUpperCase()) + (styles.plus ? "+" : "") : null,
      styleNames,
      rating: isUser || viewOf.ratingKnown !== false ? p.rating : "?",
      absent: !!viewOf.absent,
      absence: viewOf.absent ? { reason: viewOf.absenceReason, days: viewOf.absenceDaysLeft } : null,
    };
  }

  const COLOR = /^#[0-9a-f]{3}([0-9a-f]{3})?$/i;
  /**
   * no photo: a drawn avatar in the club's colours, the player's initials and the club's crest. A national team or
   * no club: graphite.
   */
  function avatarHtml(/** @type {any} */ d, /** @type {string} */ cls) {
    const colors = d.team && !d.team.national && Array.isArray(d.team.colors) ? d.team.colors.filter((/** @type {any} */ c) => COLOR.test(String(c))) : [];
    const c1 = colors[0] || "#4a505c";
    const c2 = colors[1] && colors[1] !== c1 ? colors[1] : "#101216";
    const crest = d.team ? String(call("crest", d.team, "club") || "") : "";
    return (
      `<div class="${cls} sc-avatar" style="--sc-av1:${c1};--sc-av2:${c2}">` +
      `<div class="sc-av-disc"><span>${esc(call("initials", d.p.name) || String(d.p.name || "?").slice(0, 2).toUpperCase())}</span>` +
      (crest ? `<i class="sc-av-crest">${crest}</i>` : "") +
      `</div></div>`
    );
  }

  /** the portrait: the game's photo (with player-photos: also an own or pack photo) or the user's avatar, else a drawn avatar */
  function portraitHtml(/** @type {any} */ d, /** @type {string} */ cls) {
    const face = String(call("faceHtml", d.p.name, d.pid, "") || "");
    const m = /<img src="([^"]+)"(?:[^>]*style="object-position:([^"]+)")?/.exec(face);
    if (m && /has-photo/.test(face)) {
      const logo = d.isUser; // the user's avatar is often a logo: show it whole
      return `<div class="${cls} sc-photo${logo ? " sc-logo" : ""}"><img src="${m[1]}" alt=""${m[2] ? ` style="object-position:${esc(m[2])}"` : ""}></div>`;
    }
    return avatarHtml(d, cls);
  }

  const CHECK =
    '<svg class="sc-check" viewBox="0 0 24 24" aria-hidden="true"><path class="sc-check-bg" d="M12 1.6l2.5 1.9 3.1-.3 1 3 2.6 1.7-.8 3 1.4 2.8-2.3 2.1-.1 3.1-3.1.6-1.7 2.6-3-.9-2.8 1.4-2.1-2.3-3.1-.1-.6-3.1-2.6-1.7.9-3L.9 9.5l2.3-2.1.1-3.1 3.1-.6L8.1 1.1l3 .9z"/><path class="sc-check-tick" d="M7.4 12.3l3 3 6.2-6.4" fill="none"/></svg>';

  /** a round gauge: the value in the middle, the ring fills up */
  function gauge(/** @type {string} */ kind, /** @type {any} */ d, /** @type {boolean} */ mini) {
    const isForm = kind === "form";
    const value = isForm ? d.form : d.morale;
    const has = value != null;
    const fill = !has ? 0 : isForm ? Math.max(0, Math.min(1, (value + 5) / 10)) : Math.max(0, Math.min(1, value / 100));
    const tone = !has ? "ok" : isForm ? (value >= 1 ? "good" : value <= -2 ? "bad" : "ok") : value >= 55 ? "good" : value < 40 ? "bad" : "ok";
    const C = 2 * Math.PI * 16;
    const text = !has ? "–" : isForm ? signed(value) : String(Math.round(value));
    const label = isForm ? t(L("Form", "Form")) : t(L("Moral", "Morale"));
    const effect = isForm ? (has ? signed(value) : "±0") : has ? signed(moraleMod(value)) : "±0";
    const sub = isForm ? (value >= 3 ? t(L("Heiss", "Hot")) : value <= -3 ? t(L("Kalt", "Cold")) : value > 0 ? t(L("Steigend", "Rising")) : value < 0 ? t(L("Fallend", "Falling")) : t(L("Normal", "Steady"))) : d.moraleLabel;
    const title = isForm
      ? t(L("Form {v} (−5 bis +5, +1 pro Sieg, −1 pro Niederlage): {e} Rating im Match", "Form {v} (−5 to +5, +1 a win, −1 a loss): {e} rating in a match"), { v: text, e: effect })
      : t(L("Moral {v} von 100 ({l}): {e} Rating im Match", "Morale {v} of 100 ({l}): {e} rating in a match"), { v: text, l: d.moraleLabel, e: effect });
    return (
      `<div class="sc-gauge sc-${tone}${mini ? " sc-gauge-mini" : ""}" title="${esc(title)}">` +
      `<svg viewBox="0 0 40 40" aria-hidden="true"><circle class="sc-ring-bg" cx="20" cy="20" r="16"/>` +
      `<circle class="sc-ring" cx="20" cy="20" r="16" stroke-dasharray="${(fill * C).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 20 20)"/></svg>` +
      `<b>${esc(text)}</b>` +
      (mini ? "" : `<span class="sc-gauge-k">${esc(label)}</span><span class="sc-gauge-s">${esc(sub)}</span>`) +
      `</div>`
    );
  }
  const moraleMod = (/** @type {number} */ m) => (m >= 80 ? 2 : m >= 65 ? 1 : m >= 45 ? 0 : m >= 30 ? -2 : -4);

  function tierTitle(/** @type {any} */ d) {
    const why = d.why && WHY[d.why] ? t(WHY[d.why], { n: d.form }) : "";
    const rule =
      d.tier === "signature"
        ? t(L("SIGNATURE: eine Auszeichnung oder ein grosser Titel (Major, WM, 1v1) in dieser Saison", "SIGNATURE: an award or a big title (Major, Worlds, 1v1) this season"))
        : d.tier === "elite"
          ? t(L("ELITE: Form +3 oder besser", "ELITE: form +3 or better"))
          : t(L("PRO: ELITE ab Form +3, SIGNATURE mit einer Auszeichnung oder einem grossen Titel dieser Saison", "PRO: ELITE from form +3, SIGNATURE with an award or a big title this season"));
    return why ? `${why} · ${rule}` : rule;
  }

  /** the club crest and the nation's flag, in one box */
  function sideBox(/** @type {any} */ d) {
    const crest = d.team ? String(call("crest", d.team, "club") || "") : "";
    const flag = d.nation ? String(call("flagHtml", d.nation, "sc-flag-img") || "") : "";
    const nation = d.nation ? String(call("nationText", d.nation) || d.nation) : "";
    return (
      `<div class="sc-side">` +
      (crest ? `<div class="sc-crest" title="${esc(d.team.name)}">${crest}</div>` : "") +
      (flag ? `<div class="sc-flag" title="${esc(nation)}">${flag}</div>` : "") +
      `</div>`
    );
  }

  function attrsOf(/** @type {string} */ html) {
    const tpl = document.createElement("template");
    tpl.innerHTML = html;
    const el = tpl.content.firstElementChild;
    return el;
  }

  const STAT = /** @type {Record<string, any>} */ ({
    sho: { k: L("SCH", "SHO"), name: L("Schuss", "Shooting"), how: L("Tore pro Spiel und Tore pro Schuss", "goals per game and goals per shot") },
    pas: { k: L("PAS", "PAS"), name: L("Passen", "Passing"), how: L("Vorlagen pro Spiel", "assists per game") },
    def: { k: L("DEF", "DEF"), name: L("Defensive", "Defence"), how: L("Paraden pro Spiel", "saves per game") },
  });

  /** the season's numbers, for a tooltip */
  function seasonLine(/** @type {any} */ d) {
    const s = d.p.season || {};
    return t(L("Saison: {g} Spiele, {go} Tore, {a} Vorlagen, {sv} Paraden, {m} MVP", "Season: {g} games, {go} goals, {a} assists, {sv} saves, {m} MVP"), {
      g: s.games || 0,
      go: s.goals || 0,
      a: s.assists || 0,
      sv: s.saves || 0,
      m: s.mvps || 0,
    });
  }

  /** the tooltip of one card stat */
  function statTitle(/** @type {any} */ d, /** @type {string} */ k) {
    const st = d.stats;
    const head = t(L("{name} {v}: aus {how}, im Vergleich mit der ganzen Liga", "{name} {v}: from {how}, ranked against the whole league"), {
      name: t(STAT[k].name),
      v: st[k],
      how: t(STAT[k].how),
    });
    const est = !st.est
      ? ""
      : st.games > 0
        ? " · " + t(L("Geschätzt: erst {n} Spiele, darum zum Teil aus dem Rating", "Estimated: only {n} games, so partly from the rating"), { n: st.games })
        : " · " + t(L("Geschätzt: noch keine Spiele, darum aus dem Rating", "Estimated: no games yet, so from the rating"));
    return head + est + " · " + seasonLine(d);
  }

  /** SHO / PAS / DEF: on the big card in a row, on a bench card compact */
  function statsHtml(/** @type {any} */ d, /** @type {boolean} */ mini) {
    if (!d.stats) return mini ? "" : `<div class="sc-foot sc-foot-season" title="${esc(seasonLine(d))}">${esc(seasonLine(d))}</div>`;
    const cells = ["sho", "pas", "def"]
      .map((k) => `<span class="sc-stat${d.stats.est ? " sc-est" : ""}" title="${esc(statTitle(d, k))}"><b>${esc(d.stats[k])}</b><i>${esc(t(STAT[k].k))}</i></span>`)
      .join("");
    return mini ? `<div class="sc-mini-stats">${cells}</div>` : `<div class="sc-foot">${cells}</div>`;
  }

  /** the big card of a starter */
  function bigCard(/** @type {HTMLElement} */ el, /** @type {any} */ d) {
    const out = el.querySelector(".pc-out");
    el.classList.add("sc-card", `sc-${d.tier}`);
    if (d.isUser) el.classList.add("sc-me");
    if (d.form <= -3) el.classList.add("sc-cold");
    el.setAttribute("data-sc-tier", d.tier);
    el.innerHTML =
      `<div class="sc-art"></div>` +
      portraitHtml(d, "sc-face") +
      `<div class="sc-shade"></div>` +
      `<div class="sc-ovr"><b>${esc(d.rating)}</b>` +
      (d.isUser
        ? `<span class="sc-style sc-you">${esc(t(L("DU", "YOU")))}</span>`
        : d.style
          ? `<span class="sc-style" title="${esc(t(L("Spielstil: {s} (welcher Bot ihn spielt)", "Playstyle: {s} (the bot that plays him)"), { s: d.styleNames.join(" · ") }))}">${esc(d.style)}</span>`
          : "") +
      `</div>` +
      sideBox(d) +
      `<div class="sc-brand" aria-hidden="true">BHUB</div>` +
      `<div class="sc-name"><span>${esc(d.p.name)}</span>${d.pro ? `<span title="${esc(t(L("Profi mit Vertrag bei {c}", "Pro under contract with {c}"), { c: d.team ? d.team.name : "" }))}">${CHECK}</span>` : ""}</div>` +
      `<div class="sc-meta"><span>${esc(t(L("{n} Jahre", "{n} years"), { n: d.p.age }))}</span><i></i><b class="sc-tiername" title="${esc(tierTitle(d))}">${TIER[/** @type {"pro"} */ (d.tier)] || "PRO"}</b></div>` +
      `<div class="sc-gauges">${gauge("form", d, false)}<i></i>${gauge("morale", d, false)}</div>` +
      statsHtml(d, false) +
      (out ? out.outerHTML : "");
    return el.outerHTML;
  }

  /** the compact card of a substitute */
  function miniCard(/** @type {HTMLElement} */ el, /** @type {any} */ d, /** @type {number|null} */ weakest) {
    const out = el.querySelector(".pc-out");
    const pushing = weakest != null && !d.isUser && num(d.p.rating) && d.p.rating >= weakest - 2 && !d.absent;
    el.classList.add("sc-mini", `sc-${d.tier}`);
    if (d.isUser) el.classList.add("sc-me");
    if (d.form <= -3) el.classList.add("sc-cold");
    el.innerHTML =
      `<div class="sc-mini-ovr" title="${esc(tierTitle(d))}"><b>${esc(d.rating)}</b><span>${esc(d.isUser ? t(L("DU", "YOU")) : d.style || "")}</span></div>` +
      portraitHtml(d, "sc-mini-face") +
      `<div class="sc-mini-main"><div class="sc-mini-name"><span>${esc(d.p.name)}</span>${d.pro ? CHECK : ""}</div>` +
      `<div class="sc-mini-sub">${d.nation ? String(call("flagHtml", d.nation, "sc-flag-img") || "") : ""}<span>${esc(t(L("{n} J.", "{n}y"), { n: d.p.age }))}</span>` +
      (pushing ? `<span class="sc-push" title="${esc(t(L("Höchstens 2 Punkte hinter dem schwächsten Starter", "At most 2 points behind the weakest starter")))}">${esc(t(L("Drängt", "Pushing")))}</span>` : "") +
      `</div></div>` +
      `<div class="sc-mini-gauges">${gauge("form", d, true)}${gauge("morale", d, true)}</div>` +
      statsHtml(d, true) +
      (out ? out.outerHTML : "");
    return el.outerHTML;
  }

  // ------------------------------------------------------------------ the pitch

  /** set while the game draws the squad's pitch: only those cards change */
  let pitch = /** @type {{ starters: any[], weakest: number|null } | null} */ (null);
  /** set while the game draws Team -> Squad (club or national team): the same pitch also sits in other windows */
  let squadPage = 0;

  const SLOT_AT = /** @type {Record<string, [number, number]>} */ ({ "diag-l": [22, 30], "diag-r": [78, 30], back: [50, 68] });

  /** the chemistry links between the starters (the user's links are solid: they move the bots) */
  function linksHtml(/** @type {any[]} */ slots) {
    const v = view();
    if (!v || !v.pairs || !chemLinks()) return "";
    const lines = [];
    const tags = [];
    for (let i = 0; i < slots.length; i++) {
      for (let j = i + 1; j < slots.length; j++) {
        const a = slots[i];
        const b = slots[j];
        const key = Number(a.pid) < Number(b.pid) ? `${a.pid}-${b.pid}` : `${b.pid}-${a.pid}`;
        const c = v.pairs[key];
        if (!num(c)) continue;
        const tier = chemTier(c);
        const mine = v.userId != null && (a.pid === v.userId || b.pid === v.userId);
        const [x1, y1] = SLOT_AT[a.key] || [50, 50];
        const [x2, y2] = SLOT_AT[b.key] || [50, 50];
        lines.push(`<line class="sc-link sc-${tier}${mine ? " sc-mine" : ""}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`);
        const title = mine
          ? t(L("Chemie {c} ({w}): wirkt auf den Bot deines Mitspielers", "Chemistry {c} ({w}): changes your mate's bot"), { c: signed(c), w: t(CHEM[tier]) })
          : t(L("Chemie {c} ({w}) zwischen den beiden", "Chemistry {c} ({w}) between the two"), { c: signed(c), w: t(CHEM[tier]) });
        tags.push(`<span class="sc-link-tag sc-${tier}" style="left:${(x1 + x2) / 2}%;top:${(y1 + y2) / 2}%" title="${esc(title)}">${esc(signed(c))}</span>`);
      }
    }
    if (!lines.length) return "";
    return `<svg class="sc-links" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines.join("")}</svg>${tags.join("")}`;
  }

  function hookPitch() {
    for (const page of ["hub:squadHtml", "hub:nationSquadHtml"]) {
      ctx.hooks.around(page, (/** @type {Function} */ next, /** @type {any[]} */ ...args) => {
        squadPage++;
        try {
          return next(...args);
        } finally {
          squadPage--;
        }
      });
    }
    ctx.hooks.around("hub:squadPitchHtml", (/** @type {Function} */ next, /** @type {any} */ team, /** @type {any} */ startIds, /** @type {any[]} */ ...rest) => {
      if (!enabled() || !squadPage) return next(team, startIds, ...rest);
      const ids = Array.isArray(startIds) ? startIds.filter((/** @type {any} */ x) => x != null) : [];
      const ratings = ids.map((/** @type {any} */ id) => (call("playerById", id) || {}).rating).filter(num);
      pitch = { starters: ids, weakest: ratings.length ? Math.min(...ratings) : null };
      let html;
      try {
        html = next(team, startIds, ...rest);
      } finally {
        pitch = null;
      }
      try {
        const el = attrsOf(String(html));
        if (!el) return html;
        el.classList.add("sc-squad");
        const field = el.querySelector(".pitch");
        if (field) {
          field.classList.add("sc-pitch");
          const slots = [...field.querySelectorAll(".slot[data-slot]")]
            .map((s) => ({ key: /** @type {HTMLElement} */ (s).dataset.slot, pid: Number(/** @type {HTMLElement} */ (s.querySelector("[data-pid]") || {}).dataset?.pid) }))
            .filter((s) => Number.isFinite(s.pid));
          const links = linksHtml(slots);
          if (links) field.insertAdjacentHTML("afterbegin", `<div class="sc-link-layer">${links}</div>`);
        }
        return el.outerHTML;
      } catch (e) {
        warnOnce("pitch", e);
        return html;
      }
    });

    ctx.hooks.around("hub:playerCardHtml", (/** @type {Function} */ next, /** @type {any} */ pid, /** @type {any} */ cls, /** @type {any[]} */ ...rest) => {
      const html = next(pid, cls, ...rest);
      if (!pitch || (cls !== "on-pitch" && cls !== "on-bench")) return html;
      try {
        const d = cardData(pid);
        const el = /** @type {HTMLElement|null} */ (attrsOf(String(html)));
        if (!d || !el) return html;
        return cls === "on-pitch" ? bigCard(el, d) : miniCard(el, d, pitch.weakest);
      } catch (e) {
        warnOnce("card", e);
        return html;
      }
    });
  }

  // ------------------------------------------------------------------ the side tile: match strength

  const PARTS = /** @type {[string, any][]} */ ([
    ["form", L("Form", "Form")],
    ["morale", L("Moral", "Morale")],
    ["condition", L("Kondition", "Condition")],
    ["chemistry", L("Chemie", "Chemistry")],
    ["teamMood", L("Teamstimmung", "Team mood")],
    ["other", L("Sonstiges", "Other")],
  ]);

  function matchTileHtml(/** @type {any} */ team, /** @type {any} */ intl) {
    const v = view();
    const m = v && v.match;
    const crest = (/** @type {any} */ tm) => (tm ? String(call("crest", tm, "club") || "") : "");
    const sw = intl
      ? `<button type="button" class="sc-switch" data-action="squad-side">${esc(t(L("Nationalteam zeigen", "Show the national team")))}</button>`
      : "";
    if (!m || !m.us) {
      return `<div class="tile sc-match"><div class="sc-match-k">${esc(t(L("Match-Stärke", "Match strength")))}</div><div class="sc-match-empty">${esc(t(L("Gerade ist kein Match angesetzt.", "No match is scheduled right now.")))}</div>${sw}</div>`;
    }
    const opp = m.opp ? call("teamById", m.opp.id) : null;
    const us = m.us.total;
    const them = m.them ? m.them.total : null;
    const share = them != null ? Math.max(8, Math.min(92, 50 + (us - them) * 6)) : 50;
    const date = String(call("fmtDate", m.date) || m.date || "");
    const head = [t(L("Nächstes Match", "Next match")), date, m.bestOf ? `Bo${m.bestOf}` : ""].filter(Boolean).join(" · ");
    const rows = [`<div class="sc-part base"><span>${esc(t(L("Rating der Starter", "Starters' rating")))}</span><b>${us != null ? m.us.rating.toFixed(1) : "–"}</b></div>`]
      .concat(
        PARTS.filter(([k]) => num(m.us.parts[k]) && (m.us.parts[k] !== 0 || k === "form" || k === "morale")).map(([k, label]) => {
          const val = m.us.parts[k];
          return `<div class="sc-part ${val > 0 ? "up" : val < 0 ? "down" : ""}"><span>${esc(t(label))}</span><b>${esc(signed(val, 1))}</b></div>`;
        })
      )
      .join("");
    return (
      `<div class="tile sc-match">` +
      `<div class="sc-match-k">${esc(head)}</div>` +
      `<div class="sc-vs">` +
      `<div class="sc-vs-team"><div class="sc-vs-crest">${crest(team)}</div><span>${esc(team.abbrev || team.name)}</span><b>${us.toFixed(1)}</b></div>` +
      `<span class="sc-vs-x">vs</span>` +
      `<div class="sc-vs-team"><div class="sc-vs-crest">${crest(opp)}</div><span>${esc(m.opp ? m.opp.abbrev || m.opp.name : "?")}</span><b>${them != null ? them.toFixed(1) : "–"}</b></div>` +
      `</div>` +
      `<div class="sc-bar" title="${esc(t(L("Stärke im Match: Rating + Form + Moral + BoostHub (Kondition, Chemie, Teamstimmung)", "Match strength: rating + form + morale + BoostHub (condition, chemistry, team mood)")))}"><i style="width:${share}%"></i></div>` +
      `<div class="sc-parts">${rows}</div>` +
      `<div class="sc-match-note">${esc(v.userId != null ? t(L("So stark gehen eure Bots ins Match. Dich selbst spielst du: dein Wert zählt nur in simulierten Spielen.", "This is how strong your bots start the match. You play yourself: your own value counts in simulated games only.")) : t(L("So stark geht deine Aufstellung ins Match: Rating, Form, Moral und Kondition.", "This is how strong your line-up starts the match: rating, form, morale and condition.")))}</div>` +
      sw +
      `</div>`
    );
  }

  function hookSide() {
    ctx.hooks.around("hub:sideTileHtml", (/** @type {Function} */ next, /** @type {any} */ team, /** @type {any} */ intl, /** @type {any[]} */ ...rest) => {
      // the national team's view keeps the game's tile (its arrows switch back)
      if (!enabled() || !matchTile() || !view() || (intl && game("squadSide") === "nation") || !team) return next(team, intl, ...rest);
      try {
        return matchTileHtml(team, intl);
      } catch (e) {
        warnOnce("match tile", e);
        return next(team, intl, ...rest);
      }
    });
  }

  function hookMorale() {
    ctx.hooks.around("hub:squadMoraleHtml", (/** @type {Function} */ next, /** @type {any} */ team, /** @type {any[]} */ ...rest) => {
      const html = next(team, ...rest);
      const v = view();
      if (!enabled() || !v || !team || team.id !== v.teamId || v.userId == null) return html;
      try {
        const mates = Object.entries(v.players)
          .filter(([id, x]) => Number(id) !== v.userId && num(/** @type {any} */ (x).chem))
          .map(([, x]) => /** @type {any} */ (x).chem);
        if (!mates.length) return html;
        const avg = mates.reduce((a, b) => a + b, 0) / mates.length;
        const tier = chemTier(avg);
        const chip =
          `<div class="sc-chem-head sc-${tier}" title="${esc(t(L("Durchschnittliche Chemie deiner Mitspieler mit dir", "Your mates' average chemistry with you")))}">` +
          `<span>${esc(t(L("Chemie", "Chemistry")))}</span><b>${esc(signed(avg))}</b><em>${esc(t(CHEM[tier]))}</em></div>`;
        return `<div class="sc-head-meta">${chip}${html || ""}</div>`;
      } catch (e) {
        warnOnce("chemistry head", e);
        return html;
      }
    });
  }

  for (const [name, fn] of /** @type {[string, () => void][]} */ ([
    ["hub:squadPitchHtml", hookPitch],
    ["hub:sideTileHtml", hookSide],
    ["hub:squadMoraleHtml", hookMorale],
  ])) {
    try {
      fn();
    } catch (e) {
      ctx.log.warn(`game window part not found: ${name} (${/** @type {any} */ (e).message})`);
    }
  }

  // draw again when our data or a setting changes while the squad is on screen
  const redraw = () => {
    if (document.querySelector(".squad-pitch")) ctx.game.render();
  };
  ctx.events.on("settings:changed", (/** @type {any} */ d) => {
    if (d && d.owner === ctx.id) redraw();
  });
};
