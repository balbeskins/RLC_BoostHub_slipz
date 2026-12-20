"use strict";

/**
 * Squad voice: what the user, the coach and the org say. Written into the save in the game's language
 * (German in Swiss spelling, "ss"). {name} placeholders; a list gives variants (picked with the career's random).
 * The de and en lists line up line by line (text() hands one line as { de, en } to ctx.t, which finds the
 * other languages by the English line), so keep them the same length and in the same order.
 */

const T = {
  // ---------------------------------------------------------------- the user's wish, as sent in the chat
  "ask.start": {
    de: ["Trainer, ich finde, {in} sollte für {out} spielen. Mit ihm läuft es bei uns einfach besser.", "Trainer, gib {in} eine Chance statt {out}. Wir verstehen uns auf dem Feld blind."],
    en: ["Coach, I think {in} should start instead of {out}. Things just click better with him.", "Coach, give {in} a go instead of {out}. We read each other on the pitch."],
  },
  "ask.startCoach": {
    de: ["Trainer, ich finde, {in} gehört in die Startformation. Wen er ersetzt, entscheidest du."],
    en: ["Coach, I think {in} belongs in the starting three. You decide who makes way."],
  },
  "ask.bench": {
    de: ["Trainer, ich glaube, {out} braucht eine Pause. Lass jemand anderen ran.", "Trainer, mit {out} passt es gerade nicht. Vielleicht erst mal auf die Bank?"],
    en: ["Coach, I think {out} needs a break. Let someone else play.", "Coach, it is not working with {out} right now. Maybe the bench for a while?"],
  },
  "ask.sign": {
    de: ["Trainer, {in} von {club} wäre eine echte Verstärkung. Kann die Org sich das anschauen?"],
    en: ["Coach, {in} from {club} would make us better. Could the org look into it?"],
  },
  "ask.signFree": {
    de: ["Trainer, {in} ist vereinslos und wäre eine Verstärkung. Kann die Org sich das anschauen?"],
    en: ["Coach, {in} is a free agent and would make us better. Could the org look into it?"],
  },
  "ask.release": {
    de: ["Trainer, ich glaube, {out} passt nicht mehr zu uns. Sollte die Org ihn ziehen lassen?"],
    en: ["Coach, I do not think {out} fits us any more. Should the org let him go?"],
  },

  // ---------------------------------------------------------------- why the coach says yes
  "yes.trust": { de: ["Ich vertraue deinem Urteil."], en: ["I trust your judgement."] },
  "yes.role": { de: ["Dein Wort hat Gewicht in dieser Kabine."], en: ["Your word carries weight in this dressing room."] },
  "yes.rating": { de: ["Die Zahlen geben dir recht."], en: ["The numbers back you up."] },
  "yes.chemistry": { de: ["Ich habe gesehen, wie ihr zusammen spielt."], en: ["I have seen how you play together."] },
  "yes.mood": { de: ["{out} wirkt gerade nicht glücklich, eine Pause tut ihm gut."], en: ["{out} does not look happy right now, a break will do him good."] },
  "yes.dressingRoom": { de: ["Die Stimmung ist nicht gut, frischer Wind kann helfen."], en: ["The mood is not great, a fresh start can help."] },
  "yes.style": { de: ["Das passt zu meiner Art zu spielen."], en: ["That fits the way I want us to play."] },
  "yes.favouriteIn": { de: ["{in} hat mich im Training schon überzeugt."], en: ["{in} has already impressed me in training."] },
  "yes.openness": { de: ["Gut, versuchen wir es."], en: ["Fine, let us try it."] },
  "yes.gut": { de: ["Mein Bauch sagt ja."], en: ["My gut says yes."] },

  "then.yes": { de: ["{in} spielt die nächsten {n} Serien für {out}."], en: ["{in} starts the next {n} series instead of {out}."] },
  "then.trial": { de: ["{in} bekommt die nächste Serie für {out}. Danach schauen wir weiter."], en: ["{in} gets the next series instead of {out}. Then we will see."] },
  "then.onYou": { de: ["Aber das geht auf deine Kappe."], en: ["But this one is on you."] },
  "then.quiet": { de: ["Von wem die Idee kam, bleibt unter uns."], en: ["Where the idea came from stays between us."] },

  // ---------------------------------------------------------------- why the coach says no
  "no.trust": { de: ["Ehrlich gesagt vertraue ich dir dafür noch nicht genug."], en: ["Honestly, I do not trust you enough for that yet."] },
  "no.role": { de: ["Verdien dir erst deinen eigenen Platz, dann reden wir über die Aufstellung."], en: ["Earn your own place first, then we talk about the lineup."] },
  "no.rating": { de: ["{out} ist im Moment einfach der bessere Spieler."], en: ["{out} is simply the better player right now."] },
  "no.chemistry": { de: ["{out} passt auf dem Feld besser, als du denkst."], en: ["{out} fits better on the pitch than you think."] },
  "no.mood": { de: ["{in} ist gerade nicht in der Verfassung dafür."], en: ["{in} is not in the right shape for it right now."] },
  "no.dressingRoom": { de: ["Die Kabine ist ruhig, daran ändere ich nichts."], en: ["The dressing room is calm, I will not change that."] },
  "no.style": { de: ["Das passt nicht zu meiner Art zu spielen."], en: ["That is not how I want us to play."] },
  "no.favourite": { de: ["{out} bleibt drin. Darüber diskutiere ich nicht."], en: ["{out} stays in. That is not up for debate."] },
  "no.nagging": { de: ["Schon wieder? Lass mich meine Arbeit machen."], en: ["Again? Let me do my job."] },
  "no.openness": { de: ["Die Aufstellung mache ich."], en: ["I pick the team."] },
  "no.gut": { de: ["Nein. Ich bleibe bei meiner Wahl."], en: ["No. I am sticking with my pick."] },

  // ---------------------------------------------------------------- the org
  "org.taken": {
    de: ["Ich bringe es zur Org. Du hörst in ein paar Tagen von uns."],
    en: ["I will take it to the org. You will hear from us in a few days."],
  },
  "org.yes.sign": { de: ["Die Org hat zugeschlagen: {in} kommt zu uns."], en: ["The org got it done: {in} joins us."] },
  "org.yes.release": { de: ["Die Org lässt {out} gehen."], en: ["The org is letting {out} go."] },
  "org.yesWhy.rating": { de: ["Er macht uns stärker."], en: ["He makes us stronger."] },
  "org.yesWhy.chemistry": { de: ["Wie ihr euch versteht, hat am Ende den Ausschlag gegeben."], en: ["How well you get on tipped it in the end."] },
  "org.yesWhy.budget": { de: ["Er passt gut ins Budget."], en: ["He fits the budget nicely."] },
  "org.yesWhy.contract": { de: ["Sein Vertrag läuft ohnehin aus."], en: ["His contract is running out anyway."] },
  "org.yesWhy.trust": { de: ["Dein Wort hatte Gewicht."], en: ["Your word counted."] },
  "org.yesWhy.role": { de: ["Du bist einer unserer Leader, das zählt."], en: ["You are one of our leaders, that counts."] },
  "org.yesWhy.gut": { de: ["Die Org hat ein gutes Gefühl dabei."], en: ["The org has a good feeling about it."] },
  "org.no.sign": { de: ["Die Org holt {in} nicht."], en: ["The org will not sign {in}."] },
  "org.no.release": { de: ["Die Org behält {out}."], en: ["The org is keeping {out}."] },
  "org.noWhy.budget": { de: ["Das sprengt unser Budget."], en: ["That is beyond our budget."] },
  "org.noWhy.rating": { de: ["Er würde uns nicht besser machen."], en: ["He would not make us better."] },
  "org.noWhy.ratingRelease": { de: ["Er ist zu wichtig für uns."], en: ["He is too important to us."] },
  "org.noWhy.willing": { de: ["{in} will nicht wechseln, er hat seinen Stammplatz."], en: ["{in} does not want to move, he is a starter where he is."] },
  "org.noWhy.squadFull": { de: ["Der Kader ist voll."], en: ["The squad is full."] },
  "org.noWhy.squadThin": { de: ["Wir haben schlicht zu wenige Spieler."], en: ["We simply have too few players."] },
  "org.noWhy.starter": { de: ["Er gehört zu den drei, die spielen."], en: ["He is one of the three who play."] },
  "org.noWhy.favourite": { de: ["Der Trainer will ihn unbedingt behalten."], en: ["The coach wants to keep him, full stop."] },
  "org.noWhy.chemistry": { de: ["Die Kabine steht hinter ihm."], en: ["The dressing room is behind him."] },
  "org.noWhy.trust": { de: ["Dafür fehlt der Org noch das Vertrauen in dich."], en: ["The org does not trust your call on that yet."] },
  "org.noWhy.role": { de: ["Solche Vorschläge hört die Org lieber von Stammspielern."], en: ["The org would rather hear that from a regular starter."] },
  "org.noWhy.nagging": { de: ["Und bitte nicht jede Woche neue Ideen."], en: ["And please, not a new idea every week."] },
  "org.noWhy.window": { de: ["Das Transferfenster ist zu."], en: ["The transfer window is shut."] },
  "org.noWhy.gone": { de: ["Er ist inzwischen nicht mehr zu haben."], en: ["He is no longer available."] },
  "org.noWhy.gut": { de: ["Die Org sieht es anders."], en: ["The org sees it differently."] },
  "org.mailTitle": { de: ["Die Org zu deinem Vorschlag"], en: ["The org on your proposal"] },

  // ---------------------------------------------------------------- after the series
  "review.right": {
    de: ["{w}:{l} mit {in}. Du hattest recht, gut gesehen.", "Gut gesehen mit {in}: {w}:{l}. Das merke ich mir."],
    en: ["{w}-{l} with {in}. You were right, good call.", "Good call on {in}: {w}-{l}. I will remember that."],
  },
  "review.wrong": {
    de: ["{w}:{l} mit {in}. Das hat nicht funktioniert, ab jetzt stelle ich wieder selbst auf."],
    en: ["{w}-{l} with {in}. That did not work, from now on I pick the side again."],
  },
  "review.even": {
    de: ["{w}:{l} mit {in}. Kein klares Bild, ab jetzt stelle ich wieder selbst auf."],
    en: ["{w}-{l} with {in}. No clear picture, from now on I pick the side again."],
  },

  // ---------------------------------------------------------------- Y posts
  "y.in": {
    de: ["Danke für das Vertrauen! Jetzt liefern wir.", "Endlich wieder von Anfang an dabei. Danke, Leute!"],
    en: ["Thanks for the trust! Time to deliver.", "Back in the starting three. Thanks, team!"],
  },
  "y.out": {
    de: ["Interessant, wer hier neuerdings die Aufstellung macht ...", "Bank. Okay. Ich weiss, wem ich das zu verdanken habe."],
    en: ["Interesting who picks the team around here these days ...", "Bench. Okay. I know who I have to thank for that."],
  },
  "y.signed": {
    de: ["Neues Kapitel bei {team}! Freue mich auf die Jungs."],
    en: ["New chapter at {team}! Cannot wait to play with the boys."],
  },
  "y.released": {
    de: ["Zeit für ein neues Kapitel. Danke für alles, {team}."],
    en: ["Time for a new chapter. Thanks for everything, {team}."],
  },

  // ---------------------------------------------------------------- news and timeline
  "news.signed": { de: ["{team} verpflichtet {in}"], en: ["{team} sign {in}"] },
  "news.signedBody": {
    de: ["{in} wechselt zu {team}. Der Wechsel soll auf einen Vorschlag von {user} zurückgehen."],
    en: ["{in} joins {team}. The move is said to have started with a suggestion from {user}."],
  },
  "news.released": { de: ["{team} trennt sich von {out}"], en: ["{team} part ways with {out}"] },
  "news.releasedBody": {
    de: ["{out} ist nicht mehr Teil von {team} und sucht einen neuen Verein."],
    en: ["{out} is no longer part of {team} and is looking for a new club."],
  },
  "mem.lineup": { de: ["Vorschlag an den Trainer: {in} für {out} ({answer})"], en: ["Proposal to the coach: {in} for {out} ({answer})"] },
  "mem.org": { de: ["Vorschlag an die Org: {what} ({answer})"], en: ["Proposal to the org: {what} ({answer})"] },
  "answer.yes": { de: ["angenommen"], en: ["accepted"] },
  "answer.trial": { de: ["eine Serie zum Testen"], en: ["one series to try"] },
  "answer.no": { de: ["abgelehnt"], en: ["turned down"] },
  "what.sign": { de: ["{in} holen"], en: ["sign {in}"] },
  "what.release": { de: ["{out} abgeben"], en: ["let {out} go"] },
};

