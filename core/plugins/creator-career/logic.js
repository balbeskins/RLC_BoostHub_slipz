"use strict";

/**
 * Creator career (issues 106 and 108): the rules, pure functions without the game.
 *
 *  - Moments: what happened in the user's matches that is worth a clip (a goal in overtime, a hat trick, a big save, a
 *    demolition, a title ...). They get old: after three weeks nobody wants to see them any more.
 *  - Posts: a moment as a short clip on TikTok, YouTube Shorts or Y; three and more of them as a montage on YouTube.
 *    How many people see it depends on the following there, on the moment, on how known the user is in the RLCS world,
 *    and on luck; now and then one goes viral. Views come over five days and bring likes, comments and followers.
 *  - TikTok is a channel of its own beside the creator hub's YouTube and Twitch.
 *  - Milestones: the partner programmes and the play buttons, each once.
 *  - The week: a few goals that fit the size of the channels. All of them reached is a push for every channel, more so
 *    week after week.
 *  - Deals: brands pay for streams, videos or clips within some days; the bigger the reach the more.
 *  - Load: a lot of content in one week leaves less energy for training.
 */

const L = (de, en) => ({ de, en });
const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const day = (iso) => Math.round(Date.parse(String(iso).slice(0, 10) + "T00:00:00Z") / 86400000);
const daysBetween = (a, b) => day(b) - day(a);
const addDays = (iso, n) => new Date((day(iso) + n) * 86400000).toISOString().slice(0, 10);

// ------------------------------------------------------------------ moments

/** what a clip can be about; q: how good it is to watch (0..1) */
const KINDS = {
  title: { q: 1, name: L("Titelgewinn", "Title win") },
  otGoal: { q: 0.92, name: L("Siegtor in der Verlängerung", "Overtime winner") },
  zeroGoal: { q: 0.95, name: L("Tor bei 0 Sekunden", "Zero-second goal") },
  lateGoal: { q: 0.78, name: L("Tor in der letzten Minute", "Last-minute goal") },
  hatTrick: { q: 0.75, name: L("Hattrick", "Hat trick") },
  epicSave: { q: 0.72, name: L("Epische Parade", "Epic save") },
  wall: { q: 0.6, name: L("Eine Mauer im Tor", "A wall in goal") },
  goal: { q: 0.5, name: L("Tor", "Goal") },
  save: { q: 0.42, name: L("Parade", "Save") },
  demo: { q: 0.45, name: L("Zerstörung", "Demolition") },
  funny: { q: 0.55, name: L("Lustiger Moment", "Funny moment") },
};
const MOMENTS_MAX = 24;
const MOMENT_DAYS = 21;
/** of one match, at most this many moments are kept: the best */
const PER_MATCH = 4;

/**
 * One event of a match in Rocket League ("bm:match-event") as a moment, or null. me: is it the user's own play
 * (player career) or the user's club's (manager).
 */
function momentOf(ev, isMine) {
  if (!ev || !isMine(ev)) return null;
  const left = ev.left == null ? null : num(ev.left);
  const score = Array.isArray(ev.score) ? ev.score.map(num) : null;
  const by = { player: String(ev.player || ""), score };
  if (ev.type === "goal") {
    const lead = score ? score[0] - score[1] : null;
    if (ev.ot) return { ...by, kind: "otGoal", ot: true };
    if (left != null && left <= 0) return { ...by, kind: "zeroGoal", left: 0 };
    if (left != null && left <= 60 && lead != null && lead >= 0 && lead <= 1) return { ...by, kind: "lateGoal", left };
    return { ...by, kind: "goal", left };
  }
  if (ev.type === "epic-save") return { ...by, kind: "epicSave", left };
  if (ev.type === "save") return { ...by, kind: "save", left };
  if (ev.type === "demo") return { ...by, kind: "demo", left };
  return null;
}

