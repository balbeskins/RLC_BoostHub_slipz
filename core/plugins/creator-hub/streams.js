"use strict";

/**
 * Creator hub: Twitch streams. Pure functions (main.js keeps the stream, the tests call these directly).
 *
 * A stream starts when the user goes live and covers what happens until it ends: every game of the user's team
 * (a series in Rocket League or simulated) and ranked games. The hub learns a game when it is over, with its score
 * and overtime, so the chat goes through the game afterwards in order: goals (the first, an equaliser, a new lead,
 * a lost lead, a big deficit: "L", "push yourself"), a comeback, overtime and its winner, the result and where a
 * series stands. Between games the chat chats, more with more viewers.
 *
 * Who writes: the channel's regulars (the same people every stream, each with a role: mod, hype, backseat, troll,
 * lurker), people passing by, and now and then a pro or creator of the scene with a verified badge. No line is said
 * twice in a stream.
 *
 * Followers and subs come from what happened on stream (games, wins, raids), never from leaving the page open.
 */

const T = require("./texts");

const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);

/** viewers when going live: a part of the followers, a little Y reach, luck */
function startViewers(o, rand) {
  const base = num(o.followers) * 0.03 + num(o.y) * 0.002 + 4;
  return Math.max(3, Math.round(base * (0.75 + rand() * 0.5) * (o.hype || 1)));
}

/** how viewers move on a moment (multiplied, a little luck); clamped so a stream never empties */
const MOVE = { goalFor: 1.01, goalAgainst: 0.995, bigLead: 1.02, bigDeficit: 0.97, comeback: 1.06, overtime: 1.05, win: 1.04, loss: 0.96, rankUp: 1.05, raid: 1, seriesPointFor: 1.02, seriesPointAgainst: 1.02, mvp: 1.01, hatTrick: 1.02, visitor: 1.02 };
function moveViewers(viewers, trigger, rand, floor) {
  const k = MOVE[T.baseOf(trigger)] || 1;
  const v = Math.round(num(viewers) * k * (0.99 + rand() * 0.02));
  return Math.max(floor || 3, v);
}

const BIG = new Set(["bigDeficit", "comeback", "win", "overtime", "raid", "otWinner", "otLoser", "seriesWin", "seriesLoss", "visitor"]);
/** how many chat lines a moment brings: more viewers, more chat (a busy chat never floods the page) */
function burstSize(viewers, trigger, rand) {
  const v = Math.max(0, num(viewers));
  const big = BIG.has(trigger) || BIG.has(T.baseOf(trigger));
  const n = 1 + Math.log10(1 + v) * (big ? 2.2 : 1.2) + rand();
  return Math.max(1, Math.min(big ? 10 : 6, Math.floor(n)));
}

/** chatter between moments: lines per tick */
function idleSize(viewers, rand) {
  const v = Math.max(0, num(viewers));
  if (v < 15) return rand() < 0.35 ? 1 : 0;
  if (v < 100) return rand() < 0.7 ? 1 : 0;
  return Math.min(4, 1 + Math.floor(Math.log10(v) - 1 + rand()));
}

/**
 * What a goal is to the chat, from the score after it.
 * @param {boolean} mine our goal
 * @param {number} m our goals after it
 * @param {number} t their goals after it
 * @param {{ wasBehind?: boolean, ot?: boolean }} [o] wasBehind: we were two or more behind since the last level
 */
function goalTrigger(mine, m, t, o = {}) {
  if (mine) {
    if (o.ot) return "otWinner";
    if (o.wasBehind && m === t) return "comeback";
    if (m - t >= 3) return "bigLead";
    if (m === t) return "equalize";
    if (m - t === 1 && t > 0) return "goAhead";
    return "goalFor";
  }
  if (o.ot) return "otLoser";
  if (t - m >= 3) return "bigDeficit";
  if (t === m) return "theyLevel";
  return "goalAgainst";
}

/** the result of a game: a win without a goal against (and two or more for) is a shutout */
const resultTrigger = (my, their) => (my > their ? (their === 0 && my >= 2 ? "shutout" : "win") : "loss");

/**
 * Where a series stands after a game: won, lost, one game from either, or null (a single game, or nothing yet).
 * @param {number} my our game wins
 * @param {number} their their game wins
 * @param {number} bestOf
 */
