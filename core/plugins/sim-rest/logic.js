// @ts-check
"use strict";

/**
 * Sim the rest: the pure part (no game, no Electron), so it can be tested with a fake live reading.
 *
 * Error codes (thrown as Error("simrest:<code>"), turned into text by the window part; "coop": a match with friends):
 *   read-failed, no-python, inactive, ended, unlimited, no-human, ot-decided
 */

const GAME_SECONDS = 300;
const ASSIST_RATE = 0.6; // used when the game's own model has no "assisted" rate

/** @param {string} code */
function fail(code) {
  return new Error("simrest:" + code);
}

/** whole number in [0, max] @param {any} v @param {number} max */
function count(v, max) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
}

/**
 * The helper's answer (read_live.py) → the game as the player sees it.
 * @param {any} r  { ok, why?, phase, secondsLeft, overtime, unlimited, blue, orange, players: [...] }
 * @returns {{ us: number, them: number, secondsLeft: number, overtime: boolean, phase: string, myTeam: number, players: any[] }}
 */
function readingFrom(r) {
  if (!r || r.ok !== true) throw fail(r && r.why === "python" ? "no-python" : "read-failed");
  const phase = String(r.phase || "");
  if (phase === "Inactive") throw fail("inactive");
  if (phase === "Ended") throw fail("ended");
  if (r.unlimited) throw fail("unlimited");

  const all = (Array.isArray(r.players) ? r.players : []).filter((p) => p && (p.team === 0 || p.team === 1));
  const humans = all.filter((p) => !p.bot);
  if (humans.length !== 1) throw fail("no-human");
  const myTeam = humans[0].team;

  const players = all.map((p) => ({
    name: String(p.name || ""),
    team: p.team,
    bot: !!p.bot,
    me: !p.bot,
    goals: count(p.goals, 99),
    assists: count(p.assists, 99),
    saves: count(p.saves, 99),
    shots: count(p.shots, 199),
    score: count(p.score, 20000),
    demos: count(p.demos, 99),
  }));
  const overtime = !!r.overtime;
  const us = count(myTeam === 0 ? r.blue : r.orange, 99);
  const them = count(myTeam === 0 ? r.orange : r.blue, 99);
  const secondsLeft = overtime ? 0 : Math.min(GAME_SECONDS, Math.max(0, Math.ceil(Number(r.secondsLeft) || 0)));
  // a goal in overtime, or a lead at 0:00, ends the game: the game's own result is already on its way
  if (us !== them && (overtime || secondsLeft === 0)) throw fail(overtime ? "ot-decided" : "ended");
  return { us, them, secondsLeft, overtime, phase, myTeam, players };
}

/** the plugin's lines as rows of a scoreboard; exactly one of them is the player's @param {any} ev @returns {{ rows: any[], me: any }} */
function rowsOf(ev) {
  const all = (Array.isArray(ev && ev.players) ? ev.players : []).filter((/** @type {any} */ p) => p && (p.team === 0 || p.team === 1)).slice(0, 8);
  const humans = all.filter((/** @type {any} */ p) => !p.bot);
  // one human is the player whatever the plugin marked; with more of them (a friend) this is not our match to end
  const me = humans.length === 1 ? humans[0] : null;
  if (!me) throw fail("no-human");
  const rows = all.map((/** @type {any} */ p) => ({
    name: String(p.name || ""),
    team: p.team,
    bot: !!p.bot,
    me: p === me,
    goals: count(p.goals, 99),
    assists: count(p.assists, 99),
    saves: count(p.saves, 99),
    shots: Math.max(count(p.shots, 199), count(p.goals, 99)),
    score: count(p.score, 20000),
    demos: count(p.demos, 99),
  }));
  return { rows, me };
}

/** the match as our plugin's pause menu has it ("Sim the rest"): the same as readingFrom, without the helper @param {any} ev */
function readingOf(ev) {
  const { rows, me } = rowsOf(ev);
  const score = Array.isArray(ev.score) ? ev.score : [0, 0];
  const r = { ok: true, phase: "Paused", secondsLeft: Number(ev.seconds), overtime: !!ev.overtime, unlimited: false, blue: score[0], orange: score[1], players: rows };
  const live = readingFrom(r);
  return { ...live, myTeam: me.team };
}