/** the best moments of one match, each kind of small thing once; three goals of one player make a hat trick, four saves a wall */
function pickMoments(list, max = PER_MATCH) {
  const all = list.slice();
  // (a manager's club has three players)
  const most = (own) => {
    const by = new Map();
    for (const m of own) by.set(m.player || "", (by.get(m.player || "") || []).concat(m));
    return [...by.values()].sort((a, b) => b.length - a.length)[0] || [];
  };
  const goals = most(all.filter((m) => /goal/i.test(m.kind)));
  const saves = most(all.filter((m) => m.kind === "save" || m.kind === "epicSave"));
  if (goals.length >= 3) all.push({ ...goals[goals.length - 1], kind: "hatTrick", n: goals.length });
  if (saves.length >= 4) all.push({ ...saves[saves.length - 1], kind: "wall", n: saves.length });
  const seen = new Set();
  return all
    .map((m, i) => ({ m, i }))
    .sort((a, b) => KINDS[b.m.kind].q - KINDS[a.m.kind].q || b.i - a.i)
    .filter(({ m }) => (seen.has(m.kind) ? false : seen.add(m.kind)))
    .slice(0, max)
    .map(({ m }) => m);
}

/** the moments of a series the hub played itself: from the user's numbers. o: { goals, saves, won, ot, title } (best game) */
function seriesMoments(o) {
  const out = [];
  if (o.title && o.won) out.push({ kind: "title" });
  if (o.ot && o.won && o.goals > 0) out.push({ kind: "otGoal", ot: true });
  if (o.goals >= 3) out.push({ kind: "hatTrick", n: o.goals });
  if (o.saves >= 4) out.push({ kind: "wall", n: o.saves });
  if (!out.length && o.goals >= 2) out.push({ kind: "goal" });
  return out.slice(0, 2);
}

/** old ones go, the list stays short (the oldest first; one that is a video on this PC stays longest) */
function keep(moments, today) {
  const fresh = moments.filter((m) => daysBetween(m.date, today) <= MOMENT_DAYS);
  if (fresh.length <= MOMENTS_MAX) return fresh;
  const worst = fresh.slice().sort((a, b) => Number(!!a.clip) - Number(!!b.clip) || KINDS[a.kind].q - KINDS[b.kind].q || a.id - b.id);
  const out = new Set(worst.slice(0, fresh.length - MOMENTS_MAX));
  return fresh.filter((m) => !out.has(m));
}

// ------------------------------------------------------------------ posts

const PLATFORMS = {
  tiktok: { name: "TikTok", base: 600, per: 0.32, follow: 0.006, viral: 0.05 },
  shorts: { name: "YouTube Shorts", base: 350, per: 0.24, follow: 0.0025, viral: 0.035 },
  montage: { name: "YouTube", base: 500, per: 0.42, follow: 0.008, viral: 0.03 },
};
const MONTAGE_MIN = 3;
const MONTAGE_MAX = 8;
/** posts a day before people get tired of them, and what each further one is worth */
const PER_DAY = 3;
const POSTS_KEPT = 30;
const SHARE = [0.42, 0.27, 0.16, 0.1, 0.05];

/** how known the user is in the RLCS world: 1 (nobody) .. 2.2. f: { rating, titles, tier1 } */
const fame = (f) => 1 + clamp((num(f && f.rating) - 60) / 35, 0, 1) * 0.6 + Math.min(0.4, num(f && f.titles) * 0.1) + (f && f.rlcs ? 0.2 : 0);

/** how good a post is, 0..1.2: its moments, how fresh they are; a montage lives from having several kinds */
function qualityOf(moments, today) {
  if (!moments.length) return 0;
  const each = moments.map((m) => KINDS[m.kind].q * (1 - Math.min(0.5, Math.max(0, daysBetween(m.date, today) - 2) * 0.03)) * (m.clip ? 1.1 : 1));
  const avg = each.reduce((a, b) => a + b, 0) / each.length;
  if (moments.length < 2) return avg;
  const kinds = new Set(moments.map((m) => m.kind)).size;
  return Math.min(1.2, avg * (0.9 + 0.08 * kinds));
}