function seriesTrigger(my, their, bestOf) {
  const bo = Math.round(num(bestOf));
  if (bo <= 1) return null;
  const need = Math.floor(bo / 2) + 1;
  if (my >= need) return "seriesWin";
  if (their >= need) return "seriesLoss";
  if (my === need - 1) return "seriesPointFor";
  if (their === need - 1) return "seriesPointAgainst";
  return null;
}

/**
 * One game as moments, in order. The game says how many goals each side scored and whether it went to
 * overtime; the order of the goals is made up (seeded), ending on the score. In overtime the last goal is the
 * winner's and comes after the "overtime" moment.
 * @param {{ my: number, their: number, overtime?: boolean }} g
 * @returns {{ trigger: string, my: number, their: number }[]}
 */
function gameMoments(g, rand) {
  const my = Math.max(0, Math.round(num(g.my)));
  const their = Math.max(0, Math.round(num(g.their)));
  const out = [{ trigger: "kickoff", my: 0, their: 0 }];
  const won = my > their;
  // the goals of regulation time: in overtime the winner's last goal is kept for later
  let a = my - (g.overtime && won ? 1 : 0);
  let b = their - (g.overtime && !won ? 1 : 0);
  let m = 0;
  let t = 0;
  let wasBehind = false;
  let lastDeficit = false;
  const push = (trigger) => out.push({ trigger, my: m, their: t });
  while (a + b > 0) {
    const mine = rand() * (a + b) < a;
    if (mine) {
      a--;
      m++;
      const k = goalTrigger(true, m, t, { wasBehind });
      if (k === "comeback") wasBehind = false;
      push(k);
    } else {
      b--;
      t++;
      const k = goalTrigger(false, m, t);
      if (k === "bigDeficit") {
        push(lastDeficit && rand() < 0.5 ? "goalAgainst" : "bigDeficit");
        lastDeficit = true;
      } else push(k);
    }
    if (t - m >= 2) wasBehind = true;
    if (rand() < 0.18 && out[out.length - 1].trigger !== "save") push("save");
  }
  if (g.overtime) {
    push("overtime");
    if (won) m++;
    else t++;
    push(won ? "otWinner" : "otLoser");
  }
  push(resultTrigger(m, t));
  return out;
}

/** how likely a regular with this role writes at this moment, against the others */
function roleWeight(role, trigger) {
  const w = T.ROLE_WEIGHT[role];
  if (!w) return 0;
  return w[trigger] != null ? w[trigger] : w.default || 0;
}

/**
 * The regulars of a channel: the same chatters come back every stream (the same seeded draws give the same
 * people; a bigger channel has more of them, the first ones stay). Five roles first, then more of them.
 * @param {() => number} rand seeded by the channel
 * @param {number} followers the channel's followers
 * @returns {{ name: string, role: string, badges: string[] }[]}
 */
const REGULARS_MAX = 12;
function regulars(rand, followers) {
  const n = Math.max(3, Math.min(REGULARS_MAX, 3 + Math.floor(Math.log10(1 + Math.max(0, num(followers))) * 1.8)));
  const extra = ["hype", "backseat", "troll", "lurker", "hype", "backseat", "hype"];
  const out = [];
  const names = new Set();
  // always the same number of draws, so the first regulars never change when the channel grows
  for (let i = 0; i < REGULARS_MAX * 3 && out.length < REGULARS_MAX; i++) {
    const name = T.chatName(rand);
    const roleDraw = rand();
    const subDraw = rand();
    if (names.has(name)) continue;
    names.add(name);
    const role = out.length < T.ROLES.length ? T.ROLES[out.length] : extra[Math.floor(roleDraw * extra.length) % extra.length];
    const badges = role === "mod" ? ["mod", "sub"] : role === "hype" && !out.some((r) => r.role === "hype") ? ["vip", "sub"] : subDraw < 0.6 ? ["sub"] : [];
    out.push({ name, role, badges });
  }
  return out.slice(0, n);
}

/** who writes the next line: a regular (more of the chat on a small channel) or someone new */
function speaker(o, trigger, rand, lastName) {
  const cast = Array.isArray(o.cast) ? o.cast : [];
  const v = Math.max(0, num(o.viewers));
  const share = cast.length ? Math.max(0.12, Math.min(0.6, 0.65 - Math.log10(1 + v) * 0.15)) : 0;
  if (share && rand() < share) {
    const cands = cast.filter((c) => c.name !== lastName);
    const ws = cands.map((c) => roleWeight(c.role, trigger));
    const sum = ws.reduce((a, b) => a + b, 0);
    if (sum > 0) {
      let r = rand() * sum;
      for (let i = 0; i < cands.length; i++) {
        r -= ws[i];
        if (r <= 0) return cands[i];
      }
      return cands[cands.length - 1];
    }
  }
  let name = T.chatName(rand);
  if (name === lastName) name = T.chatName(rand);
  return { name, role: "", badges: rand() < 0.18 ? ["sub"] : [] };
}

