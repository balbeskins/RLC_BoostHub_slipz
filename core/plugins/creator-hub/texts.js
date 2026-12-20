"use strict";

/**
 * Creator hub: the words of the stream chat and of the video comments, in German and English. Pure data and small
 * pickers (main.js, the tests, and the packs the BakkesMod plugin gets for the chat in Rocket League).
 *
 * Every line is written for this plugin. A line may hold the stream's facts: {name} (the streamer), {opp} (the
 * opposing team), {oppStar} (their best-known player), {mate} (a team-mate), {score}, {series} (the series score),
 * {mvp}, {goals}, {saves}, {visitor} (a pro or creator in the chat), {troll} (the troll among the regulars),
 * {star} (a pro or creator across the table), {club} (a club the streamer trials with or signed for), {rank},
 * {streak}.
 * A line whose fact is not known for this moment (a ranked game has no {opp}) is left out.
 * A line may also hold slots the picker fills itself ({place}, {thing}, {car}, {mech}), so the chatter between
 * games has thousands of shapes.
 *
 * `pick` with a `used` set (one per stream) never gives the same line twice: when a moment's lines are all used it
 * puts a start or an end on one ("chat …", "… lol"), and when even those are gone it says nothing.
 */

/** what can happen on stream: the chat reacts to it */
const CHAT_TRIGGERS = [
  "start", // the stream goes live
  "idle", // between moments: chatter
  "matchup", // a match of the team is about to start
  "kickoff",
  "goalFor", // our goal (the first one, or more ahead)
  "goAhead", // our goal from level: in front again
  "equalize", // our goal from one behind: level
  "goalAgainst",
  "theyLevel", // their goal from one behind: our lead is gone
  "bigLead", // three goals or more ahead
  "bigDeficit", // three goals or more behind ("10:0": L, push yourself)
  "comeback", // level again after being two or more behind
  "save",
  "overtime",
  "otWinner", // our goal in overtime
  "otLoser", // their goal in overtime
  "win",
  "shutout", // a win without a goal against
  "loss",
  "seriesPointFor", // one win from taking the series
  "seriesPointAgainst", // one loss from losing the series
  "seriesWin",
  "seriesLoss",
  "mvp", // the streamer was MVP (match report from Rocket League)
  "mvpOther", // someone else was
  "hatTrick", // three goals or more by the streamer
  "saves", // three saves or more by the streamer
  "rival", // the opponent is the streamer's rival
  "rankUp", // ranked: a new rank
  "follow",
  "sub",
  "raid",
  "visitor", // a pro or creator writes in the chat: the chat notices
  "bigKickoff", // the kickoff of a final or a series decider
  "lateGoal", // our goal in the last minute that levelled or won it (match report)
  "zeroSecond", // our goal as the clock ran out (match report)
  "lateSave", // a one-goal win held by the streamer's saves (match report)
  "title", // the team won a final
  "rankDown", // ranked: a rank lost
  "placementDone", // ranked: the placement games are done
  "winStreak", // ranked: three wins or more in a row
  "lossStreak", // ranked: three losses or more in a row
  "vsPro", // a known pro in the lobby or across the table
  "vsCreator", // a content creator in the lobby
  "showmatch", // a rival's showmatch
  "signing", // the streamer signed with a club
  "trial", // Road to Pro: a trial with a club
  "road", // Road to Pro: the chat talks about getting signed
];

/** what a moment counts as for viewers, gains and the size of the chat burst */
const BASE = { goAhead: "goalFor", equalize: "goalFor", otWinner: "goalFor", theyLevel: "goalAgainst", otLoser: "goalAgainst", shutout: "win", seriesWin: "win", seriesLoss: "loss", title: "win" };
const baseOf = (trigger) => BASE[trigger] || trigger;
/** the moments that are a goal */
const GOALS = new Set(["goalFor", "goAhead", "equalize", "goalAgainst", "theyLevel", "bigLead", "bigDeficit", "comeback", "otWinner", "otLoser"]);

