"use strict";

/**
 * Training (game window): the game's own Training screen becomes the new training. No page of its own.
 *
 * The screen is the game's drillCardsHtml. After it, we change its HTML:
 *  - tabs under the top bar: Drill der Woche · Freeplay · Heatseeker, each with one line of where it stands;
 *  - "Drill der Woche" is the game's screen as it was, plus each drill card's record, how close the next locked drill
 *    is to being earned, and the week's goals under the XP bar;
 *  - "Freeplay" and "Heatseeker" are views of their own in the same look: what it is in one sentence, where you
 *    stand, how it works, one big button.
 * Clicks on our parts are ours (data-action="rtr-..."). Everything comes from our snapshot (the hook is synchronous);
 * the free play numbers update in place while the view is open.
 */
module.exports = function activate(ctx) {
  const t = ctx.t;
  const L = (de, en) => ({ de, en });
  const snap = () => ctx.snapshot();
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const tx = (de, en, vars) => esc(t(L(de, en), vars));

  /** the open tab, and the bot picked for Heatseeker */
  let tab = "drill";
  let level = null;

  const LEVELS = ["easy", "medium", "hard"];
  const BOT = { easy: L("Leicht", "Easy"), medium: L("Mittel", "Medium"), hard: L("Schwer", "Hard") };
  const HARD = { easy: L("Leicht", "Easy"), medium: L("Mittel", "Medium"), hard: L("Schwer", "Hard") };
  const WHY = {
    off: L("Freeplay-Training ist in den Einstellungen aus.", "Free play training is off in the settings."),
    career: L("Lade eine Spielerkarriere.", "Load a player career."),
    plugin: L("Zählt noch nicht: starte Freeplay mit dem Button unten.", "Not counting yet: start free play with the button below."),
    where: L("Zählt nicht: du bist in Rocket League nicht im Freeplay.", "Not counting: you are not in free play in Rocket League."),
    match: L("Pause: erst das Match fertig spielen.", "Paused: finish the match first."),
    drill: L("Pause: ein Drill läuft, der zählt für sich.", "Paused: a drill is running, it counts on its own."),
    heat: L("Pause: ein Heatseeker-Match läuft.", "Paused: a Heatseeker match is running."),
    editor: L("Pause: der Auto-Editor ist offen.", "Paused: the car editor is open."),
    old: L("Das BakkesMod-Plugin ist veraltet: schliesse Rocket League einmal, dann aktualisiert der Hub es.", "The BakkesMod plugin is out of date: close Rocket League once and the hub updates it."),
  };

  const clock = (ms) => {
    const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const secs = (v) => {
    if (v == null) return "–";
    const m = Math.floor(v / 60);
    return m ? `${m}:${(v - m * 60).toFixed(1).padStart(4, "0")}` : `${(+v).toFixed(1)} s`;
  };
  const resultText = (e) => (!e ? "–" : e.score != null ? `${e.score}${e.total != null ? `/${e.total}` : ""}` : secs(e.seconds));
  const pct = (f) => `${Math.round(Math.max(0, Math.min(1, Number(f) || 0)) * 100)}%`;
  const bar = (f, id) => `<div class="rtr-bar"${id ? ` id="${id}"` : ""}><i style="width:${pct(f)}"></i></div>`;
  const highestOpen = (s) => ["hard", "medium", "easy"].find((l) => s.heat[l] && s.heat[l].open) || "easy";
  const pickedLevel = (s) => (level && s.heat[level] && s.heat[level].open ? level : highestOpen(s));

  // ------------------------------------------------------------------ the tabs

  function tabsHtml(s, training) {
    const week = training && training.week;
    const next = LEVELS.find((l) => s.heat[l].open && !s.heat[l].wins);
    const sub = {
      drill: s.club && s.club.done ? tx("Club-Drill erledigt · weitere zählen extra", "Club drill done · more count extra") : tx("Club-Drill diese Woche offen", "Club drill open this week"),
      freeplay: s.freeplay.counting ? tx("Zählt gerade · {xp} / {cap} XP heute", "Counting · {xp} / {cap} XP today", { xp: s.xp, cap: s.cap }) : tx("{xp} / {cap} XP heute", "{xp} / {cap} XP today", { xp: s.xp, cap: s.cap }),
      heat: next ? tx("Nächste Stufe: {b}", "Next level: {b}", { b: t(BOT[next]) }) : tx("Alle Stufen geschlagen", "Every level beaten"),
    };
    const item = (id, title) =>
      `<button class="rtr-tab${tab === id ? " on" : ""}" data-action="rtr-tab" data-tab="${id}" role="tab" aria-selected="${tab === id}">` +
      `<b>${title}</b><small>${sub[id]}</small></button>`;
    return `<div class="rtr-tabs" role="tablist">${item("drill", tx("Drill der Woche", "Drill of the week"))}${item("freeplay", tx("Freeplay", "Free play"))}${item("heat", "Heatseeker")}</div>`;
  }

  // ------------------------------------------------------------------ Drill der Woche: the game's screen, plus

  /** each drill card's record in its foot line (where the game writes "This week"), the next locked drill's points */
  function drillLines(html, training, s) {
    let out = html;
    for (const dr of (training && training.drills) || []) {
      const at = out.indexOf(`data-action="drill-pick" data-drill="${dr.kind}"`);
      const cardAt = at >= 0 ? out.lastIndexOf('<div class="ftc', at) : -1;
      const cardEnd = cardAt >= 0 ? divEnd(out, cardAt) : -1;
      if (cardEnd < 0) continue;
      if (out.slice(cardAt, cardEnd).includes('class="ftc-flag')) continue;
      let line = "";
      if (dr.owned) {
        const rec = (dr.map && s.records[dr.map]) || Object.values(s.records).find((r) => r.kind === dr.kind) || null;
        const club = s.club && s.club.done && s.club.kind === dr.kind ? tx("Club-Drill: Note {g}", "Club drill: grade {g}", { g: s.club.grade || "–" }) + " · " : "";
        line = club + (rec && rec.best ? tx("Rekord {r}", "Record {r}", { r: resultText(rec.best) }) : tx("Noch kein Rekord", "No record yet"));
      } else if (s.unlock && s.unlock.next === dr.kind) line = tx("Gratis: {p} von {of} Punkten", "Free: {p} of {of} points", { p: s.unlock.points, of: s.unlock.of });
      if (line) out = out.slice(0, cardEnd - 6) + `<div class="ftc-flag rtr-flag">${line}</div>` + out.slice(cardEnd - 6);
    }
    // the simulation stays once a week: after the club drill, only playing counts
    if (s.club && s.club.done) {
      out = out.replace(/<button class="ftr-btn hot" data-action="drill-sim"([^>]*)>/, (m, attrs) =>
        /\sdisabled\b/.test(attrs) ? m : `<button class="ftr-btn hot" data-action="drill-sim"${attrs} disabled title="${tx("Simulieren geht einmal pro Woche, für den Club-Drill", "Simulating is once a week, for the club drill")}">`
      );
    }
    return out;
  }

  function weekHtml(s) {
    const goal = (g) => {
      const label =
        g.id === "freeplay"
          ? tx("{n} Minuten Freeplay", "{n} minutes of free play", { n: g.target })
          : g.id === "heat"
            ? g.target === 1
              ? tx("1 Heatseeker-Sieg", "1 Heatseeker win")
              : tx("{n} Heatseeker-Siege", "{n} Heatseeker wins", { n: g.target })
            : tx("Drill der Woche mit Note {g} oder besser", "Drill of the week at grade {g} or better", { g: g.target });
      const value = g.claimed ? tx("Geschafft", "Done") : g.id === "drill" ? tx("Offen", "Open") : `${g.now} / ${g.of}`;
      return `<div class="rtr-goal${g.claimed ? " done" : ""}"><div class="rtr-goal-top"><span>${label}</span><b>${value}</b></div>${bar(g.claimed ? 1 : g.of ? g.now / g.of : 0)}</div>`;
    };
    let last = "";
    if (s.club && s.club.done) last = tx("Club-Drill erledigt (Note {g}). Weitere Drills zählen als eigenes Training, bis {cap} XP am Tag.", "Club drill done (grade {g}). More drills count as your own training, up to {cap} XP a day.", { g: s.club.grade || "–", cap: s.cap });
    const r = s.last;
    if (!last && r && r.kind === "drill" && r.pb) {
      const d = r.seconds != null && r.oldSeconds != null ? ` (−${(r.oldSeconds - r.seconds).toFixed(1)} s)` : r.score != null && r.oldScore != null ? ` (+${r.score - r.oldScore})` : "";
      last = tx("Letzter Drill: neuer Rekord {r}{d}", "Last drill: new record {r}{d}", { r: resultText(r), d });
    } else if (!last && r && r.kind === "drill" && r.openedName) last = tx("Freigespielt: {d}", "Earned: {d}", { d: r.openedName });
    return (
      `<div class="rtr-week">` +
      `<div class="rtr-week-head"><b>${tx("Wochenziele", "Weekly goals")}</b><span>${tx("Bis Sonntag, je {xp} XP extra", "Until Sunday, {xp} XP extra each", { xp: s.goalXp })}</span>${last ? `<em>${last}</em>` : ""}</div>` +
      `<div class="rtr-goals">${s.goals.map(goal).join("")}</div></div>`
    );
  }

  // ------------------------------------------------------------------ Freeplay

  function statusHtml(s) {
    const fp = s.freeplay;
    if (s.xp >= s.cap) return `<div class="rtr-status full"><i></i>${tx("Tageslimit erreicht: morgen zählt Freeplay wieder.", "Daily limit reached: free play counts again tomorrow.")}</div>`;
    if (fp.counting) return `<div class="rtr-status on"><i></i>${tx("Zählt gerade mit.", "Counting right now.")}</div>`;
    return `<div class="rtr-status"><i></i><span id="rtr-fp-status">${esc(t(WHY[fp.why] || WHY.where))}</span></div>`;
  }
  const step = (n, title, text, done) => `<div class="rtr-step${done ? " done" : ""}"><span class="rtr-num">${done ? "✓" : n}</span><div><b>${title}</b><p>${text}</p></div></div>`;

  function freeplayHtml(s) {
    const fp = s.freeplay;
    const n = Math.max(1, Math.round(s.cap / Math.max(1, s.blockXp)));
    const done = Math.min(n, Number(s.blocks) || 0);
    const segs = Array.from({ length: n }, (_, i) => {
      const f = i < done ? 1 : i === done && fp.counting ? fp.activeMs / fp.blockMs : 0;
      return `<span class="rtr-seg${i < done ? " done" : ""}"${i === done ? ' id="rtr-fp-seg"' : ""}><i style="width:${pct(f)}"></i></span>`;
    }).join("");
    const busy = !!s.launching;
    const inFp = fp.counting || fp.why === "editor";
    const dis = busy ? tx("Startet gerade …", "Starting …") : inFp ? tx("Du bist im Freeplay", "You are in free play") : "";
    return (
      `<div class="rtr-page">` +
      `<div class="rtr-hero"><div><div class="rtr-kicker">${tx("Freeplay", "Free play")}</div>` +
      `<div class="rtr-title">${tx("Trainier frei in Rocket League", "Train freely in Rocket League")}</div>` +
      `<p>${tx("Alle 5 Minuten, in denen du wirklich mit dem Ball spielst, gibt es XP. Bis zu 30 Minuten am Tag zählen, danach ist Pause bis morgen.", "Every 5 minutes you really play with the ball give XP. Up to 30 minutes a day count, then it rests until tomorrow.")}</p></div>${statusHtml(s)}</div>` +
      `<div class="rtr-two">` +
      `<div class="rtr-panel"><div class="rtr-k">${tx("Heute", "Today")}</div>` +
      `<div class="rtr-big">${s.xp}<small>/ ${s.cap} XP</small></div>` +
      `<div class="rtr-segs">${segs}</div>` +
      `<div class="rtr-line">${tx("{d} von {n} Blöcken geschafft", "{d} of {n} blocks done", { d: done, n })}${s.streak > 1 ? ` · ${tx("{n} Tage in Folge: +{p} % XP", "{n} days in a row: +{p} % XP", { n: s.streak, p: Math.round(s.streakBonus * 100) })}` : ""}</div></div>` +
      `<div class="rtr-panel"><div class="rtr-k">${tx("Laufender Block", "Current block")}</div>` +
      `<div class="rtr-big"><span id="rtr-fp-time">${clock(fp.activeMs)}</span><small>/ 5:00</small></div>` +
      bar(fp.activeMs / fp.blockMs, "rtr-fp-bar") +
      `<div class="rtr-line"><span id="rtr-fp-touch">${fp.touches}</span> ${tx("Ballkontakte, mindestens {m} nötig", "touches, at least {m} needed", { m: fp.blockTouches })}</div></div>` +
      `</div>` +
      `<div class="rtr-steps">` +
      step(1, tx("Freeplay starten", "Start free play"), tx("Der Button öffnet Rocket League direkt im Freeplay.", "The button opens Rocket League straight in free play."), fp.counting) +
      step(2, tx("Mit dem Ball spielen", "Play with the ball"), tx("Fahren und den Ball berühren. Herumstehen zählt nicht.", "Drive and touch the ball. Standing around does not count."), false) +
      step(3, tx("Alle 5 Minuten +{xp} XP", "Every 5 minutes +{xp} XP", { xp: s.blockXp }), tx("Im Spiel siehst du links den Block laufen. Viele Ballkontakte geben etwas mehr.", "In the game the block runs on the left. Lots of touches give a little more."), false) +
      `</div>` +
      `<div class="ftr-actions one"><button class="ftr-btn hot" data-action="rtr-fp-start"${dis ? ` disabled title="${dis}"` : ""}>${dis || tx("Freeplay starten", "Start free play")}</button></div>` +
      `</div>`
    );
  }

  // ------------------------------------------------------------------ Heatseeker

  function heatHtml(s) {
    const lv = pickedLevel(s);
    const busy = !!s.launching;
    const live = busy && s.launching.mode === "heatseeker" ? s.launching.live || {} : null;
    const bots = LEVELS.map((l, i) => {
      const r = s.heat[l];
      const pips = [0, 1, 2].map((k) => `<i class="${k <= i ? "on" : ""}"></i>`).join("");
      let body;
      if (!r.open) body = `<p class="rtr-lock">${tx("Gesperrt: gewinne zuerst auf {b}.", "Locked: win on {b} first.", { b: t(BOT[LEVELS[i - 1]]) })}</p>`;
      else if (!r.played) body = `<p>${tx("Noch nicht gespielt.", "Not played yet.")}</p>`;
      else
        body =
          `<div class="rtr-rec3"><span><b>${r.wins}</b>${tx("Siege", "wins")}</span><span><b>${r.draws}</b>${tx("Remis", "draws")}</span><span><b>${r.losses}</b>${tx("Niederl.", "losses")}</span></div>` +
          (r.best ? `<p>${tx("Bestes Spiel: {a} : {b}", "Best match: {a} : {b}", { a: r.best.for, b: r.best.against })}</p>` : "");
      return (
        `<button class="rtr-bot${l === lv ? " on" : ""}${r.open ? "" : " locked"}" data-action="rtr-heat-level" data-level="${l}"${r.open ? "" : " disabled"}>` +
        `<div class="rtr-bot-top"><span class="rtr-pips">${pips}</span><small>${esc(t(HARD[l]))}</small></div>` +
        `<div class="rtr-bot-name">${tx("Heatseeker-Bot", "Heatseeker bot")}</div>${body}` +
        `<div class="rtr-bot-xp">${tx("bis {xp} XP", "up to {xp} XP", { xp: r.maxXp })}</div></button>`
      );
    }).join("");
    const liveBox = live
      ? `<div class="rtr-live"><span>${tx("Läuft", "Live")}</span><b>${live.stage === "running" ? `${live.for || 0} : ${live.against || 0}` : tx("Startet …", "Starting …")}</b>${live.stage !== "running" && live.msg ? `<small>${esc(live.msg)}</small>` : ""}${live.stage === "running" && live.left != null ? `<small>${tx("noch {c}", "{c} left", { c: clock(live.left * 1000) })}</small>` : ""}</div>`
      : "";
    const r = s.last && s.last.kind === "heat" && !s.last.left ? s.last : null;
    const lastLine = r ? `<div class="rtr-line center">${tx("Letztes Spiel ({b}): {a} : {c}, Note {g}, +{xp} XP", "Last match ({b}): {a} : {c}, grade {g}, +{xp} XP", { b: t(BOT[r.level]), a: r.for, c: r.against, g: r.grade, xp: r.xp })}</div>` : "";
    return (
      `<div class="rtr-page">` +
      `<div class="rtr-hero"><div><div class="rtr-kicker">Heatseeker</div>` +
      `<div class="rtr-title">${tx("1 gegen 1 im Heatseeker-Modus", "1v1 in Heatseeker")}</div>` +
      `<p>${tx("Rocket Leagues Extra-Modus: Nach jeder Berührung fliegt der Ball von selbst aufs gegnerische Tor. 5 Minuten gegen BoostHubs Heatseeker-Bot: Er hält sein Tor, springt dem Ball entgegen und geht flache Bälle an. Gewinnst du, ist die nächste, stärkere Stufe frei.", "Rocket League's extra mode: after every touch the ball flies at the other goal by itself. 5 minutes against BoostHub's Heatseeker bot: it keeps its goal, jumps to meet the ball and goes for low balls. Win, and the next, stronger level opens.")}</p></div>${liveBox}</div>` +
      `<div class="rtr-bots">${bots}</div>` +
      `<div class="rtr-line center">${tx("Note: A = mit 3 Toren Vorsprung gewonnen · B = gewonnen · C = unentschieden · D = knapp verloren · F = klar verloren. Freeplay und Heatseeker teilen sich {cap} XP pro Tag.", "Grade: A = won by 3 or more · B = won · C = draw · D = lost narrowly · F = lost clearly. Free play and Heatseeker share {cap} XP a day.", { cap: s.cap })}</div>` +
      lastLine +
      `<div class="ftr-actions one"><button class="ftr-btn hot" data-action="rtr-heat-start" data-level="${lv}"${busy ? ` disabled title="${tx("Läuft gerade", "Running")}"` : ""}>${busy ? tx("Läuft gerade …", "Running …") : tx("Heatseeker spielen · {b}", "Play Heatseeker · {b}", { b: t(BOT[lv]) })}</button></div>` +
      `</div>`
    );
  }

  // ------------------------------------------------------------------ into the game's HTML

  /** the end of the <div> that starts at `start`, counting nested divs; -1 if not found */
  function divEnd(html, start) {
    const re = /<div\b|<\/div>/g;
    re.lastIndex = start;
    let depth = 0;
    let m;
    while ((m = re.exec(html))) {
      depth += m[0] === "</div>" ? -1 : 1;
      if (depth === 0) return m.index + 6;
    }
    return -1;
  }

  function transform(html, training) {
    const s = snap();
    if (!s || typeof html !== "string" || !html.includes('class="ftr-cards')) return html;
    const head = '<div class="ftr-main">';
    const mainAt = html.indexOf(head);
    const mainEnd = mainAt >= 0 ? divEnd(html, mainAt) : -1;
    if (mainEnd < 0) return html;
    let inner = html.slice(mainAt + head.length, mainEnd - 6);
    if (tab === "freeplay") inner = freeplayHtml(s);
    else if (tab === "heat") inner = heatHtml(s);
    else inner = drillLines(inner, training, s) + weekHtml(s);
    return html.slice(0, mainAt) + `<div class="ftr-main rtr-main rtr-on-${tab}">` + tabsHtml(s, training) + inner + "</div>" + html.slice(mainEnd);
  }

  if (ctx.game.has("drillCardsHtml")) {
    ctx.hooks.after("hub:drillCardsHtml", (html, args) => {
      try {
        return transform(html, args && args[0]);
      } catch (e) {
        ctx.log.error("training screen:", e);
        return html;
      }
    });
  } else ctx.log.warn("the game's training screen (drillCardsHtml) was not found: training shows nowhere");

  // ------------------------------------------------------------------ clicks

  const redraw = () => {
    try {
      ctx.game.render();
    } catch (e) {
      // the game draws again on its own
    }
  };
  async function run(action, payload, okText) {
    try {
      const r = await ctx.invoke(action, payload);
      if (r && r.ok === false) {
        ctx.ui.toast(r.text || L("Das hat nicht geklappt", "That did not work"), "error");
        return;
      }
      if (okText) ctx.ui.toast(okText);
      await ctx.game.refresh();
    } catch (e) {
      const msg = String((e && e.message) || e || "");
      ctx.ui.toast(msg.startsWith("locked:") ? L("Nicht während eines Matches", "Not during a match") : L("Das hat nicht geklappt", "That did not work"), "error");
    }
  }

  document.addEventListener(
    "click",
    (ev) => {
      const target = ev.target && ev.target.closest ? ev.target : null;
      const el = target ? target.closest('[data-action^="rtr-"]') : null;
      if (!el || el.hasAttribute("disabled")) return;
      ev.preventDefault();
      ev.stopPropagation();
      const a = el.getAttribute("data-action");
      if (a === "rtr-tab") {
        tab = el.getAttribute("data-tab") || "drill";
        redraw();
      } else if (a === "rtr-heat-level") {
        level = el.getAttribute("data-level");
        redraw();
      } else if (a === "rtr-heat-start") {
        run("heat-start", { level: el.getAttribute("data-level") }, L("Heatseeker startet: Rocket League kommt gleich", "Heatseeker is starting: Rocket League is coming up"));
      } else if (a === "rtr-fp-start") {
        run("freeplay-start", null, L("Freeplay startet: Rocket League kommt gleich", "Free play is starting: Rocket League is coming up"));
      }
    },
    true
  );

  // ------------------------------------------------------------------ live: free play in place, results with a note

  let lastCounting = null;
  ctx.on("fp", (fp) => {
    if (!fp) return;
    // counting started or stopped: the status, the tab line and the steps change, so draw again
    if (lastCounting !== null && lastCounting !== !!fp.counting) ctx.game.refresh().catch(() => {});
    lastCounting = !!fp.counting;
    const s = snap();
    const blockMs = (s && s.freeplay.blockMs) || 300000;
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set("rtr-fp-time", clock(fp.activeMs));
    set("rtr-fp-touch", String(fp.touches));
    if (!fp.counting) set("rtr-fp-status", t(WHY[fp.why] || WHY.where));
    for (const sel of ["#rtr-fp-bar i", "#rtr-fp-seg i"]) {
      const el = document.querySelector(sel);
      if (el) el.style.width = pct(fp.activeMs / blockMs);
    }
  });

  const refresh = () => ctx.game.refresh().catch(() => {});
  ctx.on("block", refresh);
  ctx.on("freeplay", (m) => {
    refresh();
    if (m && m.stage === "failed") ctx.ui.toast(L("Freeplay ist nicht gestartet", "Free play did not start"), "error");
  });
  ctx.on("heat", (m) => {
    refresh();
    if (!m) return;
    if (m.stage === "done" && m.result) {
      const r = m.result;
      ctx.ui.notify({ kicker: "Heatseeker", title: `${r.for} : ${r.against} · ${t(L("Note", "Grade"))} ${r.grade}`, text: `+${r.xp} XP` });
    } else if (m.stage === "failed") ctx.ui.toast(L("Heatseeker ist ohne Ergebnis zu Ende gegangen", "Heatseeker ended without a result"), "error");
  });
  ctx.on("drill", (r) => {
    refresh();
    if (r && (r.pb || r.openedName)) {
      ctx.ui.notify({
        kicker: t(L("Training", "Training")),
        title: r.openedName ? t(L("Freigespielt: {d}", "Earned: {d}"), { d: r.openedName }) : t(L("Neuer Rekord", "New record")),
        text: [r.drillName, r.mapName].filter(Boolean).join(" · "),
      });
    }
  });
  ctx.on("goal", (m) => {
    refresh();
    if (m) ctx.ui.notify({ kicker: t(L("Training", "Training")), title: t(L("Wochenziel geschafft", "Weekly goal done")), text: `+${m.xp} XP` });
  });
};