/**
 * A new post. o: { id, platform, date, moments, title, followers, fame, today: posts today already, edit } (edit: a
 * montage really made on this PC looks better).
 */
function makePost(o, rand) {
  const p = PLATFORMS[o.platform];
  const q = qualityOf(o.moments, o.date);
  const tired = o.postsToday >= PER_DAY ? 0.35 : 1 - 0.12 * num(o.postsToday);
  const luck = 0.55 + rand() * 0.9;
  const viral = rand() < p.viral * (0.4 + q) * (num(o.fame) || 1);
  const flop = !viral && rand() < 0.14 * (1.3 - q);
  const reach = (p.base + num(o.followers) * p.per) * (0.35 + q) * (num(o.fame) || 1) * tired * luck * (o.edit ? 1.15 : 1);
  const total = Math.round(reach * (viral ? 7 + rand() * 14 : flop ? 0.25 : 1));
  return {
    id: o.id,
    platform: o.platform,
    date: o.date,
    title: o.title,
    kinds: o.moments.map((m) => m.kind),
    vars: { opp: o.moments[0] && o.moments[0].opp, event: o.moments[0] && o.moments[0].event },
    clip: (o.moments.find((m) => m.clip) || {}).clip || null,
    montage: o.montage || null,
    total,
    fate: viral ? "viral" : flop ? "flop" : "normal",
    q: Math.round(q * 100) / 100,
    like: Math.round((0.05 + 0.06 * q + rand() * 0.02) * 1000) / 1000,
    age: -1,
    views: 0,
    likes: 0,
    comments: 0,
    gained: 0,
  };
}

/** one more day of a post. Returns { views, followers } that came in */
function growPost(post) {
  post.age = num(post.age) + 1;
  const share = SHARE[post.age] || 0;
  if (!share) return { views: 0, followers: 0 };
  const add = Math.round(num(post.total) * share);
  post.views += add;
  post.likes = Math.round(post.views * num(post.like));
  post.comments = Math.round(post.views * (post.fate === "viral" ? 0.004 : 0.006));
  const followers = Math.round(add * PLATFORMS[post.platform].follow * (post.fate === "flop" ? 0.5 : 1));
  post.gained += followers;
  return { views: add, followers };
}

