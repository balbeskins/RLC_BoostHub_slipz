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
    en: "Ranked season {s} is over. Your final ranks:\n{lines}\n\n{level}\nRewards: {n}.\n\nSeason {next} starts with a soft reset: your MMR moves a little towards the middle and you play your placement matches again.",
    de: "Die Ranked-Saison {s} ist vorbei. Deine Endränge:\n{lines}\n\n{level}\nBelohnungen: {n}.\n\nSaison {next} beginnt mit einem Soft Reset: Dein MMR rückt etwas zur Mitte und du spielst die Platzierungsspiele neu.",
  },
  seasonMailBodyKeep: {
    en: "Ranked season {s} is over. Your final ranks:\n{lines}\n\n{level}\nRewards: {n}.\n\nSeason {next} starts: your MMR stays, you play your placement matches again.",
    de: "Die Ranked-Saison {s} ist vorbei. Deine Endränge:\n{lines}\n\n{level}\nBelohnungen: {n}.\n\nSaison {next} beginnt: Dein MMR bleibt, du spielst die Platzierungsspiele neu.",
  },
  rewardLevelLine: { en: "Season reward level: {rank}.", de: "Saison-Belohnungsstufe: {rank}." },
  rewardLevelNone: { en: "No season reward level (10 wins at a rank once placed earn its level).", de: "Keine Saison-Belohnungsstufe (10 Siege in einem Rang nach den Platzierungsspielen bringen seine Stufe)." },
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
  // the coach's feedback by mail: what ranked did to his view (why: added to the first mail of a kind)
  coach: {
    warm: {
      title: { en: "Coach: good warm-up", de: "Coach: gutes Aufwärmen" },
      body: { en: "I saw you played a ranked game before today's match. That is how you get your hands going. Keep it short like that.", de: "Ich habe gesehen, dass du vor dem Spiel heute ein Ranked-Spiel gemacht hast. So kommen die Hände in Gang. Halte es so kurz." },
      why: { en: "One ranked game on a match day, before the match, counts as a warm-up: I trust you a bit more and you start the match a little sharper. More than three games on a match day is grinding, not warming up.", de: "Ein Ranked-Spiel an einem Spieltag, vor dem Spiel, zählt als Aufwärmen: Ich vertraue dir etwas mehr und du gehst ein bisschen schärfer ins Spiel. Mehr als drei Spiele an einem Spieltag sind Grind, kein Aufwärmen." },
    },
    grind: {
      title: { en: "Coach: save it for the match", de: "Coach: Heb dir das fürs Spiel auf" },
      body: { en: "{n} ranked games on a match day is too much. You walk into the match tired. One game to warm up is enough.", de: "{n} Ranked-Spiele an einem Spieltag sind zu viel. Du gehst müde ins Spiel. Ein Spiel zum Aufwärmen reicht." },
      why: { en: "From the fourth ranked game on a match day I count it as grinding: it costs trust and the warm-up edge for the match.", de: "Ab dem vierten Ranked-Spiel an einem Spieltag zähle ich es als Grind: Das kostet Vertrauen und den Vorteil vom Aufwärmen." },
    },
    lineup: {
      title: { en: "Coach: you and {mate} start together", de: "Coach: Du und {mate} startet zusammen" },
      body: { en: "You and {mate} understand each other (chemistry {chem}). In the next match {mate} starts instead of {out}.", de: "Du und {mate} versteht euch (Chemie {chem}). Im nächsten Spiel startet {mate} statt {out}." },
      why: { en: "Chemistry grows when you play together, in ranked parties too. When a player on the bench gets on much better with you and is about as good, I put you two together.", de: "Chemie wächst, wenn ihr zusammen spielt, auch in Ranked-Partys. Wenn ein Spieler von der Bank viel besser mit dir kann und etwa gleich stark ist, stelle ich euch zusammen auf." },
    },
    weekGood: {
      title: { en: "Coach: your ranked week", de: "Coach: deine Ranked-Woche" },
      body: { en: "{wins} wins from {games} ranked games this week. Good form, I like what I see.", de: "{wins} Siege aus {games} Ranked-Spielen diese Woche. Gute Form, das gefällt mir." },
      why: { en: "I look at your ranked once a week: ten games or more with a good win rate earn trust, too many days over your grind limit cost it.", de: "Ich schaue einmal pro Woche auf dein Ranked: Zehn Spiele oder mehr mit guter Siegquote bringen Vertrauen, zu viele Tage über deiner Grind-Grenze kosten es." },
    },
    weekPoor: {
      title: { en: "Coach: your ranked week", de: "Coach: deine Ranked-Woche" },
      body: { en: "{wins} wins from {games} ranked games this week. Not your week. Rest, then come back fresh.", de: "{wins} Siege aus {games} Ranked-Spielen diese Woche. Nicht deine Woche. Ruh dich aus und komm frisch zurück." },
      why: { en: "I look at your ranked once a week: a poor week costs a little trust, playing with team-mates makes up for some of it.", de: "Ich schaue einmal pro Woche auf dein Ranked: Eine schwache Woche kostet etwas Vertrauen, mit Teamkollegen spielen gleicht einen Teil aus." },
    },
    weekGrind: {
      title: { en: "Coach: too much ranked", de: "Coach: zu viel Ranked" },
      body: { en: "You went over your grind limit on three days or more this week. That shows in training. Fewer games, more rest.", de: "Du warst diese Woche an drei Tagen oder mehr über deiner Grind-Grenze. Das sieht man im Training. Weniger Spiele, mehr Pause." },
      why: { en: "Over the daily grind limit every game costs double. Three such days in a week cost trust.", de: "Über der täglichen Grind-Grenze kostet jedes Spiel doppelt. Drei solche Tage in einer Woche kosten Vertrauen." },
    },
    scrim: {
      title: { en: "Coach: good scrim", de: "Coach: gutes Scrim" },
      body: { en: "The scrim against {club} ({w}-{l}) was useful. That is the kind of practice we need.", de: "Das Scrim gegen {club} ({w}-{l}) hat was gebracht. Genau solches Training brauchen wir." },
      why: { en: "A scrim counts as preparation: it builds trust with me and chemistry with the team-mates who play it. It costs a little energy, no MMR.", de: "Ein Scrim zählt als Vorbereitung: Es bringt Vertrauen bei mir und Chemie mit den Teamkollegen, die mitspielen. Es kostet etwas Energie, kein MMR." },
    },
    weekTeam: {
      title: { en: "Coach: ranked with the team", de: "Coach: Ranked mit dem Team" },
      body: { en: "{club} ranked games with team-mates this week. That builds chemistry we need in matches. Keep it up.", de: "{club} Ranked-Spiele mit Teamkollegen diese Woche. Das baut Chemie auf, die wir in den Spielen brauchen. Weiter so." },
      why: { en: "Five or more ranked games a week in a party with team-mates earn a little trust: your chemistry counts in our matches.", de: "Fünf oder mehr Ranked-Spiele pro Woche in einer Party mit Teamkollegen bringen etwas Vertrauen: Eure Chemie zählt in unseren Spielen." },
    },
  },
  // a mate asks the user to queue, on Y (a mention): after a good evening, or a friend now and then
  askAgain: [
    { en: "{target} same time today? {mode} again", de: "{target} heute gleiche Zeit? Nochmal {mode}" },
    { en: "{target} yesterday was fun. run it back in {mode} tonight?", de: "{target} gestern hat Spass gemacht. Heute Abend nochmal {mode}?" },
    { en: "{target} I am online later, {mode}? we were cooking yesterday", de: "{target} bin später online, {mode}? Gestern lief es richtig gut" },
  ],
  askFriend: [
    { en: "{target} {mode} ranked later?", de: "{target} später {mode} Ranked?" },
    { en: "{target} need a {mode} partner tonight, you in?", de: "{target} brauche heute Abend einen {mode}-Partner, bist du dabei?" },
    { en: "{target} queue some {mode} with me later?", de: "{target} später ein paar Runden {mode} mit mir?" },
  ],
  // scrims: a friend at another org asks on Y, posts afterwards; a scrim that did not happen
  scrimAsk: [
    { en: "{target} scrim tomorrow? our team vs yours, {mode} {bo}", de: "{target} morgen Scrim? Unser Team gegen eures, {mode} {bo}" },
    { en: "{target} we need practice. {bo} scrim this week, you in?", de: "{target} wir brauchen Training. {bo}-Scrim diese Woche, seid ihr dabei?" },
    { en: "{target} {mode} scrim, {bo}? winner buys the energy drinks", de: "{target} {mode}-Scrim, {bo}? Der Gewinner zahlt die Energy Drinks" },
  ],
  scrimPostWon: [
    { en: "good {bo} scrim vs {target}'s team. {score} us, but they made us work", de: "Gutes {bo}-Scrim gegen das Team von {target}. {score} für uns, aber sie haben uns gefordert" },
    { en: "scrimmed {target} and co. {score}. we take that into the weekend", de: "Scrim gegen {target} und Co. {score}. Das nehmen wir mit ins Wochenende" },
  ],
  scrimPostLost: [
    { en: "{target}'s team got us {score} in scrims. lessons learned, gg", de: "Das Team von {target} hat uns im Scrim {score} geschlagen. Was gelernt, gg" },
    { en: "{score} scrim vs {target}. they were sharp today. rematch soon", de: "{score} im Scrim gegen {target}. Die waren heute scharf. Bald Revanche" },
  ],
  scrimMissedTitle: { en: "{name}: no scrim then?", de: "{name}: doch kein Scrim?" },
  scrimMissedBody: {
    en: "{name} and {club} were ready for the scrim yesterday, but your team never showed up. Next time say it early.",
    de: "{name} und {club} waren gestern bereit fürs Scrim, aber dein Team ist nicht aufgetaucht. Sag nächstes Mal früher ab.",
  },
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

/** the coach's mails ({ title, body, why } per kind) stand apart from the flat list T */
const COACH = T.coach;
delete T.coach;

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

module.exports = { fill, ERR, T, COACH, REGION_OF_NATION };