/** chat lines: [de, en] lists per trigger; short, like a real chat */
const CHAT = {
  start: {
    de: ["wir sind live 🔥", "endlich live", "hallo {name}!", "erster!", "Hausaufgaben können warten", "let's goooo", "wer ist bereit", "{name} 💜", "pünktlich heute", "hype", "grade noch rechtzeitig", "Benachrichtigung kam, bin da", "hallo chat", "was spielen wir heute?", "guten Abend {name}", "bin von der Arbeit direkt hierher", "Stream an, Hausaufgaben aus", "hey {name}, gute Laune heute?", "wieder da 👋", "Grüsse an alle"],
    en: ["we're live 🔥", "finally live", "hi {name}!", "first!", "skipping homework for this", "let's goooo", "who's ready", "{name} 💜", "on time today", "hype", "made it just in time", "got the notification, i'm here", "hi chat", "what are we playing today?", "evening {name}", "came straight from work", "stream on, homework off", "hey {name}, good mood today?", "back again 👋", "hi everyone"],
  },
  idle: {
    de: [
      "grüsse aus {place}", "{place} ist auch da 👋", "wer schaut noch aus {place}?", "welche {thing} spielst du?", "{thing}?", "was ist deine {thing}?", "{car} oder Fennec?", "warum kein {car}?", "{car} gang", "zeig mal einen {mech}", "kannst du {mech}?", "ich übe seit Wochen {mech}", "wie lange hast du für {mech} gebraucht?",
      "wann kommt das nächste Video", "lol", "chat ist heute ruhig", "{name} wie viele Stunden heute?", "W streamer", "hydrate!", "kann man dich coachen?", "spielst du auch 2s?", "welcher Rang bist du", "bester Stream", "o7", "läuft bei dir Musik?", "welche Musik ist das?", "endlich Wochenende", "ich sollte eigentlich lernen", "wann ist der nächste Stream?", "wie lange streamst du heute?",
      "spielst du heute noch Ranked?", "ich hab gestern Champ erreicht!", "Tipps für Diamond?", "wie kommt man aus Platin raus 😭", "Freeplay vor dem Stream?", "dein Setup ist so clean", "was ist dein Lieblingsauto?", "wer spielt hier noch Controller?", "Tastatur-Spieler melden", "wie spät ist es bei dir?", "jemand Lust auf 2s nachher?", "welchen Rang hat chat so?", "lurk mode an", "der Stream ist mein Feierabend", "ping heute okay?",
      "erster Stream für mich hier", "mein Bruder schaut auch zu", "hab grad gegessen, was hab ich verpasst?", "wie viele Stunden hast du insgesamt?", "Workshop-Maps oder Freeplay?", "welche Trainingspacks spielst du?", "wie wärmst du dich auf?", "Turnier am Wochenende?",
    ],
    en: [
      "greetings from {place}", "{place} in the house 👋", "anyone else watching from {place}?", "what {thing} do you use?", "{thing}?", "what's your {thing}?", "{car} or fennec?", "why no {car}?", "{car} gang", "show us a {mech}", "can you do a {mech}?", "been practising {mech} for weeks", "how long did {mech} take you?",
      "when's the next video", "lol", "chat is quiet today", "{name} how many hours today?", "W streamer", "hydrate!", "do you coach?", "do you play 2s too?", "what rank are you", "best stream", "o7", "is there music on?", "what song is this?", "finally weekend", "i should be studying", "when's the next stream?", "how long are you streaming today?",
      "any ranked later?", "hit champ yesterday!", "tips for diamond?", "how do you get out of plat 😭", "freeplay before the stream?", "your setup is so clean", "what's your favourite car?", "controller players where you at", "keyboard players rise up", "what time is it for you?", "anyone want 2s later?", "what rank is chat?", "lurk mode on", "this stream is my after-work", "ping okay today?",
      "first stream for me here", "my brother is watching too", "just ate, what did i miss?", "how many hours do you have in total?", "workshop maps or freeplay?", "which training packs do you play?", "how do you warm up?", "any tournament this weekend?",
    ],
  },
  matchup: {
    de: ["{opp} als Nächstes, los geht's", "gegen {opp}? einfacher Sieg", "pass auf {oppStar} auf", "{oppStar} ist cracked, vorsichtig", "wer ist {opp} überhaupt", "Prognose: 3:1", "chat, eure Tipps?", "{opp} wird heute nervös", "fokussiert bleiben {name}", "Matchday 🔥", "jetzt gilt's", "{oppStar} gegen {name}, das wird gut", "wir schaffen das gegen {opp}"],
    en: ["{opp} next, let's go", "vs {opp}? easy W", "watch out for {oppStar}", "{oppStar} is cracked, careful", "who even is {opp}", "prediction: 3:1", "chat, predictions?", "{opp} are nervous today", "stay focused {name}", "matchday 🔥", "this is the one", "{oppStar} vs {name}, this will be good", "we've got this against {opp}"],
  },
  kickoff: {
    de: ["speedflip?", "kickoff diff", "50/50 incoming", "go go go", "fake kickoff?", "los geht's", "Hände warm?", "gl hf", "Kickoff gewinnen!", "jetzt aber", "come on {name}"],
    en: ["speedflip?", "kickoff diff", "50/50 incoming", "go go go", "fake kickoff?", "here we go", "hands warm?", "gl hf", "win the kickoff!", "let's do this", "come on {name}"],
  },
  goalFor: {
    de: ["WHAT A GOAL", "sauber!!", "GOOOAL", "zu einfach", "{name} 🐐", "clip it", "das war dreckig", "ich schreie", "W", "LETS GO", "der Abschluss 😮", "absolut kalt", "1v1 me {name}", "{score}!", "{score}, weiter so", "Tor!!", "was ein Schuss", "der Keeper hatte keine Chance", "Top Bins", "so muss das", "rein damit", "{name} heute on fire", "Replay bitte", "wie hat er den getroffen", "das war Absicht?", "Pass von {mate}?"],
    en: ["WHAT A GOAL", "clean!!", "GOOOAL", "too easy", "{name} 🐐", "clip it", "that was filthy", "i'm screaming", "W", "LETS GO", "that finish 😮", "ice cold", "1v1 me {name}", "{score}!", "{score}, keep going", "goal!!", "what a shot", "keeper had no chance", "top bins", "that's how it's done", "in it goes", "{name} on fire today", "replay pls", "how did he hit that", "was that on purpose?", "pass from {mate}?"],
  },
  goAhead: {
    de: ["UND DIE FÜHRUNG", "{score}, wieder vorne", "wir führen!", "da ist es", "Führung ✅", "{score} gegen {opp}", "endlich wieder vorne", "jetzt nicht mehr hergeben", "{name} mit der Führung"],
    en: ["AND THE LEAD", "{score}, back in front", "we're ahead!", "there it is", "lead ✅", "{score} vs {opp}", "finally ahead again", "don't give it back now", "{name} with the lead"],
  },
  equalize: {
    de: ["Ausgleich!", "{score}, wir sind wieder drin", "Ausgleich 🔥", "alles wieder offen", "Game on", "{score}, jetzt drehen", "wusste ich doch", "zurück im Spiel"],
    en: ["level!", "{score}, we're back in it", "equaliser 🔥", "all square", "game on", "{score}, now turn it", "knew it", "back in the game"],
  },
  goalAgainst: {
    de: ["unlucky", "wo war die Rotation", "hmm", "das war nicht gut", "kommt schon", "Kopf hoch", "next", "own goal vibes", "rip", "der Bot ist cracked", "einfach weiterspielen", "{score}, noch ist Zeit", "wer stand da hinten?", "{oppStar} schon wieder", "das Ding war haltbar", "der Abpraller 😩", "zu früh gesprungen", "okay ruhig bleiben", "das war Pech", "{opp} spielt gut"],
    en: ["unlucky", "where was the rotation", "hmm", "that wasn't it", "come on", "chin up", "next", "own goal vibes", "rip", "that bot is cracked", "just keep playing", "{score}, still time", "who was back there?", "{oppStar} again", "that was savable", "the rebound 😩", "jumped too early", "okay stay calm", "bad luck", "{opp} are playing well"],
  },
  theyLevel: {
    de: ["nein, die Führung ist weg", "{score}, alles von vorne", "die haben ausgeglichen", "wer hat den gedeckt?", "{oppStar} schon wieder…", "nicht schon wieder", "ruhig, noch ist nichts passiert", "das war unnötig"],
    en: ["noo the lead is gone", "{score}, all to do again", "they're level", "who was covering that", "{oppStar} again…", "not again", "calm, nothing's lost yet", "that was unnecessary"],
  },
  bigLead: {
    de: ["das ist ein Massaker", "gg go next", "die sind am Weinen", "Lehrstunde", "zu stark heute", "ff incoming", "niemand stoppt {name}", "Flawless", "chat wir gewinnen das", "{score} 😂", "{opp} sieht verloren aus", "das wird hässlich", "Gnade für {opp}", "ist das noch fair?"],
    en: ["this is a massacre", "gg go next", "they're crying", "masterclass", "too strong today", "ff incoming", "nobody stops {name}", "flawless", "chat we're winning this", "{score} 😂", "{opp} looking lost", "this is getting ugly", "mercy for {opp}", "is this even fair?"],
  },
  bigDeficit: {
    de: ["L", "push yourself", "uninstall 💀", "was passiert hier", "{score}?? 😭", "das tut weh", "komm schon {name}", "ich kann nicht hinschauen", "ff?", "warm-up Game?", "Controller kaputt?", "ist das der Smurf?", "noch ist nichts verloren… oder doch", "massive L", "lowkey peinlich", "{oppStar} macht euch fertig", "{opp} ist eine andere Liga", "Augen zu und durch", "ich glaub noch dran", "Zeit für eine Pause?"],
    en: ["L", "push yourself", "uninstall 💀", "what is happening", "{score}?? 😭", "this hurts", "come on {name}", "i can't watch", "ff?", "warm-up game?", "controller broken?", "is that a smurf?", "it's not over… or is it", "massive L", "lowkey embarrassing", "{oppStar} is diffing you", "{opp} are on another level", "eyes closed and through", "i still believe", "time for a break?"],
  },
  comeback: {
    de: ["COMEBACK!!!", "der Glaube!", "wir sind zurück", "Chat er hat's gedreht", "never give up", "Gänsehaut", "{score} nach dem Rückstand!!", "wer hat an ihm gezweifelt?", "ich hab nie gezweifelt", "die Moral!", "{opp} zittert jetzt"],
    en: ["COMEBACK!!!", "the belief!", "we're back", "chat he turned it", "never give up", "goosebumps", "{score} from behind!!", "who doubted him?", "never doubted", "the mentality!", "{opp} are shaking now"],
  },
  save: {
    de: ["WAS FÜR EINE PARADE", "Mauer", "hat er das gehalten??", "Torwart-Diff", "unmöglich", "nope nicht heute", "Hände wie ein Keeper", "rettet uns", "sauber gehalten", "wie??"],
    en: ["WHAT A SAVE", "wall", "did he just save that??", "keeper diff", "impossible", "nope not today", "hands like a keeper", "saving us", "clean save", "how??"],
  },
  overtime: {
    de: ["OVERTIME", "Herzinfarkt", "ich halte das nicht aus", "golden goal", "jetzt oder nie", "Hände zittern", "{score}, Verlängerung!", "ich steh auf", "ein Tor entscheidet", "Puls auf 200"],
    en: ["OVERTIME", "heart attack", "i can't take this", "golden goal", "now or never", "hands shaking", "{score}, overtime!", "i'm standing up", "one goal decides it", "heart rate at 200"],
  },
  otWinner: {
    de: ["OVERTIME WINNER", "GOLDEN GOAL", "ICH SCHREIE", "{name} HAT ES BEENDET", "OT-Gott", "das Haus bebt", "{score} in der Verlängerung!!", "wer braucht Nerven"],
    en: ["OVERTIME WINNER", "GOLDEN GOAL", "I'M SCREAMING", "{name} ENDED IT", "OT god", "the house is shaking", "{score} in overtime!!", "who needs nerves"],
  },
  otLoser: {
    de: ["neeein", "OT-Drama", "so knapp", "das tut in der Verlängerung weh", "pain", "{score} in OT… autsch", "nächstes Mal", "so nah dran"],
    en: ["noooo", "OT heartbreak", "so close", "that hurts in overtime", "pain", "{score} in OT… ouch", "next time", "so close to it"],
  },
  win: {
    de: ["GG", "W", "verdient", "wieder ein Sieg", "nächstes!", "das war Klasse", "GG EZ", "{opp} wurde verprügelt", "Highlight-Video bitte", "{score} gewonnen!", "{score} gegen {opp}, gg", "{mate} hat auch gut gespielt", "so muss das", "Siegerstream", "W Stream"],
    en: ["GG", "W", "deserved", "another win", "next!", "that was class", "GG EZ", "{opp} got cooked", "highlight video pls", "{score} win!", "{score} vs {opp}, gg", "{mate} played well too", "that's how it's done", "winners stream", "W stream"],
  },
  shutout: {
    de: ["zu null!", "{score} und die haben nichts", "kein einziges Tor für {opp}", "Shutout W", "die haben das Netz nie gesehen", "Mauer hinten", "Clean Sheet 🧱"],
    en: ["clean sheet!", "{score} and they got nothing", "not one goal for {opp}", "shutout W", "they never saw the net", "wall at the back", "clean sheet 🧱"],
  },
  loss: {
    de: ["gg", "L", "nächstes mal", "unlucky", "das tat weh", "Kopf hoch {name}", "rematch?", "Pause machen?", "lag?", "nicht dein Tag", "{score}… gg", "{opp} war heute besser", "das holen wir uns zurück", "aus Fehlern lernen", "nächstes Game wird besser"],
    en: ["gg", "L", "next time", "unlucky", "that hurt", "chin up {name}", "rematch?", "take a break?", "lag?", "not your day", "{score}… gg", "{opp} were better today", "we'll get that back", "learn from it", "next game will be better"],
  },
  seriesPointFor: {
    de: ["{series}, noch ein Sieg!", "Matchball", "jetzt zumachen", "{series} in der Serie, nicht verschenken", "ein Game noch", "jetzt den Sack zumachen"],
    en: ["{series}, one more win!", "match point", "close it out", "{series} in the series, don't throw", "one more game", "finish them now"],
  },
  seriesPointAgainst: {
    de: ["{series}, jetzt mit dem Rücken zur Wand", "jetzt muss ein Sieg her", "Matchball für {opp}", "nicht aufgeben", "{series}… noch lebt die Serie", "Alles oder nichts"],
    en: ["{series}, backs against the wall", "must win now", "match point for {opp}", "don't give up", "{series}… the series is still alive", "all or nothing"],
  },
  seriesWin: {
    de: ["SERIE GEWONNEN {series}", "{series}, Serie durch", "{opp} kann nach Hause", "weiter in die nächste Runde", "Serien-W", "{series}! gg {opp}"],
    en: ["SERIES W {series}", "{series}, series won", "{opp} sent home", "on to the next round", "series W", "{series}! gg {opp}"],
  },
  seriesLoss: {
    de: ["Serie vorbei, {series}", "gg {opp}", "nächstes Mal holen wir sie", "{series}, unglückliche Serie", "Kopf hoch, war knapp", "{opp} war die Serie über besser"],
    en: ["series over, {series}", "gg {opp}", "we'll get them next time", "{series}, unlucky series", "chin up, it was close", "{opp} were better over the series"],
  },
  mvp: {
    de: ["MVP {name}", "{name} MVP, natürlich", "getragen", "MVP verdient", "wer sonst als MVP", "{name} hat das Team getragen"],
    en: ["MVP {name}", "{name} MVP, obviously", "carried", "MVP deserved", "who else for MVP", "{name} carried the team"],
  },
  mvpOther: {
    de: ["{mvp} war überall", "{mvp} MVP?", "gg {mvp}", "{mvp} hat stark gespielt", "{mvp} war heute nicht zu stoppen"],
    en: ["{mvp} was everywhere", "{mvp} MVP?", "gg {mvp}", "{mvp} played great", "{mvp} was unstoppable today"],
  },
  hatTrick: {
    de: ["HATTRICK", "{goals} Tore für {name}!", "Hattrick!!", "{goals} Tore 🔥", "Hut ab", "drei Buden, mindestens"],
    en: ["HAT TRICK", "{goals} goals for {name}!", "hatty!!", "{goals} goals 🔥", "hats off", "three bangers at least"],
  },
  saves: {
    de: ["{saves} Paraden, die Mauer", "{name} der Keeper", "{saves} Paraden??", "hinten alles dicht", "Torwart des Spiels"],
    en: ["{saves} saves, the wall", "{name} the keeper", "{saves} saves??", "locked down at the back", "keeper of the match"],
  },
  bigKickoff: {
    de: ["FINALE, chat", "alles auf diesen Kickoff", "das ist das Spiel des Jahres", "ich kann nicht mehr sitzen", "Entscheidungsspiel, los {name}", "für alles, was wir haben", "jetzt zählt nur noch das hier", "Gänsehaut beim Kickoff"],
    en: ["THE FINAL, chat", "everything on this kickoff", "this is the game of the year", "i can't sit down anymore", "decider, let's go {name}", "for everything we've got", "nothing else matters now", "goosebumps at kickoff"],
  },
  lateGoal: {
    de: ["in der letzten Minute!!", "spät, aber wie", "{name} in der Schlussminute", "die letzte Minute gehört uns", "wer hat noch an das Ende geglaubt", "Last-Minute-Tor, ich bin weg"],
    en: ["in the last minute!!", "late, but what a goal", "{name} in the final minute", "the last minute is ours", "who still believed at the end", "last-minute goal, i'm gone"],
  },
  zeroSecond: {
    de: ["NULL SEKUNDEN", "die Uhr war schon bei 0!!", "Ball liegt auf dem Boden, Tor zählt", "0-Sekunden-Tor, das gibt's nicht", "zero second goal, ich liege am Boden"],
    en: ["ZERO SECONDS", "the clock was already at 0!!", "ball on the ground, goal counts", "0 second goal, no way", "zero second goal, i'm on the floor"],
  },
  lateSave: {
    de: ["diese Paraden am Ende 🧱", "{name} hat den Sieg festgehalten", "hinten dicht bis zum Schluss", "{saves} Paraden, und jede hat gezählt", "Nerven aus Stahl in der Schlussphase"],
    en: ["those saves at the end 🧱", "{name} held on to the win", "locked down to the very end", "{saves} saves and every one counted", "nerves of steel at the end"],
  },
  title: {
    de: ["CHAMPIONS 🏆", "WIR HABEN DEN POKAL", "{name} hebt die Trophäe", "verdienter Titel", "ich weine gerade", "dieser Stream geht in die Geschichte ein", "Titel gegen {opp}!!"],
    en: ["CHAMPIONS 🏆", "WE HAVE THE TROPHY", "{name} lifts the trophy", "deserved title", "i'm actually crying", "this stream goes down in history", "title against {opp}!!"],
  },
  rankDown: {
    de: ["Derank 💀", "das tut weh, Rang weg", "holen wir uns morgen zurück", "nur kurz runter", "Rang verloren, Kopf hoch"],
    en: ["derank 💀", "that hurts, rank gone", "we'll get it back tomorrow", "only down for a moment", "rank lost, chin up"],
  },
  placementDone: {
    de: ["Platzierung durch!", "und, welcher Rang?", "{rank} zum Start, nicht schlecht", "die Platzierungen sind vorbei, jetzt der Grind", "{rank}, ich hab's gewusst"],
    en: ["placements done!", "so, what rank?", "{rank} to start, not bad", "placements over, now the grind", "{rank}, called it"],
  },
  winStreak: {
    de: ["{streak} Siege in Folge 🔥", "die Serie läuft", "niemand stoppt das gerade", "{streak} am Stück, weiter so", "heiss heute"],
    en: ["{streak} wins in a row 🔥", "the streak is on", "nobody stops this right now", "{streak} straight, keep going", "on fire today"],
  },
  lossStreak: {
    de: ["{streak} Niederlagen am Stück…", "Pause, bitte", "das ist ein Tilt-Moment", "einmal durchatmen", "morgen ist ein neuer Tag"],
    en: ["{streak} losses in a row…", "take a break please", "that's a tilt moment", "take a breath", "tomorrow is a new day"],
  },
  vsPro: {
    de: ["{star} in der Lobby?!", "gegen {star}!!", "das ist der echte {star}", "{name} gegen einen Pro, Popcorn 🍿", "jetzt zeigen, was du kannst", "{star} ist auf einem anderen Level"],
    en: ["{star} in the lobby?!", "vs {star}!!", "that's the real {star}", "{name} vs a pro, popcorn 🍿", "show them what you've got", "{star} is on another level"],
  },
  vsCreator: {
    de: ["ist das {star}??", "{star} streamt das bestimmt auch", "chat, geht in {star}s Stream und sagt hallo", "Creator-Duell 🍿", "{star} in deiner Lobby, das gibt Content"],
    en: ["is that {star}??", "{star} is probably streaming this too", "chat, go say hi in {star}'s stream", "creator duel 🍿", "{star} in your lobby, that's content"],
  },
  showmatch: {
    de: ["Showmatch gegen {star} 🍿", "das ist persönlich", "{star} hat das so gewollt", "1v1 gegen {star}, jetzt zählt's", "wer redet nach dem Spiel noch?"],
    en: ["showmatch vs {star} 🍿", "this is personal", "{star} asked for this", "1v1 vs {star}, this is it", "who's still talking after this one?"],
  },
  signing: {
    de: ["UNTERSCHRIEBEN!!", "{club}, willkommen!", "Pro {name} 🎉", "wir haben es geschafft, chat", "der Grind hat sich gelohnt", "{club} hat einen Steal gemacht"],
    en: ["SIGNED!!", "{club}, welcome!", "pro {name} 🎉", "we made it, chat", "the grind paid off", "{club} got a steal"],
  },
  trial: {
    de: ["Probetraining bei {club}!", "die Scouts schauen zu", "jetzt nicht nervös werden", "zeig {club}, wer du bist", "das ist die Chance, {name}", "Vertrag oder nichts"],
    en: ["trial with {club}!", "the scouts are watching", "don't get nervous now", "show {club} who you are", "this is the chance, {name}", "contract or nothing"],
  },
  road: {
    de: ["welcher Club holt dich?", "jemand muss {name} endlich verpflichten", "die Scouts schauen bestimmt zu", "mit dem Rang kommt bald ein Angebot", "chat, welcher Club passt zu {name}?", "Free Agent, aber nicht mehr lange", "wann kommt das erste Probetraining?"],
    en: ["which club is getting you?", "someone sign {name} already", "scouts are watching for sure", "with that rank an offer is coming", "chat, which club fits {name}?", "free agent, but not for long", "when's the first trial?"],
  },
  rival: {
    de: ["gegen {opp}?? 🍿", "die Fehde geht weiter", "zeig's ihnen", "{opp} redet zu viel", "persönlich heute", "Rivalen-Game LETS GO", "das Spiel wollte ich sehen", "{opp} schon wieder 🍿"],
    en: ["vs {opp}?? 🍿", "the feud continues", "show them", "{opp} talk too much", "it's personal today", "rival game LETS GO", "been waiting for this one", "{opp} again 🍿"],
  },
  rankUp: {
    de: ["RANK UP!!", "neuer Rang 🎉", "Grats!", "auf zum nächsten", "verdient", "der Grind lohnt sich", "jetzt wird's ernst"],
    en: ["RANK UP!!", "new rank 🎉", "grats!", "on to the next", "deserved", "the grind pays off", "now it gets serious"],
  },
  follow: {
    de: ["neu hier, sofort gefolgt", "gefolgt!", "wie hab ich dich erst jetzt gefunden", "der Clip hat mich hergebracht", "bleib jetzt hier"],
    en: ["new here, followed", "followed!", "how did i only find you now", "the clip brought me here", "staying for good"],
  },
  sub: {
    de: ["Abo! 💜", "mein Abo läuft weiter", "Prime gegeben", "für die Mission", "Abo-Gang"],
    en: ["subbed! 💜", "resubbed", "used my prime", "for the grind", "sub gang"],
  },
  raid: {
    de: ["RAID 🚀", "wir kommen vom Raid!", "hallo vom Raid", "Raid-Gang", "{opp} hat uns geschickt", "Grüsse von {opp}s Stream"],
    en: ["RAID 🚀", "here from the raid!", "hi from the raid", "raid gang", "{opp} sent us", "hi from {opp}'s stream"],
  },
  visitor: {
    de: ["{visitor} ist hier?!", "{visitor} im Chat 😮", "yo das ist {visitor}", "W {visitor}", "{visitor} schaut zu, kein Druck {name}", "hallo {visitor}!!", "ist das der echte {visitor}?", "{name} jetzt nicht blamieren, {visitor} schaut"],
    en: ["{visitor} is here?!", "{visitor} in chat 😮", "yo it's {visitor}", "W {visitor}", "{visitor} watching, no pressure {name}", "hi {visitor}!!", "is that the real {visitor}?", "{name} don't choke now, {visitor} is watching"],
  },
};

