"use strict";

/**
 * Commentator: the words of the two casters and of the interviews, in German and English. Pure data.
 *
 * Two casters, as on an RLCS broadcast: the play-by-play caster ("pbp") calls what happens, the colour caster
 * ("color") adds what it means (the stakes, the rivalry, the momentum). The German and English lists of a kind are
 * parallel (the same index is the same line), so a line keeps its id in both languages (the anti-repeat memo).
 *
 * Facts a line may hold: {team} (the team the moment is about), {opp} (the other one), {score} (from {team}'s view,
 * "2:1"), {scorer}, {assister}, {player}, {attacker}, {victim}, {left} (seconds on the clock), {clock} (a game time,
 * "2:14"), {event}, {rival}, {star}, {rank}, {user}, {points}. A line whose fact is not known for the moment is
 * left out (a goal without a known scorer never says "{scorer}").
 *
 * The lines avoid verbs that would have to agree with {team}: a team can be a club ("Team Nova"), a player in
 * ranked 1v1 or "your side".
 */

/** caster lines: who says them, [de], [en] */
const CASTER = {
  // ---- play-by-play
  kickoff: {
    who: "pbp",
    de: ["Und los geht's!", "Kickoff, wir sind unterwegs.", "{team} gegen {opp}, der Ball ist frei.", "Anstoss! Mal sehen, wer zuerst zuschlägt.", "Hier ist der Kickoff, und das Spiel läuft.", "Die Uhr läuft, {team} gegen {opp}."],
    en: ["And we're under way!", "Kickoff, here we go.", "{team} against {opp}, the ball is live.", "There's the kickoff! Who strikes first?", "Here's the kickoff, and we're playing.", "The clock is running, {team} against {opp}."],
  },
  kickoffBig: {
    who: "pbp",
    de: ["Das ist es. {team} gegen {opp}, und es geht um alles.", "Alles auf diese fünf Minuten. Kickoff!", "Die Halle steht, und das Spiel beginnt.", "{event}, der grosse Moment. Los geht's!", "Tief durchatmen, und Kickoff!"],
    en: ["This is it. {team} against {opp}, and everything is on the line.", "Everything on these five minutes. Kickoff!", "The arena is on its feet, and we begin.", "{event}, the big moment. Here we go!", "Deep breath, and kickoff!"],
  },
  opener: {
    who: "pbp",
    de: ["Führung für {team}!", "Das erste Tor geht an {team}!", "Der Bann ist gebrochen, {score} für {team}.", "{scorer} eröffnet für {team}!", "Erster Treffer, {scorer}! {team} vorne.", "Und da ist es, das 1:0 für {team}!"],
    en: ["Lead for {team}!", "The first goal goes to {team}!", "The deadlock is broken, {score} to {team}.", "{scorer} opens it up for {team}!", "First blood, {scorer}! {team} in front.", "And there it is, the opener for {team}!"],
  },
  goal: {
    who: "pbp",
    de: ["Tor für {team}, {score}!", "Wieder zappelt der Ball im Netz, {score} für {team}.", "{scorer} trifft, {score}!", "Was für ein Abschluss von {scorer}!", "Das nächste Tor für {team}, {score}.", "Eiskalt! {score} für {team}.", "Und drin ist er! {score}."],
    en: ["Goal for {team}, {score}!", "The net bulges again, {score} to {team}.", "{scorer} scores, {score}!", "What a finish from {scorer}!", "Another one for {team}, {score}.", "Ice cold! {score} to {team}.", "And it's in! {score}."],
  },
  goAhead: {
    who: "pbp",
    de: ["Und {team} wieder vorne, {score}!", "Die Führung ist zurück für {team}!", "{team} mit der Antwort, {score}.", "{scorer} bringt {team} wieder in Front!", "Wieder Führung, {score} für {team}!"],
    en: ["And {team} back in front, {score}!", "The lead is back for {team}!", "{team} with the answer, {score}.", "{scorer} puts {team} back ahead!", "Ahead again, {score} to {team}!"],
  },
  equalizer: {
    who: "pbp",
    de: ["Ausgleich! {score}.", "Ausgleich durch {team}, alles wieder offen!", "Und das ist der Ausgleich, {score}!", "{scorer} mit dem Ausgleich!", "Gleichstand, {score}, wir haben ein Spiel!"],
    en: ["Level! {score}.", "Equaliser for {team}, it's wide open!", "And that's the equaliser, {score}!", "{scorer} with the equaliser!", "All square, {score}, we've got a game!"],
  },
  lateEqualizer: {
    who: "pbp",
    de: ["SPÄT, ABER WIE! Ausgleich in der Schlussminute!", "Ein später Ausgleich für {team}, {score}!", "Mit {left} Sekunden auf der Uhr: Ausgleich!", "{scorer} rettet {team} in letzter Minute!"],
    en: ["LATE DRAMA! Level in the final minute!", "A late equaliser for {team}, {score}!", "With {left} seconds on the clock: level!", "{scorer} rescues {team} at the death!"],
  },
  comeback: {
    who: "pbp",
    de: ["Was für ein Comeback! Zwei Tore zurück und jetzt {score}!", "Abgeschrieben? Nicht {team}! {score}!", "Die Aufholjagd ist komplett, {score}!", "Von hinten zurück, {team} ist wieder da!"],
    en: ["What a comeback! Two goals down and now {score}!", "Written off? Not {team}! {score}!", "The comeback is complete, {score}!", "Back from behind, {team} are alive!"],
  },
  bigLead: {
    who: "pbp",
    de: ["{score}, das wird eine lange Nacht für {opp}.", "{team} im Rausch, {score}!", "Das ist eine Machtdemonstration, {score}.", "Für {opp} wird es jetzt ganz schwer, {score}.", "Einbahnstrasse, {score} für {team}."],
    en: ["{score}, it's going to be a long night for {opp}.", "{team} on a roll, {score}!", "That is a statement, {score}.", "It's looking grim for {opp} now, {score}.", "One-way traffic, {score} to {team}."],
  },
  consolation: {
    who: "pbp",
    de: ["Ein Lebenszeichen von {team}, {score}.", "Ergebniskorrektur durch {team}, {score}.", "Immerhin, {team} ist auf der Anzeigetafel, {score}."],
    en: ["A sign of life from {team}, {score}.", "A consolation for {team}, {score}.", "At least {team} are on the board, {score}."],
  },
  lateWinner: {
    who: "pbp",
    de: ["In den letzten Sekunden! Führung für {team}, {score}!", "Das könnte der Sieg sein, {score} mit {left} Sekunden zu spielen!", "{scorer} schlägt spät zu, {score}!"],
    en: ["In the dying seconds! {team} lead {score}!", "That could be the winner, {score} with {left} seconds to play!", "{scorer} strikes late, {score}!"],
  },
  otWinner: {
    who: "pbp",
    de: ["OVERTIME-SIEGER! Das Spiel geht an {team}!", "Golden Goal! {scorer} beendet es!", "Es ist vorbei! Die Verlängerung geht an {team}!", "Ein Tor, und alles ist entschieden: {team}!", "Schluss in der Verlängerung, {score} für {team}!"],
    en: ["OVERTIME WINNER! It goes to {team}!", "Golden goal! {scorer} ends it!", "It's over! Overtime goes to {team}!", "One goal, and it's all decided: {team}!", "Done in overtime, {score} to {team}!"],
  },
  save: {
    who: "pbp",
    de: ["Gehalten!", "Grosse Parade von {player}!", "Nicht vorbei an {player}!", "Und der Ball wird geklärt, starke Parade.", "{player} macht die Tür zu."],
    en: ["Saved!", "Big save from {player}!", "You won't get past {player}!", "And it's cleared, strong save.", "{player} shuts the door."],
  },
  epicSave: {
    who: "pbp",
    de: ["WAS FÜR EINE PARADE von {player}!", "Unglaublich, wie hat {player} den noch erwischt?", "Die Parade des Spiels, keine Frage!", "Das war schon drin, und {player} holt ihn raus!"],
    en: ["WHAT A SAVE from {player}!", "Unbelievable, how did {player} get to that?", "Save of the match, no question!", "That was in, and {player} pulls it out!"],
  },
  demo: {
    who: "pbp",
    de: ["Und {victim} wird abgeräumt!", "Demo von {attacker}!", "Boom, da fliegt einer!", "{attacker} räumt auf!", "{attacker} nimmt {victim} aus dem Spiel."],
    en: ["And {victim} gets taken out!", "Demo from {attacker}!", "Boom, there goes one!", "{attacker} cleaning house!", "{attacker} takes {victim} out of the play."],
  },
  overtime: {
    who: "pbp",
    de: ["Wir gehen in die Verlängerung!", "Overtime! Das nächste Tor entscheidet.", "{score} nach fünf Minuten, also: Golden Goal!", "Mehr Drama geht nicht, Verlängerung!"],
    en: ["We're going to overtime!", "Overtime! Next goal wins.", "{score} after regulation, so: golden goal!", "It doesn't get more dramatic, overtime!"],
  },
  last30: {
    who: "pbp",
    de: ["Noch 30 Sekunden!", "Die letzte halbe Minute läuft, {score}.", "30 Sekunden, kommt da noch was?", "Die Uhr ist jetzt der grösste Gegner."],
    en: ["30 seconds left!", "The last half minute, {score}.", "30 seconds, is there one more twist?", "The clock is the biggest opponent now."],
  },
  fullTime: {
    who: "pbp",
    de: ["Schluss! Der Sieg geht an {team}, {score}.", "Null auf der Uhr: Sieg für {team}, {score}.", "Verdienter Sieg für {team}, {score}.", "Das war's, {score} für {team}."],
    en: ["That's full time! The win goes to {team}, {score}.", "Zero on the clock: a win for {team}, {score}.", "A deserved win for {team}, {score}.", "That's it, {score} to {team}."],
  },
  shutout: {
    who: "pbp",
    de: ["Zu null! {opp} ohne einen einzigen Treffer.", "Clean Sheet für {team}, {score}.", "Keine Chance für {opp}, {score}."],
    en: ["A shutout! Not a single goal for {opp}.", "Clean sheet for {team}, {score}.", "No way through for {opp}, {score}."],
  },
  comebackWin: {
    who: "pbp",
    de: ["Was für eine Wende! Sieg nach Rückstand für {team}.", "Von hinten gekommen und gewonnen: {team}!", "Das Comeback wird belohnt, {score} für {team}!"],
    en: ["What a turnaround! A win from behind for {team}.", "Came from behind and won it: {team}!", "The comeback pays off, {score} to {team}!"],
  },
  title: {
    who: "pbp",
    de: ["DER TITEL GEHT AN {team}!", "{event}-Champion: {team}!", "Geschafft! {event} gehört {team}!", "Pokal für {team}! Was für ein Finale!"],
    en: ["THE TITLE GOES TO {team}!", "{event} champions: {team}!", "They've done it! {event} belongs to {team}!", "Silverware for {team}! What a final!"],
  },
  // ---- colour: what it means
  assist: {
    who: "color",
    de: ["Starke Vorlage von {assister}.", "Und {assister} hat das wunderbar vorbereitet.", "Schau dir den Pass von {assister} an!"],
    en: ["Great setup from {assister}.", "And {assister} set that up beautifully.", "Look at that pass from {assister}!"],
  },
  final: {
    who: "color",
    de: ["Ein Finale, mehr muss man nicht sagen.", "Hier wird Geschichte geschrieben, so oder so.", "Im Finale zählt nur das Hier und Jetzt.", "Wer heute die Nerven behält, hebt den Pokal."],
    en: ["A final, need I say more.", "History gets written here, one way or the other.", "In a final only the here and now counts.", "Whoever keeps their nerve tonight lifts the trophy."],
  },
  playoff: {
    who: "color",
    de: ["Playoffs: ab jetzt ist jeder Fehler teuer.", "K.-o.-Spiel, da gibt es kein Morgen.", "In den Playoffs zeigt sich, wer wirklich da ist."],
    en: ["Playoffs: every mistake is expensive now.", "Knockout, there's no tomorrow.", "Playoffs show you who really shows up."],
  },
  decider: {
    who: "color",
    de: ["Entscheidungsspiel! Alles oder nichts.", "Die Serie steht auf Messers Schneide, ein Spiel entscheidet.", "Ein Spiel für die ganze Serie, mehr Druck geht nicht."],
    en: ["A decider! All or nothing.", "The series is on a knife's edge, one game decides it.", "One game for the whole series, it doesn't get tighter."],
  },
  seriesPoint: {
    who: "color",
    de: ["Ein Sieg fehlt {team} noch zur Serie.", "Matchpunkt für {team} in dieser Serie."],
    en: ["One more win and the series goes to {team}.", "Series point for {team}."],
  },
  worlds: {
    who: "color",
    de: ["{event}, die grösste Bühne, die es gibt.", "Auf diesem Level gibt es keine leichten Spiele.", "Die ganze Szene schaut heute zu."],
    en: ["{event}, the biggest stage there is.", "At this level there are no easy games.", "The whole scene is watching today."],
  },
  major: {
    who: "color",
    de: ["{event}: hier wollen alle hin.", "Ein Major-Spiel, und man sieht die Anspannung.", "Auf einem Major zählt jeder Touch."],
    en: ["{event}: everyone wants to be here.", "A major game, and you can see the tension.", "At a major every touch counts."],
  },
  rival: {
    who: "color",
    de: ["{user} gegen {rival}, da ist eine Rechnung offen.", "{user} und {rival} mögen sich nicht, das sieht man.", "Ein Rivalenduell, da zählt jeder Zweikampf doppelt.", "Wenn {rival} auf dem Platz steht, spielt {user} anders."],
    en: ["{user} against {rival}, there's a score to settle.", "{user} and {rival} don't like each other, you can tell.", "A rivalry game, every challenge counts double.", "When {rival} is on the pitch, {user} plays differently."],
  },
  star: {
    who: "color",
    de: ["Alle Augen auf {star}, so jemand entscheidet Spiele allein.", "{star} auf der anderen Seite, das ist eine echte Prüfung.", "Gegen {star} darfst du dir keinen Fehler erlauben."],
    en: ["All eyes on {star}, someone like that wins games alone.", "{star} on the other side, that's a real test.", "Against {star} you can't afford a single mistake."],
  },
  rankUp: {
    who: "color",
    de: ["Für {user} geht es hier um den nächsten Rang.", "Ein Sieg, und {user} könnte aufsteigen. Druck pur.", "Ganz oben in {rank}, der Aufstieg ist zum Greifen nah."],
    en: ["For {user} this one is about the next rank.", "One win and {user} could rank up. Pure pressure.", "Top of {rank}, the next rank is right there."],
  },
  ranked: {
    who: "color",
    de: ["Ranked auf {rank}, da schenkt einem niemand was.", "Eine {rank}-Lobby, mal sehen, wer hier hingehört.", "Solide Lobby auf {rank}, das wird spannend."],
    en: ["Ranked at {rank}, nobody gives you anything.", "A {rank} lobby, let's see who belongs here.", "A solid {rank} lobby, this should be good."],
  },
  showmatch: {
    who: "color",
    de: ["Ein Showmatch, aber glaubt mir, das ist persönlich.", "Hier geht es um Stolz, nicht um Punkte.", "Die ganze Timeline hat auf dieses Spiel gewartet."],
    en: ["A showmatch, but trust me, it's personal.", "This one's about pride, not points.", "The whole timeline has been waiting for this one."],
  },
  trial: {
    who: "color",
    de: ["Ein Probetraining: die Scouts schauen jeden Touch an.", "Für {user} geht es heute um einen Vertrag.", "Ein gutes Spiel, und das Leben von {user} ändert sich."],
    en: ["A trial: the scouts watch every touch.", "For {user} there's a contract on the line today.", "One good game, and life changes for {user}."],
  },
  afterGoal: {
    who: "color",
    de: ["Das hat sich angekündigt, der Druck war riesig.", "Sauber herausgespielt, da stimmte die Rotation.", "Da stand hinten keiner, und das wird bestraft.", "So einfach kann Rocket League sein.", "Den muss man erst mal so treffen.", "Der Boost-Vorteil hat sich ausgezahlt."],
    en: ["That was coming, the pressure was huge.", "Lovely build-up, the rotation was spot on.", "Nobody at the back, and that gets punished.", "Rocket League can be that simple.", "You've got to hit that one just right.", "The boost advantage paid off there."],
  },
  momentum: {
    who: "color",
    de: ["Das Momentum liegt jetzt klar bei {team}.", "{opp} braucht jetzt eine Antwort.", "Man spürt, wie das Spiel kippt."],
    en: ["The momentum is clearly with {team} now.", "{opp} need an answer now.", "You can feel this game turning."],
  },
  tense: {
    who: "color",
    de: ["Hier entscheidet ein einziger Fehler.", "Keiner will jetzt den einen Fehler machen.", "Wer jetzt zuerst blinzelt, verliert."],
    en: ["One mistake decides this.", "Nobody wants to make the one mistake now.", "Whoever blinks first loses this."],
  },
  afterEnd: {
    who: "color",
    de: ["Am Ende einfach einen Tick besser: {team}.", "Kopf hoch für {opp}, das war kein schlechtes Spiel.", "Das war Rocket League vom Feinsten."],
    en: ["In the end just a touch better: {team}.", "Heads up for {opp}, that wasn't a bad game.", "That was Rocket League at its finest."],
  },
  // ---- the casters' recap after the match (the goals from the match report)
  recapGoal: {
    who: "pbp",
    de: ["{clock}: Tor für {team}, {score}.", "{clock}: {team} mit dem Treffer zum {score}.", "{clock}: und wieder {team}, {score}.", "Nach {clock}: {score} für {team}.", "{clock} gespielt, und {team} trifft zum {score}.", "{clock}: der Ball liegt im Netz, {score} für {team}."],
    en: ["{clock}: goal for {team}, {score}.", "{clock}: {team} with the goal for {score}.", "{clock}: {team} again, {score}.", "After {clock}: {score} to {team}.", "{clock} played, and {team} make it {score}.", "{clock}: in the net, {score} to {team}."],
  },
  recapOt: {
    who: "pbp",
    de: ["In der Verlängerung, nach {clock}: {team} mit dem Siegtor.", "Golden Goal nach {clock} Verlängerung, {team} jubelt."],
    en: ["In overtime, after {clock}: {team} with the winner.", "Golden goal {clock} into overtime, {team} celebrate."],
  },
  recapMvp: {
    who: "color",
    de: ["Spieler des Spiels: {player} mit {points} Punkten.", "Der Beste auf dem Platz heute: {player}.", "Mein Spieler des Spiels? {player}, ganz klar."],
    en: ["Player of the match: {player} with {points} points.", "Best on the pitch today: {player}.", "My player of the match? {player}, easily."],
  },
  recapGame: {
    who: "pbp",
    de: ["Spiel {game}: {score} für {team}.", "Spiel {game} geht {score} an {team}.", "Spiel {game} an {team}, {score}.", "{team} holt Spiel {game}, {score}."],
    en: ["Game {game}: {score} to {team}.", "Game {game} goes {score} to {team}.", "Game {game} to {team}, {score}.", "{team} take game {game}, {score}."],
  },
  recapGameOt: {
    who: "pbp",
    de: ["Spiel {game}: {score} für {team}, in der Verlängerung!", "Spiel {game} braucht die Verlängerung, {team} gewinnt {score}."],
    en: ["Game {game}: {score} to {team}, in overtime!", "Game {game} needs overtime, {team} take it {score}."],
  },
};