/** what people write, by the mood; {opp} {name} from the post. The same post has the same comments */
const COMMENTS = {
  good: {
    de: ["wie oft hast du dir das selbst angeschaut", "ok das ist krank", "{name} ist einfach anders", "gib ihm die Trophäe direkt", "ich hab laut geschrien im Bus", "der Ball hatte Angst", "das üb ich seit drei Jahren", "Ton an, unbedingt", "wer schaut das zum zehnten Mal", "das gehört ins Museum", "RIP {opp}", "Replay an die Wand hängen"],
    en: ["how many times did you watch this yourself", "ok that is sick", "{name} is just different", "give him the trophy right now", "i screamed on the bus", "the ball was scared", "been practising this for three years", "sound on, trust me", "who's on their tenth watch", "put this in a museum", "RIP {opp}", "frame that replay"],
  },
  funny: {
    de: ["ich kann nicht mehr 😭", "der Teamkollege hat innerlich gekündigt", "passiert den Besten", "so spiel ich jeden Tag", "schick das niemals {opp}", "das ist Kunst"],
    en: ["i can't anymore 😭", "the teammate quit in his head", "happens to the best", "that's me every day", "never show this to {opp}", "this is art"],
  },
  meh: {
    de: ["hab ich schon besser gesehen", "ok und?", "war der Torwart im Urlaub?", "nett, weiter", "das macht ja jeder Diamond"],
    en: ["seen better", "ok and?", "was the keeper on holiday?", "nice, next", "every diamond does that"],
  },
  viral: {
    de: ["wieso ist das auf jeder Seite", "ich spiel das Spiel nicht mal und bin beeindruckt", "vom Algorithmus geschickt", "ab heute Fan"],
    en: ["why is this on every page", "i don't even play this game and i'm impressed", "the algorithm sent me", "fan from today on"],
  },
  montage: {
    de: ["der Schnitt!!", "welcher Song ist das", "Teil 2 bitte", "bei Clip drei hatte ich Gänsehaut"],
    en: ["the editing!!", "what song is this", "part 2 please", "goosebumps at clip three"],
  },
};
const HANDLES = ["flipreset_fan", "boostgoblin", "octane.only", "saltyfennec", "musty_jr", "whiffmaster", "calc_king", "ggwp_lena", "speedflipper", "ceilingcat", "demo.daddy", "padpath", "kuxir_kid", "tornado.tim", "rlcs_enjoyer", "noboostnoproblem"];
function commentsOf(post, lang, rand, name, limit = 6) {
  const l = lang === "de" ? "de" : "en";
  const pool = [];
  const add = (k, n) => {
    for (let i = 0; i < n; i++) pool.push(k);
  };
  add("good", post.fate === "flop" ? 1 : 4);
  add("meh", post.fate === "flop" ? 4 : post.q < 0.5 ? 2 : 1);
  if ((post.kinds || []).includes("funny")) add("funny", 4);
  if (post.fate === "viral") add("viral", 3);
  if (post.platform === "montage") add("montage", 3);
  const seen = new Set();
  const out = [];
  for (let i = 0; i < limit * 4 && out.length < Math.min(limit, num(post.comments)); i++) {
    const list = COMMENTS[pool[Math.floor(rand() * pool.length)]][l];
    const raw = list[Math.floor(rand() * list.length)];
    if (seen.has(raw) || (raw.includes("{opp}") && !(post.vars && post.vars.opp))) continue;
    seen.add(raw);
    out.push({ name: "@" + HANDLES[Math.floor(rand() * HANDLES.length)], text: raw.replace("{opp}", (post.vars && post.vars.opp) || "").replace("{name}", name || ""), likes: Math.round((num(post.likes) * (0.01 + rand() * 0.05)) / (out.length + 1)) });
  }
  return out.sort((a, b) => b.likes - a.likes);
}

// ------------------------------------------------------------------ milestones

/** at: followers of that platform; money: a one-time thank-you; big: news */
const MILESTONES = [
  { id: "tw-affiliate", platform: "twitch", at: 50, name: L("Twitch-Affiliate", "Twitch Affiliate"), money: 0 },
  { id: "tw-partner", platform: "twitch", at: 10000, name: L("Twitch-Partner", "Twitch Partner"), money: 2500 },
  { id: "tw-100k", platform: "twitch", at: 100000, name: L("100'000 auf Twitch", "100,000 on Twitch"), money: 5000, big: true },
  { id: "yt-partner", platform: "youtube", at: 1000, name: L("YouTube-Partner", "YouTube Partner"), money: 0 },
  { id: "yt-silver", platform: "youtube", at: 100000, name: L("Silberner Play Button", "Silver Play Button"), money: 5000, big: true },
  { id: "yt-gold", platform: "youtube", at: 1000000, name: L("Goldener Play Button", "Gold Play Button"), money: 25000, big: true },
  { id: "tt-fund", platform: "tiktok", at: 10000, name: L("TikTok-Creator-Fonds", "TikTok Creator Fund"), money: 0 },
  { id: "tt-100k", platform: "tiktok", at: 100000, name: L("100'000 auf TikTok", "100,000 on TikTok"), money: 2500, big: true },
  { id: "tt-1m", platform: "tiktok", at: 1000000, name: L("Eine Million auf TikTok", "One million on TikTok"), money: 10000, big: true },
];
/** TikTok pays per 1000 views, from the creator fund on */
const TIKTOK_RPM = 0.5;

/** milestones reached now that were not before. A career that starts above some has them already (no mail for those) */
const reached = (reach, have) => MILESTONES.filter((m) => !have.includes(m.id) && num(reach[m.platform]) >= m.at);
/** the next one per platform */
const nextMilestones = (reach, have) => ["youtube", "twitch", "tiktok"].map((p) => MILESTONES.filter((m) => m.platform === p && !have.includes(m.id)).sort((a, b) => a.at - b.at)[0]).filter(Boolean).map((m) => ({ ...m, now: Math.round(num(reach[m.platform])) }));