/**
 * The regulars: chatters who come back every stream, each with a role and a way of writing. A role's lines come
 * first for that chatter; when the role has nothing for a moment, the chatter writes a line of the whole chat.
 * No insults, only gaming banter.
 */
const ROLES = ["mod", "hype", "backseat", "troll", "lurker"];
/** how much a role writes at a moment (0: never), compared with the others */
const ROLE_WEIGHT = {
  mod: { start: 3, idle: 0.7, raid: 3, visitor: 2, bigDeficit: 1, loss: 1, win: 1, default: 0.3 },
  hype: { goalFor: 3, goAhead: 3, equalize: 3, bigLead: 3, comeback: 4, otWinner: 4, win: 3, shutout: 3, seriesWin: 4, overtime: 3, kickoff: 2, mvp: 3, hatTrick: 3, start: 2, default: 1 },
  backseat: { goalAgainst: 4, theyLevel: 4, bigDeficit: 3, loss: 2, kickoff: 2, idle: 1, otLoser: 3, default: 0.5 },
  troll: { goalAgainst: 2, theyLevel: 2, bigDeficit: 4, loss: 3, otLoser: 3, goalFor: 0.8, win: 1, idle: 0.8, default: 0.4 },
  lurker: { comeback: 0.6, otWinner: 0.6, seriesWin: 0.5, default: 0.08 },
};
const ROLE_CHAT = {
  mod: {
    start: {
      de: ["willkommen alle, seid nett im Chat", "Stream ist live, holt euch was zu trinken", "!discord für den Server", "schön, dass ihr da seid", "hallo zusammen, gute Stimmung heute bitte"],
      en: ["welcome in everyone, be nice in chat", "stream is live, grab a drink", "!discord for the server", "glad you're all here", "hi all, good vibes only today"],
    },
    idle: {
      de: ["Erinnerung: seid nett zueinander", "!socials für die Links", "!rank für den Rang von {name}", "bitte keine Spoiler aus anderen Streams", "@{troll} benimm dich 😅", "willkommen an alle Neuen", "!sens für die Settings", "kein Backseating bitte"],
      en: ["reminder: be kind to each other", "!socials for the links", "!rank for {name}'s rank", "no spoilers from other streams please", "@{troll} behave 😅", "welcome to all the new people", "!sens for the settings", "no backseating please"],
    },
    bigDeficit: {
      de: ["chat, bleibt positiv", "@{troll} es reicht", "keine Hate-Kommentare bitte", "wir glauben dran"],
      en: ["chat, keep it positive", "@{troll} that's enough", "no hate in chat please", "we believe"],
    },
    goalAgainst: { de: ["kein Backseating bitte, chat", "ruhig bleiben alle"], en: ["no backseating please chat", "everyone stay calm"] },
    win: { de: ["GG an alle", "Sieg! Danke fürs Mitfiebern", "GG, weiter geht's"], en: ["GG everyone", "W! thanks for cheering", "GG, on we go"] },
    loss: { de: ["gg, nächstes Game chat", "Kopf hoch alle", "bleibt da, es geht weiter"], en: ["gg, next one chat", "chin up everyone", "stick around, there's more"] },
    raid: { de: ["willkommen Raider! seid nett", "danke für den Raid {opp}!", "Raider, macht es euch bequem"], en: ["welcome raiders! be nice", "thanks for the raid {opp}!", "raiders, make yourselves at home"] },
    visitor: { de: ["willkommen {visitor}!", "Ehre, {visitor} 👋", "chat, benehmt euch, {visitor} ist da"], en: ["welcome {visitor}!", "respect, {visitor} 👋", "chat behave, {visitor} is here"] },
  },
  hype: {
    start: { de: ["ES GEHT LOS", "BESTER STREAMER IST LIVE", "{name}!!!!! 🔥🔥", "heute wird gewonnen"], en: ["HERE WE GO", "BEST STREAMER IS LIVE", "{name}!!!!! 🔥🔥", "we're winning today"] },
    kickoff: { de: ["LOS {name} LOS", "wir holen uns das", "einfaches W heute"], en: ["GO {name} GO", "we've got this one", "easy W today"] },
    goalFor: { de: ["LETS GOOOOOO", "{name} IST ES", "CLIP IT CLIP IT", "BROOOO", "WAHNSINN", "{score} LETS GO", "NIEMAND IST SO GUT"], en: ["LETS GOOOOOO", "{name} IS HIM", "CLIP IT CLIP IT", "BROOOO", "INSANE", "{score} LETS GO", "NOBODY IS THIS GOOD"] },
    goAhead: { de: ["FÜHRUNG BABY", "{score} WIR FÜHREN", "WER SONST"], en: ["LEAD BABY", "{score} WE LEAD", "WHO ELSE"] },
    equalize: { de: ["AUSGLEICH!!!", "WUSSTE ICH ES DOCH", "JETZT DREHEN WIR ES"], en: ["LEVEL!!!", "I KNEW IT", "NOW WE TURN IT"] },
    bigLead: { de: ["ZU EINFACH", "die haben keine Chance 😂", "SHOWTIME"], en: ["TOO EASY", "they have no chance 😂", "SHOWTIME"] },
    comeback: { de: ["ICH HAB ES GESAGT", "COMEBACK KÖNIG", "NIEMALS AUFGEBEN"], en: ["I SAID IT", "COMEBACK KING", "NEVER GIVE UP"] },
    overtime: { de: ["OT IST UNSERE ZEIT", "jetzt kommt das Golden Goal von {name}"], en: ["OT IS OUR TIME", "golden goal from {name} incoming"] },
    otWinner: { de: ["ICH BIN AUFGESPRUNGEN", "OT KÖNIG {name}", "WAHNSINN WAHNSINN"], en: ["I JUMPED OUT OF MY CHAIR", "OT KING {name}", "INSANE INSANE"] },
    win: { de: ["W W W", "WIE IMMER", "NÄCHSTES OPFER", "{score} EZ"], en: ["W W W", "AS ALWAYS", "NEXT VICTIM", "{score} EZ"] },
    shutout: { de: ["ZU NULL BABY", "NICHT MAL EIN TOR"], en: ["SHUTOUT BABY", "NOT EVEN ONE GOAL"] },
    seriesWin: { de: ["SERIE GEWONNEN!!!", "WIR SIND DURCH"], en: ["SERIES WON!!!", "WE'RE THROUGH"] },
    mvp: { de: ["MVP MVP MVP", "WER SONST"], en: ["MVP MVP MVP", "WHO ELSE"] },
    hatTrick: { de: ["HATTRICK BABY", "{goals} TORE!!"], en: ["HAT TRICK BABY", "{goals} GOALS!!"] },
    idle: { de: ["{name} bester Spieler der Welt, keine Diskussion", "ich schau nur noch hier", "wann Pro, {name}?"], en: ["{name} best player on the planet, no cap", "this is the only stream i watch", "when pro, {name}?"] },
  },
  backseat: {
    kickoff: { de: ["speedflip machen!", "fake den diesmal", "nicht wieder den gleichen Kickoff"], en: ["speedflip it!", "fake this one", "not the same kickoff again"] },
    idle: { de: ["du solltest die Kamera weiter weg machen", "öfter Ballcam aus, ehrlich", "du nimmst zu wenig kleine Boostpads", "mehr Freeplay würde helfen", "deine Deadzone ist zu hoch"], en: ["you should turn your camera distance up", "ball cam off more often fr", "you're not taking enough small pads", "more freeplay would help", "your deadzone is too high"] },
    goalFor: { de: ["hab ich doch gesagt: früh schiessen", "endlich hörst du auf mich"], en: ["told you to shoot early", "finally listening to me"] },
    goalAgainst: { de: ["warum gehst du da in den Zweikampf", "rotier zum hinteren Pfosten!!", "du hättest hinten bleiben müssen", "das war deine Schuld, ehrlich", "flip zum Halten!", "nicht so früh springen", "Boost sparen!!"], en: ["why did you go for that challenge", "rotate back post!!", "should have stayed back", "that was your fault ngl", "use your flip to save that", "don't jump so early", "save your boost!!"] },
    theyLevel: { de: ["den hättest du demoen müssen", "zu offensiv, sag ich ja"], en: ["should have demo'd him", "too aggressive, told you"] },
    bigDeficit: { de: ["du musst das Spiel langsamer machen", "hör auf doppelt zu committen", "spiel mal sicher"], en: ["you need to slow the game down", "stop double committing", "play it safe for once"] },
    otLoser: { de: ["warum bist du da hoch?", "hinten bleiben in der OT!!"], en: ["why did you go up there?", "stay back in OT!!"] },
    loss: { de: ["verloren an den Kickoffs", "schau dir das Replay an, dann siehst du's", "zu viele Ballchases"], en: ["you lost that on kickoffs", "watch the replay, you'll see", "too much ball chasing"] },
  },
  troll: {
    idle: { de: ["ist das ein Replay?", "{name} spielt mit geschlossenen Augen?", "ich hab Bronze-Freunde, die besser sind 😂", "wann wird's spannend?"], en: ["is this a replay?", "{name} playing with eyes closed?", "my bronze friends are better 😂", "when does it get exciting?"] },
    goalFor: { de: ["Glück", "auch ein blindes Huhn", "der Ball hat ihn getroffen"], en: ["lucky", "even a broken clock", "the ball hit him"] },
    goalAgainst: { de: ["mein kleiner Bruder hält den", "Skill Issue", "Bots be like", "😂😂"], en: ["my little brother saves that", "skill issue", "bots be like", "😂😂"] },
    theyLevel: { de: ["und weg ist die Führung 😂", "typisch"], en: ["and the lead is gone 😂", "classic"] },
    bigDeficit: { de: ["ff go next", "ist das eine Rookie-Lobby?", "Uninstall-Arc", "ich hol Popcorn 🍿"], en: ["ff go next", "is this a rookie lobby?", "uninstall arc", "getting popcorn 🍿"] },
    win: { de: ["die haben dich gewinnen lassen", "gegen Bots ist das leicht"], en: ["they let you win", "easy against bots"] },
    loss: { de: ["hab ich gesagt", "die Bots haben fair gewonnen", "Controller-Diff 😂"], en: ["called it", "the bots won fair and square", "controller diff 😂"] },
    otLoser: { de: ["und tschüss 😂", "das hab ich kommen sehen"], en: ["and bye 😂", "saw that coming"] },
  },
  lurker: {
    idle: { de: ["nur am Lurken 👀", "erstes Mal im Chat, liebe die Streams", "bin noch da, nur leise", "schau seit Monaten zu, endlich mal hallo"], en: ["just lurking 👀", "first time chatting, love the streams", "still here, just quiet", "been watching for months, finally saying hi"] },
    comeback: { de: ["okay dafür musste ich schreiben", "ich lurke nicht mehr, COMEBACK"], en: ["ok this made me type", "i'm done lurking, COMEBACK"] },
    otWinner: { de: ["MUSSTE DAFÜR SCHREIBEN", "okay das war's wert"], en: ["HAD TO TYPE FOR THIS", "ok that was worth it"] },
    seriesWin: { de: ["gg, zurück zum Lurken", "glückwunsch, bin wieder still"], en: ["gg, back to lurking", "congrats, going quiet again"] },
    win: { de: ["gg 👀"], en: ["gg 👀"] },
  },
};

