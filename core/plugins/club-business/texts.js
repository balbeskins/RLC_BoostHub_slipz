"use strict";

/**
 * Texts the main process writes into the save (mails, ledger notes): German when the game speaks German,
 * else English.
 */
const TEXTS = {
  "name-store": { de: "Fanshop", en: "Club store" },
  "name-studio": { de: "Stream-Studio", en: "Stream studio" },
  "name-bootcamp": { de: "Bootcamp", en: "Bootcamp facility" },
  "ledger-store": { de: "Fanshop: Verkäufe", en: "Club store sales" },
  "ledger-studio": { de: "Stream-Studio: Einnahmen", en: "Stream studio revenue" },
  "ledger-rent": { de: "Bootcamp an {club} vermietet", en: "Bootcamp rented to {club}" },
};

const MAILS = {
  rent: {
    title: { de: "{club} möchte dein Bootcamp mieten", en: "{club} want to rent your bootcamp" },
    body: {
      de: "{club} möchte sich vom {from} bis {to} in deinem Bootcamp auf {event} vorbereiten und bietet {money}. Antworte hier oder unter Karriere › Vereinsgeschäft, bevor der Aufenthalt beginnt.",
      en: "{club} would like to prepare for {event} in your bootcamp from {from} to {to} and offer {money}. Answer here or under Career › Club business before the stay begins.",
    },
  },
  "built-store": {
    title: { de: "Der Fanshop ist eröffnet", en: "The club store is open" },
    body: {
      de: "Trikots, Merch und Fan-Events: Der Fanshop bringt jede Woche Geld, mehr mit mehr Followern und nach gewonnenen Serien.",
      en: "Jerseys, merch and fan events: the club store brings in money every week, more with more followers and after series won.",
    },
  },
  "built-studio": {
    title: { de: "Das Stream-Studio ist bereit", en: "The stream studio is ready" },
    body: {
      de: "Jede Woche bringt das Studio Einnahmen aus Streams und neue Follower für den Club und die Spieler, in Wochen mit Spielen noch mehr.",
      en: "Every week the studio brings in stream revenue and new followers for the club and the players, more in weeks with matches.",
    },
  },
  "built-bootcamp": {
    title: { de: "Das Bootcamp steht", en: "The bootcamp is ready" },
    body: {
      de: "Vor einem Major oder der WM fragen Clubs aus deiner Region an, ob sie sich bei dir vorbereiten dürfen. Je besser sie im RLCS-Ranking stehen, desto mehr zahlen sie.",
      en: "Before a Major or the Worlds, clubs from your region ask to prepare at your place. The higher they are in the RLCS ranking, the more they pay.",
    },
  },
};

const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
const pick = (x, lang) => (lang === "de" ? x.de : x.en);

/** tr: the main process's ctx.t (any language); without it German or English by lang */
function say(x, vars, lang, tr) {
  return typeof tr === "function" ? tr(x, vars) : fill(pick(x, lang), vars);
}
function text(key, vars, lang, tr) {
  const x = TEXTS[key];
  return x ? say(x, vars, lang, tr) : key;
}
function mail(kind, vars, lang, tr) {
  const m = MAILS[kind];
  return m ? { title: say(m.title, vars, lang, tr), body: say(m.body, vars, lang, tr) } : null;
}

module.exports = { text, mail, TEXTS, MAILS };
