"use strict";

/**
 * Y: how the creators of the scene talk about the user (pure, tested in test/creators.test.js).
 *
 * The roster is the core's (ctx.career.creators, core/data/creators.json); this file only has their words. A post
 * is one line for the situation (it always tags the user), now and then with an opener in the creator's style and
 * a closer in that style or for the platform ("this is going in the next video" on YouTube, "chat saw that" on
 * Twitch). The same draws give the English and the German text, so every post carries itself in both languages.
 *
 * Situations (sit): lost_to_you (the user beat them in ranked), beat_you (they beat the user in ranked), rank_up
 * (the user reached Grand Champion or Supersonic Legend), ladder (top 100 / top 10 / #1 of a ladder), title (the
 * user's team won an event), award (a season award).
 * Slots: {target} the user's @handle, {score} winner first, {mode} 1v1/2v2/3v3, {rank}, {pos}, {event}, {award}.
 *
 * Only gaming banter: no claims about anything outside Rocket League, no insults. German with "ss", never the sharp s.
 */

const engine = require("./engine");

const L = (en, de) => ({ en, de });

/** the creator's style -> the personality y-social's answers use (engine.PERSONAS) */
const PERSONA = { hype: "hype", chill: "humble", analyst: "pro", coach: "pro", comedy: "funny", freestyle: "cocky", caster: "hype", newcomer: "funny" };

/** situation -> the family of the user's answers (logic.FAMILIES) */
const FAMILY = { lost_to_you: "gg_won", beat_you: "tease", rank_up: "congrats", ladder: "congrats", title: "congrats", award: "congrats" };

/** situation -> the tone of the post (for the game's reply button and the mind effect: all of it is friendly banter) */
const TONE = { lost_to_you: "warm", beat_you: "tease", rank_up: "warm", ladder: "warm", title: "warm", award: "warm" };

const SITS = {
  // the user beat the creator in ranked
  lost_to_you: {
    solo: [
      L("just queued into {target} in 1v1 and lost {score}. that was a lesson, not a game", "Gerade im 1v1 auf {target} getroffen und {score} verloren. Das war eine Lektion, kein Spiel"),
      L("{target} beat me {score} in 1v1 ranked. I want a rematch and I want it now", "{target} hat mich im 1v1 Ranked {score} geschlagen. Ich will ein Rematch, und zwar sofort"),
      L("lost {score} to {target} in 1v1. every touch was cleaner than mine", "{score} gegen {target} im 1v1 verloren. Jede Berührung war sauberer als meine"),
      L("1v1 ranked vs {target}: {score}. gg, you earned that one", "1v1 Ranked gegen {target}: {score}. gg, das hast du dir verdient"),
      L("I thought I had {target} in that 1v1. the scoreboard says {score}. the scoreboard is rude", "Ich dachte, ich hab {target} im 1v1 im Griff. Die Anzeige sagt {score}. Die Anzeige ist frech"),
    ],
    team: [
      L("ran into {target} in {mode} ranked. {score}. we did not see the ball much", "Im {mode} Ranked auf {target} getroffen. {score}. Den Ball haben wir nicht oft gesehen"),
      L("{target} just ended my win streak in {mode}. {score}. respect", "{target} hat gerade meine Siegesserie im {mode} beendet. {score}. Respekt"),
      L("lost {score} in {mode} to a team with {target} on it. rotations were on another level", "{score} im {mode} gegen ein Team mit {target} verloren. Die Rotationen waren eine andere Liga"),
      L("gg {target}. {score} in {mode}. my teammates say it was my fault and they are right", "gg {target}. {score} im {mode}. Meine Mitspieler sagen, es war meine Schuld, und sie haben recht"),
      L("{mode} ranked: {target} {score}. adding that name to my watch list", "{mode} Ranked: {target} {score}. Der Name kommt auf meine Liste"),
    ],
  },
  // the creator beat the user in ranked
  beat_you: {
    solo: [
      L("took a 1v1 off {target} today, {score}. don't worry, I'll pretend it was close", "Heute ein 1v1 gegen {target} gewonnen, {score}. Keine Sorge, ich tu so, als wäre es knapp gewesen"),
      L("{score} vs {target} in 1v1. good game, and thanks for the content", "{score} gegen {target} im 1v1. Gutes Spiel, und danke für den Content"),
      L("beat {target} {score} in 1v1 ranked. ready when you want the rematch", "{target} im 1v1 Ranked {score} geschlagen. Bereit, wenn du das Rematch willst"),
      L("1v1 vs {target}, {score} my way. you made me sweat though", "1v1 gegen {target}, {score} für mich. Aber du hast mich ins Schwitzen gebracht"),
    ],
    team: [
      L("got {target} in {mode} ranked and took it {score}. gg, run it back sometime", "{target} im {mode} Ranked erwischt und {score} gewonnen. gg, gerne wieder mal"),
      L("{score} in {mode} vs {target}. we stole that one, honestly", "{score} im {mode} gegen {target}. Ehrlich gesagt haben wir das geklaut"),
      L("beat {target} in {mode}, {score}. my teammates carried, I just watched", "{target} im {mode} geschlagen, {score}. Meine Mitspieler haben getragen, ich hab zugeschaut"),
      L("{mode} ranked vs {target}: {score} for us. fun game, see you on the ladder", "{mode} Ranked gegen {target}: {score} für uns. Lustiges Spiel, man sieht sich auf der Rangliste"),
    ],
  },
  // the user reached GC or SSL
  rank_up: [
    L("{target} just hit {rank} in {mode}. the grind pays off", "{target} hat gerade {rank} im {mode} erreicht. Der Grind lohnt sich"),
    L("congrats {target} on {rank} in {mode}. I remember being stuck below that for months", "Glückwunsch {target} zu {rank} im {mode}. Ich weiss noch, wie ich monatelang darunter hing"),
    L("{rank} in {mode} for {target}. some people just play a different game", "{rank} im {mode} für {target}. Manche spielen einfach ein anderes Spiel"),
    L("watching {target} climb to {rank} in {mode} has been a show", "Zuzuschauen, wie {target} auf {rank} im {mode} klettert, war ein Spektakel"),
    L("{target} is {rank} in {mode} now. lobbies are about to get scary", "{target} ist jetzt {rank} im {mode}. Die Lobbys werden gruselig"),
  ],
  // the user is top 100 / top 10 / #1 of a ladder
  ladder: [
    L("{target} at #{pos} in {mode} ranked. the leaderboard does not lie", "{target} auf Platz {pos} im {mode} Ranked. Die Rangliste lügt nicht"),
    L("#{pos} on the {mode} ladder, {target}. that is a different kind of grind", "Platz {pos} auf der {mode}-Rangliste, {target}. Das ist ein anderer Grind"),
    L("just checked the {mode} leaderboard. {target} at #{pos}. wow", "Gerade die {mode}-Rangliste angeschaut. {target} auf Platz {pos}. Wow"),
    L("{target} is #{pos} in {mode} and still queues every day. respect", "{target} ist Platz {pos} im {mode} und queued trotzdem jeden Tag. Respekt"),
  ],
  // the user's team won an event
  title: [
    L("{target} and the team take {event}. huge", "{target} und das Team holen {event}. Riesig"),
    L("congrats {target} on winning {event}. deserved", "Glückwunsch {target} zum Sieg bei {event}. Verdient"),
    L("{event} champion {target}. I called it, check the replay", "{event}-Champion {target}. Hab ich doch gesagt, schaut euch die Aufzeichnung an"),
    L("watched {target} win {event} live. what a run", "Live zugeschaut, wie {target} {event} gewinnt. Was für ein Lauf"),
    L("{target} lifting the trophy at {event}. the scene is going to talk about this one", "{target} stemmt den Pokal bei {event}. Darüber wird die Szene reden"),
  ],
  // a season award
  award: [
    L("{award} for {target}. well earned", "{award} für {target}. Hochverdient"),
    L("congrats {target} on {award}. that season was something else", "Glückwunsch {target} zu {award}. Diese Saison war etwas Besonderes"),
    L("{target} takes {award}. nobody can say it was luck", "{target} holt {award}. Niemand kann sagen, das war Glück"),
  ],
};

