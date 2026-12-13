"use strict";

/**
 * Creator hub: the words of the stream chat and of the video comments, in German and English. Pure data and small
 * pickers (main.js, the tests, and the packs the BakkesMod plugin gets for the chat in Rocket League).
 *
 * Every line is written for this plugin. A line may hold {name} (the streamer), {opp} (the opponent), {score}.
 * Lines are put together from parts where that reads naturally (a start and an end), so the same moment rarely
 * shows the same words twice; `pick` also skips what was said a moment ago.
 */

/** what can happen on stream: the chat reacts to it */
const CHAT_TRIGGERS = [
  "start", // the stream goes live
  "idle", // between moments: chatter
  "kickoff",
  "goalFor",
  "goalAgainst",
  "bigLead", // three goals or more ahead
  "bigDeficit", // three goals or more behind ("10:0": L, push yourself)
  "comeback", // level again after being behind
  "save",
  "overtime",
  "win",
  "loss",
  "rival", // the opponent is the streamer's rival
  "rankUp", // ranked: a new rank
  "follow",
  "sub",
  "raid",
];

/** chat lines: [de, en] lists per trigger; short, like a real chat */
const CHAT = {
  start: {
    de: ["wir sind live 🔥", "endlich live", "hallo {name}!", "erster!", "Hausaufgaben können warten", "let's goooo", "wer ist bereit", "{name} 💜", "pünktlich heute", "hype"],
    en: ["we're live 🔥", "finally live", "hi {name}!", "first!", "skipping homework for this", "let's goooo", "who's ready", "{name} 💜", "on time today", "hype"],
  },
  idle: {
    de: ["welche Sens spielst du?", "Kamera-Settings?", "grüsse aus Zürich", "wann kommt das nächste Video", "ist das Octane?", "lol", "chat ist heute ruhig", "{name} wie viele Stunden heute?", "W streamer", "hydrate!", "kann man dich coachen?", "spielst du auch 2s?", "welcher Rang bist du", "beste Stream", "o7"],
    en: ["what sens do you play?", "camera settings?", "greetings from Toronto", "when's the next video", "is that octane?", "lol", "chat is quiet today", "{name} how many hours today?", "W streamer", "hydrate!", "do you coach?", "do you play 2s too?", "what rank are you", "best stream", "o7"],
  },
  kickoff: {
    de: ["speedflip?", "kickoff diff", "50/50 incoming", "go go go", "fake kickoff?", "los geht's"],
    en: ["speedflip?", "kickoff diff", "50/50 incoming", "go go go", "fake kickoff?", "here we go"],
  },
  goalFor: {
    de: ["WHAT A GOAL", "sauber!!", "GOOOAL", "zu einfach", "{name} 🐐", "clip it", "das war dreckig", "ich schreie", "W", "LETS GO", "der Abschluss 😮", "absolut kalt", "1v1 me {name}"],
    en: ["WHAT A GOAL", "clean!!", "GOOOAL", "too easy", "{name} 🐐", "clip it", "that was filthy", "i'm screaming", "W", "LETS GO", "that finish 😮", "ice cold", "1v1 me {name}"],
  },
  goalAgainst: {
    de: ["unlucky", "wo war die Rotation", "hmm", "das war nicht gut", "kommt schon", "kopf hoch", "next", "own goal vibes", "rip", "der Bot ist cracked", "einfach weiterspielen"],
    en: ["unlucky", "where was the rotation", "hmm", "that wasn't it", "come on", "chin up", "next", "own goal vibes", "rip", "that bot is cracked", "just keep playing"],
  },
  bigLead: {
    de: ["das ist ein Massaker", "gg go next", "die sind am Weinen", "Lehrstunde", "zu stark heute", "ff incoming", "niemand stoppt {name}", "Flawless", "chat wir gewinnen das"],
    en: ["this is a massacre", "gg go next", "they're crying", "masterclass", "too strong today", "ff incoming", "nobody stops {name}", "flawless", "chat we're winning this"],
  },
  bigDeficit: {
    de: ["L", "push yourself", "uninstall 💀", "was passiert hier", "{score}?? 😭", "das tut weh", "komm schon {name}", "ich kann nicht hinschauen", "ff?", "warm-up Game?", "Controller kaputt?", "ist das der Smurf?", "noch ist nichts verloren… oder doch", "massive L", "lowkey peinlich"],
    en: ["L", "push yourself", "uninstall 💀", "what is happening", "{score}?? 😭", "this hurts", "come on {name}", "i can't watch", "ff?", "warm-up game?", "controller broken?", "is that a smurf?", "it's not over… or is it", "massive L", "lowkey embarrassing"],
  },
  comeback: {
    de: ["COMEBACK!!!", "der Glaube!", "wir sind zurück", "Chat er hat's gedreht", "never give up", "Gänsehaut"],
    en: ["COMEBACK!!!", "the belief!", "we're back", "chat he turned it", "never give up", "goosebumps"],
  },
  save: {
    de: ["WAS FÜR EINE PARADE", "Mauer", "hat er das gehalten??", "Torwart-Diff", "unmöglich", "nope nicht heute"],
    en: ["WHAT A SAVE", "wall", "did he just save that??", "keeper diff", "impossible", "nope not today"],
  },
  overtime: {
    de: ["OVERTIME", "Herzinfarkt", "ich halte das nicht aus", "golden goal", "jetzt oder nie", "Hände zittern"],
    en: ["OVERTIME", "heart attack", "i can't take this", "golden goal", "now or never", "hands shaking"],
  },
  win: {
    de: ["GG", "W", "verdient", "wieder ein Sieg", "nächstes!", "das war Klasse", "GG EZ", "{opp} wurde verprügelt", "Highlight-Video bitte"],
    en: ["GG", "W", "deserved", "another win", "next!", "that was class", "GG EZ", "{opp} got cooked", "highlight video pls"],
  },
  loss: {
    de: ["gg", "L", "nächstes mal", "unlucky", "das tat weh", "Kopf hoch {name}", "rematch?", "Pause machen?", "lag?", "nicht dein Tag"],
    en: ["gg", "L", "next time", "unlucky", "that hurt", "chin up {name}", "rematch?", "take a break?", "lag?", "not your day"],
  },
  rival: {
    de: ["gegen {opp}?? 🍿", "die Fehde geht weiter", "zeig's ihm", "{opp} redet zu viel", "persönlich heute", "Rivalen-Game LETS GO"],
    en: ["vs {opp}?? 🍿", "the feud continues", "show him", "{opp} talks too much", "it's personal today", "rival game LETS GO"],
  },
  rankUp: {
    de: ["RANK UP!!", "neuer Rang 🎉", "Grats!", "auf zum nächsten", "verdient"],
    en: ["RANK UP!!", "new rank 🎉", "grats!", "on to the next", "deserved"],
  },
  follow: {
    de: ["neu hier, sofort gefolgt", "gefolgt!", "wie hab ich dich erst jetzt gefunden"],
    en: ["new here, followed", "followed!", "how did i only find you now"],
  },
  sub: {
    de: ["Abo! 💜", "mein Abo läuft weiter", "Prime gegeben", "für die Mission"],
    en: ["subbed! 💜", "resubbed", "used my prime", "for the grind"],
  },
  raid: {
    de: ["RAID 🚀", "wir kommen vom Raid!", "hallo vom Raid", "Raid-Gang"],
    en: ["RAID 🚀", "here from the raid!", "hi from the raid", "raid gang"],
  },
};

