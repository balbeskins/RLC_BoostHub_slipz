"use strict";

/**
 * Road to Pro together: a friend's own 1v1 cups.
 *
 *  - A 1v1 cup is entered by a person, not by a team. A friend enters, withdraws and plays by themselves: that is their
 *    own click, nobody is asked. It holds for every 1v1 cup of the scene; the RLCS and its 1v1 Worlds stay the user's
 *    (their points and places belong to the career).
 *  - One cup has one draw (bracket.js), whoever of you is in it: r.solo.cups[id].draw. When the user is entered too,
 *    r.entries[id].draw is that very object (link() ties them together again after a save was loaded). A round goes on
 *    when everybody of you has played; who is through already sees whom the draw waits for.
 *  - Nobody can hold the others up. The user can have a match that is waited for simulated, a day that passes does it by
 *    itself, and what is still open after the cup's last day is played by the world as well.
 *  - A match against the scene is played on the friend's own PC, one game after the other, over the way the shared ranked
 *    queue has (coop: queueMatch). Against the user it is the user's own cup match with the friend on orange
 *    (coop/career-play.js). Two friends who meet play each other as the queue's friends do.
 *  - This hub's career is the one truth: the friend sees it through friendView() (duo.js sends it) and says what they
 *    want with road:solo { do, id }.
 *
 * r.solo = { cups: { [id]: { event, draw, runs: { [pid]: run } } }, done: [finished runs], seq }
 * run    = { name, since, rounds: [], score: [mine, theirs] | null, live: { id, at, stage } | null, lines, fail }
 */

const Discord = require("./discord");
const World = require("./world");
const Career = require("./career");
const Circuit = require("./circuit");
const { seeded } = require("./logic");

const DONE = 30;
/** between two games of a series: time to read the end screen */
const NEXT_MS = 6000;
/** a friend's hub that says nothing at all to a match it was given */
const SILENT_MS = 60 * 1000;
/** a game that never reported its end (a hub closed for good): the seat is free again */
const LOST_MS = 45 * 60 * 1000;
/** a friend whose hub is away this long does not hold anybody up: their match is taken as not played (looked at every
 *  `LOOK_MS`). Should it come back with the result after all, it counts while nothing else has happened (revive) */
const AWAY_MS = 90 * 1000;
const LOOK_MS = 15 * 1000;
/** a match that was only just sent to a friend's hub */
const FRESH_MS = 20 * 1000;
/** two friends who meet: so long a "let's play" holds until the other one says it too */
const READY_MS = 10 * 60 * 1000;

const keyOf = (pid) => "friend:" + pid;
const pidOf = (key) => (/^friend:\d+$/.test(key || "") ? Number(key.slice(7)) : null);
/** the cups a friend can enter alone: every 1v1 of the scene, not the ones the career's season decides */
const isSolo = (e) => Boolean(e && Number(e.mode) === 1 && !e.kind && !e.official);

function ensure(r) {
  const s = (r.solo ||= {});
  s.cups ||= {};
  if (!Array.isArray(s.done)) s.done = [];
  s.seq = Number(s.seq) || 0;
  return s;
}
/** the cup of a friend, or null (never makes one) */
const cupOf = (r, id) => (r.solo?.cups && Object.hasOwn(r.solo.cups, id) ? r.solo.cups[id] : null);

/** after a save was loaded the entry and the cup have a draw each: one again */
function link(r) {
  for (const [id, cup] of Object.entries(r.solo?.cups || {})) {
    const en = r.entries?.[id];
    if (!en) continue;
    if (en.draw !== cup.draw) en.draw = cup.draw;
    cup.event = en.event;
  }
}

/** has anybody of you played in it (or is playing)? Then the field stands */
function started(r, id) {
  const en = r.entries?.[id], cup = cupOf(r, id);
  return Boolean((en && (en.rounds?.length || en.fixtureId != null || en.resume)) || (cup && Object.values(cup.runs).some((x) => x.rounds.length || x.live || x.score)));
}

/** the row of a friend in a draw */
const guest = (p, mmr) => ({ key: keyOf(p.id), human: p.id, name: p.name, solo: true, clubId: null, org: false, mmr, peakMmr: mmr, roster: [{ playerId: p.id, name: p.name, mmr, peakMmr: mmr }] });

/** the road as the friend's own rules see it: their MMR, their age, their entries. The standing is the one of the team */
function asFriend(r, p, mmr) {
  const mine = {}, completed = {};
  for (const [id, en] of Object.entries(r.entries || {})) if ((en.roster || []).some((x) => x.id === p.id)) mine[id] = en;
  for (const [id, cup] of Object.entries(r.solo?.cups || {})) if (cup.runs[p.id]) mine[id] = { event: cup.event };
  for (const x of r.solo?.done || []) if (x.pid === p.id) completed[x.id] = x.date;
  const best = (r.solo?.done || []).filter((x) => x.pid === p.id).map((x) => World.TIERS.indexOf(x.tier));
  return { ...r, name: p.name, mmr1: mmr, age: Number(p.age) || r.age, bestTierIdx: Math.max(r.bestTierIdx ?? -1, ...best), entries: mine, completed, archive: [], autoRefused: {} };
}