/**
 * Validate a Set Result draft against impossible Rocket League states:
 * - No draws
 * - Overtime only allowed with a 1-goal margin (never e.g. 10-0 OT)
 * - Player goals must match team score (no 3-0 when opponent has a goal or team has != 3 goals)
 * - Shots >= goals, assists <= teamScore - player.goals, total assists <= teamScore
 * @param {any} draft
 * @returns {{ ok: boolean, code: string|null }}
 */
function validateResult(draft) {
  if (!draft || !Array.isArray(draft.players)) return { ok: false, code: "no-players" };
  const s = Array.isArray(draft.score) ? draft.score : [0, 0];
  const score = [count(s[0], 99), count(s[1], 99)];
  if (score[0] === score[1]) return { ok: false, code: "draw" };
  if (draft.overtime && Math.abs(score[0] - score[1]) !== 1) return { ok: false, code: "invalid-ot" };
  for (const team of [0, 1]) {
    const side = draft.players.filter((/** @type {any} */ p) => p && p.team === team);
    const goalSum = side.reduce((/** @type {number} */ n, /** @type {any} */ p) => n + count(p.goals, 99), 0);
    const assistSum = side.reduce((/** @type {number} */ n, /** @type {any} */ p) => n + count(p.assists, 99), 0);
    if (goalSum > score[team]) return { ok: false, code: "goals-exceed-score" };
    if (side.length > 0 && score[team] !== goalSum && !draft.allowOwnGoals) return { ok: false, code: "score-goals-mismatch" };
    if (assistSum > score[team]) return { ok: false, code: "assists-exceed-goals" };
    for (const p of side) {
      const g = count(p.goals, 99);
      const a = count(p.assists, 99);
      const sh = count(p.shots, 199);
      if (sh < g) return { ok: false, code: "shots-below-goals" };
      if (a > Math.max(0, score[team] - g)) return { ok: false, code: "assists-invalid" };
    }
  }
  return { ok: true, code: null };
}

/**
 * "Set result": the score and everybody's numbers as the player entered them. What it returns goes the same way as a
 * simulated game. The menu keeps the numbers in line already (gamemenu.cpp editStep); checked once more here, because
 * the career counts them.
 * @param {any} ev { score: [blue, orange], overtime, players, strict?, syncScoreFromGoals? }
 * @returns {{ result: ReturnType<typeof playRest>, players: any[] }}
 */
function enteredResult(ev) {
  const { rows, me } = rowsOf(ev);
  const s = Array.isArray(ev.score) ? ev.score : [];
  const score = [count(s[0], 99), count(s[1], 99)];
  if (ev.strict) {
    const chk = validateResult({ score, overtime: !!ev.overtime, players: rows, allowOwnGoals: !!ev.allowOwnGoals });
    if (!chk.ok) throw fail(chk.code || "invalid");
  }
  for (const team of [0, 1]) {
    const side = rows.filter((/** @type {any} */ p) => p.team === team);
    const sum = (/** @type {string} */ k) => side.reduce((/** @type {number} */ n, /** @type {any} */ p) => n + p[k], 0);
    // more goals by its players than the team has: the score is what they scored
    const goalSum = sum("goals");
    score[team] = ev.syncScoreFromGoals ? Math.min(99, goalSum) : Math.min(99, Math.max(score[team], goalSum));
    // a player cannot assist their own goal
    for (const p of side) {
      const maxSelfAssists = Math.max(0, score[team] - p.goals);
      if (p.assists > maxSelfAssists) p.assists = maxSelfAssists;
    }
    for (let over = sum("assists") - score[team], i = side.length - 1; over > 0 && i >= 0; i--) {
      const cut = Math.min(over, side[i].assists);
      side[i].assists -= cut;
      over -= cut;
    }
    // Rocket League's points for what was entered: keep realistic touch bonus if provided, never below stat minimum
    for (const p of side) {
      const basePts = p.goals * 100 + p.assists * 50 + p.saves * 50 + p.shots * 10;
      p.score = Math.max(basePts, p.score || 0);
    }
  }
  if (score[0] === score[1]) throw fail("draw");
  const us = score[me.team];
  const them = score[1 - me.team];
  if (ev.strict && ev.overtime && Math.abs(us - them) !== 1) throw fail("invalid-ot");
  return { result: { teamGoals: us, oppGoals: them, overtime: !!ev.overtime && Math.abs(us - them) === 1, from: { us, them, secondsLeft: 0, overtime: false } }, players: rows };
}

