"use strict";

/**
 * Creator hub: the social media manager. Pure data and helpers (main.js does the posting, the tests call these).
 *
 * In a manager career he is a member of the staff (staff plugin, role "social_media"); in a player career the
 * player hires one in the Social Hub, paid every month from the wallet. Both have the same three tiers:
 *   I   posts results, titles, MVPs and follower milestones; the channels grow 5 % faster
 *   II  also announces new videos and streams; 10 %
 *   III also calms the fans after a lost series; 18 %
 * What he posts can be switched per kind (KINDS); his posts are the user's own (player) or the club's.
 */

const T = require("./texts");

const L = (de, en) => ({ de, en });

/** the same tiers as the staff role "social_media" (staff/roles.js), without the difficulty factor */
const TIERS = [
  { reach: 0.05, announce: false, calm: false },
  { reach: 0.1, announce: true, calm: false },
  { reach: 0.18, announce: true, calm: true },
];
/** a player's own manager: monthly fee and the fee to sign him */
const FEE = [250, 600, 1300];
const SIGN = [0, 400, 1500];

const KINDS = [
  { id: "results", tier: 1, name: L("Ergebnisse", "Results") },
  { id: "titles", tier: 1, name: L("Titel und MVPs", "Titles and MVPs") },
  { id: "milestones", tier: 1, name: L("Follower-Meilensteine", "Follower milestones") },
  { id: "videos", tier: 2, name: L("Neue Videos", "New videos") },
  { id: "streams", tier: 2, name: L("Streams", "Streams") },
];

const FOLLOWER_MILESTONES = [1000, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1000000, 2500000, 5000000];

/** the highest milestone passed going from `before` to `after`, or 0 */
function milestonePassed(before, after) {
  let hit = 0;
  for (const m of FOLLOWER_MILESTONES) if (before < m && after >= m) hit = m;
  return hit;
}

// first and last names (made up for this plugin; the staff plugin has its own list)
const FIRST = ["Mila", "Finn", "Lou", "Aaron", "Jana", "Kian", "Romy", "Levi", "Nina", "Joel", "Livia", "Remo", "Ayla", "Fabio", "Tara", "Mats"];
const LAST = ["Schneider", "Gerber", "Wyss", "Kaufmann", "Zimmermann", "Hofer", "Ricci", "Duarte", "Berg", "Lund", "Petrov", "Mendes", "Akin", "Varga", "Dubois", "Kovac"];

/** three candidates, one per tier (seeded) */
function candidates(rand) {
  const used = new Set();
  return TIERS.map((_, i) => {
    let name = "";
    for (let k = 0; k < 20 && (!name || used.has(name)); k++) name = `${FIRST[Math.floor(rand() * FIRST.length) % FIRST.length]} ${LAST[Math.floor(rand() * LAST.length) % LAST.length]}`;
    used.add(name);
    return { tier: i + 1, name, fee: FEE[i], sign: SIGN[i] };
  });
}

/** what the manager does at a tier, with the kinds the user left on */
function effectOf(tier, prefs) {
  const t = Math.max(0, Math.min(3, Math.floor(Number(tier) || 0)));
  if (!t) return null;
  const e = { tier: t, ...TIERS[t - 1], kinds: {} };
  for (const k of KINDS) e.kinds[k.id] = t >= k.tier && !(prefs && prefs[k.id] === false);
  return e;
}

// ------------------------------------------------------------------ his posts (de/en, a few each; {vars})

const POSTS = {
  win: {
    de: ["Sieg gegen {opp}! {score} 💪", "{score} gegen {opp}. Weiter geht's! 🔥", "Serie gewonnen: {score} gegen {opp}. Danke für den Support!", "Das war stark. {score} gegen {opp} ✅"],
    en: ["Win against {opp}! {score} 💪", "{score} against {opp}. On to the next one! 🔥", "Series won: {score} against {opp}. Thanks for the support!", "That was a strong one. {score} against {opp} ✅"],
  },
  loss: {
    de: ["{score} gegen {opp}. Nicht unser Tag, wir kommen zurück.", "Niederlage gegen {opp} ({score}). Kopf hoch, weiter arbeiten.", "{opp} war heute besser. {score}. Wir lernen daraus."],
    en: ["{score} against {opp}. Not our day, we'll be back.", "Lost to {opp} ({score}). Heads up, back to work.", "{opp} were better today. {score}. We learn from it."],
  },
  calm: {
    de: ["Danke an alle, die trotzdem hinter uns stehen. Wir geben nicht auf. 💛", "Schwere Tage gehören dazu. Wir arbeiten weiter, für euch."],
    en: ["Thanks to everyone who still has our backs. We don't give up. 💛", "Hard days are part of it. We keep working, for you."],
  },
  title: {
    de: ["🏆 {event} GEWONNEN! Was für ein Run!", "CHAMPIONS! 🏆 {event} gehört uns!", "Wir haben {event} gewonnen! Danke an alle! 🏆🔥"],
    en: ["🏆 {event} CHAMPIONS! What a run!", "CHAMPIONS! 🏆 {event} is ours!", "We won {event}! Thank you all! 🏆🔥"],
  },
  mvp: {
    de: ["MVP bei {event}! ⭐", "{name} ist MVP von {event} ⭐ Verdient!"],
    en: ["MVP at {event}! ⭐", "{name} is the MVP of {event} ⭐ Well deserved!"],
  },
  milestone: {
    de: ["{n} Follower! Danke, dass ihr dabei seid 💛", "Wir sind {n}! Danke für euren Support 🙏"],
    en: ["{n} followers! Thanks for being here 💛", "{n} of you! Thank you for the support 🙏"],
  },
  video: {
    de: ["Neues Video ist online ▶ «{title}»", "▶ «{title}» – jetzt auf YouTube!", "Frisches Video: «{title}». Schaut rein! ▶"],
    en: ['New video is up ▶ "{title}"', '▶ "{title}" – out now on YouTube!', 'Fresh video: "{title}". Check it out! ▶'],
  },
  live: {
    de: ["🔴 LIVE auf Twitch: {title}", "Wir sind live! 🔴 {title}", "🔴 Jetzt live: {title}. Kommt rein!"],
    en: ["🔴 LIVE on Twitch: {title}", "We're live! 🔴 {title}", "🔴 Live now: {title}. Come in!"],
  },
};

/** a post text of a kind, in a language, with the values filled in */
function postText(kind, lang, rand, vars) {
  const pack = POSTS[kind];
  if (!pack) return "";
  const list = pack[T.langOf(lang)];
  return T.fill(list[Math.floor(rand() * list.length) % list.length], vars || {});
}

module.exports = { TIERS, FEE, SIGN, KINDS, FOLLOWER_MILESTONES, milestonePassed, candidates, effectOf, postText, POSTS, L };
