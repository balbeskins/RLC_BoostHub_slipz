"use strict";

/**
 * Texts the main process writes into the career (news, posts, inbox). The game stores them as plain text,
 * so they are written once, in the game's language: German or English here, any other language through the
 * translate function main.js passes (ctx.t: looked up by the English text).
 */

const fill = (s, vars) => String(s).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
const money = (n, de) => "$" + Math.round(Number(n) || 0).toLocaleString("en-US");

const T = {
  account: { de: "RLC Awards", en: "RLC Awards" },
  perGame: { de: "{v} pro Spiel", en: "{v} per game" },
  points: { de: "{v} Punkte", en: "{v} points" },
  plus: { de: "+{v} Punkte", en: "+{v} points" },

  // the official account
  postPlayer: {
    de: "{emoji} {award} {year} geht an {name} ({team}): {value}. Gratulation! #RLCAwards",
    en: "{emoji} {award} {year} goes to {name} ({team}): {value}. Congratulations! #RLCAwards",
  },
  postWheel: {
    de: "👑 Die Wheel d'Or {year} geht an {name} ({team})! {g} Tore, {a} Vorlagen, {s} Paraden und {m} MVPs in {gp} Spielen. Der beste Spieler der Welt. #RLCAwards #WheelDOr",
    en: "👑 The Wheel d'Or {year} goes to {name} ({team})! {g} goals, {a} assists, {s} saves and {m} MVPs in {gp} games. The best player in the world. #RLCAwards #WheelDOr",
  },
  postSuper: {
    de: "👑 SUPER WHEEL D'OR! Spieler des Jahrzehnts: {name} ({team}) mit {value} Ehrenpunkten seit Saison {from}. Eine Legende. #RLCAwards",
    en: "👑 SUPER WHEEL D'OR! Player of the decade: {name} ({team}) with {value} honour points since season {from}. A legend. #RLCAwards",
  },
  postSquad: {
    de: "🏆 Team der Saison {year}: {team} ({players}), {value} aus den Turnieren der Saison! #RLCAwards",
    en: "🏆 Squad of the Year {year}: {team} ({players}), {value} from the season's events! #RLCAwards",
  },
  postRegional: { de: "🌍 Regional-MVPs {year}: {list} #RLCAwards", en: "🌍 Regional MVPs {year}: {list} #RLCAwards" },

  // the winners answer
  reactions: [
    {
      de: "Riesige Ehre, {award} {year}. Danke an mein Team und an alle, die an mich glauben.",
      en: "Huge honour, {award} {year}. Thanks to my team and everyone who believes in me.",
    },
    { de: "{award} {year}. Harte Arbeit zahlt sich aus. Morgen geht's weiter.", en: "{award} {year}. Hard work pays off. Back at it tomorrow." },
    { de: "Ich kann's kaum glauben: {award} {year}! Danke euch allen.", en: "I can hardly believe it: {award} {year}! Thank you all." },
  ],

  // news
  newsAllHead: { de: "RLC Awards {year}: das sind die Gewinner", en: "RLC Awards {year}: the winners" },
  newsAllBody: {
    de: "Die Saison {season} ist vorbei und die RLC Awards sind vergeben. {wheel} gewinnt die Wheel d'Or.",
    en: "Season {season} is over and the RLC Awards have been handed out. {wheel} wins the Wheel d'Or.",
  },
  newsAllNoWheel: { de: "Die Saison {season} ist vorbei und die RLC Awards sind vergeben.", en: "Season {season} is over and the RLC Awards have been handed out." },
  newsWheelHead: { de: "{name} gewinnt die Wheel d'Or {year}", en: "{name} wins the Wheel d'Or {year}" },
  newsWheelBody: {
    de: "{name} ({team}) ist der beste Spieler der Saison {season}: {g} Tore, {a} Vorlagen, {s} Paraden und {m} MVPs in {gp} Spielen.",
    en: "{name} ({team}) is the best player of season {season}: {g} goals, {a} assists, {s} saves and {m} MVPs in {gp} games.",
  },
  newsSuperHead: { de: "{name} ist der Spieler des Jahrzehnts", en: "{name} is the player of the decade" },
  newsSuperBody: {
    de: "{name} ({team}) gewinnt die Super Wheel d'Or: {value} Ehrenpunkte in den Saisons {from} bis {to}.",
    en: "{name} ({team}) wins the Super Wheel d'Or: {value} honour points in seasons {from} to {to}.",
  },

  // inbox
  mailTitle: { de: "RLC Awards {year}: deine Auszeichnungen", en: "RLC Awards {year}: your awards" },
  mailTitleClub: { de: "RLC Awards {year}: Auszeichnungen für den Club", en: "RLC Awards {year}: awards for the club" },
  mailIntro: { de: "Die RLC Awards {year} sind vergeben. Du gewinnst:", en: "The RLC Awards {year} have been handed out. You win:" },
  mailIntroClub: { de: "Die RLC Awards {year} sind vergeben. Dein Club gewinnt:", en: "The RLC Awards {year} have been handed out. Your club wins:" },
  mailPrize: { de: "Preisgeld, schon gutgeschrieben: {cash}.", en: "Prize money, already paid: {cash}." },
  mailPrizeClub: { de: "Preisgeld, schon im Budget: {cash}.", en: "Prize money, already in the budget: {cash}." },
};

const EMOJI = { squad: "🏆", rookie: "🌟", ascent: "📈", regional: "🌍", savior: "🧤", playmaker: "🎯", striker: "⚽", wheel: "👑", superwheel: "👑" };

/** @param {string} lang @param {(text: { de: string, en: string }) => string} [tr] a text in the game's language (ctx.t) */
function texts(lang, tr) {
  const de = String(lang || "").toLowerCase().startsWith("de");
  const pick = typeof tr === "function" ? (x) => String(tr(x)) : (x) => (de ? x.de : x.en);
  return {
    de,
    t: (key, vars) => fill(pick(T[key]), vars),
    label: (cat) => pick(cat.label),
    /** one award of the category ("Regional-MVP", not "Regional-MVPs") */
    single: (cat) => pick(cat.one || cat.label),
    reaction: (i, vars) => fill(pick(T.reactions[Math.abs(i) % T.reactions.length]), vars),
    emoji: (key) => EMOJI[key] || "🏆",
    money: (n) => money(n, de),
  };
}

module.exports = { texts, fill, money };
