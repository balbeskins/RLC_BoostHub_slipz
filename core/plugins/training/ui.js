"use strict";

/**
 * Training (game window): the game's own Training screen becomes the new training. No page of its own.
 *
 * The screen is the game's drillCardsHtml (its row of drill cards, Begin training / Simulate drill, the XP bar).
 * After it, we change its HTML:
 *  - every drill card shows its record (best time or score on its map), the next locked drill how close it is
 *    to being earned (points from grades);
 *  - two cards of the same kind join the row: Freeplay (the day's XP, the 5-minute block, the touches) and
 *    Heatseeker (the three bots and your record against each);
 *  - picked, they bring their own buttons (start free play, play Heatseeker, change the bot) in place of the game's;
 *  - under the XP bar: today's training XP against the daily limit, the streak, the three weekly goals.
 * Clicks on our parts are ours (data-action="rtr-..."); a click on a game card gives the screen back to the game.
 * Everything comes from our snapshot (the hook is synchronous); the free play line updates in place.
 */
module.exports = function activate(ctx) {
  const t = ctx.t;
  const L = (de, en) => ({ de, en });
  const snap = () => ctx.snapshot();
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const tx = (de, en, vars) => esc(t(L(de, en), vars));

  /** our card picked on the game's screen (null: the game's own pick) and the bot for Heatseeker */
  let pick = null;
  let level = null;

  const LEVELS = ["easy", "medium", "hard"];
  const BOT = { easy: L("Pro-Bot", "Pro bot"), medium: L("All-Star-Bot", "All-Star bot"), hard: L("Nexto", "Nexto") };
  const WHY = {
    off: L("Freeplay-Training ist aus (Einstellungen)", "Free play training is off (settings)"),
    career: L("Lade eine Spielerkarriere", "Load a player career"),
    plugin: L("Starte Freeplay hier, dann zählt jede Minute", "Start free play here, then every minute counts"),
    where: L("Geh ins Freeplay: dort zählt jede Minute", "Go to free play: every minute counts there"),
    match: L("Erst das Match fertig spielen", "Finish the match first"),
    drill: L("Ein Drill läuft: der zählt für sich", "A drill is running: it counts on its own"),
    heat: L("Ein Heatseeker-Match läuft", "A Heatseeker match is running"),
    editor: L("Editor offen: Pause", "Editor open: paused"),
    old: L("BakkesMod-Plugin veraltet: Rocket League einmal schliessen", "BakkesMod plugin out of date: close Rocket League once"),
  };
  const GOAL = {
    freeplay: (g) => tx("{n} Min. Freeplay", "{n} min of free play", { n: g.target }),
    heat: (g) => (g.target === 1 ? tx("1 Heatseeker-Sieg", "1 Heatseeker win") : tx("{n} Heatseeker-Siege", "{n} Heatseeker wins", { n: g.target })),
    drill: (g) => tx("Drill mit Note {g}+", "Drill at grade {g}+", { g: g.target }),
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

  /** the game's own bar, or one like it */
  function bar(frac, add = 0) {
    const f = ctx.game.has("ftBarHtml") ? ctx.game.get("ftBarHtml") : null;
    const a = Math.max(0, Math.min(1, Number(frac) || 0));
    if (typeof f === "function") {
      try {
        return f("ftg-bar", a, Math.max(0, Math.min(1 - a, add)));
      } catch (e) {
        // our own below
      }
    }
    return `<div class="ftg-bar rtr-bar"><i style="width:${Math.round(a * 100)}%"></i></div>`;
  }
  const row = (k, lo, frac, hi, id) => `<div class="ftg-row"${id ? ` id="${id}"` : ""}><div class="ftg-k">${k}</div><div class="ftg-line"><span class="ftg-lo">${lo}</span>${bar(frac)}<span class="ftg-hi">${hi}</span></div></div>`;

  const ICON_FP =
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="40" cy="20" r="9"/><path d="M8 50h34l8-10H20z"/><path d="M14 40l6-8h14"/><path d="M40 33v-4"/></svg>';
  const ICON_HS =
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="22" cy="36" r="10"/><path d="M34 30l18-12M36 38h20M34 46l18 10"/><path d="M50 14l6 4-4 6"/></svg>';
  const PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>';
  const SWAP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14l-4-4M20 16H6l4 4"/></svg>';

  // ------------------------------------------------------------------ our two cards

  function freeplayCard(s) {
    const fp = s.freeplay;
    const full = s.xp >= s.cap;
    const status = full ? tx("Tageslimit erreicht", "Daily limit reached") : fp.counting ? tx("Zählt gerade", "Counting now") : esc(t(WHY[fp.why] || WHY.where));
    return (
      `<div class="ftc rtr-card${pick === "freeplay" ? " picked" : ""}" data-action="rtr-pick" data-rtr="freeplay" role="button" tabindex="0">` +
      `<div class="ftc-head"><span class="ftc-pos">FP</span><div class="ftc-photo rtr-photo">${ICON_FP}</div></div>` +
      `<div class="ftc-rate"><span>${s.xp}</span>${bar(s.cap ? s.xp / s.cap : 0)}<span>${s.cap}</span></div>` +
      `<div class="ftc-name">${tx("Freeplay", "Free play")}</div>` +
      `<div class="ftc-banner${full ? " off" : ""}"><span id="rtr-fp-status">${status}</span><i>${ICON_FP}</i></div>` +
      `<div class="ftc-rows">` +
      row(tx("Block (5 Min.)", "Block (5 min)"), `<span id="rtr-fp-time">${clock(fp.activeMs)}</span>`, fp.activeMs / fp.blockMs, "5:00", "rtr-fp-block") +
      row(tx("Ballkontakte", "Touches"), `<span id="rtr-fp-touch">${fp.touches}</span>`, fp.touches / fp.blockTouches, String(fp.blockTouches), "rtr-fp-touches") +
      row(tx("XP heute", "XP today"), String(s.xp), s.cap ? s.xp / s.cap : 0, String(s.cap)) +
      `</div></div>`
    );
  }

  function heatCard(s) {
    const lv = level && s.heat[level] && s.heat[level].open ? level : highestOpen(s);
    const wins = LEVELS.reduce((a, l) => a + (Number(s.heat[l].wins) || 0), 0);
    const opened = LEVELS.filter((l) => s.heat[l].open).length;
    const rows = LEVELS.map((l) => {
      const r = s.heat[l];
      if (!r.open) return row(esc(t(BOT[l])), "–", 0, "–");
      return row(tx("{bot}: Siege", "{bot}: wins", { bot: t(BOT[l]) }), String(r.wins), r.played ? r.wins / r.played : 0, String(r.played));
    }).join("");
    return (
      `<div class="ftc rtr-card${pick === "heat" ? " picked" : ""}" data-action="rtr-pick" data-rtr="heat" role="button" tabindex="0">` +
      `<div class="ftc-head"><span class="ftc-pos">HS</span><div class="ftc-photo rtr-photo">${ICON_HS}</div></div>` +
      `<div class="ftc-rate"><span>${opened}</span>${bar(opened / 3)}<span>3</span></div>` +
      `<div class="ftc-name">Heatseeker</div>` +
      `<div class="ftc-banner"><span>${esc(t(BOT[lv]))}${wins ? ` · ${tx("{n} Siege", "{n} wins", { n: wins })}` : ""}</span><i>${ICON_HS}</i></div>` +
      `<div class="ftc-rows">${rows}</div></div>`
    );
  }
  const highestOpen = (s) => ["hard", "medium", "easy"].find((l) => s.heat[l] && s.heat[l].open) || "easy";

  // ------------------------------------------------------------------ our buttons and lines

  function actionsHtml(s) {
    const busy = !!s.launching;
    const dis = (why) => ` disabled title="${esc(why)}"`;
    if (pick === "freeplay") {
      const fp = s.freeplay;
      const inFp = fp.counting || fp.why === "editor";
      const go = busy ? dis(t(L("Startet gerade", "Starting"))) : inFp ? dis(t(L("Du bist schon im Freeplay", "You are in free play already"))) : !fp.on ? dis(t(WHY.off)) : "";
      return (
        `<div class="ftr-actions">` +
        `<button class="ftr-btn" data-action="rtr-fp-start"${go}><span class="ftr-ico">${PLAY}</span>${tx("Freeplay starten", "Start free play")}</button>` +
        `<button class="ftr-btn hot rtr-info" disabled><span id="rtr-fp-line">${fpLine(s)}</span></button></div>`
      );
    }
    const lv = level && s.heat[level] && s.heat[level].open ? level : highestOpen(s);
    const open = LEVELS.filter((l) => s.heat[l].open);
    const live = busy && s.launching.mode === "heatseeker" ? s.launching.live || {} : null;
    const playLabel = live ? (live.stage === "running" ? `${live.for || 0} : ${live.against || 0}` : tx("Startet …", "Starting …")) : tx("Spielen gegen {bot}", "Play against {bot}", { bot: t(BOT[lv]) });
    return (
      `<div class="ftr-actions">` +
      `<button class="ftr-btn" data-action="rtr-heat-start" data-level="${lv}"${busy ? dis(t(L("Läuft gerade", "Running"))) : ""}><span class="ftr-ico">${PLAY}</span>${playLabel}</button>` +
      `<button class="ftr-btn hot" data-action="rtr-heat-level"${open.length < 2 || busy ? dis(t(L("Gewinne, um den nächsten Bot zu öffnen", "Win to open the next bot"))) : ""}><span class="ftr-ico">${SWAP}</span>${tx("Gegner wechseln", "Change bot")}</button></div>`
    );
  }

  function fpLine(s) {
    const fp = s.freeplay;
    if (s.xp >= s.cap) return tx("Tageslimit erreicht: morgen zählt Freeplay wieder", "Daily limit reached: free play counts again tomorrow");
    if (fp.counting) return tx("{a} / 5:00 · {n} Ballkontakte", "{a} / 5:00 · {n} touches", { a: clock(fp.activeMs), n: fp.touches });
    return esc(t(WHY[fp.why] || WHY.where));
  }

  /** the line under the XP bar: what our pick is about, or the last result */
  function captionHtml(s) {
    if (pick === "freeplay") return tx("Alle 5 Minuten mit mindestens {n} Ballkontakten gibt es XP, bis {cap} XP am Tag.", "Every 5 minutes with at least {n} touches give XP, up to {cap} XP a day.", { n: s.freeplay.blockTouches, cap: s.cap });
    if (pick === "heat") return tx("Rocket Leagues Heatseeker, 5 Minuten gegen einen Bot. Ein Sieg öffnet den nächsten.", "Rocket League's Heatseeker, 5 minutes against a bot. A win opens the next one.");
    return null;
  }

  function stripHtml(s) {
    const last = s.last;
    let lastLine = "";
    if (last && last.kind === "drill" && (last.pb || last.first || last.openedName)) {
      const bits = [];
      if (last.pb) {
        const d = last.seconds != null && last.oldSeconds != null ? ` (−${(last.oldSeconds - last.seconds).toFixed(1)} s)` : last.score != null && last.oldScore != null ? ` (+${last.score - last.oldScore})` : "";
        bits.push(tx("Neuer Rekord: {r}{d}", "New record: {r}{d}", { r: resultText(last), d }));
      } else if (last.first) bits.push(tx("Erster Lauf auf {m}: {r}", "First run on {m}: {r}", { m: last.mapName || "", r: resultText(last) }));
      if (last.openedName) bits.push(tx("Freigespielt: {d}", "Earned: {d}", { d: last.openedName }));
      lastLine = `<span class="rtr-chip gold">${bits.join(" · ")}</span>`;
    } else if (last && last.kind === "heat" && !last.left) {
      lastLine = `<span class="rtr-chip${last.for > last.against ? " gold" : ""}">Heatseeker ${last.for} : ${last.against} · ${tx("Note {g}", "grade {g}", { g: last.grade })}${last.opened ? ` · ${tx("neu: {b}", "new: {b}", { b: t(BOT[last.opened]) })}` : ""}</span>`;
    }
    const goals = s.goals
      .map((g) => `<span class="rtr-chip${g.claimed ? " done" : ""}">${g.claimed ? "✓ " : ""}${GOAL[g.id] ? GOAL[g.id](g) : esc(g.id)}${g.claimed || g.id === "drill" ? "" : ` · ${g.now}/${g.of}`}</span>`)
      .join("");
    return (
      `<div class="rtr-strip">` +
      `<span class="rtr-chip strong">${tx("Training heute {xp} / {cap} XP", "Training today {xp} / {cap} XP", { xp: s.xp, cap: s.cap })}</span>` +
      (s.streak > 1 ? `<span class="rtr-chip gold">${tx("Serie {n} Tage · +{p} %", "Streak {n} days · +{p} %", { n: s.streak, p: Math.round(s.streakBonus * 100) })}</span>` : "") +
      `<span class="rtr-sep">${tx("Wochenziele (je {xp} XP)", "Weekly goals ({xp} XP each)", { xp: s.goalXp })}</span>${goals}` +
      (lastLine ? `<span class="rtr-sep"></span>${lastLine}` : "") +
      `</div>`
    );
  }

  // ------------------------------------------------------------------ into the game's HTML

  /** the end of the element that starts at `start` (a <div>), counting nested divs; -1 if not found */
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

  /** a drill card's record and, for the next locked one, how close it is to being earned */
  function drillLines(html, training, s) {
    let out = html;
    for (const dr of (training && training.drills) || []) {
      const at = out.indexOf(`data-action="drill-pick" data-drill="${dr.kind}"`);
      if (at < 0) continue;
      const nameAt = out.indexOf('<div class="ftc-name">', at);
      if (nameAt < 0) continue;
      const nameEnd = out.indexOf("</div>", nameAt) + 6;
      let line = "";
      if (dr.owned) {
        const rec = (dr.map && s.records[dr.map]) || Object.values(s.records).find((r) => r.kind === dr.kind) || null;
        line = rec && rec.best ? tx("Rekord {r} · {g}", "Record {r} · {g}", { r: resultText(rec.best), g: rec.best.grade }) : tx("Noch kein Rekord", "No record yet");
      } else if (s.unlock && s.unlock.next === dr.kind) line = tx("Erspielen: {p}/{of} Punkte (A = 3, B = 2, C = 1)", "Earn it: {p}/{of} points (A = 3, B = 2, C = 1)", { p: s.unlock.points, of: s.unlock.of });
      if (line) out = out.slice(0, nameEnd) + `<div class="rtr-rec">${line}</div>` + out.slice(nameEnd);
    }
    return out;
  }

  function transform(html, training) {
    const s = snap();
    if (!s || typeof html !== "string" || !html.includes('class="ftr-cards')) return html;
    let out = drillLines(html, training, s);
    // our two cards at the end of the row
    const actionsAt = out.indexOf('<div class="ftr-actions');
    const cardsAt = out.indexOf('<div class="ftr-cards');
    if (actionsAt < 0 || cardsAt < 0) return out;
    const cardsEnd = divEnd(out, cardsAt);
    if (cardsEnd < 0) return out;
    out = out.slice(0, cardsEnd - 6) + freeplayCard(s) + heatCard(s) + out.slice(cardsEnd - 6);
    out = out.replace('<div class="ftr-cards', '<div class="rtr-row ftr-cards');
    // our pick: the game's cards let go, our buttons and caption instead of the game's
    if (pick) {
      out = out.replace(/(class="ftc(?: locked)?(?: ftc-ko)?) picked"/g, '$1"');
      const aAt = out.indexOf('<div class="ftr-actions');
      const aEnd = divEnd(out, aAt);
      if (aAt >= 0 && aEnd > 0) out = out.slice(0, aAt) + actionsHtml(s) + out.slice(aEnd);
      const cap = captionHtml(s);
      const capAt = out.indexOf('<div class="oxb-cap train">');
      if (cap && capAt >= 0) {
        const capEnd = out.indexOf("</div>", capAt);
        out = out.slice(0, capAt) + `<div class="oxb-cap train">${cap}` + out.slice(capEnd);
      }
    }
    // today, the streak, the week's goals, the last result: under the XP bar
    const footAt = out.indexOf('<div class="ftr-foot">');
    if (footAt >= 0) {
      const mainEnd = out.lastIndexOf("</div>", footAt);
      if (mainEnd > 0) out = out.slice(0, mainEnd) + stripHtml(s) + out.slice(mainEnd);
    }
    return out;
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
      if (!target) return;
      if (target.closest('[data-action="drill-pick"]')) {
        pick = null; // the game's card: the game's screen again (the game handles the click)
        return;
      }
      const el = target.closest('[data-action^="rtr-"]');
      if (!el || el.hasAttribute("disabled")) return;
      ev.preventDefault();
      ev.stopPropagation();
      const a = el.getAttribute("data-action");
      const s = snap();
      if (a === "rtr-pick") {
        pick = el.getAttribute("data-rtr");
        if (pick === "heat" && s && !(level && s.heat[level] && s.heat[level].open)) level = highestOpen(s);
        redraw();
      } else if (a === "rtr-heat-level" && s) {
        const open = LEVELS.filter((l) => s.heat[l].open);
        const cur = open.indexOf(level && open.includes(level) ? level : highestOpen(s));
        level = open[(cur + 1) % open.length];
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

  ctx.on("fp", (fp) => {
    if (!fp) return;
    const s = snap();
    const set = (id, text) => {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    };
    set("rtr-fp-time", clock(fp.activeMs));
    set("rtr-fp-touch", String(fp.touches));
    const block = document.querySelector("#rtr-fp-block .ftg-bar i, #rtr-fp-block .rtr-bar i");
    if (block) block.style.width = `${Math.round(Math.max(0, Math.min(1, fp.activeMs / ((s && s.freeplay.blockMs) || 300000))) * 100)}%`;
    if (s) {
      const full = s.xp >= s.cap;
      set("rtr-fp-status", t(full ? L("Tageslimit erreicht", "Daily limit reached") : fp.counting ? L("Zählt gerade", "Counting now") : WHY[fp.why] || WHY.where));
      set("rtr-fp-line", t(fp.counting && !full ? L("{a} / 5:00 · {n} Ballkontakte", "{a} / 5:00 · {n} touches") : full ? L("Tageslimit erreicht: morgen zählt Freeplay wieder", "Daily limit reached: free play counts again tomorrow") : WHY[fp.why] || WHY.where, { a: clock(fp.activeMs), n: fp.touches }));
    }
  });

  const refresh = () => ctx.game.refresh().catch(() => {});
  ctx.on("block", refresh);
  ctx.on("freeplay", (m) => {
    refresh();
    if (m && m.stage === "failed") ctx.ui.toast(L("Freeplay ist nicht gestartet", "Free play did not start"), "error");
  });
  ctx.on("heat", (m) => {
    if (!m || m.stage !== "running") refresh();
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