/** a pro or creator in the chat: a hello when they come in, then now and then a word on the game */
const VISIT = {
  arrivePro: {
    de: ["viel Glück heute {name}", "schau kurz rein, mal sehen wie die Form ist", "hab den Clip auf Y gesehen, musste vorbeischauen", "gl im nächsten Spiel", "hoffentlich bist du warm, man sieht sich im nächsten Match", "hi chat, nur kurz da", "{name} spielt sauber, hab ich gehört"],
    en: ["gl today {name}", "dropping in, let's see that form", "saw the clip on Y, had to come watch", "good luck in the next game", "hope you're warmed up, see you in the next match", "hi chat, just here for a bit", "heard {name} is playing clean"],
  },
  arriveCreator: {
    de: ["chat, gebt {name} etwas Liebe", "hi {name}! lurke kurz mit", "das ist mein Wohlfühl-Stream", "komme von meinem Stream, hallo alle", "{name} wir machen irgendwann ein 1v1", "kurz vorbeischauen 👋"],
    en: ["chat, show {name} some love", "hi {name}! lurking for a bit", "this is my comfort stream", "came from my stream, hi everyone", "{name} we're doing a 1v1 one day", "quick drop in 👋"],
  },
  good: {
    de: ["sauber", "das war dreckig", "ok das war gut", "ich mach mir Notizen", "starker Touch", "so spielt man das"],
    en: ["clean", "that was nasty", "ok that was good", "taking notes", "great touch", "that's how you play it"],
  },
  bad: {
    de: ["passiert jedem", "abschütteln", "blöder Abpraller", "weiter, nächster Ball", "nicht drüber nachdenken"],
    en: ["happens to everyone", "shake it off", "unlucky bounce", "next ball, keep going", "don't think about it"],
  },
  idle: {
    de: ["netter Stream hier", "wer kommt mit in den Ranked?", "{name} melde dich mal für Scrims", "chat ist sympathisch hier"],
    en: ["nice stream here", "who's coming to ranked after?", "{name} hit me up for scrims", "chat is nice here"],
  },
};
const VISIT_GOOD = new Set(["goalFor", "goAhead", "equalize", "bigLead", "comeback", "otWinner", "win", "shutout", "seriesWin", "save", "mvp", "hatTrick"]);
const VISIT_BAD = new Set(["goalAgainst", "theyLevel", "bigDeficit", "otLoser", "loss", "seriesLoss"]);
/**
 * The chat spam of a big moment: short tokens many viewers post at once. Unlike sentences they may repeat (that is
 * what spam is); `waveToken` stretches letters, adds "!!!" and caps, or a plain text emote.
 */