/**
 * The rest of the game with the game's own model: each side's goal rate for a full game (as the game uses when
 * it simulates a whole game), scaled to the time left; level at the end goes to overtime, won with the game's
 * overtime share.
 * @param {{ us: number, them: number, secondsLeft: number, overtime: boolean }} live
 * @param {{ ours: number, theirs: number, otShare: number }} rates  goals per full game, our overtime chance
 * @param {(lambda: number, rand: () => number) => number} poisson the game's poisson draw
 * @param {() => number} rand
 */
function playRest(live, rates, poisson, rand) {
  const part = live.overtime ? 0 : Math.max(0, Math.min(1, live.secondsLeft / GAME_SECONDS));
  let ours = live.us;
  let theirs = live.them;
  if (part > 0) {
    ours += poisson(Math.max(0, rates.ours) * part, rand);
    theirs += poisson(Math.max(0, rates.theirs) * part, rand);
  }
  let overtime = live.overtime;
  if (ours === theirs) {
    overtime = true;
    if (rand() < rates.otShare) ours++;
    else theirs++;
  }
  return {
    teamGoals: ours,
    oppGoals: theirs,
    overtime,
    from: { us: live.us, them: live.them, secondsLeft: live.overtime ? 0 : live.secondsLeft, overtime: live.overtime },
  };
}

/**
 * The scoreboard handed to the game: what was really played, plus the simulated rest of the game.
 * When `opts.realistic` is true (used by `playOn`), also generates realistic MMR/OVR-weighted non-goal shots,
 * saves, assists, and Rocket League touch points scaled to the remaining clock so a 5-minute sim never ends
 * with 0 shots / 0 saves.
 * @param {any[]} players  from readingFrom
 * @param {number} myTeam
 * @param {{ ours: number, theirs: number }} added  simulated goals per side
 * @param {() => number} rand
 * @param {number} [assistRate]
 * @param {{ realistic?: boolean, secondsLeft?: number, overtime?: boolean, mmrMap?: Record<string, number> }} [opts]
 */
function scoreboardAfter(players, myTeam, added, rand, assistRate = ASSIST_RATE, opts) {
  const rows = players.map((p) => ({ ...p }));
  const realistic = !!(opts && opts.realistic);
  const mmrMap = (opts && opts.mmrMap) || {};
  const mmrOf = (/** @type {any} */ p) => {
    const direct = Number(p.mmr);
    if (Number.isFinite(direct) && direct > 100) return direct;
    const mapped = Number(mmrMap[p.name] ?? mmrMap[String(p.name || "").toLowerCase()]);
    return Number.isFinite(mapped) && mapped > 100 ? mapped : 1500;
  };
  const avgMmr = rows.length ? rows.reduce((s, p) => s + mmrOf(p), 0) / rows.length : 1500;
  const weightOf = (/** @type {any} */ p) => {
    if (!realistic) return 1;
    const rel = Math.max(-2.4, Math.min(2.4, (mmrOf(p) - avgMmr) / 250));
    return Math.exp(rel * 0.7);
  };
  const pick = (/** @type {any[]} */ list) => {
    if (!list.length) return null;
    if (!realistic) return list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
    const weights = list.map(weightOf);
    const total = weights.reduce((a, b) => a + b, 0);
    let r = rand() * total;
    for (let i = 0; i < list.length; i++) {
      r -= weights[i];
      if (r <= 0) return list[i];
    }
    return list[list.length - 1];
  };

  const give = (/** @type {number} */ team, /** @type {number} */ goals) => {
    const side = rows.filter((p) => p.team === team);
    for (let i = 0; i < goals && side.length; i++) {
      const scorer = pick(side);
      if (!scorer) break;
      scorer.goals++;
      scorer.shots++;
      scorer.score += 110; // goal 100 + shot 10, Rocket League's own points
      const mates = side.filter((p) => p !== scorer);
      if (mates.length && rand() < assistRate) {
        const helper = pick(mates);
        if (helper) {
          helper.assists++;
          helper.score += 50;
        }
      }
    }
  };
  give(myTeam, Math.max(0, added.ours));
  give(1 - myTeam, Math.max(0, added.theirs));

  if (realistic && rows.length) {
    const secs = opts && opts.overtime ? 36 : Math.max(0, Math.min(GAME_SECONDS, Number(opts && opts.secondsLeft) || 0));
    const part = Math.max(0.08, secs / GAME_SECONDS);
    const extraShotsByTeam = [0, 0];
    for (const team of [0, 1]) {
      const side = rows.filter((p) => p.team === team);
      const opp = rows.filter((p) => p.team === 1 - team);
      if (!side.length) continue;
      const sideW = side.reduce((s, p) => s + weightOf(p), 0) / side.length;
      const oppW = opp.length ? opp.reduce((s, p) => s + weightOf(p), 0) / opp.length : 1;
      const pressure = Math.max(0.55, Math.min(1.65, sideW / Math.max(0.4, oppW)));
      const teamSizeFactor = Math.max(0.75, Math.min(1.4, side.length * 0.45));
      const nonGoalShots = Math.max(1, Math.round((3.0 + rand() * 3.2) * part * pressure * teamSizeFactor));
      extraShotsByTeam[team] = nonGoalShots;
      for (let i = 0; i < nonGoalShots; i++) {
        const shooter = pick(side);
        if (shooter) {
          shooter.shots++;
          shooter.score += 10;
        }
      }
    }
    for (const defTeam of [0, 1]) {
      const defenders = rows.filter((p) => p.team === defTeam);
      if (!defenders.length) continue;
      const incoming = extraShotsByTeam[1 - defTeam];
      const savesToAdd = Math.max(incoming > 0 ? 1 : 0, Math.round(incoming * (0.64 + rand() * 0.24)));
      for (let i = 0; i < savesToAdd; i++) {
        const keeper = pick(defenders);
        if (keeper) {
          keeper.saves++;
          keeper.score += 50;
        }
      }
    }
    for (const p of rows) {
      const w = Math.max(0.45, Math.min(1.5, weightOf(p)));
      const touchRaw = (24 + rand() * 58) * part * w;
      const touchBonus = Math.round(touchRaw / 2) * 2;
      p.score += touchBonus;
    }
  }
  return rows;
}

