"use strict";

/**
 * The mails of the club offers. Written in the game's language when it is German, else in English
 * (the mail is stored in the save as text, like the game's own mails).
 */
const WHY = {
  "step-up": { de: "Deine Saison hat sie beeindruckt: Sie wollen dich an der Seitenlinie.", en: "Your season has impressed them: they want you in charge." },
  noticed: { de: "Deine Resultate sind ihnen aufgefallen.", en: "Your results have caught their eye." },
  project: { de: "Sie trauen dir zu, ihr Projekt wieder in Gang zu bringen.", en: "They think you can get their project going again." },
  restart: { de: "Nach deiner Entlassung wollen sie dir eine Chance geben.", en: "After your sacking, they are ready to give you a chance." },
};

const MAILS = {
  offer: {
    title: { de: "{club} will dich als Manager", en: "{club} want you as their manager" },
    body: {
      de: "{club} ({region}) bietet dir den Posten als Manager an. {why} Transferbudget: {budget}. Lohnbudget: {wage} pro Woche. Das Angebot gilt {n} Tage. Antworte unter Karriere › Vereinsangebote.",
      en: "{club} ({region}) are offering you the manager's job. {why} Transfer budget: {budget}. Wage budget: {wage} a week. The offer stands for {n} days. Answer under Career › Club offers.",
    },
  },
  sacked: {
    title: { de: "Clubs wollen dir einen Neustart geben", en: "Clubs want to give you a fresh start" },
    body: {
      de: "Du wurdest entlassen, aber deine Karriere ist nicht vorbei. {n} Clubs aus dem unteren Teil der Tabelle würden dich sofort verpflichten. Wähle deinen neuen Club auf dem Hauptbildschirm.",
      en: "You were sacked, but your career is not over. {n} clubs near the bottom of the table would hire you straight away. Pick your new club on the main screen.",
    },
  },
  welcome: {
    title: { de: "Willkommen bei {club}", en: "Welcome to {club}" },
    body: {
      de: "Du verlässt {old} und übernimmst {club} ({region}). Transferbudget: {budget}. Lohnbudget: {wage} pro Woche. Der Vorstand erwartet einen Platz unter den ersten {target}.",
      en: "You leave {old} to take charge of {club} ({region}). Transfer budget: {budget}. Wage budget: {wage} a week. The board expect a top {target} finish.",
    },
  },
};

const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
const pick = (text, lang) => (lang === "de" ? text.de : text.en);

/** { title, body } of a mail in a language; tr: the main process's ctx.t (any language), else German or English by lang */
function mail(kind, vars, lang, tr) {
  const m = MAILS[kind];
  if (!m) return null;
  const say = (x, v) => (typeof tr === "function" ? tr(x, v) : v ? fill(pick(x, lang), v) : pick(x, lang));
  const v = { ...vars };
  if (v.why && WHY[v.why]) v.why = say(WHY[v.why]);
  return { title: say(m.title, v), body: say(m.body, v) };
}

module.exports = { mail, WHY, MAILS, fill };