const WAVE = {
  hype: {
    de: ["W", "WWWW", "LETS GO", "NEIN WAS", "WAHNSINN", "GGGG", "ALTER", "KRANK", "CLIP IT", "JAAA", "WIE", "HOLY", "NO WAY", "{NAME}"],
    en: ["W", "WWWW", "LETS GO", "NO WAY", "HOLY", "GGGG", "INSANE", "CLIP IT", "YESSS", "WHAT", "OMG", "BRO", "LETS GOOO", "{NAME}"],
  },
  ot: {
    de: ["OVERTIME", "OT!!!", "JETZT", "HERZINFARKT", "GOLDEN GOAL", "COME ON", "LOS LOS LOS"],
    en: ["OVERTIME", "OT!!!", "NOW", "HEART ATTACK", "GOLDEN GOAL", "COME ON", "GO GO GO"],
  },
  sad: {
    de: ["L", "NEIN", "NEEEIN", "unlucky", "vorbei", "pain", "F", "rip", "warum", "nicht so"],
    en: ["L", "NOOO", "NO", "unlucky", "it's over", "pain", "F", "rip", "why", "not like this"],
  },
};
const EMOTES = { hype: [":O", ":D", "<3", "o7", "xD"], ot: [":O", "D:", ">_<"], sad: ["D:", ":(", "o7", "T_T"] };
/** one spam token: stretched letters, caps, "!!!" or an emote (never an emote name of a brand) */
function waveToken(mood, lang, rand, name) {
  const set = WAVE[mood] || WAVE.hype;
  const list = set[langOf(lang)] || set.en;
  let tok = list[Math.floor(rand() * list.length) % list.length].replace("{NAME}", String(name || "GG").toUpperCase());
  const r = rand();
  if (r < 0.3) tok = tok.replace(/([AEIOUWSNGL])(?!.*[AEIOUWSNGL])/i, (m) => m.repeat(2 + Math.floor(rand() * 6)));
  else if (r < 0.5) tok += "!".repeat(1 + Math.floor(rand() * 4));
  else if (r < 0.62) tok = `${tok} ${tok}`;
  else if (r < 0.75) {
    const e = EMOTES[mood] || EMOTES.hype;
    tok = `${tok} ${e[Math.floor(rand() * e.length) % e.length]}`;
  }
  return tok.slice(0, 40);
}

