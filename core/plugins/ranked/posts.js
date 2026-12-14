"use strict";

/**
 * Ranked: the rare Y posts after a ranked game (pure). Ranked is not a tournament: most games bring no post at all.
 * When one comes it is about ranked: the ladder, the queue, the mode, the MMR, a rank-up, "ran into X". It knows
 * the margin (a blowout reads different from a close game or an overtime) and the mode ("I" in 1v1, "we" in 2v2 and 3v3).
 *
 * Voices: the opponent (a known pro), the teammate (a known pro, 2v2/3v3), a fan, the ranked media account.
 * Texts: { en, de }; German with "ss", never the sharp s.
 */

const RATE = { base: 0.05, pro: 0.11, famous: 0.05, rankUp: 0.22, blowout: 0.03, ot: 0.04, streak: 0.05, forfeit: 0.06, party: 0.06, max: 0.42 };

/** "big" (3+ goals), "close" (one goal or overtime), "clear" (the rest) */
function marginOf(score, ot) {
  const a = Array.isArray(score) ? Number(score[0]) || 0 : 0;
  const b = Array.isArray(score) ? Number(score[1]) || 0 : 0;
  const diff = Math.abs(a - b);
  if (ot || diff <= 1) return "close";
  return diff >= 3 ? "big" : "clear";
}

/**
 * How likely a post is after this game.
 * o: { mode, won, score, ot, rankUp, streak, opp: { pro, followers } | null, party (the mate is the user's party) }
 */
function chanceOf(o) {
  const x = o || {};
  let c = RATE.base;
  const opp = x.opp || null;
  if (opp && opp.pro) c += RATE.pro + ((Number(opp.followers) || 0) >= 50000 ? RATE.famous : 0);
  if (x.rankUp) c += RATE.rankUp;
  const m = marginOf(x.score, x.ot);
  if (m === "big") c += RATE.blowout;
  if (x.ot) c += RATE.ot;
  if (x.won && (Number(x.streak) || 0) >= 5) c += RATE.streak;
  if (x.won && x.forfeit) c += RATE.forfeit;
  if (x.party && x.mate && x.mate.pro && Number(x.mode) > 1) c += RATE.party;
  return Math.min(RATE.max, c);
}

// ------------------------------------------------------------------ the words