/**
 * The result in the shape of the career plugin's last_result.json, which the game's result path reads.
 * @param {{ matchId: any, seqFloor: number, now: number, result: ReturnType<typeof playRest>, players: any[]|null, entered?: boolean }} o
 */
function resultFile(o) {
  const out = /** @type {any} */ ({
    seq: Math.max(Math.floor(o.now / 1000), Math.floor(o.seqFloor) + 1),
    matchId: String(o.matchId),
    teamGoals: o.result.teamGoals,
    oppGoals: o.result.oppGoals,
    overtime: !!o.result.overtime,
    simulated: !o.entered,
  });
  if (o.players && o.players.length) {
    out.players = o.players;
    // the player's own line again on its own: the game falls back on it if it can't place the scoreboard
    const me = o.players.find((p) => p.me);
    if (me) {
      out.userGoals = me.goals;
      out.userAssists = me.assists;
      out.userSaves = me.saves;
      out.userShots = me.shots;
    }
  }
  return out;
}

/**
 * The game's rates for a ranked lobby: both sides' goals together as the model has them, shared out by the lobby's own
 * win chance (the MMR of the ten or so people in it; the clubs a ranked match is played under say nothing about them).
 * @param {{ ours: number, theirs: number, otShare: number, assistRate?: number }} rates @param {any} chance 0..1, or none
 */
function ratesBy(rates, chance) {
  const p = Number(chance);
  if (chance == null || !(p > 0 && p < 1)) return rates;
  const total = Math.max(2, Math.min(12, rates.ours + rates.theirs));
  const share = Math.max(0.15, Math.min(0.85, 0.5 + (p - 0.5) * 0.62));
  return { ...rates, ours: total * share, theirs: total * (1 - share), otShare: 0.5 + (p - 0.5) * 0.7 };
}

/**
 * Adjust goal rates and overtime share by contextual match factors:
 * - Team chemistry (0..100, neutral 50)
 * - Player form (-50..+50, neutral 0)
 * - Tilt (0..100, neutral 0) & energy (0..100, neutral 70)
 * A 1700 MMR squad at 100 chemistry & peak form genuinely outplays a tilted 1900 MMR squad with 0 chemistry.
 * @param {{ ours: number, theirs: number, otShare: number, assistRate?: number }} rates
 * @param {{ ourChem?: number, theirChem?: number, ourForm?: number, theirForm?: number, ourTilt?: number, theirTilt?: number, ourEnergy?: number, theirEnergy?: number }} [f]
 */