/** chat names: two parts, put together (made up for this plugin) */
const NAME_A = ["boost", "flip", "aerial", "ceiling", "demo", "wave", "musty", "turtle", "pinch", "kuxir", "bump", "rotate", "half", "zap", "speed", "dribble", "air", "wall", "goal", "save", "flick", "nova", "pixel", "frosty", "lucky", "salty", "chill", "turbo"];
const NAME_B = ["goblin", "enjoyer", "lord", "king", "queen", "fan", "bot", "andy", "main", "addict", "god", "master", "wizard", "rat", "merchant", "pilot", "hunter", "baron", "guy", "kid", "gamer", "sensei", "legend", "_ttv", "_rl", "99", "_2007", "x"];

/** video comments: per kind, [de, en] */
const COMMENTS = {
  praise: {
    de: ["bestes Video bisher", "die Edits werden immer besser", "ich schau das zum dritten Mal", "{name} ist so unterschätzt", "mehr davon bitte", "der Clip bei 3:12 🔥", "endlich ein neues Video"],
    en: ["best video yet", "the edits keep getting better", "watching this for the third time", "{name} is so underrated", "more of this please", "the clip at 3:12 🔥", "finally a new video"],
  },
  critical: {
    de: ["zu lang", "Thumbnail ist Clickbait", "früher waren die Videos besser", "Ton ist zu leise", "zeig mehr Gameplay"],
    en: ["too long", "thumbnail is clickbait", "the old videos were better", "audio is too quiet", "show more gameplay"],
  },
  funny: {
    de: ["der Fail am Ende 😂", "der Gegner hat danach sicher aufgehört", "mein Rang nach diesem Video: gleich", "ich hab's nachgemacht und bin gestorben"],
    en: ["the fail at the end 😂", "the opponent definitely quit after that", "my rank after watching this: same", "i tried it and died"],
  },
  question: {
    de: ["welche Kamera-Settings?", "Controller oder Tastatur?", "wie trainierst du das?", "machst du mal ein Q&A?", "welche Sens?"],
    en: ["camera settings?", "controller or keyboard?", "how do you train this?", "will you do a Q&A?", "what sens?"],
  },
  tutorial: {
    de: ["endlich verstanden, danke!", "hat sofort geklappt", "nach 2 Stunden üben: klappt!", "bestes Tutorial dazu", "kannst du eins für Flip Resets machen?"],
    en: ["finally got it, thanks!", "worked right away", "after 2 hours of practice: it works!", "best tutorial on this", "can you do one on flip resets?"],
  },
  champion: {
    de: ["CHAMPIONS 🏆", "ich hab beim Finale geweint", "verdienter Titel", "diese Saison war Wahnsinn", "Goosebumps beim letzten Tor"],
    en: ["CHAMPIONS 🏆", "i cried at the final", "deserved title", "this season was insane", "goosebumps at the last goal"],
  },
};

