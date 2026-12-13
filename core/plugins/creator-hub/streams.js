"use strict";

/**
 * Creator hub: Twitch streams. Pure functions (main.js keeps the stream, the tests call these directly).
 *
 * A stream starts when the user goes live and covers what happens until it ends: every game of the user's team
 * (a series in Rocket League or simulated) and ranked games. The hub learns a game when it is over, with its score
 * and overtime, so the chat goes through the game afterwards in order: goals, a big deficit ("L", "push yourself"),
 * a comeback, overtime, the result. Between games the chat chats, more with more viewers.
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
const MOVE = { goalFor: 1.01, goalAgainst: 0.995, bigLead: 1.02, bigDeficit: 0.97, comeback: 1.06, overtime: 1.05, win: 1.04, loss: 0.96, rankUp: 1.05, raid: 1 };
function moveViewers(viewers, trigger, rand, floor) {
  const k = MOVE[trigger] || 1;
  const v = Math.round(num(viewers) * k * (0.99 + rand() * 0.02));
  return Math.max(floor || 3, v);
}

/** how many chat lines a moment brings: more viewers, more chat (a busy chat never floods the page) */
function burstSize(viewers, trigger, rand) {
  const v = Math.max(0, num(viewers));
  const big = trigger === "bigDeficit" || trigger === "comeback" || trigger === "win" || trigger === "overtime" || trigger === "raid";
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
      if (wasBehind && m === t) {
        push("comeback");
        wasBehind = false;
      } else push(m - t >= 3 ? "bigLead" : "goalFor");
    } else {
      b--;
      t++;
      if (t - m >= 3) {
        push(lastDeficit && rand() < 0.5 ? "goalAgainst" : "bigDeficit");
        lastDeficit = true;
      } else push("goalAgainst");
    }
    if (t - m >= 2) wasBehind = true;
    if (rand() < 0.18 && out[out.length - 1].trigger !== "save") push("save");
  }
  if (g.overtime) {
    push("overtime");
    if (won) {
      m++;
      push("goalFor");
    } else {
      t++;
      push("goalAgainst");
    }
  }
  push(won ? "win" : "loss");
  return out;
}

/**
 * The chat lines for one moment.
 * @param {{ trigger: string, viewers: number, lang: string, vars?: any, recent?: Set<string> }} o
 */
function chatFor(o, rand) {
  const n = o.trigger === "idle" ? idleSize(o.viewers, rand) : burstSize(o.viewers, o.trigger, rand);
  const lines = [];
  for (let i = 0; i < n; i++) {
    const trig = o.trigger === "save" && i > 1 ? "idle" : o.trigger;
    const text = T.pick(T.CHAT, trig, o.lang, rand, { vars: o.vars, recent: o.recent });
    if (text) lines.push({ name: T.chatName(rand), text, kind: trig === "idle" ? "chat" : trig });
  }
  return lines;
}

/** followers and subs a moment brings (a game, a raid); small, they add up over a stream */
function gains(trigger, viewers, rand) {
  const v = Math.max(0, num(viewers));
  const k = trigger === "win" ? 1.4 : trigger === "comeback" ? 1.6 : trigger === "loss" ? 0.6 : trigger === "raid" ? 2.5 : 1;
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

module.exports = { startViewers, moveViewers, burstSize, idleSize, gameMoments, chatFor, gains, revenue, summary, defaultTitle, SUB_DOLLARS };