function adjustRatesByFactors(rates, f) {
  if (!rates || !f || typeof f !== "object") return rates;
  const num = (/** @type {any} */ v, /** @type {number} */ fb) => (Number.isFinite(Number(v)) ? Number(v) : fb);
  const clamp = (/** @type {number} */ x, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, x));
  const chemDiff = clamp(num(f.ourChem, 50) - num(f.theirChem, 50), -100, 100) / 100;
  const formDiff = clamp(num(f.ourForm, 0) - num(f.theirForm, 0), -100, 100) / 100;
  const tiltDiff = clamp(num(f.theirTilt, 0) - num(f.ourTilt, 0), -100, 100) / 100;
  const energyDiff = clamp(num(f.ourEnergy, 70) - num(f.theirEnergy, 70), -100, 100) / 100;
  const advantage = chemDiff * 0.34 + formDiff * 0.22 + tiltDiff * 0.18 + energyDiff * 0.08;
  if (Math.abs(advantage) < 0.005) return rates;

  const total = Math.max(2, Math.min(12, (Number(rates.ours) || 2.5) + (Number(rates.theirs) || 2.5)));
  const baseShare = clamp((Number(rates.ours) || 2.5) / total, 0.12, 0.88);
  const logit = Math.log(baseShare / (1 - baseShare)) + advantage * 3.6;
  const newShare = clamp(1 / (1 + Math.exp(-logit)), 0.12, 0.88);
  const baseOt = clamp(Number(rates.otShare) || 0.5, 0.15, 0.85);
  const otLogit = Math.log(baseOt / (1 - baseOt)) + advantage * 3.0;
  const otShare = clamp(1 / (1 + Math.exp(-otLogit)), 0.15, 0.85);
  return {
    ...rates,
    ours: Math.round(total * newShare * 1000) / 1000,
    theirs: Math.round(total * (1 - newShare) * 1000) / 1000,
    otShare: Math.round(otShare * 1000) / 1000,
  };
}

/**
 * Adjust a single player stat in Set Result, keeping team score strictly in sync when player goals change
 * (fixing the bug where decrementing player goals left the team score stale).
 * @param {{ score: number[], overtime?: boolean, players: any[] }} draft
 * @param {number} idx
 * @param {"goals"|"assists"|"saves"|"shots"} field
 * @param {number} delta
 */
function adjustPlayerStat(draft, idx, field, delta) {
  if (!draft || !Array.isArray(draft.players) || !draft.players[idx]) return draft;
  const players = draft.players.map((p) => ({ ...p }));
  const score = [count(draft.score?.[0], 99), count(draft.score?.[1], 99)];
  const p = players[idx];
  const prev = count(p[field], field === "shots" ? 199 : 99);
  const nextVal = count(prev + delta, field === "shots" ? 199 : 99);
  const actualDelta = nextVal - prev;
  if (actualDelta === 0) return { ...draft, score, players };

  const team = p.team === 1 ? 1 : 0;
  const side = players.filter((x) => x.team === team);
  const prevGoalSum = side.reduce((n, x) => n + count(x.goals, 99), 0);

  p[field] = nextVal;
  if (field === "goals") {
    const newGoalSum = prevGoalSum + actualDelta;
    // Keep any explicit own-goal offset >= 0, so decrementing a player's goals immediately decrements team score!
    const extraTeamGoals = Math.max(0, score[team] - prevGoalSum);
    score[team] = count(newGoalSum + extraTeamGoals, 99);
    if (p.shots < p.goals) p.shots = p.goals;
  }
  if (field === "shots" && p.shots < p.goals) p.shots = p.goals;

  // Keep each player's assists <= teamScore - player.goals AND total team assists <= teamScore
  for (const x of side) {
    const maxSelf = Math.max(0, score[team] - x.goals);
    if (x.assists > maxSelf) x.assists = maxSelf;
  }
  let assistExcess = side.reduce((n, x) => n + count(x.assists, 99), 0) - score[team];
  for (let i = side.length - 1; assistExcess > 0 && i >= 0; i--) {
    const cut = Math.min(assistExcess, side[i].assists);
    side[i].assists -= cut;
    assistExcess -= cut;
  }
  for (const x of side) {
    x.score = x.goals * 100 + x.assists * 50 + x.saves * 50 + x.shots * 10;
  }
  const overtime = !!draft.overtime && Math.abs(score[0] - score[1]) === 1;
  return { ...draft, score, overtime, players };
}