/** an opener in the creator's style (optional) */
const OPEN = {
  hype: [L("LET'S GO.", "LET'S GO."), L("NO WAY.", "NEIN, ECHT JETZT?"), L("ok this is crazy.", "Okay, das ist verrückt.")],
  chill: [L("ok so,", "Okay, also:"), L("not gonna lie,", "Ganz ehrlich:"), L("funny day.", "Lustiger Tag.")],
  analyst: [L("quick breakdown:", "Kurze Analyse:"), L("looking at the numbers,", "Ein Blick auf die Zahlen:"), L("rewatched it twice.", "Zweimal nachgeschaut.")],
  coach: [L("lesson of the day:", "Lektion des Tages:"), L("coaching note:", "Notiz aus dem Coaching:"), L("this is what consistency looks like.", "So sieht Konstanz aus.")],
  comedy: [L("breaking news:", "Eilmeldung:"), L("plot twist:", "Plot Twist:"), L("in today's episode of me suffering,", "In der heutigen Folge von 'ich leide':")],
  freestyle: [L("no flicks needed.", "Ganz ohne Flicks."), L("air roll left on.", "Air Roll links an."), L("clean.", "Sauber.")],
  caster: [L("AND THERE IT IS.", "UND DA IST ES."), L("what a moment.", "Was für ein Moment."), L("you could not script this.", "Das kann man nicht schreiben.")],
  newcomer: [L("still learning this game but", "Ich lerne das Spiel noch. Trotzdem:"), L("me, a rocket league newbie:", "Ich, ein Rocket-League-Neuling:"), L("day whatever of learning rocket league.", "Tag irgendwas, an dem ich Rocket League lerne.")],
};

