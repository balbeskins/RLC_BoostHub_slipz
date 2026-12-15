"use strict";

/**
 * Training (game window): Career → Training, and a home card.
 *  - Today: the day's XP against its limit, the streak, free play right now (counting, or why not).
 *  - The last result, big: a Heatseeker score or a drill's time against the old best, the XP, what opened.
 *  - The week's three goals.
 *  - Heatseeker: three bots, each with its record; a win opens the next one.
 *  - The drill of the week: how close the next drill is, and the record book (best and last runs per map).
 *  - What was trained lately.
 */
module.exports = function activate(ctx) {
  const kit = ctx.ui.kit;
  const { h } = ctx.dom;
  const t = ctx.t;
  const L = (de, en) => ({ de, en });
  const TAB = "training.page";

  ctx.ui.addStyle(`
    .tr-bar { position: relative; height: 10px; border-radius: 5px; background: var(--rlc-line); overflow: hidden; margin: 10px 0 6px; }
    .tr-bar i { position: absolute; left: 0; top: 0; bottom: 0; background: var(--rlc-gold, #e5b453); border-radius: 5px; transition: width .4s ease; }
    .tr-bar.small { height: 6px; margin: 6px 0 2px; }
    .tr-line { color: var(--rlc-text-dim); font-size: 13px; line-height: 1.45; margin: 2px 0; }
    .tr-big { font-size: 40px; font-weight: 700; line-height: 1.1; letter-spacing: .5px; }
    .tr-big small { font-size: 16px; font-weight: 500; color: var(--rlc-text-dim); margin-left: 8px; }
    .tr-delta { font-size: 15px; font-weight: 600; margin-top: 4px; }
    .tr-delta.good { color: var(--rlc-gold, #e5b453); }
    .tr-row { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
    .tr-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .tr-live { font-size: 28px; font-weight: 700; }
    .tr-lock { opacity: .55; }
  `);

  let data = null;
  let loading = null;
  const snap = () => ctx.snapshot();

  function load(force) {
    if (loading && !force) return loading;
    loading = ctx.invoke("view").then(
      (v) => {
        data = v;
        loading = null;
        return v;
      },
      (e) => {
        loading = null;
        throw e;
      }
    );
    return loading;
  }
  const reload = () => load(true).then(() => ctx.ui.refresh(), (e) => fail(e));
  function fail(e) {
    const msg = String((e && e.message) || e || "");
    if (msg.startsWith("locked:")) return ctx.ui.toast(L("Nicht während eines Matches", "Not during a match"), "error");
    ctx.log.warn("training: " + msg);
  }

  // ------------------------------------------------------------------ words and numbers

  const LEVEL = { easy: L("Pro-Bot", "Pro bot"), medium: L("All-Star-Bot", "All-Star bot"), hard: L("Nexto", "Nexto") };
  const LEVEL_TEXT = {
    easy: L("Psyonix-Bot auf Pro. Zum Reinkommen.", "Psyonix bot on Pro. To get going."),
    medium: L("Psyonix-Bot auf All-Star. Liest den Ball schon gut.", "Psyonix bot on All-Star. Reads the ball well already."),
    hard: L("Der Nexto-Bot des Hubs. Richtig schwer.", "The hub's Nexto bot. Really hard."),
  };
  const UNLOCK_TEXT = { medium: L("Gewinne gegen den Pro-Bot", "Beat the Pro bot"), hard: L("Gewinne gegen den All-Star-Bot", "Beat the All-Star bot") };
  const WHY = {
    off: L("Freeplay-Training ist in den Einstellungen aus.", "Free play training is off in the settings."),
    career: L("Lade eine Spielerkarriere.", "Load a player career."),
    plugin: L("Rocket League läuft nicht mit BoostHubs BakkesMod-Plugin. Starte das Spiel über den Hub (ein Match oder einen Drill), dann ins Freeplay.", "Rocket League is not running with BoostHub's BakkesMod plugin. Start the game through the hub (a match or a drill), then go to free play."),
    where: L("Geh in Rocket League ins Freeplay: dort zählt jede Minute mit dem Ball.", "Go to free play in Rocket League: every minute with the ball counts there."),
    match: L("Erst das Match fertig spielen.", "Finish the match first."),
    drill: L("Ein Drill läuft: der zählt für sich.", "A drill is running: it counts on its own."),
    heat: L("Ein Heatseeker-Match läuft.", "A Heatseeker match is running."),
    editor: L("Der Editor ist offen: Pause.", "The editor is open: paused."),
    old: L("Das BakkesMod-Plugin ist noch alt. Schliesse Rocket League einmal, dann aktualisiert der Hub es.", "The BakkesMod plugin is still old. Close Rocket League once, then the hub updates it."),
  };
  const GOAL = {
    freeplay: (n) => t(L("{n} Minuten Freeplay", "{n} minutes of free play"), { n }),
    heat: (n) => t(n === 1 ? L("1 Heatseeker-Sieg", "1 Heatseeker win") : L("{n} Heatseeker-Siege", "{n} Heatseeker wins"), { n }),
    drill: (g) => t(L("Drill der Woche mit Note {g} oder besser", "Drill of the week at grade {g} or better"), { g }),
  };
  const gradeKind = (g) => (g === "A" ? "gold" : g === "B" ? "ok" : g === "D" ? "warn" : g === "F" ? "bad" : "");
  const clock = (ms) => {
    const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };
  const secs = (v) => {
    if (v == null) return "–";
    const m = Math.floor(v / 60);
    const s = (v - m * 60).toFixed(1).padStart(4, "0");
    return m ? `${m}:${s}` : `${(+v).toFixed(1)} s`;
  };
  const result = (e) => (e == null ? "–" : e.score != null ? `${e.score}${e.total != null ? ` / ${e.total}` : ""}` : secs(e.seconds));
  const bar = (frac, small) => h("div", { class: ["tr-bar", small && "small"] }, h("i", { style: { width: `${Math.round(Math.max(0, Math.min(1, frac)) * 100)}%` } }));
  const line = (text) => h("p", { class: "tr-line" }, t(text));

  // ------------------------------------------------------------------ the page

  function page(el) {
    if (!data) {
      el.append(kit.empty({ size: "inline", text: L("Lädt …", "Loading …") }));
      load().then(() => ctx.ui.refresh(), (e) => fail(e));
      return;
    }
    const d = data;
    if (d.last) el.append(lastCard(d.last));
    el.append(kit.grid([todayCard(d), goalsCard(d)], { min: 320 }));
    el.append(kit.title(L("Heatseeker", "Heatseeker")));
    el.append(heatCards(d));
    el.append(kit.title(L("Drill der Woche", "Drill of the week")));
    el.append(drillCards(d));
    if (d.log.length) el.append(logCard(d));
  }

  function todayCard(d) {
    const fp = d.freeplay;
    const full = d.day.xp >= d.day.cap;
    const body = [
      h("div", { class: "tr-row" }, h("div", { class: "tr-big num" }, `${d.day.xp}`, h("small", {}, `/ ${d.day.cap} XP`)), d.streak.days > 1 ? kit.chip(t(L("Serie {n} Tage · +{p} %", "Streak {n} days · +{p} %"), { n: d.streak.days, p: Math.round(d.streak.bonus * 100) }), "gold") : null),
      bar(d.day.cap ? d.day.xp / d.day.cap : 0),
      line(full ? L("Tageslimit erreicht. Morgen zählt wieder alles.", "Daily limit reached. Everything counts again tomorrow.") : L("Freeplay und Heatseeker teilen sich das Tageslimit: 30 Minuten am Tag lohnen sich.", "Free play and Heatseeker share the daily limit: 30 minutes a day are worth it.")),
    ];
    body.push(kit.title(L("Freeplay", "Free play")));
    if (fp.counting) {
      body.push(h("div", { class: "tr-row" }, h("b", {}, `${clock(fp.activeMs)} / ${clock(fp.blockMs)}`), h("span", { class: "tr-line" }, t(L("{n} Ballkontakte", "{n} touches"), { n: fp.touches }))));
      body.push(bar(fp.activeMs / fp.blockMs, true));
      body.push(line(t(L("Läuft. Alle 5 Minuten mit mindestens {n} Ballkontakten gibt es XP.", "Counting. Every 5 minutes with at least {n} touches give XP."), { n: fp.blockTouches })));
    } else body.push(line(WHY[fp.why] || WHY.where));
    return kit.card({ title: L("Heute", "Today"), icon: "dumbbell", body });
  }

  function goalsCard(d) {
    const rows = d.goals.map((g) =>
      kit.row({
        title: GOAL[g.id] ? GOAL[g.id](g.target) : g.id,
        text: g.claimed ? t(L("Geschafft: +{xp} XP", "Done: +{xp} XP"), { xp: g.xp }) : g.id === "drill" ? t(L("Belohnung {xp} XP", "Reward {xp} XP"), { xp: g.xp }) : t(L("{now} von {of} · Belohnung {xp} XP", "{now} of {of} · reward {xp} XP"), { now: g.now, of: g.of, xp: g.xp }),
        icon: g.claimed ? "check" : "target",
        right: g.claimed ? kit.chip(L("Erledigt", "Done"), "ok") : null,
      })
    );
    return kit.list(rows, { title: L("Wochenziele", "Weekly goals") });
  }

  function lastCard(r) {
    let big;
    let sub = [];
    if (r.kind === "heat") {
      big = h("div", { class: "tr-big num" }, `${r.for} : ${r.against}`, h("small", {}, t(LEVEL[r.level] || r.level)));
      if (r.left) sub.push(line(L("Abgebrochen: zählt nicht.", "Left early: does not count.")));
      else {
        sub.push(h("div", { class: ["tr-delta", r.for > r.against && "good"] }, t(r.for > r.against ? L("Sieg", "Win") : r.for === r.against ? L("Unentschieden", "Draw") : L("Niederlage", "Loss")) + (r.overtime ? " (OT)" : "")));
        if (r.pb) sub.push(line(L("Neuer Bestwert auf dieser Stufe.", "A new best on this level.")));
        if (r.opened) sub.push(line(t(L("Neue Stufe offen: {l}", "New level open: {l}"), { l: t(LEVEL[r.opened]) })));
      }
    } else {
      const now = r.score != null ? `${r.score}${r.total != null ? ` / ${r.total}` : ""}` : secs(r.seconds);
      big = h("div", { class: "tr-big num" }, now, h("small", {}, [r.drillName, r.mapName].filter(Boolean).join(" · ")));
      if (r.pb) {
        const delta = r.seconds != null && r.oldSeconds != null ? `−${(r.oldSeconds - r.seconds).toFixed(1)} s` : r.score != null && r.oldScore != null ? `+${r.score - r.oldScore}` : "";
        sub.push(h("div", { class: "tr-delta good" }, t(L("Neuer Bestwert {d}", "New personal best {d}"), { d: delta }).trim()));
      } else if (r.first) sub.push(h("div", { class: "tr-delta good" }, t(L("Erster Lauf auf dieser Map", "First run on this map"))));
      else if (r.oldSeconds != null || r.oldScore != null) sub.push(line(t(L("Bestwert bleibt {b}", "Best stays {b}"), { b: r.oldScore != null ? String(r.oldScore) : secs(r.oldSeconds) })));
      if (r.openedName) sub.push(line(t(L("Freigeschaltet: {d}", "Unlocked: {d}"), { d: r.openedName })));
    }
    return kit.card({
      kicker: L("Letztes Training", "Last training"),
      title: r.kind === "heat" ? L("Heatseeker", "Heatseeker") : L("Drill der Woche", "Drill of the week"),
      icon: r.kind === "heat" ? "target" : "dumbbell",
      chip: r.grade ? t(L("Note {g}", "Grade {g}"), { g: r.grade }) : null,
      chipKind: gradeKind(r.grade),
      body: [big, ...sub, r.xp != null && !r.left ? line(t(r.capped ? L("+{xp} XP (Tageslimit erreicht)", "+{xp} XP (daily limit reached)") : L("+{xp} XP", "+{xp} XP"), { xp: r.xp })) : null],
      actions: [kit.button(L("OK", "OK"), { small: true, key: "tr/last/ok", onClick: () => ctx.invoke("seen").then(reload, fail) })],
    });
  }

  function heatCards(d) {
    const hs = d.heat;
    const cards = ["easy", "medium", "hard"].map((lv) => {
      const r = hs.levels[lv];
      const open = r.open;
      const runningHere = hs.running && hs.level === lv;
      const body = [line(LEVEL_TEXT[lv])];
      if (r.played) {
        body.push(kit.kv([
          [t(L("Bilanz", "Record")), `${r.wins} – ${r.draws} – ${r.losses}`],
          [t(L("Tore", "Goals")), `${r.goals} : ${r.against}`],
          [t(L("Bestes Spiel", "Best match")), r.best ? `${r.best.for} : ${r.best.against}` : "–"],
        ]));
      } else if (open) body.push(line(L("Noch nicht gespielt.", "Not played yet.")));
      if (!open) body.push(line(t(L("Offen nach: {w}", "Opens after: {w}"), { w: t(UNLOCK_TEXT[lv]) })));
      if (runningHere) {
        const lv2 = hs.live || {};
        body.push(h("div", { class: "tr-live num" }, lv2.stage === "running" ? `${lv2.for || 0} : ${lv2.against || 0}` : t(L("Startet …", "Starting …"))));
        if (lv2.stage === "running" && lv2.left != null) body.push(line(t(L("Noch {c}", "{c} left"), { c: clock(lv2.left * 1000) })));
      }
      const btn = kit.button(runningHere ? L("Läuft …", "Running …") : L("Spielen", "Play"), {
        kind: lv === highestOpen(hs) ? "gold" : "primary",
        icon: "play",
        key: `tr/heat/${lv}`,
        disabled: !open || hs.running,
        onClick: () => startHeat(lv),
      });
      return kit.card({ title: LEVEL[lv], icon: "target", className: open ? "" : "tr-lock", chip: r.wins ? t(L("{n} Siege", "{n} wins"), { n: r.wins }) : null, chipKind: "ok", body, actions: [btn] });
    });
    const wrap = h("div", {});
    wrap.append(line(L("Rocket Leagues Heatseeker: der Ball fliegt nach jedem Kontakt aufs Tor. Du gegen einen Bot, 5 Minuten, im Rocket League des Hubs.", "Rocket League's Heatseeker: the ball flies at a goal after every touch. You against a bot, 5 minutes, in the hub's Rocket League.")));
    wrap.append(kit.grid(cards, { min: 240 }));
    return wrap;
  }
  const highestOpen = (hs) => ["hard", "medium", "easy"].find((l) => hs.levels[l].open) || "easy";

  async function startHeat(level) {
    try {
      const r = await ctx.invoke("heat-start", { level });
      if (r && r.ok === false) {
        ctx.ui.toast(r.text || L("Heatseeker konnte nicht starten", "Heatseeker could not start"), "error");
        return;
      }
      ctx.ui.toast(L("Heatseeker startet: Rocket League kommt gleich", "Heatseeker is starting: Rocket League is coming up"));
      reload();
    } catch (e) {
      fail(e);
    }
  }

  function drillCards(d) {
    const wrap = h("div", {});
    if (d.unlock.on && d.unlock.next) {
      wrap.append(
        kit.card({
          title: t(L("Nächster Drill: {d}", "Next drill: {d}"), { d: d.unlock.nextName }),
          icon: "star",
          body: [
            bar(d.unlock.points / d.unlock.of),
            line(t(L("{p} von {of} Punkten. Note A im Drill der Woche: 3 Punkte, B: 2, C: 1. Kaufen geht auch, als Abkürzung.", "{p} of {of} points. Grade A in the drill of the week: 3 points, B: 2, C: 1. Buying works too, as a shortcut."), { p: d.unlock.points, of: d.unlock.of })),
          ],
        })
      );
    }
    if (!d.maps.length) {
      wrap.append(kit.empty({ size: "small", icon: "dumbbell", title: L("Noch keine Rekorde", "No records yet"), text: L("Spiel den Drill der Woche auf der Trainingsseite des Spiels: jede Zeit und jede Punktzahl landet hier.", "Play the drill of the week on the game's Training page: every time and every score ends up here.") }));
      return wrap;
    }
    const rows = d.maps
      .slice()
      .sort((a, b) => String(a.kindName).localeCompare(String(b.kindName)))
      .map((m) =>
        kit.row({
          title: `${m.kindName} · ${m.name}`,
          text: t(L("{n} Läufe · zuletzt {last}", "{n} runs · last {last}"), { n: m.runs, last: (m.last || []).slice(0, 3).map((e) => `${result(e)} (${e.grade})`).join(", ") }),
          icon: "medal",
          right: h("span", {}, kit.chip(result(m.best), m.best ? gradeKind(m.best.grade) : "")),
        })
      );
    wrap.append(kit.list(rows, { title: L("Rekordbuch", "Record book") }));
    return wrap;
  }

  function logCard(d) {
    const rows = d.log.map((e) => {
      let title;
      if (e.kind === "freeplay") title = e.idle ? t(L("Freeplay: {m} Minuten, zu wenig Ball ({n})", "Free play: {m} minutes, too little ball ({n})"), { m: e.minutes, n: e.touches }) : t(L("Freeplay: {m} Minuten, {n} Ballkontakte", "Free play: {m} minutes, {n} touches"), { m: e.minutes, n: e.touches });
      else if (e.kind === "heat") title = e.left ? t(L("Heatseeker gegen {l}: abgebrochen", "Heatseeker against {l}: left"), { l: t(LEVEL[e.level]) }) : t(L("Heatseeker gegen {l}: {f} : {a}", "Heatseeker against {l}: {f} : {a}"), { l: t(LEVEL[e.level]), f: e.for, a: e.against });
      else if (e.kind === "goal") title = t(L("Wochenziel geschafft", "Weekly goal done"));
      else title = t(L("Drill: {r}", "Drill: {r}"), { r: result(e) }) + (e.pb ? t(L(" · Bestwert", " · personal best")) : "");
      return kit.row({ title, text: e.date, right: e.xp ? kit.chip(`+${e.xp} XP`, e.pb ? "gold" : "") : e.grade ? kit.chip(e.grade, gradeKind(e.grade)) : null });
    });
    return kit.list(rows, { title: L("Zuletzt", "Lately") });
  }

  ctx.ui.addTab({
    id: TAB,
    section: "career",
    order: 8,
    title: L("Training", "Training"),
    subtitle: L("Freeplay, Heatseeker, Rekorde und Wochenziele", "Free play, Heatseeker, records and weekly goals"),
    banner: "stats",
    visible: () => !!snap(),
    badge: () => {
      const s = snap();
      return s && s.unseen ? "dot" : 0;
    },
    activate: () => {
      load(true).then(() => ctx.ui.refresh(), () => {});
    },
    render: (el) => {
      page(el);
      // the live numbers while the page is open (free play, a Heatseeker match)
      const timer = setInterval(() => {
        if (ctx.ui.page === TAB) load(true).then(() => ctx.ui.refresh(), () => {});
      }, 5000);
      return () => clearInterval(timer);
    },
  });

  ctx.ui.addHomeCard({
    id: "training.card",
    title: L("Training", "Training"),
    icon: "dumbbell",
    order: 30,
    visible: () => !!snap(),
    badge: () => {
      const s = snap();
      return s && s.unseen ? "dot" : 0;
    },
    hint: () => {
      const s = snap();
      return s ? `${s.xp} / ${s.cap} XP` : "";
    },
    render(el) {
      const s = snap();
      if (!s) return;
      el.append(
        h("div", { class: "tr-big num" }, `${s.xp}`, h("small", {}, `/ ${s.cap} XP`)),
        bar(s.cap ? s.xp / s.cap : 0),
        line(s.counting ? L("Freeplay zählt gerade mit.", "Free play is counting right now.") : L("Freeplay zählt, sobald du in Rocket League im Freeplay bist.", "Free play counts as soon as you are in free play in Rocket League.")),
        line(t(L("Wochenziele: {n} von {of}", "Weekly goals: {n} of {of}"), { n: s.goalsDone, of: s.goals })),
        s.streak > 1 ? line(t(L("Serie: {n} Tage", "Streak: {n} days"), { n: s.streak })) : null,
        h("div", { class: "tr-actions" }, kit.button(L("Zum Training", "Open training"), { kind: "gold", key: "tr/card/open", onClick: () => ctx.ui.select(TAB) }))
      );
    },
  });

  // ------------------------------------------------------------------ results while the hub is in the background

  const refreshIfOpen = () => {
    if (ctx.ui.page === TAB) reload();
    ctx.ui.update();
  };
  ctx.on("heat", (m) => {
    refreshIfOpen();
    if (!m) return;
    if (m.stage === "done" && m.result) {
      const r = m.result;
      ctx.ui.notify({
        kicker: t(L("Heatseeker", "Heatseeker")),
        title: `${r.for} : ${r.against} · ${t(L("Note", "Grade"))} ${r.grade}`,
        text: t(L("+{xp} XP", "+{xp} XP"), { xp: r.xp }),
        action: { label: L("Ansehen", "View"), run: () => ctx.ui.select(TAB) },
      });
    } else if (m.stage === "failed") ctx.ui.toast(L("Heatseeker ist ohne Ergebnis zu Ende gegangen", "Heatseeker ended without a result"), "error");
  });
  ctx.on("drill", (r) => {
    refreshIfOpen();
    if (r && (r.pb || r.openedName)) {
      ctx.ui.notify({
        kicker: t(L("Training", "Training")),
        title: r.openedName ? t(L("Freigeschaltet: {d}", "Unlocked: {d}"), { d: r.openedName }) : t(L("Neuer Bestwert", "New personal best")),
        text: [r.drillName, r.mapName].filter(Boolean).join(" · "),
        action: { label: L("Ansehen", "View"), run: () => ctx.ui.select(TAB) },
      });
    }
  });
  ctx.on("block", refreshIfOpen);
  ctx.on("goal", (m) => {
    refreshIfOpen();
    if (m) ctx.ui.notify({ kicker: t(L("Training", "Training")), title: t(L("Wochenziel geschafft", "Weekly goal done")), text: t(L("+{xp} XP", "+{xp} XP"), { xp: m.xp }) });
  });
};