/**
 * MMR-aware realistic stats generator ("Make Realistic"):
 * Preserves current team score & user-entered player goals, then fills realistic assists, saves, shots,
 * and Rocket League points weighted by each player's MMR relative to the lobby.
 * @param {{ score: number[], overtime?: boolean, players: any[] }} draft
 * @param {Record<string, number>} [mmrMap]
 * @param {() => number} [rand]
 */
function makeRealisticStats(draft, mmrMap = {}, rand = Math.random) {
  const players = (Array.isArray(draft?.players) ? draft.players : []).map((p) => ({
    ...p,
    goals: count(p.goals, 99),
    assists: 0,
    saves: 0,
    shots: count(p.goals, 99),
    score: 0,
  }));
  const score = [count(draft?.score?.[0], 99), count(draft?.score?.[1], 99)];
  if (!players.length) return { ...draft, score, players };

  const mmrOf = (p) => {
    const direct = Number(p.mmr);
    if (Number.isFinite(direct) && direct > 100) return direct;
    const mapped = Number(mmrMap?.[p.name] ?? mmrMap?.[String(p.name || "").toLowerCase()]);
    return Number.isFinite(mapped) && mapped > 100 ? mapped : 1500;
  };
  const mmrs = players.map(mmrOf);
  const lobbyAvg = mmrs.reduce((a, b) => a + b, 0) / mmrs.length;

  const meta = players.map((p, i) => {
    const mmr = mmrs[i];
    const diff = mmr - lobbyAvg;
    const rel = Math.max(-2.6, Math.min(2.6, diff / 240));
    const weight = Math.exp(rel * 0.78);
    const outclassed = diff <= -350;
    return { p, mmr, diff, weight, outclassed };
  });

  const pickWeighted = (list) => {
    const total = list.reduce((s, x) => s + x.weight, 0);
    if (total <= 0) return list[0];
    let r = rand() * total;
    for (const x of list) {
      r -= x.weight;
      if (r <= 0) return x;
    }
    return list[list.length - 1];
  };

  // 1. Ensure team score >= sum of entered player goals; assign unassigned team goals if team score > sum
  for (const team of [0, 1]) {
    const side = meta.filter((m) => m.p.team === team);
    const goalSum = side.reduce((n, m) => n + m.p.goals, 0);
    score[team] = Math.min(99, Math.max(score[team], goalSum));
    let unassigned = score[team] - goalSum;
    while (unassigned > 0 && side.length) {
      pickWeighted(side).p.goals++;
      unassigned--;
    }
  }

  // 2. Assists per scored goal (weighted by teammates' skill vs lobby; severely outclassed mates rarely assist)
  for (const team of [0, 1]) {
    const side = meta.filter((m) => m.p.team === team);
    if (side.length < 2) continue;
    for (const scorer of side) {
      for (let g = 0; g < scorer.p.goals; g++) {
        const mates = side.filter((m) => m !== scorer && (!m.outclassed || m.p.assists < 1));
        if (!mates.length) continue;
        const wSum = mates.reduce((s, m) => s + m.weight, 0);
        const assistChance = Math.min(0.78, 0.74 * (wSum / (wSum + 0.65)));
        if (rand() < assistChance) {
          const helper = pickWeighted(mates);
          helper.p.assists++;
        }
      }
    }
  }

  // 3. Shots on target (even 0-goal high-MMR opponents generate strong shot pressure; low-MMR mates get minimal shots)
  for (const team of [0, 1]) {
    const side = meta.filter((m) => m.p.team === team);
    const opp = meta.filter((m) => m.p.team === 1 - team);
    const oppDef = opp.length ? opp.reduce((s, m) => s + m.weight, 0) / opp.length : 1;
    for (const m of side) {
      const pressure = Math.max(0.12, m.weight / Math.max(0.45, oppDef));
      let extraShots;
      if (m.outclassed) {
        extraShots = rand() < 0.45 ? 1 : 0;
      } else {
        const base = 1.6 + rand() * 2.6;
        extraShots = Math.max(1, Math.min(8, Math.round(base * Math.min(1.85, pressure))));
      }
      m.p.shots = Math.max(m.p.goals, m.p.goals + extraShots);
    }
  }

  // 4. Saves (derived from opposing team's non-goal shots, weighted by defender MMR)
  for (const defTeam of [0, 1]) {
    const defenders = meta.filter((m) => m.p.team === defTeam);
    const attackers = meta.filter((m) => m.p.team === 1 - defTeam);
    if (!defenders.length) continue;
    const oppShots = attackers.reduce((n, m) => n + m.p.shots, 0);
    const nonGoalShots = Math.max(1, oppShots - score[1 - defTeam]);
    let totalSaves = Math.max(1, Math.round(nonGoalShots * (0.64 + rand() * 0.24)));
    // Keep high-MMR defenders active even in a loss
    const avgDefWeight = defenders.reduce((s, m) => s + m.weight, 0) / defenders.length;
    if (avgDefWeight >= 1.15) totalSaves = Math.max(totalSaves, Math.round(defenders.length * (1.8 + rand() * 1.4)));
    let guard = 0;
    while (totalSaves > 0 && guard < 40) {
      guard++;
      const elig = defenders.filter((m) => !m.outclassed || m.p.saves < 2);
      const pool = elig.length ? elig : defenders;
      pickWeighted(pool).p.saves++;
      totalSaves--;
    }
  }

  // 5. Rocket League points (exact base formula + realistic touch/clear/center points scaled by skill)
  for (const m of meta) {
    const p = m.p;
    const basePts = p.goals * 100 + p.assists * 50 + p.saves * 50 + p.shots * 10;
    const touchRaw = (26 + rand() * 78) * Math.min(1.55, Math.max(0.32, m.weight));
    const touchBonus = Math.round(touchRaw / 2) * 2;
    p.score = basePts + touchBonus;
  }

  return {
    ...draft,
    score,
    overtime: !!draft?.overtime && Math.abs(score[0] - score[1]) === 1,
    players,
  };
}