/** the visitor's pack for a moment, or "" when they say nothing to it */
function visitKey(trigger) {
  if (VISIT_GOOD.has(trigger)) return "good";
  if (VISIT_BAD.has(trigger)) return "bad";
  return trigger === "idle" ? "idle" : "";
}

/** what the picker fills in itself: the chatter's words, not the stream's facts */
const SLOTS = {
  place: {
    de: ["Zürich", "Berlin", "Wien", "Hamburg", "München", "Köln", "Bern", "Basel", "Graz", "Leipzig", "Dortmund", "Stuttgart", "Linz", "Luzern", "Bremen", "Dresden", "Frankfurt", "Salzburg", "Innsbruck", "Hannover", "St. Gallen", "Nürnberg"],
    en: ["Toronto", "London", "Manchester", "Texas", "Ohio", "Sydney", "Dublin", "Glasgow", "Chicago", "Seattle", "Melbourne", "Auckland", "Vancouver", "Florida", "Denver", "Leeds", "Cardiff", "Boston", "Phoenix", "Atlanta", "Brisbane", "Montreal"],
  },
  thing: {
    de: ["Sens", "Deadzone", "Kamera-Einstellung", "Controller-Belegung", "Torexplosion", "FOV", "Steuerung", "Ballcam-Taste", "Stiffness"],
    en: ["sens", "deadzone", "camera setting", "controller layout", "goal explosion", "fov", "binding", "ball cam button", "stiffness"],
  },
  car: {
    de: ["Octane", "Dominus", "Breakout", "Merc", "Venom", "Takumi", "Endo", "Paladin", "Mantis", "Road Hog", "Aftershock", "Werewolf", "Hotshot", "Gizmo", "Twinzer", "Masamune", "Peregrine", "Cyclone", "Nimbus", "Komodo"],
    en: ["octane", "dominus", "breakout", "merc", "venom", "takumi", "endo", "paladin", "mantis", "road hog", "aftershock", "werewolf", "hotshot", "gizmo", "twinzer", "masamune", "peregrine", "cyclone", "nimbus", "komodo"],
  },
  mech: {
    de: ["Ceiling Shot", "Flip Reset", "Musty Flick", "Air Dribble", "Wavedash", "Half Flip", "Speedflip", "Double Tap", "Breezi", "Pinch", "Wall Dash", "Zap Dash", "Psycho", "Kuxir Pinch"],
    en: ["ceiling shot", "flip reset", "musty flick", "air dribble", "wavedash", "half flip", "speedflip", "double tap", "breezi", "pinch", "wall dash", "zap dash", "psycho", "kuxir pinch"],
  },
};

/** a start or an end put on a line when its plain form was used already in this stream */
const DECO = {
  de: { pre: ["chat ", "ehrlich ", "alter ", "bro ", "ok ", "leute "], post: [" lol", " haha", "!!", " ngl", " fr", " wirklich"] },
  en: { pre: ["chat ", "honestly ", "bro ", "yo ", "ok ", "guys "], post: [" lol", " lmao", "!!", " ngl", " fr", " for real"] },
};

/** chat names: parts put together (made up for this plugin) */
const NAME_A = ["boost", "flip", "aerial", "ceiling", "demo", "wave", "musty", "turtle", "pinch", "bump", "rotate", "half", "zap", "speed", "dribble", "air", "wall", "goal", "save", "flick", "nova", "pixel", "frosty", "lucky", "salty", "chill", "turbo", "kickoff", "backpost", "redirect", "touch", "orbit", "ember", "neon", "drift", "rocket", "ballcam", "supersonic", "whiff", "reset", "dash", "midboost", "smurf", "plat", "champ", "rookie"];
const NAME_B = ["goblin", "enjoyer", "lord", "king", "queen", "fan", "bot", "andy", "main", "addict", "god", "master", "wizard", "rat", "merchant", "pilot", "hunter", "baron", "guy", "kid", "gamer", "sensei", "legend", "ttv", "rl", "99", "2007", "x", "boi", "panda", "fox", "wolf", "shark", "ninja", "potato", "toast", "noodle", "nugget"];
const FIRST = ["lukas", "jonas", "finn", "leon", "noah", "elias", "max", "timo", "luca", "emma", "mia", "lena", "sofia", "alex", "sam", "jake", "ryan", "tyler", "liam", "ethan", "mateo", "diego", "kenji", "yuki", "omar", "amir", "ivan", "nico", "theo", "jules", "hugo", "nina", "lara", "zoe", "ben", "tom", "felix", "paul", "marco", "sven", "kai", "jan", "moritz", "chris", "dani", "robin", "kevin", "milan"];
const TAIL = ["rl", "plays", "gaming", "flips", "_rl", "_ttv", "boost", "aerials", "gg", "_xd", "lol", "live"];