/** fill {name} placeholders */
const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));

/**
 * A text in the language, variant picked with rnd.
 * @param {"de"|"en"} lang @param {string} key @param {Record<string, any>} [vars] @param {() => number} [rnd]
 */
function say(lang, key, vars, rnd) {
  const t = T[key];
  if (!t) return "";
  const list = t[lang === "de" ? "de" : "en"] || t.en;
  const i = rnd ? Math.floor(rnd() * list.length) % list.length : 0;
  return fill(list[i], vars);
}

/**
 * One variant as a text with its languages ({ de, en }, placeholders unfilled) for ctx.t: the de and en lists
 * line up, so the variant is picked once (with rnd, as say does) and both languages come from the same line.
 * @param {string} key @param {() => number} [rnd]
 */
function text(key, rnd) {
  const t = T[key];
  if (!t) return null;
  const n = t.en.length;
  const i = rnd ? Math.floor(rnd() * n) % n : 0;
  return { de: t.de[i] != null ? t.de[i] : t.de[0], en: t.en[i] };
}

/** both languages at once (for Y posts the window can translate) */
function both(key, vars, rnd) {
  const r = rnd ? rnd() : 0;
  const pick = () => r;
  return { de: say("de", key, vars, pick), en: say("en", key, vars, pick) };
}

const has = (key) => !!T[key];

module.exports = { T, say, text, both, has, fill };
