"use strict";

const M = require("./model");

/**
 * Player condition (main process).
 *
 *  - the condition (fitness, mind, fatigue) is the core's shared one: read with ctx.career.condition, changed only
 *    with ctx.career.nudge. This plugin owns its daily dynamics: load from series, drills and training, recovery,
 *    the head drifting home, burnout.
 *  - what happened since the last look is found in the save itself (played series, the drill log, the training
 *    date, finished events), so a jump over many days is caught up once and nothing is counted twice.
 *  - effects only through ctx.career.modify: rating (fatigue, body, head, the user's pull on the team, chemistry),
 *    training gains, morale changes of the user.
 *  - chemistry between the user and his mates grows (or cools) from series played together: ctx.career.relate.
 *  - help the user can book (player career): rest day, physio, sports psychologist, short holiday.
 */
module.exports = function activate(ctx) {
  const store = ctx.store.define({
    version: 1,
    defaults: () => ({
      lastDay: null, // the day the dynamics ran up to (that day itself not yet)
      floor: null, // series before this date are old news
      seen: {}, // series already counted: id -> date
      loads: {}, // date -> { playerId: 1 } days with load (recovery is smaller then)
      drillKey: null, // the newest drill of the drill log already counted
      trainDate: null, // the last manager training session already counted
      titles: {}, // "season:eventId" of finished events already looked at
      streak: 0, // the user's team: +wins / -losses in a row
      role: null, // the user's role at his club last time (player career)
      people: {}, // playerId -> { high: days at the limit, burnout: date|null, b: benchedRun }
      chem: {}, // mateId -> chemistry band last time (for the timeline)
      hist: [], // the user's condition, one sample per day: { d, f, m, x }
      log: [], // the latest changes of the user's condition: { d, why, by, ch }
      help: {}, // key -> { last, until }
      flags: {}, // thresholds already reported
      alerts: [], // notifications for the window: { id, kind, date }
      alertSeq: 0,
    }),
  });

  const league = (/** @type {string} */ name) => {
    const f = ctx.game.get("league", name);
    return typeof f === "function" ? f : null;
  };
  const setting = (/** @type {string} */ key, /** @type {any} */ state) => ctx.settings.get(key, state);
  const isPlayer = (/** @type {any} */ state) => ctx.career.isPlayer(state);
  const userOf = (/** @type {any} */ state) => (isPlayer(state) ? ctx.career.player(state) : null);
  /** what a thinks of b, read only (creates nothing in the save) */
  const score = (/** @type {any} */ a, /** @type {any} */ b) =>
    typeof ctx.career.score === "function" ? Number(ctx.career.score(a, b)) || 0 : ctx.career.relation(a, b).score;
  const person = (/** @type {any} */ d, /** @type {any} */ id) => (d.people[id] = d.people[id] || { high: 0, burnout: null });
  const lang = () => {
    try {
      return ctx.game.language() === "de" ? "de" : "en";
    } catch (e) {
      return "en";
    }
  };
  // texts in the game's language (ctx.t: other languages by the English text); by hand in tests without ctx.t
  const tx = (/** @type {{ de: string, en: string }} */ o, /** @type {Record<string, any>} */ vars) =>
    typeof ctx.t === "function"
      ? ctx.t(o, vars)
      : String(o[lang()] || o.en).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
  const money = (/** @type {number} */ n) => {
    const f = league("fmtMoney");
    try {
      if (f) return String(f(n));
    } catch (e) {
      /* plain below */
    }
    return "$" + Math.round(n);
  };

  if (!league("startAbsence")) ctx.log.warn("league startAbsence not found: worn out teammates never drop out");

  /** the players this plugin looks after: the user's club (the user included), never other clubs */
  function tracked(/** @type {any} */ state) {
    const list = ctx.career.squad(state).slice();
    const user = userOf(state);
    if (user && !user.retired && !list.includes(user)) list.push(user);
    return list;
  }

  // ------------------------------------------------------------------ the user's log and history

  /** keep the latest changes of the user's condition (from every plugin), for "why" on the page */
  ctx.events.on("career:condition", (/** @type {any} */ e) => {
    try {
      const state = ctx.game.state();
      if (!state || !e || !isPlayer(state) || e.playerId !== state.userPlayerId || !ctx.game.runsFor(state)) return;
      const ch = {};
      for (const k of ["fitness", "mind", "fatigue"]) {
        const v = M.r1((e.after[k] || 0) - (e.before[k] || 0));
        if (Math.abs(v) >= 0.1) ch[k] = v;
      }
      if (!Object.keys(ch).length) return;
      const d = store.get(state);
      const date = state.currentDate;
      const last = d.log[0];
      // the day-by-day changes of this plugin are one entry until something else happens
      const daily = e.by === ctx.id && /^daily\b/.test(String(e.why || ""));
      const days = daily ? Number((/\((\d+) days\)/.exec(e.why) || [])[1]) || 1 : 0;
      const same = last && last.by === (e.by || "") && (daily ? last.why === "daily" : last.d === date && last.why === e.why);
      if (same) {
        for (const [k, v] of Object.entries(ch)) last.ch[k] = M.r1((last.ch[k] || 0) + v);
        if (daily) {
          last.n = (last.n || 1) + days;
          last.d = date;
        }
      } else {
        d.log.unshift({ d: date, why: daily ? "daily" : e.why || "", by: e.by || "", ch, ...(daily ? { n: days } : null) });
        if (d.log.length > 30) d.log.length = 30;
      }
    } catch (err) {
      ctx.log.warn("condition log failed: " + err.message);
    }
  });

  function sample(/** @type {any} */ d, /** @type {string} */ date, /** @type {any} */ c) {
    const s = { d: date, f: Math.round(c.fitness), m: Math.round(c.mind), x: Math.round(c.fatigue) };
    const last = d.hist[d.hist.length - 1];
    if (last && last.d === date) d.hist[d.hist.length - 1] = s;
    else if (!last || last.d < date) d.hist.push(s);
    if (d.hist.length > M.RULES.history) d.hist.splice(0, d.hist.length - M.RULES.history);
  }

  function alert(/** @type {any} */ state, /** @type {any} */ d, /** @type {string} */ kind, /** @type {any} */ extra) {
    const a = { id: ++d.alertSeq, kind, date: state.currentDate, ...(extra || {}) };
    d.alerts.push(a);
    if (d.alerts.length > 8) d.alerts.splice(0, d.alerts.length - 8);
    ctx.ui.push("alert", a);
  }

  // ------------------------------------------------------------------ the first look at a career

  function init(/** @type {any} */ state, /** @type {any} */ d) {
    const today = state.currentDate;
    d.lastDay = today;
    d.floor = today;
    for (const f of state.fixtures || []) if (f && f.played && f.id != null && f.date >= today) d.seen[f.id] = f.date;
    const log = Array.isArray(state.drillLog) ? state.drillLog : [];
    d.drillKey = log.length ? String(log[log.length - 1].key || "") : null;
    d.trainDate = (state.training && state.training.lastDate) || null;
    for (const ev of state.events || []) if (ev && ev.stage === "done") d.titles[`${state.season}:${ev.id}`] = 1;
    for (const p of tracked(state)) person(d, p.id).b = Number(p.benchedRun) || 0;
    d.role = (state.careerRole && state.careerRole.role) || null;
    const user = userOf(state);
    if (user) sample(d, today, ctx.career.condition(user));
    ctx.log.info(`started on ${today} with ${tracked(state).length} player(s)`);
  }

  // ------------------------------------------------------------------ series played

  function addLoad(/** @type {any} */ d, /** @type {string} */ date, /** @type {any} */ id) {
    const day = (d.loads[date] = d.loads[date] || {});
    day[id] = 1;
  }

  function matches(/** @type {any} */ state, /** @type {any} */ d, /** @type {Map<any, any>} */ who) {
    const user = userOf(state);
    const uid = user ? user.id : null;
    const list = (state.fixtures || [])
      .filter((/** @type {any} */ f) => f && f.played && f.id != null && M.isDate(f.date) && f.date >= d.floor && !(f.id in d.seen))
      .sort((/** @type {any} */ a, /** @type {any} */ b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.id - b.id));
    for (const f of list) {
      const ls = M.lineupsOf(f);
      const involved = [...ls.home.keys(), ...ls.away.keys()].filter((id) => who.has(id));
      if (!involved.length) continue;
      d.seen[f.id] = f.date;
      /** @type {Map<any, { ch: Record<string, number>, why: string }>} */
      const change = new Map();
      for (const id of involved) {
        const games = ls.home.get(id) || ls.away.get(id) || 0;
        addLoad(d, f.date, id);
        change.set(id, { ch: { fatigue: M.seriesLoad(games) }, why: "series load" });
      }
      const side = f.homeId === state.userTeamId ? "home" : f.awayId === state.userTeamId ? "away" : null;
      const hw = Number(f.homeWins) || 0;
      const aw = Number(f.awayWins) || 0;
      let won = null;
      if (side && hw !== aw) {
        // the user's club played (not a duel or the World Cup): the result goes to the head
        won = side === "home" ? hw > aw : aw > hw;
        const before = d.streak || 0;
        d.streak = M.nextStreak(before, won);
        const final = f.stage === "final" || f.stage === "grand-final";
        for (const id of ls[side].keys()) {
          const c = change.get(id);
          if (!c) continue;
          const isUser = id === uid;
          let dm = M.resultMind(won, before, String(f.stage || ""), uid != null && !isUser);
          if (M.bigGame(f, id, ls)) dm += isUser ? 1.5 : 1;
          c.ch.mind = dm;
          c.why = final ? (won ? "final won" : "final lost") : won ? "series won" : "series lost";
        }
      }
      for (const [id, c] of change) ctx.career.nudge(who.get(id), c.ch, c.why);
      if (won != null && uid != null && ls[/** @type {"home"|"away"} */ (side)].has(uid)) chemistryAfter(state, d, f, ls, ls[/** @type {"home"|"away"} */ (side)], user, won);
    }
  }

  /** relations between the user and each mate who played the series with him */
  function chemistryAfter(/** @type {any} */ state, /** @type {any} */ d, /** @type {any} */ f, /** @type {any} */ ls, /** @type {Map<any, number>} */ mine, /** @type {any} */ user, /** @type {boolean} */ won) {
    const userBig = M.bigGame(f, user.id, ls);
    for (const id of mine.keys()) {
      if (id === user.id) continue;
      const mate = ctx.career.player(state, id);
      if (!mate) continue;
      const a = score(user.id, id);
      const b = score(id, user.id);
      const before = M.chemistry(a, b);
      const [toMate, toUser] = M.chemSteps({ won, userBig, mateBig: M.bigGame(f, id, ls) }, [a, b]);
      const why = won ? "won together" : "lost together";
      if (toMate) ctx.career.relate(user.id, id, toMate, why);
      if (toUser) ctx.career.relate(id, user.id, toUser, why);
      const after = M.chemistry(score(user.id, id), score(id, user.id));
      const was = d.chem[id] == null ? M.chemBand(before) : d.chem[id];
      const now = M.chemBand(after);
      d.chem[id] = now;
      if (now !== was) {
        ctx.career.remember({
          type: now > was ? "chem:up" : "chem:down",
          text: `${user.name} & ${mate.name}: chemistry ${now > was ? "grows" : "cools"} (${after})`,
          players: [user.id, id],
          teams: [state.userTeamId],
          data: { chem: after, band: now, was },
        });
      }
    }
  }

  // ------------------------------------------------------------------ drills, training, bench, titles

  function training(/** @type {any} */ state, /** @type {any} */ d, /** @type {Map<any, any>} */ who) {
    const user = userOf(state);
    // the user's weekly drill (player career): one entry per week in the drill log
    const log = Array.isArray(state.drillLog) ? state.drillLog : [];
    for (const e of log) {
      const key = String((e && e.key) || "");
      if (!key || (d.drillKey && key <= d.drillKey)) continue;
      d.drillKey = key;
      if (!user || !M.isDate(e.date)) continue;
      addLoad(d, e.date, user.id);
      ctx.career.nudge(user, { fatigue: M.RULES.perDrill }, "drill");
    }
    // a manager's training session: the players in the slots
    const t = state.training;
    if (t && M.isDate(t.lastDate) && (!d.trainDate || t.lastDate > d.trainDate)) {
      d.trainDate = t.lastDate;
      if (t.lastKind !== "kickoff") {
        for (const slot of Array.isArray(t.slots) ? t.slots : []) {
          const p = slot && slot.pid != null ? who.get(slot.pid) : null;
          if (!p) continue;
          addLoad(d, t.lastDate, p.id);
          ctx.career.nudge(p, { fatigue: M.RULES.perSession }, "training");
        }
      }
    }
  }

  function bench(/** @type {any} */ state, /** @type {any} */ d, /** @type {Map<any, any>} */ who) {
    const uid = isPlayer(state) ? state.userPlayerId : null;
    for (const p of who.values()) {
      const pp = person(d, p.id);
      const b = Number(p.benchedRun) || 0;
      const last = pp.b == null ? b : pp.b;
      const isUser = p.id === uid;
      if (b > last) ctx.career.nudge(p, { mind: -(isUser ? 2 : 1) * Math.min(3, b - last) }, "benched");
      else if (b === 0 && last >= 2) ctx.career.nudge(p, { mind: isUser ? 3 : 1.5 }, "back in the team");
      pp.b = b;
    }
    if (uid != null) {
      const role = (state.careerRole && state.careerRole.role) || null;
      const user = who.get(uid);
      if (user && d.role && role && role !== d.role) {
        if (d.role === "starter") ctx.career.nudge(user, { mind: -6 }, "dropped from the starting line-up");
        else if (role === "starter") ctx.career.nudge(user, { mind: 4 }, "back in the starting line-up");
      }
      d.role = role;
    }
  }

  function titles(/** @type {any} */ state, /** @type {any} */ d, /** @type {Map<any, any>} */ who) {
    const season = String(state.season);
    for (const k of Object.keys(d.titles)) if (k.split(":")[0] !== season) delete d.titles[k];
    const uid = isPlayer(state) ? state.userPlayerId : null;
    for (const ev of state.events || []) {
      if (!ev || ev.stage !== "done" || ev.championId == null) continue;
      const key = `${season}:${ev.id}`;
      if (d.titles[key]) continue;
      d.titles[key] = 1;
      if (ev.championId !== state.userTeamId) continue;
      for (const p of who.values()) ctx.career.nudge(p, { mind: p.id === uid ? 12 : 8 }, "title won");
    }
  }

  // ------------------------------------------------------------------ the days in between

  const helpOn = (/** @type {any} */ rec, /** @type {string} */ day) => !!rec && !!rec.last && rec.last <= day && (rec.until || rec.last) >= day;
  function restOn(/** @type {any} */ d, /** @type {string} */ day) {
    if (helpOn(d.help.holiday, day)) return "holiday";
    if (helpOn(d.help.rest, day)) return "rest";
    return null;
  }

  function days(/** @type {any} */ state, /** @type {any} */ d, /** @type {Map<any, any>} */ who) {
    const today = state.currentDate;
    const n = M.daysBetween(d.lastDay, today);
    if (n <= 0) return;
    const start = n > M.RULES.maxDays ? M.addDays(today, -M.RULES.maxDays) : d.lastDay;
    const user = userOf(state);
    const strength = M.strengthOf(setting("strength", state));
    for (const p of who.values()) {
      const isUser = !!user && p.id === user.id;
      const now = ctx.career.condition(p);
      const c = { fitness: now.fitness, mind: now.mind, fatigue: now.fatigue };
      const pp = person(d, p.id);
      /** @type {[string, string][]} */
      const happened = [];
      let count = 0;
      for (let day = start; day < today; day = M.addDays(day, 1)) {
        count++;
        const ev = M.dayStep(c, pp, {
          date: day,
          loaded: !!(d.loads[day] && d.loads[day][p.id]),
          rest: isUser ? restOn(d, day) : null,
          physio: isUser && helpOn(d.help.physio, day),
          psych: isUser && helpOn(d.help.psych, day),
        });
        if (ev) happened.push([ev, day]);
        if (isUser) sample(d, M.addDays(day, 1), c);
      }
      const ch = { fitness: c.fitness - now.fitness, mind: c.mind - now.mind, fatigue: c.fatigue - now.fatigue };
      if (Object.values(ch).some((v) => Math.abs(v) >= 0.05)) ctx.career.nudge(p, ch, count > 1 ? `daily (${count} days)` : "daily");
      for (const [ev, day] of happened) burnout(state, d, p, ev, day, isUser);
      if (!isUser && c.fitness < M.RULES.absenceBelow) maybeAbsence(state, p, count, strength);
    }
    // old news: series and load days far behind
    const keep = M.addDays(today, -3);
    if (!d.floor || d.floor < keep) d.floor = keep;
    for (const [id, date] of Object.entries(d.seen)) if (date < d.floor) delete d.seen[id];
    for (const date of Object.keys(d.loads)) if (date < keep) delete d.loads[date];
    for (const id of Object.keys(d.people)) if (!who.has(Number(id)) && !who.has(id)) delete d.people[id];
  }

  function burnout(/** @type {any} */ state, /** @type {any} */ d, /** @type {any} */ p, /** @type {string} */ ev, /** @type {string} */ day, /** @type {boolean} */ isUser) {
    if (ev === "burnout") {
      ctx.career.remember({ type: "condition:burnout", text: `${p.name}: burnout`, players: [p.id], teams: p.teamId != null ? [p.teamId] : [], data: { since: day } });
      if (!isUser) return;
      if (setting("mail", state) !== false) {
        ctx.career.mail(
          {
            title: tx({ de: "Burnout: Du brauchst eine Pause", en: "Burnout: you need a break" }),
            body: tx({
              de: "Seit einer Woche bist du am Anschlag. Kopf und Körper machen nicht mehr mit, und das Training bringt dir im Moment kaum etwas. Senke die Belastung mit einem Ruhetag oder einem Kurzurlaub, bis du wieder frisch bist. Alles Weitere unter Karriere → Zustand.",
              en: "You have been at your limit for a week. Head and body are done, and training hardly does anything for you right now. Bring the load down with a rest day or a short holiday until you are fresh again. More under Career → Condition.",
            }),
          },
          state
        );
      }
      alert(state, d, "burnout");
    } else if (ev === "recovered") {
      ctx.career.remember({ type: "condition:recovered", text: `${p.name}: over the burnout`, players: [p.id], teams: p.teamId != null ? [p.teamId] : [], data: { date: day } });
      if (isUser) alert(state, d, "recovered");
    }
  }

  /** a worn out teammate may drop out for a few days, through the game's own absences */
  function maybeAbsence(/** @type {any} */ state, /** @type {any} */ p, /** @type {number} */ count, /** @type {number} */ strength) {
    if (setting("absences", state) === false || setting("effects", state) === false) return;
    if (p.isUser || (p.absence && p.absence.until >= state.currentDate)) return;
    const start = league("startAbsence");
    const reasons = ctx.game.get("league", "ABSENCE_REASONS");
    if (!start || !Array.isArray(reasons)) return;
    const rand = ctx.career.rand(`wellbeing:absence:${p.id}:${state.currentDate}`);
    const chance = 1 - Math.pow(1 - M.RULES.absenceChance * strength, Math.min(7, Math.max(1, count)));
    if (rand() > chance) return;
    const reason =
      reasons.find((r) => r && r.cat === "illness" && !r.when && /signed off/i.test(String(r.t))) || reasons.find((r) => r && r.cat === "illness" && !r.when);
    if (!reason) return;
    const len = 3 + Math.floor(rand() * 4);
    try {
      start(state, rand, p, reason, len);
      ctx.career.remember({ type: "condition:absence", text: `${p.name} drops out worn out (${len} days)`, players: [p.id], teams: [p.teamId], data: { days: len } });
      ctx.log.info(`${p.name} drops out for ${len} days (fitness ${Math.round(ctx.career.condition(p).fitness)})`);
    } catch (e) {
      ctx.log.warn("startAbsence failed: " + e.message);
    }
  }

  // ------------------------------------------------------------------ thresholds for the user

  function thresholds(/** @type {any} */ state, /** @type {any} */ d) {
    const user = userOf(state);
    if (!user) return;
    const c = ctx.career.condition(user);
    const pp = person(d, user.id);
    const check = (/** @type {string} */ flag, /** @type {boolean} */ on, /** @type {boolean} */ off, /** @type {() => void} */ then) => {
      if (!d.flags[flag] && on) {
        d.flags[flag] = 1;
        alert(state, d, flag);
        if (then) then();
      } else if (d.flags[flag] && off) d.flags[flag] = 0;
    };
    check("lowMind", c.mind < 30, c.mind > 38, () =>
      ctx.career.remember({ type: "condition:low", text: `${user.name} is struggling (mind ${Math.round(c.mind)})`, players: [user.id], teams: [user.teamId], data: { mind: Math.round(c.mind) } })
    );
    check("risk", c.fitness < 35, c.fitness > 45);
    check("burnoutSoon", (pp.high || 0) >= 4 && !pp.burnout, (pp.high || 0) === 0);
  }

  // ------------------------------------------------------------------ one look at the career

  /**
   * Bring everything up to date. full: also the days in between (day advanced, career loaded);
   * otherwise only what a match changed.
   */
  function tick(/** @type {any} */ state, /** @type {boolean} */ full) {
    if (!state || !Array.isArray(state.players) || !M.isDate(state.currentDate) || !ctx.game.runsFor(state)) return;
    const d = store.get(state);
    if (!d.lastDay || !M.isDate(d.lastDay)) {
      init(state, d);
      return;
    }
    const who = new Map(tracked(state).map((p) => [p.id, p]));
    matches(state, d, who);
    if (full) {
      training(state, d, who);
      bench(state, d, who);
      titles(state, d, who);
      days(state, d, who);
      if (M.daysBetween(d.lastDay, state.currentDate) > 0) d.lastDay = state.currentDate;
    }
    const user = userOf(state);
    if (user) sample(d, state.currentDate, ctx.career.condition(user));
    thresholds(state, d);
  }

  const guard = (/** @type {string} */ what, /** @type {(p: any) => void} */ fn) => (/** @type {any} */ payload) => {
    try {
      fn(payload);
    } catch (e) {
      ctx.log.error(`${what} failed:`, e);
    }
  };
  ctx.events.on("game:career-loaded", guard("career loaded", ({ state }) => tick(state, true)));
  ctx.events.on("game:day-advanced", guard("day advanced", ({ state }) => tick(state, true)));
  ctx.events.on("game:match-finished", guard("match finished", ({ state, ok }) => ok !== false && tick(state, false)));

  // ------------------------------------------------------------------ effects (all through ctx.career.modify)

  const active = (/** @type {any} */ state) => !!state && setting("effects", state) !== false && store.has(state);
  const ours = (/** @type {any} */ p, /** @type {any} */ state) => !!p && !p.retired && p.teamId === state.userTeamId;
  const strengthNow = (/** @type {any} */ state) => M.strengthOf(setting("strength", state));
  // read only: an effect never creates condition entries
  const cond = (/** @type {any} */ p) => ctx.career.peekCondition(p);

  /** is the user one of his team's two best players? */
  function userIsTop(/** @type {any} */ state, /** @type {any} */ user) {
    const r = ctx.career
      .squad(state)
      .map((/** @type {any} */ p) => Number(p.rating) || 0)
      .sort((/** @type {number} */ a, /** @type {number} */ b) => b - a);
    return (Number(user.rating) || 0) >= (r[1] == null ? 0 : r[1]);
  }
  const userAway = (/** @type {any} */ state, /** @type {any} */ user) => !!(user.absence && user.absence.until >= state.currentDate);

  for (const part of /** @type {("fatigue"|"fitness"|"mind")[]} */ (["fatigue", "fitness", "mind"])) {
    ctx.career.modify(
      "rating",
      (/** @type {any} */ p, /** @type {any} */ state) => {
        if (!active(state) || !ours(p, state)) return 0;
        return M.ratingParts(cond(p))[part] * strengthNow(state);
      },
      part
    );
  }

  ctx.career.modify(
    "rating",
    (/** @type {any} */ p, /** @type {any} */ state) => {
      if (!active(state) || !ours(p, state) || setting("teamEffect", state) === false) return 0;
      const user = userOf(state);
      if (!user || p.id === user.id || user.teamId !== state.userTeamId || userAway(state, user)) return 0;
      return M.teamPull(cond(user).mind, userIsTop(state, user)) * strengthNow(state);
    },
    "team mood"
  );

  ctx.career.modify(
    "rating",
    (/** @type {any} */ p, /** @type {any} */ state) => {
      if (!active(state) || !ours(p, state) || setting("teamEffect", state) === false) return 0;
      const user = userOf(state);
      if (!user || p.id === user.id || user.teamId !== state.userTeamId || userAway(state, user)) return 0;
      const chem = M.chemistry(score(p.id, user.id), score(user.id, p.id));
      return M.chemRating(chem) * strengthNow(state);
    },
    "chemistry"
  );

  ctx.career.modify(
    "training",
    (/** @type {any} */ p, /** @type {number} */ gain, /** @type {any} */ state) => {
      if (!active(state) || !ours(p, state) || !(gain > 0)) return gain;
      const d = store.get(state);
      const user = userOf(state);
      if (user && p.id === user.id && restOn(d, state.currentDate)) return 0; // a rest day: no training
      const f = M.trainingFactor(cond(p), !!person(d, p.id).burnout);
      return gain * Math.max(0, 1 - (1 - f) * strengthNow(state));
    },
    "condition"
  );

  ctx.career.modify(
    "morale",
    (/** @type {any} */ p, /** @type {number} */ delta, /** @type {any} */ state) => {
      if (!active(state) || !p || !isPlayer(state) || p.id !== state.userPlayerId) return delta;
      const k = M.moraleFactor(delta, cond(p).mind);
      return delta * (1 + (k - 1) * strengthNow(state));
    },
    "mind"
  );

  // ------------------------------------------------------------------ help (player career)

  const matchOn = (/** @type {any} */ state, /** @type {string} */ from, /** @type {string} */ to) =>
    (state.fixtures || []).some(
      (/** @type {any} */ f) => f && !f.played && (f.homeId === state.userTeamId || f.awayId === state.userTeamId) && f.date >= from && f.date <= to
    );

  /** the user's own staff member who does this booking (player-staff: "physio" -> physio, "psych" -> mental coach) */
  function ownStaff(/** @type {any} */ state, /** @type {string} */ key) {
    try {
      const svc = ctx.services.has("player-staff") ? ctx.services.get("player-staff") : null;
      if (!svc || typeof svc.covers !== "function" || !svc.covers(key, state)) return null;
      const m = typeof svc.member === "function" ? svc.member(key === "psych" ? "mental" : "physio", state) : null;
      return m ? m.name : null;
    } catch (e) {
      return null;
    }
  }

  function helpView(/** @type {any} */ state, /** @type {any} */ d, /** @type {any} */ user) {
    const today = state.currentDate;
    const costs = setting("helpCosts", state) !== false;
    return Object.keys(M.HELP).map((key) => {
      const h = M.HELP[/** @type {keyof typeof M.HELP} */ (key)];
      const rec = d.help[key] || {};
      const since = rec.last ? M.daysBetween(rec.last, today) : Infinity;
      const left = Math.max(0, h.cooldown - since);
      // the user's own physio or mental coach (plugin player-staff) does it for nothing
      const own = ownStaff(state, key);
      const cost = costs && !own ? M.helpCost(/** @type {any} */ (key), user.wage) : 0;
      return {
        key,
        cost,
        costText: cost ? money(cost) : "",
        days: h.days,
        cooldown: h.cooldown,
        left,
        active: helpOn(rec, today),
        until: rec.until || null,
        blocked: key === "rest" && matchOn(state, today, today) ? "matchday" : null,
        matchSoon: key === "holiday" ? matchOn(state, today, M.addDays(today, h.days)) : false,
        own,
      };
    });
  }

  function book(/** @type {any} */ state, /** @type {string} */ key) {
    const user = userOf(state);
    if (!user) return { ok: false, error: "player-only" };
    const h = M.HELP[/** @type {keyof typeof M.HELP} */ (key)];
    if (!h) return { ok: false, error: "unknown" };
    const d = store.get(state);
    if (!d.lastDay) init(state, d);
    const view = helpView(state, d, user).find((x) => x.key === key);
    if (!view) return { ok: false, error: "unknown" };
    if (view.left > 0) return { ok: false, error: "cooldown", left: view.left };
    if (view.blocked) return { ok: false, error: view.blocked };
    if (view.cost && !ctx.career.money(-view.cost, `wellbeing: ${key}`, state)) return { ok: false, error: "money", cost: view.cost, costText: view.costText };
    const today = state.currentDate;
    d.help[key] = { last: today, until: M.addDays(today, h.days - 1) };
    if (key === "rest") ctx.career.nudge(user, { fatigue: -10, mind: 1 }, "rest day");
    else if (key === "physio") ctx.career.nudge(user, { fitness: 10, fatigue: -4 }, "physio");
    else if (key === "psych") ctx.career.nudge(user, { mind: 3 }, "sports psychologist");
    else if (key === "holiday") {
      ctx.career.nudge(user, { fatigue: -8, mind: 6, fitness: 4 }, "short holiday");
      if (view.matchSoon && user.teamId != null && user.teamId >= 0) ctx.career.relate(`coach:${user.teamId}`, user.id, -8, "short holiday right before a match");
      ctx.career.remember({ type: "condition:holiday", text: `${user.name} takes a short holiday`, players: [user.id], teams: [user.teamId], data: { days: h.days, matchSoon: view.matchSoon } });
    }
    sample(d, today, ctx.career.condition(user));
    thresholds(state, d);
    try {
      ctx.game.save();
    } catch (e) {
      ctx.log.warn("could not save: " + e.message);
    }
    return { ok: true, key, cost: view.cost, costText: view.costText, coach: key === "holiday" && view.matchSoon };
  }

  // ------------------------------------------------------------------ for the window

  const round = (/** @type {any} */ c) => ({ f: Math.round(c.fitness), m: Math.round(c.mind), x: Math.round(c.fatigue) });

  /** the user's condition with trends, for the home card (sent with every snapshot) */
  function compact(/** @type {any} */ state) {
    const user = userOf(state);
    if (!user) return null;
    const d = store.get(state);
    const c = ctx.career.condition(user);
    const pp = person(d, user.id);
    const back = M.addDays(state.currentDate, -7);
    const then = d.hist.filter((/** @type {any} */ s) => s.d <= back).pop() || d.hist[0];
    return {
      c: round(c),
      t: then ? { f: M.trend(c.fitness, then.f), m: M.trend(c.mind, then.m), x: M.trend(c.fatigue, then.x) } : { f: 0, m: 0, x: 0 },
      burnout: !!pp.burnout,
      high: pp.high || 0,
      focus: M.focus(c, pp),
      rest: restOn(d, state.currentDate),
    };
  }

  ctx.events.on("game:snapshot", ({ state, core }) => {
    try {
      if (!state || !core || !core.plugins || !ctx.game.runsFor(state) || !store.has(state)) return;
      core.plugins[ctx.id] = { player: isPlayer(state), me: compact(state), effects: setting("effects", state) !== false };
    } catch (e) {
      ctx.log.warn("snapshot view failed: " + e.message);
    }
  });

  function current() {
    const state = ctx.game.state();
    if (!state || !Array.isArray(state.players) || !ctx.game.runsFor(state)) throw new Error("no career loaded");
    return state;
  }

  function explain(/** @type {any} */ state, /** @type {any} */ p) {
    const call = (/** @type {string} */ name) => {
      const f = league(name);
      try {
        return f ? Number(f(p)) : null;
      } catch (e) {
        return null;
      }
    };
    return {
      rating: Number(p.rating) || 0,
      base: call("effRating"),
      morale: call("moraleMod"),
      mods: ctx.career.explainRating(p, state).map((m) => ({ ...m, mine: m.owner === ctx.id })),
      final: call("matchRating"),
    };
  }

  ctx.actions.register("view", () => {
    const state = current();
    tick(state, false);
    const d = store.get(state);
    const user = userOf(state);
    const uid = user ? user.id : null;
    // the relations that exist between the user and anyone (read only)
    const ties = user ? [...ctx.career.relations({ from: uid }), ...ctx.career.relations({ to: uid })] : [];
    const team = tracked(state)
      .filter((p) => p.id !== uid)
      .map((p) => {
        const pp = person(d, p.id);
        const row = {
          id: p.id,
          name: p.name,
          rating: Number(p.rating) || 0,
          c: round(cond(p)),
          burnout: !!pp.burnout,
          away: !!(p.absence && p.absence.until >= state.currentDate),
          chem: /** @type {number|null} */ (null),
          why: /** @type {any[]} */ ([]),
        };
        if (user) {
          row.chem = M.chemistry(score(uid, p.id), score(p.id, uid));
          row.why = ties
            .filter((r) => (r.from === String(uid) && r.to === String(p.id)) || (r.from === String(p.id) && r.to === String(uid)))
            .flatMap((r) => r.why || [])
            .sort((x, y) => (x.date < y.date ? 1 : -1))
            .slice(0, 2);
        }
        return row;
      })
      .sort((a, b) => b.rating - a.rating);
    let me = null;
    if (user) {
      const pp = person(d, user.id);
      me = {
        id: user.id,
        name: user.name,
        ...compact(state),
        since: pp.burnout || null,
        hist: d.hist.slice(-30),
        log: d.log.slice(0, 12),
        explain: explain(state, user),
        top: userIsTop(state, user),
        teamPull: setting("teamEffect", state) === false ? 0 : M.teamPull(cond(user).mind, userIsTop(state, user)),
      };
    }
    return {
      player: !!user,
      today: state.currentDate,
      me,
      team,
      help: user ? helpView(state, d, user) : [],
      wallet: user && state.wallet ? money(Number(state.wallet.balance) || 0) : null,
      effects: setting("effects", state) !== false,
      strength: setting("strength", state) || "normal",
    };
  });

  ctx.actions.register("help", (/** @type {any} */ p) => book(current(), String((p && p.key) || "")));

  ctx.actions.register("alerts", () => {
    const state = ctx.game.state();
    if (!state || !store.has(state)) return [];
    return store.get(state).alerts.filter((/** @type {any} */ a) => !a.seen);
  });

  ctx.actions.register("seen", (/** @type {any} */ p) => {
    const state = ctx.game.state();
    if (!state || !store.has(state)) return false;
    const ids = p && Array.isArray(p.ids) ? p.ids : null;
    for (const a of store.get(state).alerts) if (!ids || ids.includes(a.id)) a.seen = true;
    return true;
  });

  // for tests and other code in this plugin
  return { tick, book };
};