/* {target} the user (@handle), {opp} the opponent, {mate} the teammate, {score} winner first, {mode} 1v1/2v2/3v3, {rank} */
const TX = {
  // the opponent pro, who lost to the user
  opp_lost: {
    big: {
      solo: [
        { en: "queued 1v1 ranked to warm up. ran into {target}. {score}. warm-up over, ego gone", de: "1v1 Ranked zum Aufwärmen gequeued. {target} erwischt. {score}. Aufwärmen vorbei, Ego weg" },
        { en: "{target} in 1v1 ranked is a different sport. {score}, I barely touched the ball", de: "{target} im 1v1 Ranked ist eine andere Sportart. {score}, ich hab den Ball kaum gesehen" },
        { en: "note to self: dodge {target} in 1v1. {score}", de: "Notiz an mich: {target} im 1v1 ausweichen. {score}" },
        { en: "got farmed {score} by {target} in ranked. back to free play I guess", de: "{score} von {target} im Ranked abgefarmt. Dann halt zurück ins Free Play" },
        { en: "I lost {score} in 1v1 ranked and I am not even mad. {target} was on another level", de: "{score} im 1v1 Ranked verloren und ich bin nicht mal sauer. {target} war auf einem anderen Level" },
      ],
      team: [
        { en: "queued {mode} and got {target} on the other side. {score}. we never stood a chance", de: "{mode} gequeued und {target} auf der anderen Seite. {score}. Wir hatten keine Chance" },
        { en: "{score} in {mode} ranked vs {target}'s team. we will not talk about it", de: "{score} im {mode} Ranked gegen das Team von {target}. Wir reden nicht drüber" },
        { en: "my teammates and I just got a free lesson from {target} in {mode}. {score}", de: "Meine Mitspieler und ich haben im {mode} gerade eine Gratislektion von {target} bekommen. {score}" },
        { en: "ranked {mode}, {score}, {target} everywhere at once. we tried", de: "Ranked {mode}, {score}, {target} überall gleichzeitig. Wir haben es versucht" },
      ],
    },
    clear: {
      solo: [
        { en: "{target} took my MMR in 1v1 today. {score}. fair", de: "{target} hat mir heute im 1v1 MMR abgenommen. {score}. Verdient" },
        { en: "1v1 ranked: {target} {score}. he reads every touch", de: "1v1 Ranked: {target} {score}. Er liest jede Berührung" },
        { en: "lost {score} to {target} in ranked. I had moments, he had the game", de: "{score} gegen {target} im Ranked verloren. Ich hatte Momente, er hatte das Spiel" },
        { en: "good 1v1 vs {target}. {score}. I owe him a rematch, or he owes me one", de: "Gutes 1v1 gegen {target}. {score}. Ich schulde ihm ein Rematch, oder er mir" },
      ],
      team: [
        { en: "{mode} ranked vs {target}: {score}. we had a plan, they had better rotations", de: "{mode} Ranked gegen {target}: {score}. Wir hatten einen Plan, sie die besseren Rotationen" },
        { en: "dropped some MMR to {target} in {mode}. {score}. gg", de: "Etwas MMR an {target} im {mode} abgegeben. {score}. gg" },
        { en: "we lost {score} to {target} in {mode} ranked. back in the queue", de: "Wir haben {score} gegen {target} im {mode} Ranked verloren. Zurück in die Queue" },
      ],
    },
    close: {
      solo: [
        { en: "{score} vs {target} in 1v1 ranked. one touch. one touch!", de: "{score} gegen {target} im 1v1 Ranked. Eine Berührung. Eine!" },
        { en: "best 1v1 I had all week and I still lost. {score} vs {target}", de: "Bestes 1v1 der Woche und trotzdem verloren. {score} gegen {target}" },
        { en: "{target} and I just played a 1v1 that deserved a crowd. {score}, his way", de: "{target} und ich haben gerade ein 1v1 gespielt, das Zuschauer verdient hätte. {score}, für ihn" },
        { en: "lost {score} in 1v1 to {target}. I want that one back", de: "{score} im 1v1 gegen {target} verloren. Das will ich zurück" },
      ],
      team: [
        { en: "{mode} ranked vs {target}: {score}. so close we could taste it", de: "{mode} Ranked gegen {target}: {score}. So knapp, wir konnten es schmecken" },
        { en: "we lost a {score} thriller to {target} in {mode}. respect", de: "Wir haben einen {score}-Krimi gegen {target} im {mode} verloren. Respekt" },
        { en: "{score} vs {target}'s team. one more touch and that was ours", de: "{score} gegen das Team von {target}. Eine Berührung mehr und das wäre unseres gewesen" },
      ],
    },
  },
  // the opponent pro, who beat the user
  opp_won: {
    big: {
      solo: [
        { en: "ran into {target} in 1v1 ranked. {score}. free MMR, thank you", de: "{target} im 1v1 Ranked erwischt. {score}. Gratis-MMR, danke" },
        { en: "they hype {target} and then the 1v1 ends {score}. just saying", de: "Alle hypen {target} und dann endet das 1v1 {score}. Nur so" },
        { en: "1v1 ranked vs {target}: {score}. I was locked in today", de: "1v1 Ranked gegen {target}: {score}. Ich war heute voll da" },
        { en: "good warm-up. {score} vs {target}", de: "Gutes Aufwärmen. {score} gegen {target}" },
      ],
      team: [
        { en: "{mode} ranked, {score} vs {target}. our rotations were clean today", de: "{mode} Ranked, {score} gegen {target}. Unsere Rotationen waren heute sauber" },
        { en: "we met {target} in {mode} and ran away with it. {score}", de: "Wir haben {target} im {mode} getroffen und davongezogen. {score}" },
        { en: "{score} in {mode} vs {target}. queue was kind to us", de: "{score} im {mode} gegen {target}. Die Queue war gut zu uns" },
      ],
    },
    clear: {
      solo: [
        { en: "1v1 ranked vs {target}. {score}. he is good, I was better today", de: "1v1 Ranked gegen {target}. {score}. Er ist gut, ich war heute besser" },
        { en: "took some MMR off {target} in 1v1. {score}. gg", de: "{target} im 1v1 etwas MMR abgenommen. {score}. gg" },
        { en: "{score} vs {target} in ranked. he will be back, so will I", de: "{score} gegen {target} im Ranked. Er kommt wieder, ich auch" },
      ],
      team: [
        { en: "{mode} ranked vs {target}: {score}. gg, good games", de: "{mode} Ranked gegen {target}: {score}. gg" },
        { en: "we beat {target}'s team {score} in {mode}. climbing", de: "Wir haben das Team von {target} {score} im {mode} geschlagen. Es geht nach oben" },
        { en: "{score} in {mode} ranked. {target} made us work for it", de: "{score} im {mode} Ranked. {target} hat es uns nicht leicht gemacht" },
      ],
    },
    close: {
      solo: [
        { en: "{score} vs {target} in 1v1 ranked. my heart rate is not ok", de: "{score} gegen {target} im 1v1 Ranked. Mein Puls ist nicht ok" },
        { en: "survived {target} in 1v1. {score}. that was a war", de: "{target} im 1v1 überlebt. {score}. Das war ein Krieg" },
        { en: "1v1 ranked vs {target} went right to the end. {score}, I take it", de: "1v1 Ranked gegen {target} ging bis zum Schluss. {score}, ich nehme es" },
        { en: "gg {target}. {score}. that 1v1 could have gone either way", de: "gg {target}. {score}. Das 1v1 hätte so oder so ausgehen können" },
      ],
      team: [
        { en: "{mode} ranked vs {target}: {score}. we stole that one", de: "{mode} Ranked gegen {target}: {score}. Das haben wir geklaut" },
        { en: "{score} vs {target} in {mode}. closest game of the day", de: "{score} gegen {target} im {mode}. Engstes Spiel des Tages" },
        { en: "we edged {target} {score} in {mode} ranked. gg, that was fun", de: "Wir haben {target} im {mode} Ranked {score} geschlagen. gg, das hat Spass gemacht" },
      ],
    },
  },
  // the teammate pro (2v2/3v3)
  mate_won: {
    big: [
      { en: "queued {mode} with {target}. {score}. this duo works", de: "{mode} mit {target} gequeued. {score}. Das passt" },
      { en: "{target} in my {mode} ranked game: {score}. I just had to rotate", de: "{target} in meinem {mode} Ranked: {score}. Ich musste nur rotieren" },
      { en: "free MMR with {target}. {score} in {mode}", de: "Gratis-MMR mit {target}. {score} im {mode}" },
    ],
    clear: [
      { en: "good {mode} session with {target}. {score}", de: "Gute {mode}-Session mit {target}. {score}" },
      { en: "{target} and me in {mode}: {score}. more of this", de: "{target} und ich im {mode}: {score}. Mehr davon" },
    ],
    close: [
      { en: "{score} in {mode} with {target}. we kept our heads. gg", de: "{score} im {mode} mit {target}. Wir sind ruhig geblieben. gg" },
      { en: "that {mode} game with {target} was too close. {score}, we take it", de: "Das {mode}-Spiel mit {target} war zu knapp. {score}, wir nehmen es" },
    ],
  },
  mate_lost: {
    big: [
      { en: "{mode} with {target} today: {score}. we will pretend that did not happen", de: "{mode} mit {target} heute: {score}. Wir tun so, als wäre das nie passiert" },
      { en: "{score} in {mode}. {target} and I need a break and a replay review", de: "{score} im {mode}. {target} und ich brauchen eine Pause und Replays" },
    ],
    clear: [
      { en: "lost {score} in {mode} with {target}. on to the next queue", de: "{score} im {mode} mit {target} verloren. Nächste Queue" },
      { en: "not our {mode} game, {target}. {score}. again tomorrow", de: "Nicht unser {mode}-Spiel, {target}. {score}. Morgen wieder" },
    ],
    close: [
      { en: "{score} in {mode} with {target}. one goal. still hurts", de: "{score} im {mode} mit {target}. Ein Tor. Tut trotzdem weh" },
      { en: "so close in {mode} with {target}. {score}. we run it back", de: "So knapp im {mode} mit {target}. {score}. Wir gehen nochmal rein" },
    ],
  },
  // a fan
  fan_won: {
    big: [
      { en: "{target} just dropped a {score} in {mode} ranked. somebody check on his opponents", de: "{target} hat gerade ein {score} im {mode} Ranked hingelegt. Kann jemand nach seinen Gegnern schauen" },
      { en: "imagine queueing {mode} ranked and getting {target}. {score}", de: "Stell dir vor, du queuest {mode} Ranked und kriegst {target}. {score}" },
      { en: "{target} stream highlights: {score} in {mode} ranked, zero mercy", de: "{target} Highlights: {score} im {mode} Ranked, null Gnade" },
    ],
    clear: [
      { en: "{target} grinding {mode} ranked again. {score}. love to see it", de: "{target} grindet wieder {mode} Ranked. {score}. Schön zu sehen" },
      { en: "{target} in {mode} ranked tonight: {score}. the climb continues", de: "{target} heute im {mode} Ranked: {score}. Der Aufstieg geht weiter" },
    ],
    close: [
      { en: "{target} just won a {score} {mode} ranked game that aged me 5 years", de: "{target} hat gerade ein {score} im {mode} Ranked gewonnen, ich bin 5 Jahre gealtert" },
      { en: "clutch {target} in {mode} ranked. {score}", de: "Clutch-{target} im {mode} Ranked. {score}" },
    ],
  },
  fan_lost: {
    big: [
      { en: "{target} catching a {score} in {mode} ranked. even the best have those days", de: "{target} kassiert ein {score} im {mode} Ranked. Auch die Besten haben solche Tage" },
      { en: "not {target}'s queue today. {score} in {mode}", de: "Nicht die Queue von {target} heute. {score} im {mode}" },
    ],
    clear: [
      { en: "{target} dropping MMR in {mode} today. {score}. he will be back", de: "{target} verliert heute MMR im {mode}. {score}. Er kommt zurück" },
      { en: "unlucky {target}. {score} in {mode} ranked", de: "Pech, {target}. {score} im {mode} Ranked" },
    ],
    close: [
      { en: "{target} lost a {score} heartbreaker in {mode} ranked. so close", de: "{target} verliert ein {score} im {mode} Ranked. So knapp" },
      { en: "that {mode} game from {target} deserved a win. {score}", de: "Das {mode}-Spiel von {target} hätte einen Sieg verdient. {score}" },
    ],
  },
  fan_rankup: [
    { en: "{target} is {rank} in {mode} now. the ladder is not safe", de: "{target} ist jetzt {rank} im {mode}. Die Rangliste ist nicht sicher" },
    { en: "rank up for {target}: {rank} in {mode}. called it", de: "Aufstieg für {target}: {rank} im {mode}. Hab ich doch gesagt" },
    { en: "{target} hit {rank} in {mode} ranked. next stop: the top", de: "{target} hat {rank} im {mode} Ranked erreicht. Nächster Halt: ganz oben" },
  ],
  fan_streak: [
    { en: "{target} has not lost in {mode} ranked for {n} games. what is going on", de: "{target} hat seit {n} Spielen im {mode} Ranked nicht verloren. Was ist da los" },
    { en: "{n} wins in a row for {target} in {mode}. somebody stop him", de: "{n} Siege in Folge für {target} im {mode}. Kann ihn jemand stoppen" },
  ],
  // the ranked media account
  // the opponents gave up (ranked in Rocket League only; the user's side never does)
  opp_ff: {
    solo: [
      { en: "ff'd at {score} against {target} in 1v1. Not my night, no shame in it.", de: "Bei {score} gegen {target} im 1v1 aufgegeben. Nicht mein Abend, keine Schande." },
      { en: "Pressed forfeit vs {target}. {score} and it was not getting better.", de: "Gegen {target} auf Aufgeben gedrückt. {score}, und es wurde nicht besser." },
      { en: "Yeah, I forfeited. {target} was on another level tonight.", de: "Ja, ich habe aufgegeben. {target} war heute eine andere Liga." },
      { en: "Ranked 1v1 into {target}, ff at {score}. Back to free play for me.", de: "Ranked 1v1 gegen {target}, aufgegeben bei {score}. Ab ins Freeplay." },
    ],
    team: [
      { en: "We voted ff at {score} against {target} in {mode}. Next queue.", de: "Wir haben bei {score} gegen {target} im {mode} aufgegeben. Nächste Queue." },
      { en: "{mode} ranked: we threw in the towel against {target}. Fair enough.", de: "{mode} Ranked: Wir haben gegen {target} das Handtuch geworfen. Verdient." },
      { en: "Unanimous ff vote vs {target}. Sometimes you just know.", de: "Einstimmig aufgegeben gegen {target}. Manchmal weiss man es einfach." },
    ],
  },
  fan_ff: [
    { en: "Opponents forfeited at {score} against {target} in {mode} ranked. Brutal.", de: "Die Gegner geben bei {score} gegen {target} im {mode} Ranked auf. Brutal." },
    { en: "{target} in {mode} ranked: {score} and the other side hit forfeit.", de: "{target} im {mode} Ranked: {score}, und die andere Seite drückt auf Aufgeben." },
    { en: "ff vote passed against {target}. {score}. That's how you climb.", de: "FF-Abstimmung gegen {target} durch. {score}. So steigt man auf." },
    { en: "Imagine queueing into {target} and pressing ff at {score}.", de: "Stell dir vor, du triffst auf {target} und gibst bei {score} auf." },
  ],
  media_rankup: [
    { en: "Ranked: {target} climbs to {rank} in {mode}.", de: "Ranked: {target} steigt im {mode} auf {rank} auf." },
    { en: "Ladder watch: {target} is now {rank} in {mode}.", de: "Ranglisten-Check: {target} ist jetzt {rank} im {mode}." },
  ],
  media_pro: [
    { en: "Spotted in {mode} ranked: {target} beat {opp} {score}.", de: "Gesehen im {mode} Ranked: {target} schlägt {opp} {score}." },
    { en: "Ranked queue result: {target} {score} {opp} in {mode}.", de: "Aus der Ranked-Queue: {target} {score} gegen {opp} im {mode}." },
  ],
};