/** the markers our BakkesMod plugin shows before a name (its font has no badge pictures), most important first */
const BADGES = ["verified", "mod", "vip", "sub"];
const MARK = { verified: "[Verified]", mod: "[Mod]", vip: "[VIP]", sub: "[Sub]" };
/** the one marker for a chatter in Rocket League ("" for none) */
function badgeMark(badges) {
  const list = Array.isArray(badges) ? badges : [];
  const b = BADGES.find((x) => list.includes(x));
  return b ? MARK[b] : "";
}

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
  // ---- about what really happened in the video ({opp}, {score}, {event}, {tech}, {rival}, {club}, {star}, {player}, {rank}, {partner})
  match: {
    de: ["{score} gegen {opp}, was ein Spiel", "{opp} hat danach sicher den Controller weggelegt", "das letzte Tor gegen {opp} 🔥", "war beim Spiel gegen {opp} live dabei, Gänsehaut", "{opp} wird dieses Video hassen 😂", "wie bleibt man gegen {opp} so ruhig?", "{score}, und {opp} hatte keine Chance"],
    en: ["{score} vs {opp}, what a game", "{opp} definitely put the controller down after this", "that last goal against {opp} 🔥", "watched the {opp} game live, goosebumps", "{opp} are going to hate this video 😂", "how do you stay that calm against {opp}?", "{score}, and {opp} never had a chance"],
  },
  matchLoss: {
    de: ["{score} gegen {opp}, tut immer noch weh", "gegen {opp} war mehr drin", "nächstes Mal holt ihr {opp}", "ehrlich, dass du das {opp}-Spiel hochlädst, Respekt"],
    en: ["{score} vs {opp}, still hurts", "there was more in it against {opp}", "you'll get {opp} next time", "respect for uploading the {opp} game honestly"],
  },
  ot: {
    de: ["das Tor in der Verlängerung, ich bin aufgesprungen", "OT-Winner gegen {opp}, schau es zum zehnten Mal", "Verlängerung und dann DAS", "beim Overtime-Tor hat mein ganzes Haus geschrien"],
    en: ["that overtime goal, i jumped out of my chair", "OT winner vs {opp}, watching it for the tenth time", "overtime and then THAT", "my whole house screamed at the overtime goal"],
  },
  star: {
    de: ["gegen {star} so zu spielen ist krank", "{star} schaut sich das sicher auch an", "du hast {star} alt aussehen lassen", "{star} vs {name}, das will ich öfter sehen"],
    en: ["playing like that against {star} is insane", "{star} is watching this too for sure", "you made {star} look slow", "{star} vs {name}, need this more often"],
  },
  title: {
    de: ["{event}-Champion, verdient 🏆", "ich hab beim Finale von {event} geweint", "Gänsehaut, als der Pokal bei {event} hochging", "von {event} redet man noch lange", "wer schaut das nach {event} auch zum fünften Mal?"],
    en: ["{event} champion, deserved 🏆", "i cried at the {event} final", "goosebumps when the {event} trophy went up", "people will talk about {event} for a long time", "who else is rewatching this after {event}?"],
  },
  mvp: {
    de: ["MVP bei {event}, keine Diskussion", "bei {event} warst du überall", "die Saves bei {event} 🧱", "{event} gehörte dir"],
    en: ["MVP at {event}, no debate", "you were everywhere at {event}", "those saves at {event} 🧱", "{event} belonged to you"],
  },
  tech: {
    de: ["endlich klappt der {tech}, danke!", "nach 2 Stunden üben: mein erster {tech}!", "bestes {tech}-Tutorial auf YouTube", "der Trick bei {ts} hat mir den {tech} erklärt", "{tech} im Freeplay geht, im Match nie 😭", "hab den {tech} heute im Ranked geschafft wegen dir"],
    en: ["the {tech} finally works, thanks!", "after 2 hours of practice: my first {tech}!", "best {tech} tutorial on YouTube", "the tip at {ts} made the {tech} click for me", "{tech} works in freeplay, never in a match 😭", "hit the {tech} in ranked today because of you"],
  },
  rival: {
    de: ["{rival} wird das nicht lustig finden 😂", "die Fehde mit {rival} ist der beste Content", "Team {name} gegen {rival}, für immer", "{rival} hat bestimmt schon einen Antwort-Clip", "{rival} liest das mit, ganz sicher"],
    en: ["{rival} won't find this funny 😂", "the feud with {rival} is the best content", "team {name} over {rival}, forever", "{rival} already has a response clip for sure", "{rival} is reading these, guaranteed"],
  },
  roster: {
    de: ["{player} ist so sympathisch", "mehr Videos mit {player} bitte", "wusste gar nicht, dass {player} so lustig ist", "{player} wird unterschätzt"],
    en: ["{player} is so likeable", "more videos with {player} please", "didn't know {player} was this funny", "{player} is underrated"],
  },
  road: {
    de: ["von Free Agent zu {club}, was eine Story", "{club} wäre dumm, dich nicht zu holen", "war schon da, bevor {club} kam", "die Road to Pro ist der beste Content auf dem Kanal"],
    en: ["free agent to {club}, what a story", "{club} would be crazy not to sign you", "was here before {club} came along", "the road to pro is the best content on this channel"],
  },
  roadFail: {
    de: ["{club} wird das bereuen", "nicht aufgeben, der nächste Club kommt", "Kopf hoch, das Probetraining bei {club} war trotzdem stark"],
    en: ["{club} will regret this", "don't give up, the next club is coming", "chin up, the {club} trial was still strong"],
  },
  ranked: {
    de: ["{rank} und trotzdem so sauber", "auf {rank} so zu spielen, unfair", "wann geht's weiter über {rank} hinaus?", "meine Lobbys auf {rank} sehen anders aus 😭"],
    en: ["{rank} and still this clean", "playing like that at {rank} is unfair", "when are we going past {rank}?", "my {rank} lobbies look nothing like this 😭"],
  },
  vlog: {
    de: ["die Atmosphäre bei {event} 😍", "mehr Vlogs von {event} bitte", "wie war das Hotel bei {event}?", "hinter den Kulissen ist das Beste"],
    en: ["the atmosphere at {event} 😍", "more vlogs from {event} please", "how was the hotel at {event}?", "behind the scenes is the best part"],
  },
  // ---- what every video gets on real YouTube ({ts}: a time in the video, {regular}: another regular, {gag}: the channel's running gag)
  timestamp: {
    de: ["{ts} diese Parade 😮", "{ts} wie??", "{ts} hab zurückgespult, immer noch unglaublich", "{ts} die Reaktion 😂", "{ts} der Flick", "wer ist nur für {ts} hier?", "{ts} das gehört in jedes Highlight-Video"],
    en: ["{ts} that save 😮", "{ts} how??", "{ts} rewound it, still unreal", "{ts} the reaction 😂", "{ts} that flick", "who's only here for {ts}?", "{ts} belongs in every highlight reel"],
  },
  first: {
    de: ["Erster!", "erster 🔥", "früh hier 👀", "Benachrichtigung kam, sofort geklickt", "erster Kommentar, endlich"],
    en: ["first!", "first 🔥", "early gang 👀", "got the notification, clicked right away", "first comment, finally"],
  },
  hate: {
    de: ["langweilig", "Clickbait-Titel, wie immer", "ohne dein Team wärst du nichts", "überbewertet", "das soll ein Pro sein? 💀", "mein Bot spielt besser", "Dislike, sorry"],
    en: ["boring", "clickbait title as always", "you'd be nothing without your team", "overrated", "and this is a pro? 💀", "my bot plays better", "dislike, sorry"],
  },
  regular: {
    de: ["der {gag} hat wieder zugeschlagen 😂", "kein Video ohne den {gag}", "wir brauchen eine Compilation vom {gag}", "@{regular} hast du den {gag} gesehen?", "seit Video 1 dabei, der {gag} wird nie alt", "@{regular} wie versprochen, neues Video", "{regular} und ich warten nur auf den {gag}"],
    en: ["the {gag} strikes again 😂", "no video without the {gag}", "we need a {gag} compilation", "@{regular} did you see the {gag}?", "here since video 1, the {gag} never gets old", "@{regular} told you, new video", "{regular} and i are only here for the {gag}"],
  },
  viral: {
    de: ["wer ist noch vom Algorithmus hier?", "YouTube hat mir das fünfmal empfohlen, jetzt schau ich", "aus den Trends hier, Abo dagelassen", "das Video geht ab, verdient", "hab das von einem Freund geschickt bekommen"],
    en: ["who else is here from the algorithm?", "youtube recommended this five times, so here i am", "came from trending, subscribed", "this video is blowing up, deserved", "a friend sent me this"],
  },
  flop: {
    de: ["warum hat das so wenig Aufrufe?", "unterschätztes Video", "der Algorithmus schläft", "das hätte mehr Aufrufe verdient"],
    en: ["why does this have so few views?", "underrated video", "the algorithm is sleeping", "this deserved way more views"],
  },
  collab: {
    de: ["{name} und {partner}, endlich zusammen", "kam von {partner}s Kanal, bin geblieben", "mehr Videos mit {partner} bitte", "die Chemie mit {partner} 😂"],
    en: ["{name} and {partner}, finally together", "came from {partner}'s channel, staying", "more videos with {partner} please", "the chemistry with {partner} 😂"],
  },
};