/**
 * The interviews: questions by context. Each has three answers: humble, confident, cocky (the same order in both
 * languages). who: "player" (player career) or "coach" (manager career). Facts as in the caster lines.
 */
const QUESTIONS = {
  player: {
    win: {
      de: ["Glückwunsch zum Sieg gegen {opp}! Was hat heute den Unterschied gemacht?", ["Das Team. Jeder hat für den anderen gearbeitet.", "Wir hatten einen Plan und haben ihn durchgezogen.", "Ehrlich? Ich. Wenn ich so spiele, schlägt uns keiner."]],
      en: ["Congratulations on the win against {opp}! What made the difference today?", ["The team. Everyone worked for each other.", "We had a plan and we stuck to it.", "Honestly? Me. When I play like that, nobody beats us."]],
    },
    close: {
      de: ["{score}, das war knapp. Wie fühlt sich das an?", ["Erleichterung. {opp} hat uns alles abverlangt.", "Knapp, aber wir wussten, dass wir es schaffen.", "Knapp? Wir haben mit ihnen gespielt."]],
      en: ["{score}, that was tight. How does it feel?", ["Relief. {opp} pushed us all the way.", "Tight, but we knew we'd get it done.", "Tight? We were toying with them."]],
    },
    title: {
      de: ["Ihr habt {event} gewonnen! Was geht dir gerade durch den Kopf?", ["Ich kann es kaum glauben. Danke an alle, die an uns geglaubt haben.", "Dafür haben wir das ganze Jahr gearbeitet. Verdient.", "Das ist erst der Anfang. Gewöhnt euch dran."]],
      en: ["You've won {event}! What's going through your head right now?", ["I can hardly believe it. Thanks to everyone who believed in us.", "We worked all year for this. Deserved.", "This is just the start. Get used to it."]],
    },
    ot: {
      de: ["Entschieden in der Verlängerung. Wie behält man da die Nerven?", ["Mit viel Glück, ehrlich gesagt.", "Wir bleiben ruhig, das trainieren wir.", "Nerven? Ich wusste, dass ich das Tor mache."]],
      en: ["Decided in overtime. How do you keep your nerve?", ["With a lot of luck, to be honest.", "We stay calm, we train for that.", "Nerve? I knew I'd score that goal."]],
    },
    comeback: {
      de: ["Ihr lagt hinten und habt es gedreht. Was hat euch zurückgebracht?", ["Wir haben einfach nicht aufgegeben, die Fans haben uns getragen.", "Wir wussten, dass unsere Chancen kommen.", "Rückstand ist für uns nur Aufwärmen."]],
      en: ["You were behind and turned it around. What brought you back?", ["We just didn't give up, the fans carried us.", "We knew our chances would come.", "Being behind is just a warm-up for us."]],
    },
    best: {
      de: ["Du warst heute der beste Spieler auf dem Platz. Wie hast du das erlebt?", ["Ich hatte einfach gute Mitspieler, die mich gut aussehen lassen.", "Ich habe mich gut gefühlt, die Arbeit im Training zahlt sich aus.", "Wie immer. Das ist mein Normalniveau."]],
      en: ["You were the best player on the pitch today. How did it feel?", ["I just had great team-mates who made me look good.", "I felt good, the work in training is paying off.", "Same as always. That's my normal level."]],
    },
    rival: {
      de: ["Gegen {rival} ist es immer etwas Besonderes. Ein Wort dazu?", ["Respekt an {rival}, das ist ein starker Spieler.", "Ich spiele gern gegen die Besten, und heute habe ich gewonnen.", "{rival} sollte sich langsam an das Verlieren gewöhnen."]],
      en: ["Against {rival} it's always special. A word on that?", ["Respect to {rival}, that's a strong player.", "I like playing the best, and today I won.", "{rival} should get used to losing by now."]],
    },
    star: {
      de: ["{star} stand auf der anderen Seite. Wie war das Duell?", ["Es ist eine Ehre, gegen {star} zu spielen.", "Ein gutes Duell, und ich habe gezeigt, dass ich mithalten kann.", "Ich dachte, {star} wäre besser."]],
      en: ["{star} was on the other side. How was the duel?", ["It's an honour to play against {star}.", "A good duel, and I showed I can keep up.", "I thought {star} would be better."]],
    },
    next: {
      de: ["Wie weit kann es für euch noch gehen?", ["Wir nehmen Spiel für Spiel.", "Wir wollen ganz nach oben, und wir haben das Zeug dazu.", "Bis zum Pokal. Alles andere wäre eine Enttäuschung."]],
      en: ["How far can you go from here?", ["We take it one game at a time.", "We want to go all the way, and we have what it takes.", "To the trophy. Anything else would be a letdown."]],
    },
    fans: {
      de: ["Die Fans waren heute laut. Ein Wort an sie?", ["Danke, ohne euch geht das nicht.", "Ihr habt uns gepusht, und wir haben geliefert.", "Gewöhnt euch an Siege, es kommen noch viele."]],
      en: ["The fans were loud today. A word for them?", ["Thank you, we can't do it without you.", "You pushed us, and we delivered.", "Get used to winning, there's plenty more coming."]],
    },
    loss: {
      de: ["Heute hat es nicht gereicht. Was nimmst du mit?", ["{opp} war heute besser, Glückwunsch an sie.", "Wir lernen daraus und kommen stärker zurück.", "Wir haben uns selbst geschlagen, nicht {opp}."]],
      en: ["It wasn't enough today. What do you take from it?", ["{opp} were better today, congratulations to them.", "We'll learn from it and come back stronger.", "We beat ourselves, not {opp}."]],
    },
    lossBig: {
      de: ["{score}, eine deutliche Niederlage. Was ist schiefgelaufen?", ["Fast alles. Das geht auf uns, die Fans verdienen mehr.", "Ein schlechter Tag, das passiert. Wir analysieren das.", "Ein Ausrutscher. Nächstes Mal sieht das anders aus, versprochen."]],
      en: ["{score}, a heavy defeat. What went wrong?", ["Almost everything. That's on us, the fans deserve better.", "A bad day, it happens. We'll look at it.", "A blip. Next time it looks different, I promise."]],
    },
  },
  coach: {
    win: {
      de: ["Coach, ein Sieg gegen {opp}. Was hat heute funktioniert?", ["Die Spieler haben das gemacht, nicht ich.", "Unser Plan ist voll aufgegangen.", "Ich habe {opp} durchschaut, bevor das Spiel begann."]],
      en: ["Coach, a win against {opp}. What worked today?", ["The players did that, not me.", "Our plan worked perfectly.", "I had {opp} figured out before the game started."]],
    },
    title: {
      de: ["Coach, {event} gehört euch. Was bedeutet dir das?", ["Alles. Danke an die Spieler und den ganzen Staff.", "Das ist der Lohn für die Arbeit der ganzen Saison.", "Das war mein Plan von Tag eins an. Keine Überraschung."]],
      en: ["Coach, {event} is yours. What does it mean to you?", ["Everything. Thanks to the players and the whole staff.", "It's the reward for a whole season of work.", "That was my plan from day one. No surprise."]],
    },
    close: {
      de: ["{score}, ein enges Spiel. Wie hast du das von der Seite erlebt?", ["Puls auf 200. Ich bin stolz auf das Team.", "Eng, aber wir hatten es im Griff.", "Ich war nie nervös. Das Ergebnis war klar."]],
      en: ["{score}, a close game. How was it from the sideline?", ["Heart rate at 200. I'm proud of the team.", "Close, but we had it under control.", "I was never nervous. The result was clear."]],
    },
    ot: {
      de: ["Verlängerung! Was sagt man den Spielern in so einem Moment?", ["Atmen, Spass haben, füreinander spielen.", "Haltet die Struktur, dann kommt die Chance.", "Gar nichts. Ich wusste, dass wir gewinnen."]],
      en: ["Overtime! What do you tell the players at a moment like that?", ["Breathe, have fun, play for each other.", "Keep the structure and the chance will come.", "Nothing. I knew we'd win."]],
    },
    players: {
      de: ["Ein Wort zu deinen Spielern?", ["Ich habe das Glück, mit ihnen zu arbeiten.", "Sie haben genau das umgesetzt, was wir trainiert haben.", "Sie spielen so gut, weil ich sie so gut mache."]],
      en: ["A word on your players?", ["I'm lucky to work with them.", "They did exactly what we trained.", "They play this well because I make them this good."]],
    },
    next: {
      de: ["Was ist das Ziel für den Rest der Saison?", ["Weiter lernen und besser werden.", "Wir wollen um Titel spielen, und das können wir.", "Alles gewinnen. Alles andere interessiert mich nicht."]],
      en: ["What's the goal for the rest of the season?", ["Keep learning and getting better.", "We want to compete for titles, and we can.", "Win everything. Nothing else interests me."]],
    },
    loss: {
      de: ["Coach, heute hat es nicht gereicht. Deine Analyse?", ["Das geht auf mich. Ich muss die Spieler besser vorbereiten.", "{opp} war heute besser. Wir arbeiten daran.", "Die Spieler haben den Plan nicht umgesetzt."]],
      en: ["Coach, it wasn't enough today. Your analysis?", ["That's on me. I have to prepare the players better.", "{opp} were better today. We'll work on it.", "The players didn't follow the plan."]],
    },
    lossBig: {
      de: ["{score}, eine bittere Niederlage. Wie geht es jetzt weiter?", ["Wir halten zusammen, gerade jetzt.", "Wir schauen es uns an und machen es besser.", "Ein paar Spieler müssen sich jetzt fragen, ob sie hierher gehören."]],
      en: ["{score}, a bitter defeat. What now?", ["We stick together, now more than ever.", "We'll look at it and do better.", "A few players need to ask themselves whether they belong here."]],
    },
  },
};