/**
 * Full MMR-weighted match randomizer ("Randomize Match"):
 * Generates realistic final score (with OT chance, never a draw) + goals + full realistic stats.
 * @param {{ score?: number[], overtime?: boolean, players: any[] }} draft
 * @param {Record<string, number>} [mmrMap]
 * @param {() => number} [rand]
 */
function randomizeMatch(draft, mmrMap = {}, rand = Math.random) {
  const players = (Array.isArray(draft?.players) ? draft.players : []).map((p) => ({
    ...p,
    goals: 0,
    assists: 0,
    saves: 0,
    shots: 0,
    score: 0,
  }));
  const mmrOf = (p) => {
    const direct = Number(p.mmr);
    if (Number.isFinite(direct) && direct > 100) return direct;
    const mapped = Number(mmrMap?.[p.name] ?? mmrMap?.[String(p.name || "").toLowerCase()]);
    return Number.isFinite(mapped) && mapped > 100 ? mapped : 1500;
  };
  const avg = (team) => {
    const side = players.filter((p) => p.team === team);
    return side.length ? side.reduce((s, p) => s + mmrOf(p), 0) / side.length : 1500;
  };
  const avg0 = avg(0), avg1 = avg(1);
  const winProb0 = 1 / (1 + 10 ** ((avg1 - avg0) / 360));
  const totalGoals = Math.max(1, Math.min(9, Math.round(2.6 + rand() * 4.2)));
  let g0 = 0, g1 = 0;
  for (let i = 0; i < totalGoals; i++) {
    if (rand() < winProb0) g0++;
    else g1++;
  }
  let overtime = false;
  if (g0 === g1) {
    overtime = true;
    if (rand() < winProb0) g0++;
    else g1++;
  }
  return makeRealisticStats({ ...draft, score: [g0, g1], overtime, players }, mmrMap, rand);
}

module.exports = {
  GAME_SECONDS,
  readingOf,
  validateResult,
  enteredResult,
  ratesBy,
  adjustRatesByFactors,
  readingFrom,
  playRest,
  scoreboardAfter,
  resultFile,
  count,
  adjustPlayerStat,
  makeRealisticStats,
  randomizeMatch,
};
if (typeof ctx === "object" && ctx) ctx.simRestLogic = module.exports;
