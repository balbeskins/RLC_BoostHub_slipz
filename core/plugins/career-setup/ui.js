"use strict";

/**
 * Career setup (game window): the game's new-career screens as one guided setup.
 *
 *  - a step bar over every step (Mode, World, Team, Start): where you are, what comes, a click goes back
 *  - on the club step: "Your own team": a name, a tag, two colours and your players (your friends; in a player
 *    career you join them yourself), saved as an org of "My world" (world-plus) and picked at once
 *  - on the start step, under the game's own fields: the career's most important settings (season calendar, money,
 *    start budget, roster lock, match length, human-like bots) and, beside the difficulty, the rank the
 *    opponents play like at that difficulty (bot-tuning's estimate)
 *
 * The game's screens, fields and its start button stay the game's: this only adds to them.
 */

module.exports = function activate(ctx) {
  const { h } = ctx.dom;
  // the language as the window texts have it: ctx.t of a { de, en } pair says which one is used
  const de = () => ctx.t({ de: "de", en: "en" }) === "de";
  const tx = (d, e) => (de() ? d : e);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const get = (n) => (ctx.game.has(n) ? ctx.game.get(n) : undefined);

  // the own-team form lives in an overlay (its own styles: the manifest's go to the game's page)
  ctx.ui.addStyle(`
.rlc-setup-team { display: grid; grid-template-columns: 1fr 120px 140px; gap: 12px; }
.rlc-setup-field { display: flex; flex-direction: column; gap: 6px; font-size: 12px; color: var(--rlc-text-dim, #a3a6ad); font-weight: 700; letter-spacing: .04em; text-transform: uppercase; }
.rlc-setup-colors { display: flex; gap: 8px; }
.rlc-setup-colors input { width: 56px; height: 38px; border: 1px solid var(--rlc-line-1, #2c313a); border-radius: 8px; background: none; padding: 2px; }
.rlc-setup-region { margin: 12px 0 8px; color: var(--rlc-text-dim, #a3a6ad); font-size: 13px; }
.rlc-setup-players { display: flex; flex-direction: column; gap: 8px; }
.rlc-setup-player { display: grid; grid-template-columns: 60px 1fr 180px 34px; align-items: center; gap: 12px; }
.rlc-setup-slot { font-weight: 800; color: var(--rlc-gold-2, #f2cf83); font-size: 13px; }
.rlc-setup-player b { text-align: right; }
.rlc-setup-player input[type=range] { width: 100%; accent-color: #e5b453; }
.rlc-setup-team .rlc-input { width: 100%; }
`);

  // the choices of the start step (sent to main.js with the game's start button)
  const sel = { rlBots: "off", money: "normal", startMoney: 0, rosterLock: false, matchLength: 5, humanBots: true, roadToPro: false };
  let ranks = null; // difficulty id -> { low, mid, high } (rank names)
  let ranksAsked = false;
  function loadRanks() {
    if (ranksAsked) return;
    ranksAsked = true;
    ctx
      .invoke("ranks")
      .then((r) => {
        if (!r || !r.ok) return;
        ranks = {};
        for (const d of r.list || []) ranks[d.id] = d;
        sel.humanBots = r.humanBots !== false;
        if (get("preStep") === "start") ctx.game.render();
      })
      .catch(() => {});
  }
  const rankName = (r) => (r && r.name ? (de() ? r.name.de : r.name.en) : "?");

  // ------------------------------------------------------------------ the step bar

  const STEPS = [
    { id: "mode", steps: ["career", "mode"], label: () => tx("Modus", "Mode") },
    { id: "world", steps: ["world", "worlds"], label: () => tx("Welt", "World") },
    { id: "club", steps: ["club"], label: () => tx("Team", "Team") },
    { id: "start", steps: ["start"], label: () => tx("Start", "Start") },
  ];
  function stepBar() {
    const now = get("preStep");
    const at = STEPS.findIndex((s) => s.steps.includes(now));
    if (at < 0) return null;
    const bar = document.createElement("div");
    bar.className = "rlc-setup-steps";
    STEPS.forEach((s, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "rlc-setup-step" + (i === at ? " on" : i < at ? " done" : "");
      b.innerHTML = `<span class="n">${i < at ? "&#10003;" : i + 1}</span><span class="l">${esc(s.label())}</span>`;
      // back to an earlier step (the game's own state: its back buttons do the same)
      if (i < at) b.addEventListener("click", () => {
        ctx.game.set("preStep", s.steps[s.steps.length - 1] === "worlds" ? "world" : s.steps[s.steps.length - 1]);
        ctx.game.render();
      });
      else b.disabled = true;
      bar.append(b);
      if (i < STEPS.length - 1) {
        const line = document.createElement("i");
        line.className = "rlc-setup-line" + (i < at ? " done" : "");
        bar.append(line);
      }
    });
    return bar;
  }

  // ------------------------------------------------------------------ your own team (the club step)

  function ownTeamButton() {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "rlc-setup-own";
    b.innerHTML = `<span class="plus">+</span><span><b>${esc(tx("Eigenes Team", "Your own team"))}</b><small>${esc(tx("Mit deinen Freunden: Name, Farben, Spieler", "With your friends: name, colours, players"))}</small></span>`;
    b.addEventListener("click", openTeamForm);
    return b;
  }

  function openTeamForm() {
    const region = (get("preRegionNow") && get("preRegionNow")()) || null;
    const player = get("preMode") === "player";
    // a player career: your three friends, you are the fourth (a team has three and a sub); a manager career: three
    // and a sub
    const form = { name: "", tag: "", c1: "#3a7bd5", c2: "#f2c14e", players: [{ name: "", rating: 75 }, { name: "", rating: 75 }, { name: "", rating: 75 }].concat(player ? [] : [{ name: "", rating: 70 }]) };
    const field = (label, input) => h("label", { class: "rlc-setup-field" }, h("span", null, label), input);
    const nameIn = h("input", { class: "rlc-input", maxlength: "32", placeholder: tx("z. B. Nachtschicht", "e.g. Night Shift"), oninput: (e) => (form.name = e.target.value) });
    const tagIn = h("input", { class: "rlc-input", maxlength: "4", placeholder: "NS", oninput: (e) => (form.tag = e.target.value) });
    const c1 = h("input", { type: "color", value: form.c1, oninput: (e) => (form.c1 = e.target.value) });
    const c2 = h("input", { type: "color", value: form.c2, oninput: (e) => (form.c2 = e.target.value) });
    const rows = form.players.map((p, i) => {
      const out = h("b", { class: "num" }, String(p.rating));
      return h(
        "div",
        { class: "rlc-setup-player" },
        h("span", { class: "rlc-setup-slot" }, i < 3 ? String(i + 1) : tx("Ersatz", "Sub")),
        h("input", { class: "rlc-input", maxlength: "24", placeholder: i < 3 ? tx("Spielername", "Player name") : tx("Ersatzspieler (optional)", "Substitute (optional)"), oninput: (e) => (p.name = e.target.value) }),
        h("input", {
          type: "range",
          min: "50",
          max: "95",
          value: String(p.rating),
          oninput: (e) => {
            p.rating = Number(e.target.value);
            out.textContent = String(p.rating);
          },
        }),
        out
      );
    });
    ctx.ui.overlay({
      kind: "wide",
      kicker: tx("Karriere einrichten", "Career setup"),
      title: tx("Dein eigenes Team", "Your own team"),
      text: player
        ? tx("Trag deine drei Freunde ein. Du selbst kommst beim Start als vierter dazu. Heisst ein Freund wie ein Profi, wechselt dieser Profi in dein Team.", "Enter your three friends. You join as the fourth at the start. If a friend has a pro's name, that pro joins your team.")
        : tx("Trag deine Spieler ein: drei und einen Ersatz. Die Stärke zählt für die Simulation und die Bots. Heisst einer wie ein Profi, wechselt dieser Profi in dein Team.", "Enter your players: three and a substitute. The strength counts for the simulation and the bots. If one has a pro's name, that pro joins your team."),
      render(body) {
        body.append(
          h("div", { class: "rlc-setup-team" }, field(tx("Teamname", "Team name"), nameIn), field(tx("Kürzel", "Tag"), tagIn), field(tx("Farben", "Colours"), h("span", { class: "rlc-setup-colors" }, c1, c2))),
          h("div", { class: "rlc-setup-region" }, tx("Region: ", "Region: "), h("b", null, region ? region.name : "?")),
          h("div", { class: "rlc-setup-players" }, rows)
        );
        setTimeout(() => nameIn.focus(), 60);
      },
      buttons: [
        { label: tx("Abbrechen", "Cancel"), value: false },
        {
          label: tx("Team erstellen", "Create team"),
          kind: "gold",
          onClick: () => {
            const players = form.players.filter((p) => p.name.trim());
            if (form.name.trim().length < 2) return ctx.ui.toast(tx("Gib deinem Team einen Namen.", "Give your team a name."), "error"), false;
            if (players.length < 3) return ctx.ui.toast(tx("Ein Team braucht mindestens drei Spieler.", "A team needs at least three players."), "error"), false;
            saveTeam({ name: form.name.trim(), tag: form.tag, region: region ? region.id : "", colors: [form.c1, form.c2], players });
            return true;
          },
        },
      ],
    });
  }

  async function saveTeam(team) {
    let r;
    try {
      r = await ctx.invoke("saveTeam", team);
    } catch (e) {
      r = { ok: false };
    }
    if (!r || r.ok === false) {
      const m = r && r.message ? (de() ? r.message.de : r.message.en) : tx("Das Team konnte nicht erstellt werden.", "The team could not be created.");
      return ctx.ui.toast(m, "error");
    }
    // the clubs again (world-plus puts your org into the new-career world), then yours picked
    ctx.game.set("preRegions", null);
    const load = get("loadPreClubs");
    if (typeof load === "function") await load();
    const regions = get("preRegions") || [];
    for (let ri = 0; ri < regions.length; ri++) {
      const ci = (regions[ri].clubs || []).findIndex((c) => c && String(c.name).toLowerCase() === team.name.toLowerCase());
      if (ci >= 0) {
        ctx.game.set("preRegion", ri);
        ctx.game.set("preClub", ci);
        break;
      }
    }
    ctx.game.render();
    ctx.ui.toast(tx(`«${team.name}» ist bereit.`, `"${team.name}" is ready.`));
  }

  // ------------------------------------------------------------------ the start step: the career's settings

  function select(key, label, options, note) {
    const cur = String(sel[key]);
    return (
      `<label class="pre-field"><span>${esc(label)}</span><select class="pre-select" data-rlc-setup="${key}">` +
      options.map(([v, l]) => `<option value="${esc(String(v))}"${String(v) === cur ? " selected" : ""}>${esc(l)}</option>`).join("") +
      `</select>${note ? `<div class="pre-note">${esc(note)}</div>` : ""}</label>`
    );
  }
  function settingsBlock() {
    const diff = get("preDiff");
    const r = ranks && ranks[diff];
    const hint = r && r.low && r.high ? tx(`Gegner spielen hier etwa wie ${rankName(r.low)} bis ${rankName(r.high)} (Schätzung).`, `Opponents here play about like ${rankName(r.low)} to ${rankName(r.high)} (estimate).`) : "";
    const money = (n) => (n ? `${n.toLocaleString(de() ? "de-CH" : "en-US")} $` : tx("Keins", "None"));
    return (
      `<div class="rlc-setup-block">` +
      `<div class="rlc-setup-head"><b>${esc(tx("Karriere-Einstellungen", "Career settings"))}</b><span>${esc(tx("Alles lässt sich später in den Einstellungen ändern.", "Everything can be changed later in the settings."))}</span></div>` +
      (hint ? `<div class="rlc-setup-hint">${esc(hint)}</div>` : "") +
      `<div class="rlc-setup-grid"><div class="pre-col">` +
      (get("preMode") === "player"
        ? select("roadToPro", tx("Start der Karriere", "Career start"), [["false", tx("Bei einem Verein (wie im Spiel)", "At a club (as in the game)")], ["true", tx("Als Free Agent: Road to Pro", "As a free agent: road to pro")]], tx("Ohne Verein starten, Ranked grinden, bis dich ein Club zum Probetraining einlädt.", "Start without a club and grind ranked until a club invites you to a trial."))
        : "") +
      select("money", tx("Geld", "Money"), [["normal", tx("Normal", "Normal")], ["easy", tx("Locker (-15 % Kosten, +15 % Einnahmen)", "Easy (-15% costs, +15% income)")]]) +
      select("startMoney", tx("Finanzspritze zum Start", "Start money"), [0, 25000, 100000, 250000].map((n) => [n, money(n)])) +
      `</div><div class="pre-col">` +
      select("rosterLock", tx("Kader-Sperre in der ersten Saison", "Roster lock in the first season"), [["false", tx("Aus", "Off")], ["true", tx("An: keine Wechsel vor dem ersten Split", "On: no transfers before the first split")]]) +
      select("matchLength", tx("Spiellänge", "Match length"), [3, 4, 5, 10].map((n) => [n, `${n} ${tx("Minuten", "minutes")}`])) +
      select("humanBots", tx("Schwächere Bots", "Weaker bots"), [["true", tx("Spielen wie Menschen ihres Rangs", "Play like people of their rank")], ["false", tx("Wie bisher (Pausen)", "As before (pauses)")]]) +
      select("rlBots", tx("Rocket Leagues eigene Bots", "Rocket League's own bots"), [["off", tx("Nicht verwenden", "Don't use")], ["gold", tx("Für Gegner unter Gold", "For opponents below Gold")], ["platinum", tx("Für Gegner unter Platin", "For opponents below Platinum")], ["diamond", tx("Für Gegner unter Diamant", "For opponents below Diamond")]], tx("Beginner bis All-Star, je nach Rang. Sie fahren die Autos des Spiels.", "Beginner to All-Star by rank. They drive the game's own cars.")) +
      `</div></div></div>`
    );
  }

  const hook = (kind, id, fn) => {
    try {
      ctx.hooks[kind](id, fn);
      return true;
    } catch (e) {
      ctx.log && ctx.log.warn && ctx.log.warn(`career setup: ${id} not found`);
      return false;
    }
  };
  {
    hook("around", "hub:preStartHtml", (next, ...args) => {
      const html = next(...args);
      if (typeof html !== "string") return html;
      loadRanks();
      try {
        const block = settingsBlock();
        // in the form, over the start button, across both columns (the season calendar is the tournaments
        // plugin's, already in the form)
        const go = html.indexOf('data-action="pre-start"');
        const at = go > 0 ? html.lastIndexOf("<button", go) : -1;
        if (at > 0) return html.slice(0, at) + block + html.slice(at);
        const end = html.lastIndexOf("</div>");
        return end > 0 ? html.slice(0, end) + block + html.slice(end) : html + block;
      } catch (e) {
        return html;
      }
    });
  }

  // our selects keep their value between the game's redraws; the start button sends the choices first
  document.addEventListener("change", (e) => {
    const el = e.target;
    const key = el && el.getAttribute && el.getAttribute("data-rlc-setup");
    if (!key) return;
    const v = el.value;
    sel[key] = key === "startMoney" || key === "matchLength" ? Number(v) : key === "rosterLock" || key === "humanBots" || key === "roadToPro" ? v === "true" : v;
  });
  document.addEventListener(
    "click",
    (e) => {
      const b = e.target && e.target.closest ? e.target.closest('[data-action="pre-start"]') : null;
      if (!b) return;
      ctx.invoke("pending", { ...sel }).catch(() => {});
    },
    true
  );

  // the step bar and the own-team button after every draw of the new-career screens
  {
    hook("after", "hub:render", () => {
      try {
        // the bar floats at the top of the window over every step (the steps' screens differ in their layout);
        // drawn again at every draw (the step it shows changes), gone outside the setup
        const old = document.querySelector(".rlc-setup-steps");
        if (old) old.remove();
        const S = get("S");
        const inSetup = !(S && S.career) && STEPS.some((x) => x.steps.includes(get("preStep")));
        if (!inSetup) return;
        const bar = stepBar();
        if (bar) document.body.append(bar);
        const pre = document.querySelector(".pre");
        if (get("preStep") === "club" && pre && !document.querySelector(".rlc-setup-own")) {
          const left = document.querySelector(".pick-left") || pre;
          left.append(ownTeamButton());
        }
        if (get("preStep") === "start") loadRanks();
      } catch (e) {
        /* the game's screen as it is */
      }
    });
  }

  return {};
};