/** who asks: the interviewer's line before the first question (by kind of match) */
const INTRO = {
  big: { de: ["Wir sind live auf der Bühne nach diesem grossen Spiel.", "Direkt nach dem Spiel, auf der Bühne:"], en: ["We're live on stage after that big game.", "Straight after the game, on stage:"] },
  normal: { de: ["Kurz nach dem Spiel, ein paar Fragen:", "Ein paar Worte nach dem Spiel?"], en: ["Right after the game, a few questions:", "A few words after the game?"] },
};

/** the reactions on Y to an interview (the fans quote the answer); {name}: who spoke, {quote}: the line */
const REACTIONS = {
  humble: { de: ["Sympathisch wie immer, {name} 👏 «{quote}»", "So redet ein Profi. «{quote}» – {name}"], en: ["Classy as always, {name} 👏 \"{quote}\"", "That's how a pro talks. \"{quote}\" – {name}"] },
  confident: { de: ["{name} nach dem Spiel: «{quote}» Stark.", "Selbstbewusst, aber verdient. «{quote}» – {name}"], en: ["{name} after the game: \"{quote}\" Strong.", "Confident, but earned. \"{quote}\" – {name}"] },
  cocky: { de: ["Hat {name} das gerade wirklich gesagt? «{quote}» 😳", "«{quote}» – {name}. Das wird Ärger geben 🍿", "Arrogant oder ehrlich? {name}: «{quote}»"], en: ["Did {name} really just say that? \"{quote}\" 😳", "\"{quote}\" – {name}. That's going to cause trouble 🍿", "Arrogant or honest? {name}: \"{quote}\""] },
};
/** the fan accounts that react (made up for this plugin) */
const FANS = ["rlcs_stage_talk", "kickoff_kollektiv", "boostpad_news", "aerial_daily", "backpost_takes"];

module.exports = { CASTER, QUESTIONS, INTRO, REACTIONS, FANS };