const FANS = ["queue_goblin", "ssl_or_bust", "ladder_lurker", "boostless_bob", "flipreset_fan", "solo_q_diaries", "ceiling_shot_sam", "rankedwatcher", "1v1me_bro", "musty_enjoyer", "kickoff_kid", "demo_daddy_rl"];

const listFor = (sit, margin, kind) => {
  const s = TX[sit];
  if (!s) return [];
  if (Array.isArray(s)) return s;
  if (s.solo || s.team) return s[kind] || s.solo || [];
  const m = s[margin] || s.clear || s.close || s.big;
  if (!m) return [];
  if (Array.isArray(m)) return m;
  return m[kind] || m.solo || [];
};

function fill(text, vars) {
  return String(text || "").replace(/\{(\w+)\}/g, (all, k) => (vars && vars[k] != null ? String(vars[k]) : all));
}

/**
 * Maybe a post after a ranked game: null for most games.
 * o: { mode, won, score: [user, opp], ot, forfeit, rankUp, rank: { en, de }, streak, target: "@user",
 *      opp: { pro, id, name, handle, followers } | null, mate: { pro, id, name, handle } | null }
 * -> { voice: "opp"|"mate"|"fan"|"media", sit, margin, kind, author, en, de } | null
 */
function pick(o, rand) {
  const r = typeof rand === "function" ? rand : Math.random;
  if (!o || r() >= chanceOf(o)) return null;
  return write(o, r);
}

