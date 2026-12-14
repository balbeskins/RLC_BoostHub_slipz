"use strict";

/** Ranked: the texts the main process writes into the career (mails, news, posts), English and German. */

function fill(o, lang, vars) {
  const s = o == null ? "" : typeof o === "string" ? o : o[lang] || o.en || "";
  return String(s).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
}

/** an answer that did not work: the window shows the text for the code */
const ERR = (code) => ({ ok: false, error: String(code) });

const T = {
  unplaced: { en: "not placed", de: "nicht platziert" },
  freeAgent: { en: "no org", de: "ohne Org" },
  seasonMailTitle: { en: "Ranked season {s} is over", de: "Ranked-Saison {s} ist vorbei" },
  seasonMailBody: {
    en: "Ranked season {s} is over. Your final ranks:\n{lines}\n\nRewards: {n}. The new season starts with a soft reset: your MMR moves a little towards the middle and you play your placement matches again.",
    de: "Die Ranked-Saison {s} ist vorbei. Deine Endränge:\n{lines}\n\nBelohnungen: {n}. Die neue Saison beginnt mit einem Soft Reset: Dein MMR rückt etwas zur Mitte und du spielst die Platzierungsspiele neu.",
  },
  no1Pro: { en: "{name} is the new #1 in {mode} ranked", de: "{name} ist neue Nummer 1 im {mode}-Ranked" },
  no1Unknown: { en: "Unknown player {name} takes #1 in {mode} ranked", de: "Unbekannter Spieler {name} übernimmt Platz 1 im {mode}-Ranked" },
  no1Body: {
    en: "{name} ({org}) leads the {mode} ladder with {mmr} MMR.",
    de: "{name} ({org}) führt die {mode}-Rangliste mit {mmr} MMR an.",
  },
  signedFaTitle: { en: "{club} sign {name} from the ranked ladder", de: "{club} holt {name} von der Ranked-Rangliste" },
  signedFaBody: {
    en: "Free agent {name} was #{pos} in {mode} ranked. {club} liked what they saw and signed him.",
    de: "Free Agent {name} stand auf Platz {pos} im {mode}-Ranked. {club} hat genug gesehen und ihn verpflichtet.",
  },
  signedRandomTitle: { en: "{club} sign ranked grinder {name}", de: "{club} verpflichtet Ranked-Grinder {name}" },
  signedRandomBody: {
    en: "Nobody knew {name} outside ranked, where he sat at #{pos} in {mode}. Now {club} give him his first pro contract.",
    de: "Ausserhalb von Ranked kannte niemand {name}, dort stand er auf Platz {pos} im {mode}. Jetzt gibt ihm {club} seinen ersten Profivertrag.",
  },
  signedPost: {
    en: "From the ladder to the pros: {club} sign {name} (#{pos} in {mode} ranked).",
    de: "Von der Rangliste zu den Profis: {club} holt {name} (Platz {pos} im {mode}-Ranked).",
  },
  post_top100: { en: "{name} breaks into the {mode} top 100 (#{pos}).", de: "{name} ist in den Top 100 im {mode} (Platz {pos})." },
  post_top10: { en: "{name} is top 10 in {mode} ranked now (#{pos}). The grind is real.", de: "{name} ist jetzt in den Top 10 im {mode}-Ranked (Platz {pos}). Der Grind lohnt sich." },
  post_no1: { en: "{name} is #1 in {mode} ranked. Nobody is above him.", de: "{name} ist die Nummer 1 im {mode}-Ranked. Niemand steht über ihm." },
  post_gc: { en: "{name} reaches {rank} in {mode}.", de: "{name} erreicht {rank} im {mode}." },
  post_ssl: { en: "{name} hits Supersonic Legend in {mode}.", de: "{name} erreicht Supersonic Legend im {mode}." },
  news_top10: { en: "{name} climbs into the {mode} ranked top 10", de: "{name} klettert in die Top 10 im {mode}-Ranked" },
  news_no1: { en: "{name} is the #1 in {mode} ranked", de: "{name} ist die Nummer 1 im {mode}-Ranked" },
  newsBody: {
    en: "{name} sits at #{pos} on the {mode} ladder ({rank}). Teams and fans have noticed.",
    de: "{name} steht auf Platz {pos} der {mode}-Rangliste ({rank}). Teams und Fans haben es bemerkt.",
  },
  creatorNewsTitle: { en: "{name} beats {creator} in {mode} ranked", de: "{name} schlägt {creator} im {mode}-Ranked" },
  creatorNewsBody: {
    en: "Creator {creator} ({platform}) met {name} in {mode} ranked and lost. The clip is already going around.",
    de: "Creator {creator} ({platform}) traf im {mode}-Ranked auf {name} und verlor. Der Clip macht schon die Runde.",
  },
  agencyTitle: { en: "Your agent: orgs ask about you", de: "Dein Agent: Orgs fragen nach dir" },
  agencyBody: {
    en: "Your ranked run (#{pos} in {mode}) did not go unnoticed. {clubs} asked about you. Nothing is on the table yet, but your name is going around.",
    de: "Dein Ranked-Lauf (Platz {pos} im {mode}) ist aufgefallen. {clubs} haben nach dir gefragt. Noch liegt nichts auf dem Tisch, aber dein Name macht die Runde.",
  },
  trialNoTitle: { en: "{name} turns down the trial", de: "{name} sagt das Probetraining ab" },
  trialNoBody: {
    en: "{name} thanked {club} for the invite but wants to keep grinding ranked for now.",
    de: "{name} bedankt sich bei {club} für die Einladung, will aber vorerst weiter Ranked grinden.",
  },
  trialYesTitle: { en: "{name} signs after his trial", de: "{name} unterschreibt nach dem Probetraining" },
  trialYesBody: {
    en: "{name} impressed in his trial and signed with {club}. He starts at a rating of {rating}.",
    de: "{name} hat im Probetraining überzeugt und bei {club} unterschrieben. Er startet mit einem Rating von {rating}.",
  },
  trialNews: {
    en: "{club} found {name} on the ranked ladder and signed him after a trial.",
    de: "{club} hat {name} auf der Ranked-Rangliste entdeckt und nach einem Probetraining verpflichtet.",
  },
  // parties: a good session with the user (the mate posts it), a recommendation to the user's club
  partySession: [
    { en: "{w}-{l} in {mode} tonight with {target}. we should do this more", de: "{w}-{l} im {mode} heute Abend mit {target}. Das sollten wir öfter machen" },
    { en: "duo queue with {target}: {w} wins, {l} losses. the chemistry is real", de: "Duo-Queue mit {target}: {w} Siege, {l} Niederlagen. Die Chemie stimmt" },
    { en: "grinded {mode} with {target} all evening. {w}-{l}, good vibes only", de: "Den ganzen Abend {mode} mit {target} gegrindet. {w}-{l}, nur gute Stimmung" },
    { en: "{target} and me in {mode} ranked: {w}-{l}. same time tomorrow?", de: "{target} und ich im {mode} Ranked: {w}-{l}. Morgen gleiche Zeit?" },
  ],
  duoSpotted: {
    en: "Duo spotted: {name} and {mate} went {w}-{l} together in {mode} ranked tonight.",
    de: "Duo gesichtet: {name} und {mate} haben heute Abend im {mode} Ranked {w}-{l} zusammen gespielt.",
  },
  recYesTitle: { en: "{club} sign {name} on your word", de: "{club} holt {name} auf deine Empfehlung" },
  recYesBody: {
    en: "You told {club} about {name}, your ranked partner ({w}-{l} together). They had a look and signed him. He owes you one.",
    de: "Du hast {club} von {name} erzählt, deinem Ranked-Partner ({w}-{l} zusammen). Sie haben ihn sich angeschaut und verpflichtet. Er schuldet dir was.",
  },
  recNews: {
    en: "{club} signed free agent {name}. A team-mate who knows him from ranked put in a word.",
    de: "{club} hat Free Agent {name} verpflichtet. Ein Teamkollege, der ihn aus dem Ranked kennt, hat sich für ihn eingesetzt.",
  },
  recNoTitle: { en: "{club} pass on {name} for now", de: "{club} verzichtet vorerst auf {name}" },
  recNoRoom: {
    en: "{club} thanked you for the tip on {name}, but the roster is full. They keep his name on the list.",
    de: "{club} bedankt sich für den Tipp zu {name}, aber der Kader ist voll. Sie behalten seinen Namen auf der Liste.",
  },
  recNoLevel: {
    en: "{club} watched {name}, but he is not at the level of the roster yet. He was glad you tried.",
    de: "{club} hat sich {name} angeschaut, aber er ist noch nicht auf dem Niveau des Kaders. Er freut sich, dass du es versucht hast.",
  },
  passedRespect: [
    { en: "{target} just passed me on the {mode} ladder. Respect, see you up there", de: "{target} hat mich gerade auf der {mode}-Rangliste überholt. Respekt, man sieht sich oben" },
    { en: "ok {target} is actually cracked in {mode} ranked", de: "ok {target} ist im {mode}-Ranked echt stark" },
    { en: "watching {target} climb the {mode} ladder this week. scary", de: "schaue {target} diese Woche beim Klettern im {mode} zu. beängstigend" },
  ],
  passedSalty: [
    { en: "{target} above me in {mode}? enjoy it while it lasts", de: "{target} vor mir im {mode}? geniess es, solange es hält" },
    { en: "ladder is just a number. right {target}?", de: "Rangliste ist nur eine Zahl. Oder {target}?" },
    { en: "queue into me in {mode} {target}, then we talk", de: "komm mir im {mode} in die Queue {target}, dann reden wir" },
  ],
};