/** "de" for German, else English */
const langOf = (lang) => (String(lang || "").startsWith("de") ? "de" : "en");

function fill(text, vars) {
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
}

/**
 * One line for a trigger, not one of the last `recent` (a Set of lines, kept by the caller).
 * @param {object} pack CHAT or COMMENTS
 * @param {string} trigger
 * @param {string} lang
 * @param {() => number} rand
 * @param {{ vars?: object, recent?: Set<string> }} o
 */
function pick(pack, trigger, lang, rand, o = {}) {
  const set = pack[trigger];
  if (!set) return "";
  const list = set[langOf(lang)] || set.en;
  const recent = o.recent;
  let line = "";
  for (let i = 0; i < 6; i++) {
    line = fill(list[Math.floor(rand() * list.length) % list.length], o.vars);
    if (!recent || !recent.has(line)) break;
  }
  if (recent) {
    recent.add(line);
    if (recent.size > 12) recent.delete(recent.values().next().value);
  }
  return line;
}

/** a chat name: "boostgoblin", "flip_enjoyer42" */
function chatName(rand) {
  const a = NAME_A[Math.floor(rand() * NAME_A.length) % NAME_A.length];
  const b = NAME_B[Math.floor(rand() * NAME_B.length) % NAME_B.length];
  const sep = rand() < 0.35 ? "_" : "";
  const n = rand() < 0.3 ? String(Math.floor(rand() * 99) + 1) : "";
  return `${a}${sep}${b}${n}`.slice(0, 24);
}

/**
 * The chat pack for one match, as the BakkesMod plugin gets it: every trigger's lines in one language, the names
 * filled in. The plugin picks from it on its own while the match runs.
 */
function chatPack(lang, vars) {
  const out = {};
  for (const k of CHAT_TRIGGERS) {
    const set = CHAT[k];
    if (set) out[k] = (set[langOf(lang)] || set.en).map((l) => fill(l, vars));
  }
  return out;
}

module.exports = { CHAT_TRIGGERS, CHAT, COMMENTS, pick, chatName, chatPack, langOf, fill };