/** may this friend enter this cup? "" or a code: solo, closed, started, day, rules */
function refusal(r, e, p, mmr) {
  if (!isSolo(e)) return "solo";
  const own = asFriend(r, p, mmr);
  if (own.entries[e.id] || Career.closed(own, e) || r.day > e.start) return "closed";
  if (started(r, e.id)) return "started";
  if (World.checkEligibility(own, e)) return "rules";
  return World.sameStart(own, e) ? "day" : "";
}

/** a chance as in the simulated cups of the user (main.js simulateCupRound) */
const chance = (a, b) => 1 / (1 + 10 ** ((b - a) / 360));

/** the rest of a series without anybody playing it, from the score it stands at */
function playOut(seed, a, b, bestOf, score) {
  const rand = seeded(seed), need = Math.ceil(bestOf / 2), p = chance(a, b);
  let [x, y] = score || [0, 0];
  while (x < need && y < need) rand() < p ? x++ : y++;
  return [x, y];
}

function makeSolo({ ctx, log, safe, dataOf, duo, members, botOf, refresh, allowed, nextMs = NEXT_MS, silentMs = SILENT_MS, awayMs = AWAY_MS, lookMs = LOOK_MS }) {
  const svc = () => {
    const s = duo.svc();
    return s && typeof s.queueMatch === "function" ? s : null;
  };
  const push = (body) => safe("push", () => ctx.ui.push("duoSolo", body));
  const save = () => safe("save", () => ctx.game.matchRunning() || ctx.game.save());
  const people = (state) => duo.people(state);
  const mmrOf = (state, r, p) => duo.mmrOf(r, p)[0];
  /** the friends who want to play each other now: cup|pid -> when they said so */
  const ready = new Map();
  const calls = (id, pid) => Date.now() - (ready.get(`${id}|${pid}`) || 0) < READY_MS;
  const timers = new Set();
  const later = (fn, ms) => {
    const t = setTimeout(() => (timers.delete(t), safe("solo cup", fn)), ms);
    timers.add(t);
    t.unref?.();
  };

  // ---- the draw

  /** the friends in a cup as rows for its field */
  const guests = (state, r, id) => Object.keys(cupOf(r, id)?.runs || {}).map((pid) => people(state).find((p) => p.id === Number(pid))).filter(Boolean).map((p) => guest(p, mmrOf(state, r, p)));
  /** the field is drawn (again): somebody entered or withdrew before the first match */
  function redraw(state, r, id) {
    const cup = cupOf(r, id), en = r.entries?.[id];
    const draw = Circuit.start(r, cup.event, en ? en.roster || [] : null, cup.event.region, members(state, r), guests(state, r, id));
    if (!draw) return false;
    cup.draw = draw;
    if (en) Object.assign(en, { draw }, Circuit.where(draw, cup.event));
    return true;
  }
  /** the user has entered a cup that friends are in: main.js drew it with them */
  function attach(r, id) {
    const cup = cupOf(r, id);
    if (cup && r.entries[id]) cup.draw = r.entries[id].draw;
  }

  /**
   * Keeps the cups true to who is there: the user may have withdrawn or left for a club, a friend may be gone from the
   * career, a match may never have come back.
   */
  function sync(state, r) {
    if (!r?.solo?.cups) return;
    link(r);
    for (const [id, cup] of Object.entries(r.solo.cups)) {
      const e = cup.event;
      for (const [pid, run] of Object.entries(cup.runs)) {
        if (run.live && Date.now() - run.live.at > LOST_MS) stop(run, "timeout");
        const p = people(state).find((x) => x.id === Number(pid));
        if (p && allowed(state, r, p)) continue;
        // not a person of this road any more: before the first match the place is given back, after it the world plays on
        const fresh = !started(r, id);
        delete cup.runs[pid];
        const row = Circuit.teamOf(cup.draw, keyOf(pid));
        if (fresh && Object.keys(cup.runs).length) redraw(state, r, id);
        else if (row) row.human = null;
      }
      if (!Object.keys(cup.runs).length) {
        // only the user is left in it, or nobody
        delete r.solo.cups[id];
        const en = r.entries?.[id];
        if (en && !en.rounds?.length && en.fixtureId == null && !en.resume) {
          const draw = Circuit.start(r, e, en.roster || [], e.region, members(state, r));
          if (draw) Object.assign(en, { draw }, Circuit.where(draw, e));
        } else if (en && en.fixtureId == null) {
          Circuit.onward(en.draw, e);
          if (en.waits) Object.assign(en, Circuit.where(en.draw, e) || {});
        } else if (!en) close(state, r, id, cup);
        continue;
      }
      if (!r.entries?.[id] && Circuit.alive(cup.draw).includes("user")) {
        // the user is out of it without having played: before the first match somebody else takes the place
        if (!started(r, id) && r.day <= e.start) redraw(state, r, id);
        else Circuit.report(cup.draw, e, "user", false);
      }
      Circuit.onward(cup.draw, e);
      settle(state, r, id);
    }
  }

  // ---- what the friend does

  function enter(state, r, p, id) {
    const e = calendar(r).find((x) => x.id === id);
    if (!e || !allowed(state, r, p)) return "closed";
    const why = refusal(r, e, p, mmrOf(state, r, p));
    if (why) return why;
    const s = ensure(r), had = s.cups[id];
    const cup = (s.cups[id] ||= { event: r.entries[id]?.event || e, draw: null, runs: {} });
    cup.runs[p.id] = { name: p.name, since: r.day, rounds: [], score: null, live: null, lines: {}, fail: "" };
    if (!redraw(state, r, id)) {
      delete cup.runs[p.id];
      if (!had) delete s.cups[id];
      return "closed";
    }
    log.info(`road to pro together: ${p.name} entered ${e.title} alone`);
    push({ kind: "enter", name: p.name, id, title: e.title });
    return "";
  }
  /** withdraws. After the first match that is no longer possible: whoever does not play is simulated in the end */
  function leave(state, r, p, id) {
    const cup = cupOf(r, id);
    if (!cup?.runs[p.id]) return "closed";
    if (started(r, id)) return "started";
    delete cup.runs[p.id];
    if (Object.keys(cup.runs).length) redraw(state, r, id);
    else sync(state, r);
    push({ kind: "leave", name: p.name, id, title: cup.event.title });
    return "";
  }

  const seat = (pid) => {
    const f = duo.live(pid);
    return !f?.online ? "offline" : !f.inParty ? "party" : "";
  };
  /** "play": the next game of the friend's match, on their PC */
  function play(state, r, p, id) {
    const cup = cupOf(r, id), run = cup?.runs[p.id];
    if (!run) return "closed";
    if (r.day < cup.event.start) return "day";
    // two presses in a row: the first match is on its way. Later on their own hub knows better: when it says that nothing
    // runs there, what we still think of a match is old
    if (run.live && Date.now() - run.live.at < FRESH_MS) return "running";
    if (run.live) stop(run, "");
    const w = Circuit.where(cup.draw, cup.event, keyOf(p.id));
    if (!w) return "closed";
    if (!w.opponent) return "waits";
    if (w.opponent.key === "user") return "host"; // that is the user's match too: road:ask "cup" asks them
    if (!svc()) return "coop";
    const why = seat(p.id);
    if (why) return why;
    const other = pidOf(w.opponent.key);
    if (other == null) return launch(state, r, id, [p.id]);
    // two friends against each other: once both have said so
    ready.set(`${id}|${p.id}`, Date.now());
    if (!calls(id, other) || seat(other)) return "";
    return launch(state, r, id, [p.id, other]);
  }
  /** "sim": the friend does not want to play this one */
  function sim(state, r, p, id) {
    const cup = cupOf(r, id), run = cup?.runs[p.id];
    if (!run) return "closed";
    if (r.day < cup.event.start) return "day";
    if (run.live) return "running";
    const w = Circuit.where(cup.draw, cup.event, keyOf(p.id));
    if (!w?.opponent) return "waits";
    if (Circuit.isHuman(w.opponent)) return "host"; // never over the head of somebody real
    simulate(state, r, id, p.id);
    return "";
  }

  // ---- a match in Rocket League

  const stop = (run, why) => ((run.live = null), (run.fail = why || ""));
  /** where a run stands: a late result only counts for the very game it was played for */
  const standing = (run) => [run.rounds.length, ...(run.score || [0, 0])].join("-");
  /** a friend's match against the world that we gave up on (no word from their hub, or it was away): it goes on again */
  function revive(r, match) {
    for (const cup of Object.values(r?.solo?.cups || {}))
      for (const run of Object.values(cup.runs)) {
        if (run.late?.id !== match) continue;
        const at = run.late.at;
        run.late = null;
        if (run.live || run.ended || standing(run) !== at) return null;
        run.live = { id: match, at: Date.now(), stage: "game", heard: true, server: true };
        run.fail = "";
        return findLive(r, match);
      }
    return null;
  }
  /** match -> since when a friend in it has been away */
  const away = new Map();
  const look = setInterval(() => safe("solo cup watch", () => {
    const r = dataOf(ctx.game.state())?.scene, on = new Set();
    for (const cup of Object.values(r?.solo?.cups || {})) for (const run of Object.values(cup.runs)) if (run.live) on.add(run.live.id);
    for (const match of away.keys()) if (!on.has(match)) away.delete(match);
    for (const match of on) {
      const x = findLive(r, match);
      if (x.pids.every((pid) => duo.live(pid)?.online)) away.delete(match);
      else if (!away.has(match)) away.set(match, Date.now());
      else if (Date.now() - away.get(match) >= awayMs) {
        away.delete(match);
        failed(x, "offline");
      }
    }
  }), lookMs);
  look.unref?.();
  const findLive = (r, match) => {
    for (const [id, cup] of Object.entries(r?.solo?.cups || {})) {
      const pids = Object.keys(cup.runs).filter((pid) => cup.runs[pid].live?.id === match).map(Number);
      if (pids.length) return { id, cup, match, pids: pids.sort((a, b) => Number(cup.runs[b].live.server) - Number(cup.runs[a].live.server)) };
    }
    return null;
  };

  /** the next game of a match without the user. pids: the friend, or the two who meet (the first one's PC hosts it) */
  function launch(state, r, id, pids) {
    const s = svc(), cup = cupOf(r, id), e = cup.event;
    const w = Circuit.where(cup.draw, e, keyOf(pids[0]));
    const engine = safe("engine", () => ctx.game.get("main", "engine"), null);
    const diff = engine ? safe("difficulty", () => Object.assign({}, engine.difficultyOf(state), { botSystem: engine.botSystemOf(state).id }), {}) : {};
    const bots = pids.length > 1 ? [] : [safe("bot", () => botOf(state, w.opponent), null)];
    if (bots.some((x) => !x)) return "bots";
    const match = `rc${++ensure(r).seq}x${Math.random().toString(36).slice(2, 8)}`;
    const crypto = require("crypto");
    const tie = pids.length > 1 ? { link: crypto.randomBytes(6).toString("hex"), key: crypto.randomBytes(32).toString("hex") } : null;
    const cs = ctx.services.has("career-settings") ? ctx.services.get("career-settings") : null;
    const minutes = typeof cs?.minutes === "function" ? safe("match length", () => cs.minutes({ rlcRoadCup: true }), 5) : 5;
    const names = pids.map((pid) => cup.runs[pid].name);
    for (const [i, pid] of pids.entries()) {
      const run = cup.runs[pid], score = run.score || [0, 0];
      ready.delete(`${id}|${pid}`);
      run.fail = "";
      run.late = null;
      run.live = { id: match, at: Date.now(), stage: "game", heard: false, server: i === 0 };
      const opp = pids.length > 1 ? names[1 - i] : w.opponent.name;
      const label = [e.title, w.label, opp].filter(Boolean).join(" · ").slice(0, 80);
      const duel = !tie ? null : i === 0 ? { role: "host", peers: [{ pid: pids[1], name: names[1], team: 1, ...tie }] } : { role: "join", ...tie, team: 1, server: pids[0] };
      s.queueMatch(pid, { match, mode: 1, kind: "cup", label, seconds: Math.round((Number(minutes) || 5) * 60), diff, bots: i === 0 ? bots : [], view: null, duel });
      log.info(`road to pro together: ${run.name} plays ${label}, game ${score[0] + score[1] + 1} of ${w.bestOf}${tie ? (i ? " (joins)" : " (hosts)") : ""}`);
    }
    // their hub took it, or it is not there: nobody waits for a match that was never heard of
    later(() => {
      const x = findLive(dataOf(ctx.game.state())?.scene, match);
      if (x && !x.pids.some((pid) => x.cup.runs[pid].live.heard)) failed(x, "silent");
    }, silentMs);
    return "";
  }
  function failed(x, why) {
    const s = svc();
    for (const [i, pid] of x.pids.entries()) {
      const run = x.cup.runs[pid];
      // nobody told us that it is over: their game may well go on
      run.late = x.pids.length === 1 && ["silent", "offline"].includes(why) ? { id: x.match, at: standing(run) } : null;
      stop(run, why || "failed");
      if (i && s) safe("stop", () => s.queueGo(pid, { match: x.match, stop: true }));
    }
    log.info(`road to pro together: the cup match of ${x.pids.map((pid) => x.cup.runs[pid].name).join(" and ")} was not played: ${why}`);
    save();
    refresh();
  }

  ctx.events.on("coop:queue-run", (ev) =>
    safe("solo cup match", () => {
      const state = ctx.game.state(), r = dataOf(state)?.scene, pid = Number(ev?.playerId);
      const x = findLive(r, ev?.match) || (["stage", "result"].includes(ev?.kind) ? revive(r, ev.match) : null);
      if (!x || !x.pids.includes(pid)) return;
      const s = svc(), server = x.pids[0], live = x.cup.runs[pid].live;
      live.heard = true;
      if (ev.kind === "stage") {
        if (live.stage === ev.stage) return;
        for (const y of x.pids) x.cup.runs[y].live.stage = ev.stage;
        return refresh();
      }
      if (ev.kind === "join" && pid === server) return void x.pids.slice(1).forEach((y) => s?.queueGo(y, { match: ev.match }));
      if (pid !== server && ["joined", "failed"].includes(ev.kind)) {
        s?.queuePeer(server, { match: ev.match, pid, name: ev.name || "", joined: ev.kind === "joined", why: ev.why || "" });
        if (ev.kind === "joined") return;
      }
      if (ev.kind === "failed") return failed(x, ev.why);
      if (ev.kind === "result" && pid === server) gameOver(state, r, x, ev);
    })
  );

  const lineOf = (l, name, team) => ({ name, team, goals: 0, assists: 0, saves: 0, shots: 0, score: 0, ...(l || {}), ...{ name, team } });
  /** adds a game's lines onto the series' */
  function tally(run, lines) {
    for (const l of lines) {
      const row = (run.lines[`${l.team}:${l.name}`] ||= { name: l.name, team: l.team, you: Boolean(l.you), host: Boolean(l.host), human: Boolean(l.human), goals: 0, assists: 0, saves: 0, shots: 0, score: 0 });
      for (const k of ["goals", "assists", "saves", "shots", "score"]) row[k] += Number(l[k]) || 0;
    }
  }

  /** a game of a match without the user came back */
  function gameOver(state, r, x, ev) {
    const s = svc(), { id, cup, pids } = x, e = cup.event;
    const w = Circuit.where(cup.draw, e, keyOf(pids[0]));
    const opp = w?.opponent?.name || "", need = Math.ceil((w?.bestOf || 3) / 2);
    const blue = cup.runs[pids[0]], orange = pids[1] != null ? cup.runs[pids[1]] : null;
    const bot = (ev.bots || []).find((l) => l.team === 1);
    const a = { ...lineOf(ev.me, blue.name, 0), human: true }, b = orange ? { ...lineOf((ev.friends || {})[pids[1]], orange.name, 1), human: true } : lineOf(bot, bot?.name || opp, 1);
    for (const [i, pid] of pids.entries()) {
      const run = cup.runs[pid], won = i ? !ev.won : ev.won, score = (run.score ||= [0, 0]);
      score[won ? 0 : 1]++;
      const lines = [a, b].map((l) => ({ ...l, team: i ? 1 - l.team : l.team, you: l === (i ? b : a) }));
      tally(run, lines);
      stop(run, "");
      const over = score[0] >= need || score[1] >= need;
      safe("result", () => s?.sendResult(pid, { match: ev.match, kind: "career", mode: 1, label: [e.title, i ? blue.name : opp].filter(Boolean).join(" · ").slice(0, 80), won, score: i ? [ev.score[1], ev.score[0]] : ev.score, ot: ev.ot, lines, series: { game: score[0] + score[1], us: score[0], them: score[1], bestOf: w.bestOf, over } }));
    }
    const [mine, theirs] = blue.score;
    if (mine >= need || theirs >= need) result(state, r, id, pids[0], [mine, theirs], true);
    else {
      const game = mine + theirs;
      later(() => {
        const now = ctx.game.state(), r2 = dataOf(now)?.scene, c = cupOf(r2 || {}, id), run = c?.runs[pids[0]];
        // the same series, still at this score, and everybody still there: on to the next game
        if (!run || run.live || !run.score || run.score[0] + run.score[1] !== game || pids.some((pid) => !c.runs[pid] || seat(pid))) return;
        const why = launch(now, r2, id, pids);
        if (why) run.fail = why;
        refresh();
      }, nextMs);
    }
    save();
    refresh();
  }

  // ---- a match is decided

  function simulate(state, r, id, pid) {
    const cup = cupOf(r, id), run = cup.runs[pid], e = cup.event;
    const w = Circuit.where(cup.draw, e, keyOf(pid));
    const me = Circuit.teamOf(cup.draw, keyOf(pid));
    result(state, r, id, pid, playOut(`solo-sim:${id}:${pid}:${run.rounds.length}`, me.mmr, w.opponent.mmr || 1150, w.bestOf, run.score), false);
  }

  /** a friend's series is over: into the draw. live: it was played in Rocket League */
  function result(state, r, id, pid, score, live) {
    const cup = cupOf(r, id), e = cup.event, key = keyOf(pid);
    const w = Circuit.where(cup.draw, e, key), opp = w.opponent, won = score[0] > score[1];
    note(state, r, id, pid, w, opp.name, opp.mmr, score, live);
    const other = pidOf(opp.key);
    if (other != null && cup.runs[other]) note(state, r, id, other, w, cup.runs[pid].name, Circuit.teamOf(cup.draw, key).mmr, [score[1], score[0]], live);
    Circuit.report(cup.draw, e, key, won);
    settle(state, r, id);
  }
  /** the round in a friend's own list; the recap goes out when it is known how far the run went (settle) */
  function note(state, r, id, pid, w, opp, mmr, score, live) {
    const run = cupOf(r, id).runs[pid];
    run.rounds.push({ stage: w.label, idx: w.stageIdx, opponent: opp, mmr: Math.round(Number(mmr) || 0), won: score[0] > score[1], score: `${score[0]}-${score[1]}`, live: Boolean(live) });
    run.recap = live ? { id: `${id}/s${pid}/${run.rounds.length - 1}`, kind: "cup", date: r.day, title: cupOf(r, id).event.title, stage: w.label, opp, won: score[0] > score[1], score, live: true, lines: Object.values(run.lines), best: "", road: r.duo?.key || "", tier: cupOf(r, id).event.tier, bestOf: w.bestOf } : null;
    run.score = null;
    run.lines = {};
    run.live = null;
    run.versus = null;
  }

  /** after every change: who is out, who is up next, and whether the cup is over */
  function settle(state, r, id) {
    const cup = cupOf(r, id);
    if (!cup) return;
    const e = cup.event, draw = cup.draw;
    for (const [pid, run] of Object.entries(cup.runs)) {
      if (run.ended) continue;
      const out = !Circuit.alive(draw).includes(keyOf(pid));
      if (out || (Circuit.over(draw) && draw.winner === keyOf(pid))) finishRun(state, r, id, Number(pid), draw.winner === keyOf(pid));
      if (run.recap && !run.versus) sendRecap(state, Number(pid), run);
    }
    const en = r.entries?.[id];
    if (en?.waits && en.fixtureId == null) {
      const w = Circuit.where(draw, e);
      if (w) Object.assign(en, w);
      if (w?.opponent) push({ kind: "turn", id, title: e.title, opp: w.opponent.name });
    }
    if (!en && (Circuit.over(draw) || !Circuit.alive(draw).length)) {
      close(state, r, id, cup);
      delete r.solo.cups[id];
    }
  }
  const sendRecap = (state, pid, run) => {
    const x = run.recap;
    run.recap = null;
    // (kept until they are there, when they are not: duo.js)
    const r = dataOf(state)?.scene;
    safe("recap", () => (r && duo.tellRecap ? duo.tellRecap(r, pid, x) : duo.svc()?.roadTell(pid, "road:recap", x)));
  };

  /** the end of a friend's run: place, prize money, the scene's news, their own list */
  function finishRun(state, r, id, pid, champion) {
    const cup = cupOf(r, id), run = cup.runs[pid], e = cup.event;
    const last = run.rounds[run.rounds.length - 1] || null;
    const place = Circuit.placeOf(cup.draw, keyOf(pid)) || 2 ** (e.stages.length - (last?.idx || 0));
    const deep = champion || (last?.idx || 0) >= Math.max(1, e.stages.length - 2);
    const money = Math.round(champion ? e.prize : deep ? e.prize * 0.2 : 0); // as the user's own (main.js resolveCupRound)
    run.ended = r.day;
    if (run.recap) Object.assign(run.recap, { champion, place, deep, money });
    const known = r.duo?.people?.[pid];
    if (known && money) (known.stats ||= {}).cash = (Number(known.stats.cash) || 0) + money;
    const s = ensure(r);
    s.done.unshift({ id, pid, name: run.name, title: e.title, tier: e.tier, date: r.day, place, won: champion, stage: last?.stage || e.stages[0], money, rounds: run.rounds });
    s.done.splice(DONE);
    if (champion || deep) Discord.post(r, "news", champion ? `${run.name} won ${e.title}${e.prize ? ` ($${e.prize} prize pool)` : ""}!` : `${run.name} finished ${last?.stage || "deep"} at ${e.title}.`, "BoostHub News");
    push({ kind: champion ? "won" : "out", name: run.name, id, title: e.title, place });
    log.info(`road to pro together: ${run.name} is through with ${e.title}: ${champion ? "won" : "top " + place}`);
  }
  /** nobody of you is in it any more: the scene plays it to the end, and the user's own report learns who won */
  function close(state, r, id, cup) {
    const e = cup.event, res = Circuit.finish(r, e, cup.draw);
    if (!res) return;
    const promo = World.growSeries(r, e, Boolean(pidOf(cup.draw.winner)) || (res.fieldQuality || 0) >= 0.5);
    if (promo) Discord.post(r, "news", promo, "BoostHub News");
    for (const x of r.solo?.done || []) if (x.id === id) x.champion = res.champion;
    const mine = (r.archive || []).find((a) => a.eventId === id);
    if (!mine?.result || mine.result.champion != null) return;
    mine.result = res;
    const at = (n) => cup.draw.out.filter((x) => x.place === n).map((x) => x.name);
    Discord.post(r, `t:${e.name}:announcements`, [`🏆 **${e.title} — Final Results**`, "", `🥇 1st — ${res.champion}`, at(2).length ? `🥈 2nd — ${at(2)[0]}` : null, at(4).length ? `🥉 3rd–4th — ${at(4).join(" / ")}` : null].filter((x) => x != null).join("\n"), "Bracket Bot", { eventId: id });
  }

  // ---- with the user in the same cup

  /** friends who are still in this cup beside the user */
  const others = (r, id) => (cupOf(r, id) && !Circuit.over(cupOf(r, id).draw) ? Circuit.alive(cupOf(r, id).draw).filter((k) => k !== "user") : []);
  /** the user met a friend: the friend's side of it, before main.js reports the user's result. fixtureId: played live */
  function versus(state, r, id, opp, [mine, theirs], fixtureId) {
    const cup = cupOf(r, id), pid = pidOf(opp.key), run = cup?.runs[pid];
    if (!run) return;
    const w = Circuit.where(cup.draw, cup.event, opp.key), me = Circuit.teamOf(cup.draw, "user");
    if (fixtureId != null) run.lines = {};
    note(state, r, id, pid, w, r.name, me.mmr, [theirs, mine], fixtureId != null);
    if (run.recap) run.versus = fixtureId; // its numbers come a moment later (coop:road-game)
    const d = (r.duo.vs ||= {}), rec = (d[pid] ||= { w: 0, l: 0 });
    rec[mine > theirs ? "w" : "l"]++;
  }
  const vsGames = new Map(); // fixture -> the lines so far
  /** a game of the user against a friend, with everybody's numbers (duo.js hands it over) */
  function versusGame(state, r, ev) {
    const sum = vsGames.get(ev.fixtureId) || { lines: {} };
    vsGames.set(ev.fixtureId, sum);
    // the friend's own side first: they are the ones who read it
    tally(sum, (ev.lines || []).map((l) => ({ ...l, team: 1 - l.team, you: l.pid != null, host: Boolean(l.me), human: true })));
    if (!ev.over) return;
    vsGames.delete(ev.fixtureId);
    for (const cup of [...Object.values(r.solo?.cups || {}), ...parted])
      for (const [pid, run] of Object.entries(cup.runs)) {
        if (run.versus !== ev.fixtureId || !run.recap) continue;
        run.recap.lines = Object.values(sum.lines);
        run.versus = null;
        sendRecap(state, Number(pid), run);
      }
    parted.length = 0;
  }
  /** cups that were over before the numbers of their last match came */
  const parted = [];

  /** main.js has counted the user's series: the friends' side follows */
  function after(state, r, id) {
    const cup = cupOf(r, id);
    if (!cup) return;
    if (Object.values(cup.runs).some((x) => x.versus != null && x.recap)) parted.push(cup);
    settle(state, r, id);
    refresh();
  }

  /** the user does not want to wait: the matches the draw waits for are simulated. The ones that run are not */
  function goOn(state, r, id) {
    const cup = cupOf(r, id), en = r.entries?.[id];
    if (!cup || !en?.waits) return { ok: false, why: "stale" };
    const names = [];
    for (let i = 0; i < 40 && r.entries[id]?.waits; i++) {
      const key = Circuit.open(cup.draw).find((k) => k !== "user" && !cup.runs[pidOf(k)]?.live);
      if (!key) break;
      names.push(cup.runs[pidOf(key)].name);
      simulate(state, r, id, pidOf(key));
    }
    if (!names.length) return { ok: false, why: "running" };
    refresh();
    return { ok: true, names: [...new Set(names)] };
  }

  // ---- the day

  /**
   * A day passes. Whoever somebody else waits for is simulated, and the user's own cup is not lost because a friend had
   * not played: it can be finished after its last day. Called before the user's entries expire.
   */
  function beforeDay(state, r, today) {
    if (!r.solo?.cups) return;
    // (asked before sync: a friend who left the career is waited for no longer after it, and the user waited all the same)
    const held = Object.entries(r.solo.cups).filter(([id]) => r.entries?.[id]?.waits).map(([id, cup]) => [id, cup.event.end]);
    sync(state, r);
    for (const [id] of held) if (cupOf(r, id) && r.entries?.[id]?.waits) goOn(state, r, id);
    for (const [id, end] of held) if (r.entries?.[id] && today > end) r.entries[id].resume ||= { homeWins: 0, awayWins: 0, games: [] };
    for (const [id, cup] of Object.entries(r.solo.cups)) {
      // friends who wait for another friend
      for (let i = 0; i < 40 && cupOf(r, id); i++) {
        const open = Circuit.open(cup.draw), wait = Circuit.alive(cup.draw).some((k) => k !== "user" && !open.includes(k));
        const key = wait && open.find((k) => k !== "user" && !cup.runs[pidOf(k)]?.live && !(r.entries?.[id] && Circuit.opponent(cup.draw, k)?.key === "user"));
        if (!key) break;
        simulate(state, r, id, pidOf(key));
      }
      if (cupOf(r, id)) cup.was = Circuit.open(cup.draw).filter((k) => k !== "user");
    }
  }
  /** after the user's own entries expired: what is still open once the cup's last day is over is played by the world */
  function afterDay(state, r, today) {
    if (!r.solo?.cups) return;
    sync(state, r);
    for (const [id, cup] of Object.entries(r.solo.cups)) {
      // a match that only opened now (the user did not show up) can still be played until the next day
      const due = today > cup.event.end ? (cup.was || []).slice() : [];
      delete cup.was;
      for (const key of due)
        for (let i = 0; i < 12 && cupOf(r, id); i++) {
          const run = cup.runs[pidOf(key)], opp = Circuit.open(cup.draw).includes(key) ? Circuit.opponent(cup.draw, key) : null;
          if (!run || run.live || !opp || (opp.key === "user" && r.entries?.[id])) break;
          simulate(state, r, id, pidOf(key));
        }
    }
    if (r.solo.done.length || Object.keys(r.solo.cups).length) refresh();
  }

  // ---- what both windows show

  /** the scene's calendar without what the user has behind them: that says nothing about the friend */
  const calendar = (r) => World.generateCalendar({ ...r, completed: {} }, r.day);
  const small = (e) => ({ id: e.id, title: e.title, tier: e.tier, start: e.start, end: e.end, prize: e.prize, bestOf: e.bestOf, filter: e.filter || "Open", field: e.stages.length > 4 ? 24 : 2 ** e.stages.length });
  /** who else of you is in this cup */
  const also = (r, id, me) => [...(r.entries?.[id] && me !== "user" ? [r.name] : []), ...Object.entries(cupOf(r, id)?.runs || {}).filter(([pid]) => keyOf(pid) !== me).map(([, x]) => x.name)];

  /** the friend's own cups as their hub shows them; null: none of this for them */
  function friendView(state, r, pid) {
    const p = people(state).find((x) => x.id === pid);
    if (!p || !allowed(state, r, p)) return null;
    link(r);
    const mmr = mmrOf(state, r, p), key = keyOf(pid);
    const mine = Object.entries(r.solo?.cups || {}).filter(([, c]) => c.runs[pid] && !c.runs[pid].ended).map(([id, cup]) => {
      const e = cup.event, run = cup.runs[pid], w = Circuit.where(cup.draw, e, key), opp = w?.opponent || null;
      return {
        ...small(e), bestOf: w?.bestOf || e.bestOf, stage: w?.label || "", opp: opp?.name || "", oppMmr: Math.round(opp?.mmr || 0), vs: !opp ? "" : opp.key === "user" ? "host" : opp.human != null ? "friend" : "scene",
        waits: w?.waits || [], score: run.score || [0, 0], live: run.live ? run.live.stage : opp?.key === "user" && r.entries[id]?.fixtureId != null ? "game" : "", fail: run.fail || "",
        due: r.day >= e.start, last: r.day >= e.end, fixed: started(r, id), said: calls(id, pid), calls: opp?.human != null && calls(id, opp.human),
        rounds: run.rounds.map((x) => ({ stage: x.stage, opp: x.opponent, won: x.won, score: x.score.split("-").map(Number) })),
        also: also(r, id, key), round: r.day >= e.start ? Circuit.roundNow(cup.draw) : [],
      };
    }).sort((a, b) => (a.start < b.start ? -1 : 1));
    return {
      mmr,
      mine,
      open: calendar(r).filter((e) => e.start >= r.day && !refusal(r, e, p, mmr)).slice(0, 6).map((e) => ({ ...small(e), also: also(r, e.id, key) })),
      done: (r.solo?.done || []).filter((x) => x.pid === pid).slice(0, 4).map((x) => ({ id: x.id, title: x.title, tier: x.tier, date: x.date, place: x.place, won: x.won, money: x.money })),
    };
  }
  /** for the user's own page of a cup: which friends are in it, how far they are */
  function cupView(r, id) {
    const cup = cupOf(r, id);
    if (!cup) return null;
    const en = r.entries?.[id], open = Circuit.open(cup.draw);
    return {
      people: Object.entries(cup.runs).map(([pid, run]) => {
        const w = run.ended ? null : Circuit.where(cup.draw, cup.event, keyOf(pid)), f = duo.live(Number(pid));
        return { pid: Number(pid), name: run.name, stage: w?.label || null, opp: w?.opponent?.name || null, out: Boolean(run.ended), live: Boolean(run.live), online: Boolean(f?.online), next: open.includes(keyOf(pid)), score: run.score || null };
      }),
      waits: en?.waits || null,
      busy: Boolean(en?.waits) && open.every((k) => cup.runs[pidOf(k)]?.live),
      round: r.day >= cup.event.start ? Circuit.roundNow(cup.draw) : [],
    };
  }

  /** what the friend says: road:solo { do, id }. Answers with { ok, why } */
  function said(state, r, p, b) {
    const run = { enter, leave, play, sim }[b.do];
    if (!run) return "invalid";
    sync(state, r);
    const why = run(state, r, p, b.id);
    if (!why) save();
    refresh();
    return why;
  }

  ctx.events.on("core:stopping", () => (timers.forEach(clearTimeout), clearInterval(look)));
  ctx.events.on("game:career-loaded", () => {
    timers.forEach(clearTimeout);
    timers.clear();
    ready.clear();
    away.clear();
    vsGames.clear();
    parted.length = 0;
  });

  return { guests, attach, sync, said, others, versus, versusGame, after, goOn, beforeDay, afterDay, friendView, cupView, started, has: (r, id) => Boolean(cupOf(r, id)) };
}

module.exports = { makeSolo, isSolo, keyOf, pidOf, ensure, link, started, refusal, playOut, guest };