/** a closer in the creator's style (optional) */
const CLOSE = {
  hype: [L("insane.", "Wahnsinn."), L("what a game!!", "Was für ein Spiel!!")],
  chill: [L("good vibes only.", "Nur gute Vibes."), L("back to the queue.", "Zurück in die Queue.")],
  analyst: [L("full breakdown soon.", "Die ganze Analyse folgt."), L("the positioning was the difference.", "Die Positionierung war der Unterschied.")],
  coach: [L("watch your replays, people.", "Schaut eure Replays, Leute."), L("fundamentals win games.", "Grundlagen gewinnen Spiele.")],
  comedy: [L("I'm fine. totally fine.", "Mir geht's gut. Total gut."), L("my controller has filed a complaint.", "Mein Controller hat sich beschwert.")],
  freestyle: [L("next time I'm hitting the musty.", "Nächstes Mal sitzt der Musty."), L("style points still count.", "Stilpunkte zählen trotzdem.")],
  caster: [L("what a series of events.", "Was für eine Abfolge."), L("bring this to the big stage.", "Das gehört auf die grosse Bühne.")],
  newcomer: [L("how do people fly in this game", "Wie fliegen die Leute in diesem Spiel"), L("I think I'm getting the hang of it. maybe.", "Ich glaube, ich hab langsam den Dreh raus. Vielleicht.")],
};

/** a closer for the platform (optional) */
const PLATFORM_CLOSE = {
  twitch: [L("chat saw everything.", "Der Chat hat alles gesehen."), L("clip it, chat.", "Clippt das, Chat."), L("on stream, of course.", "Natürlich live im Stream.")],
  youtube: [L("this is going in the next video.", "Das kommt ins nächste Video."), L("thumbnail is already made.", "Das Thumbnail steht schon."), L("video soon.", "Video folgt.")],
  tiktok: [L("already clipped for TikTok.", "Schon für TikTok geclippt."), L("this is a 15 second edit now.", "Das wird jetzt ein 15-Sekunden-Edit."), L("posting the clip tonight.", "Der Clip kommt heute Abend.")],
};

const SIT_KEYS = Object.keys(SITS);
const STYLE_KEYS = Object.keys(OPEN);

/** the lines of a situation: by mode for the ranked ones ("solo" in 1v1, "team" in 2v2 and 3v3) */
function linesOf(sit, mode) {
  const s = SITS[sit];
  if (!s) return [];
  if (Array.isArray(s)) return s;
  return Number(mode) === 1 ? s.solo : s.team;
}

/** a slot in a language: a plain value or { en, de } */
const inLang = (v, lang) => (v && typeof v === "object" ? (lang === "de" ? v.de : v.en) || v.en || v.de || "" : v == null ? "" : String(v));

function fill(text, slots, lang) {
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (slots && slots[k] != null ? inLang(slots[k], lang) : m));
}

/**
 * Write a creator's post.
 * o: { sit, style, platform, mode, slots, seed, used (texts used lately, engine.remember), lang ("en" | "de") }
 * Returns { text, textEn, textDe, ylang, tone, family, persona, attempt } or null (unknown situation).
 */
function write(o) {
  const lines = linesOf(o.sit, o.mode);
  if (!lines.length) return null;
  const style = OPEN[o.style] ? o.style : "chill";
  const platform = PLATFORM_CLOSE[o.platform] ? o.platform : "youtube";
  const lang = o.lang === "de" ? "de" : "en";
  let out = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const rand = engine.rng(`${o.seed || ""}:creator:${o.sit}:${attempt}`);
    const line = lines[Math.floor(rand() * lines.length) % lines.length];
    const open = rand() < 0.45 ? OPEN[style][Math.floor(rand() * OPEN[style].length) % OPEN[style].length] : null;
    const closeRoll = rand();
    const closeList = closeRoll < 0.35 ? CLOSE[style] : closeRoll < 0.7 ? PLATFORM_CLOSE[platform] : null;
    const close = closeList ? closeList[Math.floor(rand() * closeList.length) % closeList.length] : null;
    const build = (l) => {
      let body = fill(line[l], o.slots, l);
      if (open) body = `${open[l]} ${body}`;
      if (close) body = `${body.replace(/[.!]*$/, "")}. ${close[l]}`;
      return body.replace(/\s+/g, " ").trim();
    };
    const en = build("en");
    const de = build("de");
    out = { textEn: en, textDe: de, text: lang === "de" ? de : en, ylang: lang, attempt };
    if (!engine.isUsed(o.used, out.text)) break;
  }
  return { ...out, tone: TONE[o.sit] || "warm", family: FAMILY[o.sit] || "congrats", persona: PERSONA[o.style] || "humble" };
}

/** every line of every situation and style, both languages (for the tests) */
function allTexts() {
  const out = [];
  for (const s of Object.values(SITS)) for (const l of Array.isArray(s) ? s : [...s.solo, ...s.team]) out.push(l);
  for (const m of [OPEN, CLOSE, PLATFORM_CLOSE]) for (const list of Object.values(m)) out.push(...list);
  return out;
}

module.exports = { SITS, SIT_KEYS, STYLE_KEYS, OPEN, CLOSE, PLATFORM_CLOSE, PERSONA, FAMILY, TONE, linesOf, fill, write, allTexts };