/** the post itself (no dice for whether): the voice by weight, then the words by margin and mode */
function write(o, rand) {
  const r = typeof rand === "function" ? rand : Math.random;
  const mode = Number(o.mode) || 2;
  const kind = mode === 1 ? "solo" : "team";
  const margin = marginOf(o.score, o.ot);
  const opp = o.opp && o.opp.pro ? o.opp : null;
  const mate = mode > 1 && o.mate && o.mate.pro ? o.mate : null;
  const famous = !!(opp && o.won && (Number(opp.followers) || 0) >= 50000);
  const voices = [];
  if (opp) voices.push(["opp", 3]);
  // a party mate talks about the game more often than a mate from the queue
  if (mate) voices.push(["mate", o.party ? 3 : 1.5]);
  voices.push(["fan", opp ? 1.5 : 2.5]);
  if (o.rankUp || famous) voices.push(["media", 1.2]);
  const total = voices.reduce((a, v) => a + v[1], 0);
  let x = r() * total;
  let voice = voices[voices.length - 1][0];
  for (const [v, w] of voices) {
    if ((x -= w) < 0) {
      voice = v;
      break;
    }
  }
  let sit;
  let author = null;
  const ff = !!(o.forfeit && o.won);
  if (voice === "opp") {
    sit = ff ? "opp_ff" : o.won ? "opp_lost" : "opp_won";
    author = opp;
  } else if (voice === "mate") {
    sit = o.won ? "mate_won" : "mate_lost";
    author = mate;
  } else if (voice === "media") {
    sit = o.rankUp ? "media_rankup" : "media_pro";
  } else {
    sit = ff && r() < 0.7 ? "fan_ff" : o.rankUp && o.won ? "fan_rankup" : o.won && (Number(o.streak) || 0) >= 5 && r() < 0.5 ? "fan_streak" : o.won ? "fan_won" : "fan_lost";
    author = { fan: true, handle: FANS[Math.floor(r() * FANS.length) % FANS.length] };
  }
  const list = listFor(sit, margin, kind);
  if (!list.length) return null;
  const t = list[Math.floor(r() * list.length) % list.length];
  const a = Array.isArray(o.score) ? Number(o.score[0]) || 0 : 0;
  const b = Array.isArray(o.score) ? Number(o.score[1]) || 0 : 0;
  const base = {
    target: o.target || "",
    opp: opp ? (opp.handle ? `@${opp.handle}` : opp.name) : "",
    mate: mate ? (mate.handle ? `@${mate.handle}` : mate.name) : "",
    score: `${Math.max(a, b)}-${Math.min(a, b)}`,
    mode: ["", "1v1", "2v2", "3v3"][mode] || "",
    n: Number(o.streak) || 0,
  };
  const rank = o.rank || {};
  return {
    voice,
    sit,
    margin,
    kind,
    author,
    en: fill(t.en, { ...base, rank: rank.en || rank.de || "" }),
    de: fill(t.de, { ...base, rank: rank.de || rank.en || "" }),
  };
}

module.exports = { RATE, TX, FANS, marginOf, chanceOf, pick, write, listFor };
