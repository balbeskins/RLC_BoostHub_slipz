"use strict";

const logic = require("./logic");
const texts = require("./texts");

/**
 * Squad voice (main process, player careers): the user proposes roster changes to the coach and the org.
 *
 *   start / bench    the coach answers in the chat right away. A "yes" puts the change into his pick
 *                    (league:managerPick) for two series, a trial for one; afterwards he judges it by the
 *                    results and trust goes up or down (the game's own "trust", the "Vertrauen" 0-100).
 *   sign / release   the coach takes it to the org, which answers after 1-3 days in the chat and the inbox.
 *                    A "yes" is a real transfer (the game's completeTransfer).
 *
 * Everything runs through the shared career: morale (ctx.career.morale), relations and chemistry
 * (ctx.career.relate: wellbeing, rivals, Y and bot chemistry read them), the timeline (remember), news and Y
 * posts (the y-posts service). The chat lines are the game's own manager thread (chatSay), so they show
 * in the inbox chat like the game's messages.
 */
module.exports = function activate(ctx) {
  const store = ctx.store.define({ version: 1, defaults: logic.newData });
  const fn = (name) => {
    const f = ctx.game.get("league", name);
    return typeof f === "function" ? f : null;
  };
  const NEEDED = ["managerPick", "clubManager", "chatSay", "addTrust", "effRating"];
  let missing = null;
  function ready() {
    if (missing === null) {
      missing = NEEDED.filter((n) => !fn(n));
      if (missing.length) ctx.log.warn(`game parts missing, squad voice is off: ${missing.join(", ")}`);
    }
    return missing.length === 0;
  }
  const lang = () => (String(ctx.game.language() || "").toLowerCase().startsWith("de") ? "de" : "en");
  /** a text ({ de, en }) in the game's language through ctx.t; the old de/en pick where ctx has no t */
  const t = (o, vars) => (typeof ctx.t === "function" ? ctx.t(o, vars) : texts.fill(o[lang()] || o.en, vars));
  /** one of texts.js's lines (variant picked with rnd) in the game's language */
  const say = (key, vars, rnd) => {
    const o = texts.text(key, rnd);
    return o ? t(o, vars) : "";
  };
  const setting = (key, state) => ctx.settings.get(key, state);
  const safe = (what, run, fallback) => {
    try {
      return run();
    } catch (e) {
      ctx.log.warn(`${what}: ${(e && e.message) || e}`);
      return fallback;
    }
  };

  // ------------------------------------------------------------------ facts

  const playerOf = (state, id) => (id == null ? null : (state.players || []).find((p) => p && p.id === id) || null);
  const teamOf = (state, id) => (state.teams || []).find((t) => t && t.id === id) || null;
  const nameOf = (state, id) => (playerOf(state, id) || {}).name || "?";
  const rating = (p) => (p ? safe("effRating", () => fn("effRating")(p), p.rating || 0) : 0);
  const chem = (a, b) => logic.chemistry(ctx.career.score(a, b), ctx.career.score(b, a));
  const available = (state, p) => {
    const f = fn("isAvailable");
    return !!p && !p.retired && (f ? !!safe("isAvailable", () => f(state, p), true) : true);
  };

  /** is this a career where the user has a club and a coach to talk to? */
  function on(state) {
    if (!state || !ready() || setting("enabled", state) === false) return false;
    if (!ctx.career.isPlayer(state)) return false;
    const team = teamOf(state, state.userTeamId);
    const user = playerOf(state, state.userPlayerId);
    // (Road to Pro without a club: the team there is only a place to stand in, no org that could sign anybody)
    return !!team && !team.national && !team.rlcFreeAgent && !!user && user.teamId === team.id;
  }

  /** the squad as the coach sees it today (his pick includes our active changes) */
  function facts(state) {
    const team = teamOf(state, state.userTeamId);
    const user = playerOf(state, state.userPlayerId);
    const manager = safe("clubManager", () => fn("clubManager")(state, team), null);
    const pick = safe("managerPick", () => fn("managerPick")(state), []) || [];
    const ids = (team.playerIds || []).filter((id) => {
      const p = playerOf(state, id);
      return p && !p.retired;
    });
    const favs = manager && fn("managerFavs") ? safe("managerFavs", () => fn("managerFavs")(state, team), []) : [];
    const scorer = fn("pickScorer") ? safe("pickScorer", () => fn("pickScorer")(state), null) : null;
    const score = (id) => (scorer ? scorer(id) : rating(playerOf(state, id)));
    const morale = (id) => {
      const p = playerOf(state, id);
      return p && typeof p.morale === "number" ? p.morale : 60;
    };
    const mood = ids.length ? ids.reduce((a, id) => a + morale(id), 0) / ids.length : 60;
    const role = fn("squadStatusKey") ? safe("squadStatusKey", () => fn("squadStatusKey")(state), null) : null;
    return { team, user, manager, pick, ids, favs: favs || [], score, morale, mood, role: role || "rotation" };
  }

  const trustOf = (state) => Math.max(0, Math.min(100, Number(state.trust) || 0));
  const muted = (state) => (fn("managerMutedUntil") ? safe("managerMutedUntil", () => fn("managerMutedUntil")(state), null) : null);
  const windowOf = (state) => (fn("transferWindow") ? safe("transferWindow", () => fn("transferWindow")(state), null) : null);
  const rosterMin = (state) => (fn("rosterMin") ? safe("rosterMin", () => fn("rosterMin")(state), 3) : 3);
  const rosterMax = (state) => (fn("rosterMax") ? safe("rosterMax", () => fn("rosterMax")(state), 6) : 6);
  const valueOf = (state, p) => (fn("playerValue") ? safe("playerValue", () => fn("playerValue")(state, p), 0) : (p.rating || 50) * 2000);

  // ------------------------------------------------------------------ the chat (the game's manager thread)

  function coachName(state) {
    const f = facts(state);
    return (f.manager && f.manager.name) || t({ de: "Der Trainer", en: "The manager" });
  }
  function iSay(state, text) {
    safe("chatSay", () => fn("chatSay")(state, "manager", "me", text), null);
  }
  function coachSays(state, text, unread) {
    safe("chatSay", () => fn("chatSay")(state, "manager", "them", text, { name: coachName(state), unread: !!unread }), null);
  }
  function addTrust(state, delta) {
    if (!delta) return 0;
    return safe("addTrust", () => fn("addTrust")(state, delta), 0) || 0;
  }
  function yPost(authorId, key, vars, rnd, tone) {
    if (setting("yPosts") === false) return;
    const y = ctx.services && ctx.services.get ? ctx.services.get("y-posts") : null;
    if (!y || typeof y.post !== "function") return;
    const both = texts.both(key, vars, rnd);
    safe("y-posts", () => y.post({ author: authorId, kind: "squad-voice", vars: { textDe: both.de, textEn: both.en, text: both.en, tone } }), null);
  }

  // ------------------------------------------------------------------ what the window may offer

  /** why a wish of this kind cannot be made right now (a short text), or null */
  function blocked(state, kind, f) {
    const m = muted(state);
    if (m) return t({ de: "Der Trainer liest deine Nachrichten gerade nicht.", en: "The manager is not reading your messages right now." });
    const chat = state.careerChat && state.careerChat.threads && state.careerChat.threads.manager;
    if (chat && chat.pending) return t({ de: "Beantworte zuerst seine Frage.", en: "Answer him first." });
    const d = store.get(state);
    if (kind === "start" || kind === "bench") {
      if (d.changes.length) return t({ de: "Ein Wechsel von dir läuft schon.", en: "One of your changes is already running." });
      if (f.ids.length <= 3) return t({ de: "Niemand sitzt auf der Bank.", en: "Nobody is on the bench." });
    } else {
      if (setting("orgWishes", state) === false) return t({ de: "In den Einstellungen ausgeschaltet.", en: "Turned off in the settings." });
      if (d.pending.some((p) => p.kind === kind)) return t({ de: "Die Org prüft schon einen Vorschlag von dir.", en: "The org is already looking at one of your proposals." });
      const w = windowOf(state);
      if (w && w.open === false) return t({ de: "Das Transferfenster ist zu.", en: "The transfer window is shut." });
      if (kind === "release" && f.ids.length <= rosterMin(state)) return t({ de: "Der Kader ist schon klein.", en: "The squad is small already." });
    }
    return null;
  }

  function view(state) {
    if (!on(state)) return null;
    const f = facts(state);
    const d = store.get(state);
    const uid = f.user.id;
    const mates = f.ids
      .filter((id) => id !== uid)
      .map((id) => {
        const p = playerOf(state, id);
        return {
          id,
          name: p.name,
          rating: Math.round(rating(p)),
          age: p.age || null,
          starter: f.pick.includes(id),
          available: available(state, p),
          chem: chem(uid, id),
          morale: Math.round(f.morale(id)),
          fav: f.favs.includes(id),
        };
      });
    const why = {};
    for (const k of logic.KINDS) why[k] = blocked(state, k, f);
    return {
      on: true,
      userId: uid,
      teamId: f.team.id,
      inThree: f.pick.includes(uid),
      starters: f.pick.slice(),
      mates,
      trust: trustOf(state),
      why,
      changes: d.changes.map((c) => ({ in: c.in, out: c.out, inName: nameOf(state, c.in), outName: nameOf(state, c.out), series: c.series })),
      pending: d.pending.map((p) => ({ kind: p.kind, id: p.id, name: nameOf(state, p.id), due: p.due })),
    };
  }

  ctx.ui.snapshot((state) => safe("view", () => view(state), null));
  ctx.actions.register("view", () => {
    const state = ctx.game.state();
    return safe("view", () => view(state), null);
  });

  /** players the org could sign: better than the weakest of the three, roughly affordable, sorted by fit */
  ctx.actions.register("candidates", () => {
    const state = ctx.game.state();
    if (!on(state)) return [];
    const f = facts(state);
    const uid = f.user.id;
    const weakest = Math.min(...f.pick.map((id) => rating(playerOf(state, id))));
    const budget = Number(f.team.budget) || 0;
    const residency = fn("residencyBlock");
    const out = [];
    for (const p of state.players || []) {
      if (!p || p.retired || p.isUser || p.rlcCoop != null || p.teamId === f.team.id || p.nation) continue;
      const club = p.teamId >= 0 ? teamOf(state, p.teamId) : null;
      if (club && club.national) continue;
      const r = rating(p);
      if (r < weakest - 1) continue;
      const value = club ? valueOf(state, p) : 0;
      if (value > budget * 1.6) continue;
      if (residency && safe("residencyBlock", () => residency(state, f.team, p), false)) continue;
      const c = chem(uid, p.id);
      out.push({ id: p.id, name: p.name, rating: Math.round(r), age: p.age || null, club: club ? club.name : null, value, chem: c, fit: r - weakest + c / 25 - (value > budget ? 6 : 0) });
    }
    return out.sort((a, b) => b.fit - a.fit).slice(0, 12);
  });

  // ------------------------------------------------------------------ a wish

  ctx.actions.register("ask", (q) => {
    const state = ctx.game.state();
    if (!on(state)) return { ok: false, error: t({ de: "Hier gibt es keinen Trainer, mit dem du reden kannst.", en: "There is no coach to talk to here." }) };
    const kind = String((q && q.kind) || "");
    if (!logic.KINDS.includes(kind)) return { ok: false, error: "unknown wish" };
    const f = facts(state);
    const why = blocked(state, kind, f);
    if (why) return { ok: false, error: why };
    const res = kind === "start" || kind === "bench" ? askLineup(state, f, kind, q) : askOrg(state, f, kind, q);
    if (res.ok) {
      store.get(state).asks.push({ date: state.currentDate, kind });
      store.get(state).asks = store.get(state).asks.slice(-20);
      ctx.game.save();
    }
    return res;
  });

  function askLineup(state, f, kind, q) {
    const uid = f.user.id;
    const bench = f.ids.filter((id) => !f.pick.includes(id) && available(state, playerOf(state, id)));
    let inId = q.in != null ? Number(q.in) : null;
    let outId = q.out != null ? Number(q.out) : null;
    const byScore = (list) => list.slice().sort((a, b) => f.score(b) - f.score(a));
    if (kind === "start") {
      if (!bench.includes(inId)) return { ok: false, error: t({ de: "Er sitzt nicht auf der Bank oder ist nicht fit.", en: "He is not on the bench or not fit." }) };
      // the coach picks who makes way: his weakest starter (never you)
      if (outId == null || !f.pick.includes(outId) || outId === uid) {
        const others = f.pick.filter((id) => id !== uid);
        if (!others.length) return { ok: false, error: "no starter to replace" };
        outId = byScore(others).pop();
        q.coachPicks = true;
      }
    } else {
      if (!f.pick.includes(outId) || outId === uid) return { ok: false, error: t({ de: "Er steht nicht in der Startformation.", en: "He is not in the starting three." }) };
      inId = byScore(bench.filter((id) => id !== outId))[0];
      if (inId == null) return { ok: false, error: t({ de: "Niemand sitzt auf der Bank.", en: "Nobody is on the bench." }) };
    }
    const pin = playerOf(state, inId);
    const pout = playerOf(state, outId);
    const vars = { in: pin.name, out: pout.name };
    const rnd = ctx.career.rand(`squad-voice:${state.currentDate}:${kind}:${inId}:${outId}`);
    iSay(state, say(kind === "bench" ? "ask.bench" : q.coachPicks ? "ask.startCoach" : "ask.start", vars, rnd));

    const d = store.get(state);
    const facts1 = {
      kind,
      trust: trustOf(state),
      role: f.role,
      recent: logic.recentAsks(d.asks, state.currentDate),
      openness: setting("openness", state) || "normal",
      ratingIn: rating(pin),
      ratingOut: rating(pout),
      chemIn: chem(uid, inId),
      chemOut: chem(uid, outId),
      moraleIn: f.morale(inId),
      moraleOut: f.morale(outId),
      teamMood: f.mood,
      style: f.manager && f.manager.style,
      ageIn: pin.age,
      ageOut: pout.age,
      outIsFav: f.favs.includes(outId),
      inIsFav: f.favs.includes(inId),
    };
    const j = logic.judgeLineup(facts1, rnd());
    const lines = [];
    if (j.outcome === "no") {
      lines.push(say(`no.${texts.has("no." + j.reason) ? j.reason : "gut"}`, vars, rnd));
      const lost = addTrust(state, logic.refusalCost(j.score));
      ctx.career.morale(f.user, -2);
      ctx.career.relate(`coach:${f.team.id}`, uid, -1, "squad-voice: lineup wish turned down");
      coachSays(state, lines.join(" "));
      remember(state, "squad-voice.lineup", say("mem.lineup", { ...vars, answer: say("answer.no") }), [uid, inId, outId]);
      ctx.log.info(`lineup wish (${kind}) ${pin.name} for ${pout.name}: no (${j.reason}, score ${j.score}, trust ${lost})`);
      return { ok: true, kind, outcome: "no", reason: j.reason, reply: lines.join(" "), trust: lost };
    }
    const series = logic.SERIES[j.outcome];
    lines.push(say(`yes.${texts.has("yes." + j.reason) ? j.reason : "gut"}`, vars, rnd));
    lines.push(say(j.outcome === "yes" ? "then.yes" : "then.trial", { ...vars, n: series }, rnd));
    const quiet = trustOf(state) >= 60;
    if (trustOf(state) < 50) lines.push(say("then.onYou", vars, rnd));
    else if (quiet) lines.push(say("then.quiet", vars, rnd));
    coachSays(state, lines.join(" "));

    d.changes.push({ kind, in: inId, out: outId, series, outcome: j.outcome, since: state.currentDate, skip: playedIds(state, f.team.id, state.currentDate) });
    // the dressing room: the one coming in is happy and thanks you, the one going out is not
    const big = j.outcome === "yes";
    ctx.career.morale(pin, big ? 5 : 3);
    ctx.career.morale(pout, big ? -5 : -3);
    ctx.career.relate(inId, uid, big ? 8 : 5, "squad-voice: backed me for a start");
    const learns = rnd() < (quiet ? 0.2 : 0.55);
    if (learns) ctx.career.relate(outId, uid, kind === "bench" ? -12 : -8, "squad-voice: talked me out of the side");
    if (rnd() < 0.45) yPost(inId, "y.in", { user: f.user.name }, rnd, "warm");
    if (learns && rnd() < 0.4) yPost(outId, "y.out", { user: f.user.name }, rnd, "salty");
    remember(state, "squad-voice.lineup", say("mem.lineup", { ...vars, answer: say(`answer.${j.outcome}`) }), [uid, inId, outId]);
    ctx.log.info(`lineup wish (${kind}) ${pin.name} for ${pout.name}: ${j.outcome} (${j.reason}, score ${j.score})`);
    return { ok: true, kind, outcome: j.outcome, reason: j.reason, reply: lines.join(" "), series };
  }

  function askOrg(state, f, kind, q) {
    const uid = f.user.id;
    const id = Number(kind === "sign" ? q.in : q.out);
    const p = playerOf(state, id);
    if (!p || p.retired || p.isUser) return { ok: false, error: "no such player" };
    // a friend of the shared career decides about his own club
    if (kind === "sign" && p.rlcCoop != null) return { ok: false, error: t({ de: "Ihn spielt ein Freund. Er entscheidet selbst über seinen Club.", en: "A friend plays him. He decides about his club himself." }) };
    if (kind === "sign" && p.teamId === f.team.id) return { ok: false, error: t({ de: "Er spielt schon bei euch.", en: "He already plays for you." }) };
    if (kind === "release" && p.teamId !== f.team.id) return { ok: false, error: t({ de: "Er spielt nicht bei euch.", en: "He does not play for you." }) };
    const club = p.teamId >= 0 ? teamOf(state, p.teamId) : null;
    const rnd = ctx.career.rand(`squad-voice:${state.currentDate}:${kind}:${id}`);
    const vars = { in: p.name, out: p.name, club: club ? club.name : "" };
    iSay(state, say(kind === "release" ? "ask.release" : club ? "ask.sign" : "ask.signFree", vars, rnd));
    const reply = say("org.taken", vars, rnd);
    coachSays(state, reply);
    const [lo, hi] = logic.ORG_DAYS;
    const due = logic.addDays(state.currentDate, lo + Math.floor(rnd() * (hi - lo + 1)));
    store.get(state).pending.push({ kind, id, asked: state.currentDate, due, recent: logic.recentAsks(store.get(state).asks, state.currentDate) });
    ctx.log.info(`org wish (${kind}) ${p.name}: answer on ${due}`);
    return { ok: true, kind, outcome: "pending", reply, due };
  }

  // ------------------------------------------------------------------ the coach's pick

  if (ctx.hooks.has("league:managerPick")) {
    ctx.hooks.around("league:managerPick", (next, state, ...rest) => {
      const pick = next(state, ...rest);
      if (!Array.isArray(pick) || !state) return pick;
      return safe(
        "managerPick",
        () => {
          const d = store.get(state);
          if (!d.changes.length || !on(state)) return pick;
          const team = teamOf(state, state.userTeamId);
          const scorer = fn("pickScorer") ? fn("pickScorer")(state) : null;
          return logic.applyChanges(pick, d.changes, {
            user: state.userPlayerId,
            inTeam: (id) => (team.playerIds || []).includes(id),
            available: (id) => available(state, playerOf(state, id)),
            score: (id) => (scorer ? scorer(id) : rating(playerOf(state, id))),
          });
        },
        pick
      );
    });
  } else ctx.log.warn("game function managerPick not found: accepted lineup wishes cannot change the side");

  // ------------------------------------------------------------------ every day: reviews and the org's answers

  /** ids of the team's fixtures already played on a date (they do not count for a change made that day) */
  function playedIds(state, teamId, date) {
    return (state.fixtures || []).filter((x) => x && x.played && x.date === date && (x.homeId === teamId || x.awayId === teamId)).map((x) => x.id);
  }

  function tick(state) {
    if (!on(state)) return;
    const d = store.get(state);
    let changed = false;
    for (const c of d.changes.slice()) changed = reviewChange(state, d, c) || changed;
    for (const p of d.pending.slice()) {
      if (String(state.currentDate) < String(p.due)) continue;
      d.pending.splice(d.pending.indexOf(p), 1);
      safe("org answer", () => orgAnswer(state, p), null);
      changed = true;
    }
    if (changed) ctx.game.save();
  }

  function reviewChange(state, d, c) {
    const team = teamOf(state, state.userTeamId);
    const gone = !team || !(team.playerIds || []).includes(c.in);
    const fixtures = (state.fixtures || []).filter(
      (x) => x && x.played && x.date >= c.since && !(c.skip || []).includes(x.id) && (x.homeId === team.id || x.awayId === team.id) && x.homeWins !== x.awayWins
    );
    if (!gone && fixtures.length < c.series) return false;
    d.changes.splice(d.changes.indexOf(c), 1);
    if (gone) return true;
    const games = fixtures.slice(0, c.series);
    const wins = games.filter((x) => (x.homeId === team.id ? x.homeWins > x.awayWins : x.awayWins > x.homeWins)).length;
    const r = logic.review({ wins, losses: games.length - wins });
    const rnd = ctx.career.rand(`squad-voice:review:${state.currentDate}:${c.in}`);
    const vars = { in: nameOf(state, c.in), out: nameOf(state, c.out), w: wins, l: games.length - wins };
    // a trial weighs half
    const delta = c.outcome === "trial" ? Math.round(r.trust / 2) : r.trust;
    addTrust(state, delta);
    coachSays(state, say(`review.${r.verdict}`, vars, rnd), true);
    if (r.verdict === "right") ctx.career.relate(`coach:${team.id}`, state.userPlayerId, 2, "squad-voice: the change worked");
    ctx.log.info(`lineup change ${vars.in} for ${vars.out} reviewed: ${wins}-${games.length - wins}, trust ${delta}`);
    return true;
  }

  function orgAnswer(state, p) {
    const f = facts(state);
    const uid = f.user.id;
    const pl = playerOf(state, p.id);
    const club = pl && pl.teamId >= 0 ? teamOf(state, pl.teamId) : null;
    const vars = { in: pl ? pl.name : "?", out: pl ? pl.name : "?", club: club ? club.name : "", team: f.team.name, user: f.user.name };
    const rnd = ctx.career.rand(`squad-voice:org:${state.currentDate}:${p.kind}:${p.id}`);
    const w = windowOf(state);
    let j;
    let why = null;
    if (!pl || pl.retired || (p.kind === "sign" ? pl.teamId === f.team.id : pl.teamId !== f.team.id)) why = "gone";
    else if (w && w.open === false) why = "window";
    else if (p.kind === "sign" && fn("residencyBlock") && safe("residencyBlock", () => fn("residencyBlock")(state, f.team, pl), false)) why = "gone";
    if (why) j = { outcome: "no", reason: why, score: -1 };
    else {
      const starters = f.pick.map((id) => rating(playerOf(state, id)));
      const facts1 = {
        kind: p.kind,
        trust: trustOf(state),
        role: f.role,
        recent: p.recent || 0,
        openness: setting("openness", state) || "normal",
        rating: rating(pl),
        weakestStarter: Math.min(...starters),
        avgStarter: starters.reduce((a, b) => a + b, 0) / (starters.length || 1),
        chem: chem(uid, pl.id),
        value: p.kind === "sign" && club ? valueOf(state, pl) : 0,
        budget: Number(f.team.budget) || 0,
        squadSize: f.ids.length,
        rosterMin: rosterMin(state),
        rosterMax: rosterMax(state),
        contractSeasons: pl.contractSeasons,
        isFav: f.favs.includes(pl.id),
        isStarter: f.pick.includes(pl.id),
        wouldStep: p.kind === "sign" ? wouldStep(state, pl, club, f) : undefined,
        mates: p.kind === "release" ? mateFeeling(f, uid, pl.id) : 0,
      };
      j = logic.judgeOrg(facts1, rnd());
    }
    const yes = j.outcome === "yes" && (p.kind === "sign" ? sign(state, f, pl, club) : release(state, f, pl));
    const lines = [];
    if (yes) {
      lines.push(say(`org.yes.${p.kind}`, vars, rnd));
      const wk = `org.yesWhy.${j.reason}`;
      lines.push(say(texts.has(wk) ? wk : "org.yesWhy.gut", vars, rnd));
    } else {
      lines.push(say(`org.no.${p.kind}`, vars, rnd));
      const key = p.kind === "release" && j.reason === "rating" ? "org.noWhy.ratingRelease" : `org.noWhy.${j.reason}`;
      lines.push(say(texts.has(key) ? key : "org.noWhy.gut", vars, rnd));
      if (why == null) {
        addTrust(state, -1);
        ctx.career.relate(`club:${f.team.id}`, uid, -1, "squad-voice: proposal turned down");
      }
    }
    const text = lines.join(" ");
    coachSays(state, text, true);
    ctx.career.mail({ title: say("org.mailTitle"), body: text, type: "news" }, state);
    const what = say(`what.${p.kind}`, vars);
    remember(state, `squad-voice.${p.kind}`, say("mem.org", { what, answer: say(yes ? "answer.yes" : "answer.no") }), [uid, p.id]);
    ctx.log.info(`org answer (${p.kind}) ${vars.in}: ${yes ? "yes" : "no"} (${j.reason})`);
  }

  /** does a player want to come? A starter of a stronger club does not step down */
  function wouldStep(state, pl, club, f) {
    if (!club) return true;
    const al = fn("autoLineup");
    const ts = fn("teamStrength");
    if (!al || !ts) return true;
    return safe(
      "wouldStep",
      () => {
        const theirs = al(state, club);
        if (!theirs.includes(pl.id)) return true;
        return ts(state, theirs) <= ts(state, al(state, f.team)) + 3;
      },
      true
    );
  }

  /** what the rest of the squad thinks of a player (average relation of the mates, the user left out) */
  function mateFeeling(f, uid, id) {
    const mates = f.ids.filter((m) => m !== uid && m !== id);
    if (!mates.length) return 0;
    return mates.reduce((a, m) => a + ctx.career.score(m, id), 0) / mates.length;
  }

  function sign(state, f, pl, club) {
    const done = fn("completeTransfer");
    if (!done) return false;
    const value = club ? valueOf(state, pl) : 0;
    const fee = club ? (fn("roundFee") ? safe("roundFee", () => fn("roundFee")(state, value * 1.05), Math.round(value * 1.05)) : Math.round(value * 1.05)) : 0;
    if (fee > (Number(f.team.budget) || 0)) return false;
    const ok = safe("completeTransfer", () => (done(state, pl, club, f.team, fee, 2, null), true), false);
    if (!ok) return false;
    const rnd = ctx.career.rand(`squad-voice:signed:${pl.id}`);
    const vars = { in: pl.name, team: f.team.name, user: f.user.name };
    ctx.career.relate(pl.id, f.user.id, 10, "squad-voice: brought me to the club");
    ctx.career.morale(pl, 4);
    // one more for the three: the bench feels it
    for (const id of f.ids) if (id !== f.user.id && !f.pick.includes(id)) ctx.career.morale(playerOf(state, id), -2);
    addTrust(state, 1);
    ctx.career.news({ headline: say("news.signed", vars), body: say("news.signedBody", vars), category: "transfer", teamId: f.team.id, playerId: pl.id }, state);
    if (rnd() < 0.6) yPost(pl.id, "y.signed", vars, rnd, "warm");
    return true;
  }

  function release(state, f, pl) {
    const done = fn("completeTransfer");
    if (!done || f.ids.length <= rosterMin(state)) return false;
    const ok = safe("completeTransfer", () => (done(state, pl, f.team, null, 0, null, null), true), false);
    if (!ok) return false;
    const rnd = ctx.career.rand(`squad-voice:released:${pl.id}`);
    const vars = { out: pl.name, team: f.team.name, user: f.user.name };
    if (rnd() < 0.6) ctx.career.relate(pl.id, f.user.id, -15, "squad-voice: pushed me out of the club");
    // his friends in the squad do not like it; if nobody liked him, the room breathes
    for (const id of f.ids) {
      if (id === f.user.id || id === pl.id) continue;
      const s = ctx.career.score(id, pl.id);
      if (s > 20) {
        ctx.career.relate(id, f.user.id, -4, "squad-voice: a friend was let go");
        ctx.career.morale(playerOf(state, id), -2);
      } else if (s < -20) ctx.career.morale(playerOf(state, id), 1);
    }
    ctx.career.news({ headline: say("news.released", vars), body: say("news.releasedBody", vars), category: "transfer", teamId: f.team.id, playerId: pl.id }, state);
    if (rnd() < 0.5) yPost(pl.id, "y.released", vars, rnd, "neutral");
    return true;
  }

  function remember(state, type, text, players) {
    safe("remember", () => ctx.career.remember({ type, text, players: players.filter((x) => x != null), teams: [state.userTeamId] }, ctx.id), null);
  }

  ctx.events.on("game:day-advanced", ({ state }) => safe("tick", () => tick(state), null));
  ctx.events.on("game:career-loaded", ({ state }) => safe("tick", () => tick(state), null));

  ctx.services.provide("squad-voice", {
    /** the active lineup changes and open org proposals (read only) */
    view: () => safe("view", () => view(ctx.game.state()), null),
  });
};