/** nations -> home regions (fallback when the game has no home for a player) */
const REGION_OF_NATION = {
  "United States": "na",
  Canada: "na",
  Mexico: "na",
  "Puerto Rico": "na",
  Brazil: "sam",
  Argentina: "sam",
  Chile: "sam",
  Colombia: "sam",
  Uruguay: "sam",
  Peru: "sam",
  Venezuela: "sam",
  Australia: "oce",
  "New Zealand": "oce",
  Fiji: "oce",
  "Saudi Arabia": "mena",
  Kuwait: "mena",
  Jordan: "mena",
  Egypt: "mena",
  Morocco: "mena",
  Tunisia: "mena",
  Bahrain: "mena",
  Iraq: "mena",
  Yemen: "mena",
  "United Arab Emirates": "mena",
  Qatar: "mena",
  "South Africa": "ssa",
  Kenya: "ssa",
  Namibia: "ssa",
  Ghana: "ssa",
  Nigeria: "ssa",
  "Réunion": "ssa",
  Japan: "apac",
  Singapore: "apac",
  India: "apac",
  Indonesia: "apac",
  Philippines: "apac",
  Malaysia: "apac",
  Thailand: "apac",
  "Hong Kong": "apac",
  Pakistan: "apac",
  Maldives: "apac",
  "South Korea": "apac",
  Bangladesh: "apac",
  China: "apac",
  Afghanistan: "apac",
};

module.exports = { fill, ERR, T, REGION_OF_NATION };