/** the channel's running gag, the regulars joke about it (always "der …": the German lines are written for it) */
const YT_GAGS = {
  de: ["Kickoff-Fluch", "Pfostenschuss", "Backboard-Moment", "Whiff am Ende", "Torjubel-Tanz", "Boost-Hunger", "Demo-Unfall", "Ballcam-Moment"],
  en: ["kickoff curse", "post shot", "backboard moment", "whiff at the end", "goal celebration dance", "boost hunger", "demo accident", "ball cam moment"],
};

/** the creator's short answers to a comment (videos.js ANSWERS says which fit which comment) */
const YT_ANSWERS = {
  thanks: { de: "Danke dir! 🙏", en: "Thank you! 🙏" },
  more: { de: "Mehr kommt bald 👀", en: "More coming soon 👀" },
  haha: { de: "😂 genau so war's", en: "😂 exactly how it went" },
  next: { de: "Kommt im nächsten Video!", en: "Coming in the next video!" },
  noted: { de: "Fair, nehme ich mit.", en: "Fair, I'll take that on board." },
  clapback: { de: "Sagt einer aus Platin 😂", en: "Says someone stuck in plat 😂" },
};
/** an answer's text: through the translate function main.js passes (ctx.t, every language), else German or English */
function answerText(id, lang, t) {
  const o = YT_ANSWERS[id];
  if (!o) return "";
  return typeof t === "function" ? t(o) : o[langOf(lang)] ?? o.en;
}

/** "de" for German, else English */
const langOf = (lang) => (String(lang || "").startsWith("de") ? "de" : "en");

function fill(text, vars) {
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? String(vars[k]) : m));
}

const holes = (text) => Array.from(String(text).matchAll(/\{(\w+)\}/g), (m) => m[1]);
/** a line can be said when every fact it names is known (slots the picker fills itself always are) */
const usable = (text, vars) => holes(text).every((k) => SLOTS[k] || (vars && vars[k] != null && vars[k] !== ""));
const hasSlots = (text) => holes(text).some((k) => SLOTS[k]);
function fillSlots(text, lang, rand) {
  return String(text).replace(/\{(\w+)\}/g, (m, k) => {
    const list = SLOTS[k] && SLOTS[k][lang];
    return list ? list[Math.floor(rand() * list.length) % list.length] : m;
  });
}

/** what makes two lines the same: the words, without emoji, punctuation and case (the overlay drops emoji too) */
function lineKey(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}\u{20E3}]/gu, "")
    .replace(/[^\p{L}\p{N}:@]+/gu, " ")
    .trim();
}

/**
 * One line for a trigger.
 * Without `used`: not one of the last `recent` (a Set of lines, kept by the caller) when it can help it.
 * With `used` (a Set of line keys for the whole stream): never one said before; "" when every shape is used.
 * @param {object} pack CHAT, COMMENTS or a role's lines
 * @param {string} trigger
 * @param {string} lang
 * @param {() => number} rand
 * @param {{ vars?: object, recent?: Set<string>, used?: Set<string> }} o
 */
function pick(pack, trigger, lang, rand, o = {}) {
  const set = pack && pack[trigger];
  if (!set) return "";
  const L = langOf(lang);
  const list = (set[L] || set.en || []).filter((l) => usable(l, o.vars));
  if (!list.length) return "";
  const { recent, used } = o;
  const taken = (line) => (recent && recent.has(line)) || (used && used.has(lineKey(line)));
  const make = (base) => fill(fillSlots(base, L, rand), o.vars);
  const start = Math.floor(rand() * list.length) % list.length;
  let line = "";
  for (let i = 0; i < list.length && !line; i++) {
    const base = list[(start + i) % list.length];
    // a line with slots gets a few draws: its shapes are many
    for (let k = hasSlots(base) ? 3 : 1; k > 0 && !line; k--) {
      const cand = make(base);
      if (!taken(cand)) line = cand;
    }
  }
  if (!line && used) {
    const d = DECO[L];
    for (let i = 0; i < 16 && !line; i++) {
      const base = make(list[Math.floor(rand() * list.length) % list.length]);
      const pre = rand() < 0.5;
      const part = pre ? d.pre[Math.floor(rand() * d.pre.length) % d.pre.length] : d.post[Math.floor(rand() * d.post.length) % d.post.length];
      const cand = pre ? part + base : base + part;
      if (!taken(cand)) line = cand;
    }
  }
  if (!line) {
    if (used) return "";
    line = make(list[start]);
  }
  if (recent) {
    recent.add(line);
    if (recent.size > 12) recent.delete(recent.values().next().value);
  }
  if (used) used.add(lineKey(line));
  return line;
}

const one = (list, rand) => list[Math.floor(rand() * list.length) % list.length];
/** a chat name: "boostgoblin", "flip_enjoyer42", "lukas2009", "timo_flips" */
function chatName(rand) {
  const r = rand();
  let name;
  if (r < 0.45) {
    const sep = rand() < 0.35 ? "_" : "";
    const n = rand() < 0.3 ? String(Math.floor(rand() * 99) + 1) : "";
    name = `${one(NAME_A, rand)}${sep}${one(NAME_B, rand)}${n}`;
  } else if (r < 0.7) {
    const k = rand();
    const n = k < 0.4 ? String(2000 + Math.floor(rand() * 12)) : k < 0.8 ? String(Math.floor(rand() * 99) + 1).padStart(2, "0") : "";
    name = `${one(FIRST, rand)}${rand() < 0.3 ? "_" : ""}${n}`;
  } else if (r < 0.92) {
    name = `${one(FIRST, rand)}${one(TAIL, rand)}`;
  } else {
    name = `xx${one(NAME_A, rand)}xx`;
  }
  return name.replace(/__+/g, "_").replace(/_+$/, "").slice(0, 24);
}

/**
 * The chat pack for one match, as the BakkesMod plugin gets it: every trigger's lines in one language, the names
 * filled in; lines whose facts are missing and lines with slots are left out. The plugin picks from it on its own.
 */
function chatPack(lang, vars) {
  const out = {};
  for (const k of CHAT_TRIGGERS) {
    const set = CHAT[k];
    if (!set) continue;
    const lines = (set[langOf(lang)] || set.en).filter((l) => usable(l, vars) && !hasSlots(l)).map((l) => fill(l, vars));
    if (lines.length) out[k] = lines;
  }
  return out;
}

/** every chat text of the plugin, for the tests (both languages) */
function allChatTexts() {
  const out = [];
  const add = (set) => {
    for (const l of [...(set.de || []), ...(set.en || [])]) out.push(l);
  };
  for (const pack of [CHAT, VISIT, SLOTS, WAVE, ...Object.values(ROLE_CHAT)]) for (const set of Object.values(pack)) add(set);
  for (const d of Object.values(DECO)) out.push(...d.pre, ...d.post);
  return out;
}

module.exports = {
  CHAT_TRIGGERS,
  CHAT,
  COMMENTS,
  YT_GAGS,
  YT_ANSWERS,
  answerText,
  ROLES,
  ROLE_WEIGHT,
  ROLE_CHAT,
  VISIT,
  SLOTS,
  BADGES,
  MARK,
  GOALS,
  baseOf,
  visitKey,
  badgeMark,
  pick,
  chatName,
  chatPack,
  langOf,
  fill,
  lineKey,
  usable,
  WAVE,
  waveToken,
  allChatTexts,
};