// ------------------------------------------------------------------ the week

const TASKS = { streams: L("Streams", "Streams"), videos: L("Videos", "Videos"), clips: L("Clips", "Clips") };
/** the goals of a week: more for bigger channels, never more than somebody who also plays can do */
function weekGoals(total) {
  const big = num(total) >= 100000 ? 2 : num(total) >= 10000 ? 1 : 0;
  return { streams: [1, 2, 3][big], videos: [1, 1, 2][big], clips: [2, 3, 4][big] };
}
const newWeek = (today, total) => ({ from: today, goals: weekGoals(total), done: { streams: 0, videos: 0, clips: 0 }, paid: false });
const weekDone = (w) => Object.keys(w.goals).every((k) => num(w.done[k]) >= w.goals[k]);
/** what a finished week brings each channel: 2% of it (at least 20), up to twice that with a run of weeks. A big channel
 * grows more slowly: from 100,000 on the share falls (0.3% at a million), else weeks alone would make billions */
const weekPush = (followers, streak) => Math.max(20, Math.round(num(followers) * 0.02 * Math.pow(100000 / Math.max(100000, num(followers)), 0.8) * (1 + 0.25 * Math.min(4, num(streak)))));

// ------------------------------------------------------------------ deals

const DEAL_MIN_REACH = 5000;
const DEALS_OPEN = 2;
/** a brand's offer. Returns null when nobody asks (too small). brands: names */
function makeDeal(o, rand) {
  if (num(o.total) < DEAL_MIN_REACH || !o.brands.length) return null;
  const task = ["streams", "videos", "clips"][Math.floor(rand() * 3)];
  const n = task === "clips" ? 3 + Math.floor(rand() * 3) : task === "streams" ? 2 + Math.floor(rand() * 2) : 1 + Math.floor(rand() * 2);
  const days = 14 + Math.floor(rand() * 8);
  const work = task === "clips" ? 0.22 : task === "streams" ? 0.55 : 0.75;
  const pay = Math.max(100, Math.round((0.55 * Math.pow(num(o.total), 0.76) * n * work * (0.85 + rand() * 0.4) * (1 + 0.1 * Math.min(5, num(o.kept)))) / 50) * 50);
  return { id: o.id, brand: o.brands[Math.floor(rand() * o.brands.length)], task, n, days, pay, offered: o.today, until: addDays(o.today, 6), status: "offer", done: 0 };
}

// ------------------------------------------------------------------ load

const LOAD = { streams: 1, videos: 1, clips: 0.15, free: 6, per: 0.05, max: 0.2 };
/** how much of a training gain is lost to a week full of content: 0 .. 0.2 */
function loadLoss(list, today) {
  const sum = (list || []).filter((x) => daysBetween(x.d, today) < 7 && daysBetween(x.d, today) >= 0).reduce((a, x) => a + (LOAD[x.k] || 0) * num(x.n), 0);
  return { sum: Math.round(sum * 10) / 10, loss: Math.round(clamp((sum - LOAD.free) * LOAD.per, 0, LOAD.max) * 100) / 100 };
}

module.exports = {
  KINDS, MOMENTS_MAX, MOMENT_DAYS, PER_MATCH, momentOf, pickMoments, seriesMoments, keep,
  PLATFORMS, MONTAGE_MIN, MONTAGE_MAX, PER_DAY, POSTS_KEPT, SHARE, fame, qualityOf, makePost, growPost, COMMENTS, commentsOf,
  MILESTONES, TIKTOK_RPM, reached, nextMilestones, TASKS, weekGoals, newWeek, weekDone, weekPush,
  DEAL_MIN_REACH, DEALS_OPEN, makeDeal, LOAD, loadLoss, daysBetween, addDays, clamp, L,
};