/**
 * The chat lines for one moment.
 * `used` (a Set kept for the whole stream) makes every line new; `cast` are the regulars; `visitors` are the pros
 * and creators in the chat right now ({ name, badges, left }: `left` lines still to come, counted down here).
 * @param {{ trigger: string, viewers: number, lang: string, vars?: any, recent?: Set<string>, used?: Set<string>, cast?: any[], visitors?: any[] }} o
 */
function chatFor(o, rand) {
  const n = o.trigger === "idle" ? idleSize(o.viewers, rand) : burstSize(o.viewers, o.trigger, rand);
  const cast = Array.isArray(o.cast) ? o.cast : [];
  const troll = cast.find((c) => c.role === "troll");
  const vars = { ...(o.vars || {}), troll: troll ? troll.name : undefined };
  const lines = [];
  let last = "";
  for (let i = 0; i < n; i++) {
    const trig = o.trigger === "save" && i > 1 ? "idle" : o.trigger;
    const who = speaker(o, trig, rand, last);
    const opts = { vars: { ...vars, troll: who.role === "troll" ? undefined : vars.troll }, recent: o.recent, used: o.used };
    let text = "";
    if (who.role && T.ROLE_CHAT[who.role] && T.ROLE_CHAT[who.role][trig] && rand() < 0.75) text = T.pick(T.ROLE_CHAT[who.role], trig, o.lang, rand, opts);
    if (!text) text = T.pick(T.CHAT, trig, o.lang, rand, opts);
    if (!text) continue;
    lines.push({ name: who.name, text, kind: trig === "idle" ? "chat" : trig, badges: who.badges.slice() });
    last = who.name;
  }
  // a pro or creator in the chat says a word now and then
  const key = T.visitKey(o.trigger);
  const here = (Array.isArray(o.visitors) ? o.visitors : []).filter((x) => x && x.left > 0);
  if (key && here.length && rand() < (key === "idle" ? 0.12 : 0.4)) {
    const vis = here[Math.floor(rand() * here.length) % here.length];
    const text = T.pick(T.VISIT, key, o.lang, rand, { vars, used: o.used });
    if (text) {
      vis.left -= 1;
      lines.splice(Math.floor(rand() * (lines.length + 1)), 0, { name: vis.name, text, kind: o.trigger === "idle" ? "chat" : o.trigger, badges: vis.badges.slice() });
    }
  }
  return lines;
}

/** how often pros and creators drop by (the "chatVisitors" setting) */
const VISIT_LEVEL = { off: 0, rare: 0.4, normal: 1, often: 2.5 };
/**
 * The chance that a pro or creator comes into the chat at one beat of the stream (every few seconds):
 * more with more viewers and a bigger name; `boost` right after a game.
 * @param {{ viewers: number, fame: number, level?: string, boost?: number, here?: number }} o
 */
function visitChance(o) {
  const lvl = VISIT_LEVEL[o.level] != null ? VISIT_LEVEL[o.level] : 1;
  if (!lvl) return 0;
  const v = Math.log10(1 + Math.max(0, num(o.viewers)));
  const f = Math.log10(1 + Math.max(0, num(o.fame)));
  // a stream has a few visitors at most: the more already came, the rarer the next
  if (num(o.here) >= visitorsMax(o.viewers)) return 0;
  const p = (0.0006 + v * 0.0007 + f * 0.00025) * lvl * (num(o.boost) || 1);
  return Math.min(0.05, p);
}
const visitorsMax = (viewers) => Math.min(5, 1 + Math.floor(Math.log10(1 + Math.max(0, num(viewers)))));

/**
 * Which pro or creator drops by: weighted by reach; a bigger streamer draws bigger names.
 * @param {{ id: string, name: string, kind: string, reach: number }[]} pool
 * @param {() => number} rand
 * @param {{ fame?: number, seen?: Set<string>|string[] }} [o]
 */
function pickVisitor(pool, rand, o = {}) {
  const seen = new Set(o.seen || []);
  const cands = (pool || []).filter((p) => p && p.id != null && p.name && !seen.has(String(p.id)));
  if (!cands.length) return null;
  const e = Math.min(0.8, 0.25 + 0.1 * Math.log10(1 + Math.max(0, num(o.fame))));
  const ws = cands.map((c) => Math.pow(1 + Math.max(0, num(c.reach)), e));
  const sum = ws.reduce((a, b) => a + b, 0);
  let r = rand() * sum;
  for (let i = 0; i < cands.length; i++) {
    r -= ws[i];
    if (r <= 0) return cands[i];
  }
  return cands[cands.length - 1];
}

/**
 * What the chat says to the match report from Rocket League: the MVP (the best score on the winning side), a hat
 * trick, a lot of saves by the streamer.
 * @param {{ team?: number, score?: number[], players?: any[] }} r
 * @returns {{ trigger: string, vars: object }[]}
 */
function reportMoments(r) {
  const players = (r && Array.isArray(r.players) ? r.players : []).filter((p) => p && p.name);
  const you = players.find((p) => p.you);
  if (!you) return [];
  const out = [];
  const score = Array.isArray(r.score) ? r.score : [0, 0];
  const winner = num(score[0]) === num(score[1]) ? null : num(score[0]) > num(score[1]) ? 0 : 1;
  const side = winner == null ? [] : players.filter((p) => (p.team === 1 ? 1 : 0) === winner);
  const mvp = side.reduce((best, p) => (!best || num(p.score) > num(best.score) ? p : best), null);
  if (mvp && mvp === you) out.push({ trigger: "mvp", vars: {} });
  else if (mvp) out.push({ trigger: "mvpOther", vars: { mvp: mvp.name } });
  if (num(you.goals) >= 3) out.push({ trigger: "hatTrick", vars: { goals: num(you.goals) } });
  if (num(you.saves) >= 3) out.push({ trigger: "saves", vars: { saves: num(you.saves) } });
  return out;
}

/** followers and subs a moment brings (a game, a raid); small, they add up over a stream */
function gains(trigger, viewers, rand) {
  const v = Math.max(0, num(viewers));
  const base = T.baseOf(trigger);
  const k = base === "win" ? 1.4 : base === "comeback" ? 1.6 : base === "loss" ? 0.6 : base === "raid" ? 2.5 : 1;
  const follows = Math.round(v * 0.015 * k * (0.6 + rand() * 0.8));
  const subs = Math.round(v * 0.002 * k * (0.5 + rand()));
  return { follows, subs };
}

/** what a stream earned: new subs ($2.50 each, the streamer's half of a sub) and ads by viewer hours */
const SUB_DOLLARS = 2.5;
function revenue(s) {
  const hours = Math.max(1, num(s.hours) || 2 + num(s.games) * 0.5);
  const ads = num(s.avg) * hours * 0.02;
  return Math.round(num(s.subs) * SUB_DOLLARS + ads);
}

/** the summary of a stream when it ends */
function summary(s) {
  const samples = Math.max(1, num(s.samples));
  const avg = Math.round(num(s.sumViewers) / samples);
  const games = num(s.games);
  const hours = Math.round((2 + games * 0.5) * 10) / 10;
  const out = { title: s.title, date: s.date, ended: s.ended || s.date, games, wins: num(s.wins), peak: num(s.peak), avg, follows: num(s.follows), subs: num(s.subs), raids: num(s.raids), hours };
  out.revenue = revenue({ subs: out.subs, avg, games, hours });
  return out;
}

/** a default title for a stream */
const TITLES = {
  de: ["Ranked mit Chat 🔴", "Heute wird gegrindet", "Matchday – kommt rein!", "Road to Champion", "Chill-Stream mit euch", "Wir gehen live!"],
  en: ["Ranked with chat 🔴", "Grinding today", "Matchday – come in!", "Road to Champion", "Chill stream with you", "We're live!"],
};
function defaultTitle(lang, rand) {
  const list = TITLES[T.langOf(lang)];
  return list[Math.floor(rand() * list.length) % list.length];
}

module.exports = {
  startViewers,
  moveViewers,
  burstSize,
  idleSize,
  goalTrigger,
  resultTrigger,
  seriesTrigger,
  gameMoments,
  regulars,
  roleWeight,
  chatFor,
  visitChance,
  visitorsMax,
  pickVisitor,
  reportMoments,
  gains,
  revenue,
  summary,
  defaultTitle,
  SUB_DOLLARS,
  VISIT_LEVEL,
};
