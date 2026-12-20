"use strict";

/**
 * Friends & messages: every text of the conversations, German and English.
 *
 *   SAY     what the user can write: a short label for the button, what it does (hint) and the message itself
 *   ANSWER  how he answers, by what was said and how it went (warm, neutral, cold, yes, no ...)
 *   WRITE   what a player writes on his own (an invite, congratulations, a jab ...)
 *
 * A message keeps its key and the number of its variant, never the text: it shows in the language the game has now.
 * Placeholders: {name} (him), {me} (the user), {mode} ("2v2"), {bo} ("Bo3"), {day} (a weekday), {club}, {opp}.
 * German here is Swiss: "ss", never the sharp s.
 */
const L = (de, en) => ({ de, en });

/** what the user can write (the order is the order of the list) */
const SAY = {
  // answers to what he wrote last
  "re.thanks": { label: L("Danke!", "Thanks!"), hint: L("Bedank dich", "Say thanks"), text: L(["Danke dir! Bedeutet mir viel.", "Merci, ehrlich! 🙏", "Danke, das tut gut.", "Danke! Freut mich echt.", "Merci dir, das motiviert."], ["Thank you! Means a lot.", "Thanks, honestly! 🙏", "Thanks, that helps.", "Thanks! Really glad.", "Thank you, that's motivating."]) },
  "re.yes": { label: L("Auf jeden Fall", "Absolutely"), hint: L("Zeig, dass du bereit bist", "Show you are ready"), text: L(["Auf jeden Fall. Wir holen das heute.", "Bin bereit. Let's go!", "Bin voll da. Holen wir uns das.", "Fokus an. Bis gleich!"], ["Absolutely. We take this today.", "Ready. Let's go!", "Fully on it. Let's take it.", "Focus on. See you soon!"]) },
  "re.calm": { label: L("Ruhig bleiben", "Stay calm"), hint: L("Nicht darauf einsteigen", "Don't bite"), text: L(["Wir sehen uns im Spiel.", "Lass uns das im Spiel klären.", "Das Spiel entscheidet.", "Wir reden auf dem Feld."], ["See you in game.", "Let's settle it in game.", "The game will decide.", "We'll talk on the pitch."]) },
  "re.hello": { label: L("Antworten", "Answer"), hint: L("Freundlich zurückschreiben", "Write back"), text: L(["Alles gut, danke! Und bei dir?", "Läuft bei mir. Bei dir alles klar?", "Hey! Alles gut hier. Was machst du so?", "Danke der Nachfrage! Bei mir läuft's."], ["All good, thanks! And you?", "Going well. All good with you?", "Hey! All good here. What are you up to?", "Thanks for asking! Going well here."]) },
  // the user starts something
  smalltalk: { label: L("Wie läuft's?", "How's it going?"), hint: L("Locker plaudern", "Small talk"), text: L(["Hey, alles gut bei dir?", "Na, wie läuft's bei dir gerade?", "Was geht? Lange nichts gehört.", "Alles fit bei dir?", "Wie war deine Woche?"], ["Hey, all good with you?", "How's it going for you lately?", "What's up? Haven't heard from you in a while.", "All good on your side?", "How was your week?"]) },
  gg: { label: L("GG", "GG"), hint: L("Nach eurem letzten Spiel", "After your last game"), text: L(["GG von neulich. Starke Leistung.", "GG! Das war ein gutes Spiel.", "GG, war ein starkes Match.", "GG! Hat Spass gemacht gegen dich."], ["GG the other day. Strong game.", "GG! That was a good one.", "GG, that was a strong match.", "GG! Fun playing against you."]) },
  congrats: { label: L("Glückwunsch", "Congrats"), hint: L("Sein Team hat gewonnen", "His team won"), text: L(["Glückwunsch zum Sieg gegen {opp}! Verdient.", "Starke Serie gegen {opp}, Glückwunsch!", "Glückwunsch! {opp} hatte keine Chance.", "Starker Sieg gegen {opp}!"], ["Congrats on the win over {opp}! Deserved.", "Strong series against {opp}, congrats!", "Congrats! {opp} had no chance.", "Strong win over {opp}!"]) },
  chin: { label: L("Kopf hoch", "Chin up"), hint: L("Sein Team hat verloren", "His team lost"), text: L(["Kopf hoch nach {opp}. Ihr holt das nächste.", "Bitter gegen {opp}. Ihr kommt zurück.", "Gegen {opp} lief's nicht. Kopf hoch!", "Abhaken nach {opp}. Ihr seid besser."], ["Chin up after {opp}. You'll get the next one.", "Tough one against {opp}. You'll bounce back.", "It didn't go your way against {opp}. Chin up!", "Put {opp} behind you. You're better."]) },
  thanks: { label: L("Danke für den Support", "Thanks for the support"), hint: L("Er folgt dir", "He follows you"), text: L(["Danke für den Support, das bedeutet mir echt viel.", "Hab gesehen, dass du mir folgst. Danke dir!", "Danke, dass du mir folgst!", "Merci für den Support!"], ["Thanks for the support, really means a lot.", "Saw you follow me. Thank you!", "Thanks for following me!", "Cheers for the support!"]) },
  duo: { label: L("Lust auf 2s?", "Up for 2s?"), hint: L("Ranked 2v2 als Party", "Ranked 2v2 as a party"), text: L(["Lust auf ein paar Runden 2s?", "2s heute? Ich hätte Bock.", "Hast du Lust auf 2s?", "Ein paar Runden 2s zusammen?"], ["Up for a few rounds of 2s?", "2s today? I'm up for it.", "Want to play some 2s?", "A few rounds of 2s together?"]) },
  trio: { label: L("Lust auf 3s?", "Up for 3s?"), hint: L("Ranked 3v3 als Party", "Ranked 3v3 as a party"), text: L(["Bock auf 3s? Wir hätten noch einen Platz.", "Uns fehlt ein Dritter für 3s. Dabei?", "3s? Wir brauchen noch einen.", "Lust auf 3s mit uns?"], ["Fancy some 3s? We've got a spot.", "We need a third for 3s. You in?", "3s? We need one more.", "Up for 3s with us?"]) },
  scrim: { label: L("Scrim anfragen", "Ask for a scrim"), hint: L("3v3 Bo3 gegen sein Team", "3v3 Bo3 against his team"), text: L(["Scrim gegen euch diese Woche? 3v3, Bo3.", "Habt ihr Zeit für einen Scrim? 3v3 Bo3.", "Scrim diese Woche? 3v3 Bo3.", "Lust auf einen Scrim? 3v3 Bo3."], ["Scrim against you this week? 3v3, Bo3.", "Got time for a scrim? 3v3 Bo3.", "Scrim this week? 3v3 Bo3.", "Fancy a scrim? 3v3 Bo3."]) },
  challenge: { label: L("1v1 fordern", "Challenge to a 1v1"), hint: L("Showmatch, er antwortet morgen", "A showmatch, he answers tomorrow"), text: L(["1v1? Zeig mal, was du drauf hast.", "Lust auf ein 1v1? Nur du und ich.", "1v1, du gegen mich?", "Ich fordere dich zum 1v1."], ["1v1? Show me what you've got.", "Fancy a 1v1? Just you and me.", "1v1, you against me?", "I challenge you to a 1v1."]) },
  sorry: { label: L("Entschuldigen", "Apologise"), hint: L("Die Stimmung ist schlecht", "Things are bad between you"), text: L(["Hey, sorry wegen neulich. War nichts Persönliches.", "Ich glaub, wir haben schlecht angefangen. Sorry.", "Sorry, das war nicht ok von mir.", "Lass uns das hinter uns lassen. Sorry."], ["Hey, sorry about the other day. Nothing personal.", "I think we got off on the wrong foot. Sorry.", "Sorry, that wasn't ok of me.", "Let's put it behind us. Sorry."]) },
  trash: { label: L("Sticheln", "Trash talk"), hint: L("Er nimmt es dir übel", "He will hold it against you"), text: L(["Bis zum nächsten Mal. Ich hoffe, du hast trainiert.", "Bereit für die nächste Lektion?", "Ich freu mich schon aufs nächste Spiel.", "Bring diesmal mehr mit."], ["See you next time. Hope you've been practising.", "Ready for the next lesson?", "Looking forward to the next game.", "Bring more this time."]) },
};

/** his answers */
const ANSWER = {
  smalltalk: {
    warm: L(["Alles gut! Bei dir? Sieht stark aus, was du gerade spielst.", "Läuft! Wir müssen mal wieder zusammen zocken.", "Gut gut. Viel Training, aber macht Spass. Bei dir?", "Alles super! Schön, von dir zu hören.", "Läuft gut. Und bei dir? Du spielst stark gerade.", "Bestens! Wann spielen wir mal wieder?"], ["All good! You? What you're playing lately looks strong.", "Going well! We should play together again.", "Good good. Lots of practice, but fun. You?", "All great! Nice to hear from you.", "Going well. You? You're playing strong lately.", "Very good! When do we play again?"]),
    neutral: L(["Ja, passt. Viel Training gerade.", "Alles ok, danke. Bei dir?", "Geht so. Viel los gerade.", "Ganz ok. Und bei dir?", "Passt. Bin gerade im Training.", "Normal. Nichts Besonderes."], ["Yeah, fine. Lots of practice right now.", "All ok, thanks. You?", "So-so. A lot going on.", "Pretty ok. And you?", "Fine. In practice right now.", "Normal. Nothing special."]),
    cold: L(["Ok.", "Was willst du?", "Hm.", "Keine Zeit.", "Wieso fragst du?", "Mir geht's gut. Tschüss."], ["Ok.", "What do you want?", "Hm.", "No time.", "Why do you ask?", "I'm fine. Bye."]),
  },
  gg: {
    warm: L(["GG! Das war richtig eng.", "GG, nächstes Mal hol ich mir die Revanche 😄", "GG! Hat Spass gemacht.", "GG, starkes Spiel von dir.", "GG! Das müssen wir wiederholen."], ["GG! That was really close.", "GG, next time I get my revenge 😄", "GG! That was fun.", "GG, strong game from you.", "GG! We have to run that back."]),
    neutral: L(["GG.", "gg wp", "gg", "GG, ja.", "GG, war ok."], ["GG.", "gg wp", "gg", "GG, yeah.", "GG, it was ok."]),
    cold: L(["Spar dir das.", "...", "Klar.", "Mhm.", "Wenn du meinst."], ["Save it.", "...", "Sure.", "Mhm.", "If you say so."]),
  },
  congrats: {
    warm: L(["Danke dir! Hat sich richtig gut angefühlt.", "Danke! Jetzt einfach so weiter.", "Danke! Das bedeutet mir was.", "Merci! Freut mich, dass du zugeschaut hast.", "Danke dir, war ein harter Kampf."], ["Thank you! Felt really good.", "Thanks! Now we keep it going.", "Thanks! That means something.", "Cheers! Glad you watched.", "Thank you, it was a hard fight."]),
    neutral: L(["Danke.", "Merci.", "Danke dir.", "Danke, war gut.", "Ja, danke."], ["Thanks.", "Cheers.", "Thank you.", "Thanks, it went well.", "Yeah, thanks."]),
    cold: L(["Danke, schätze ich.", "Ok, danke.", "Mhm, danke.", "Schon gut.", "Wenn du meinst."], ["Thanks, I guess.", "Ok, thanks.", "Mhm, thanks.", "Fine.", "If you say so."]),
  },
  chin: {
    warm: L(["Danke, das tut gut. Wir kommen zurück.", "Ja, war bitter. Danke dir.", "Danke dir. Nächstes Mal holen wir's.", "Lieb von dir. Wir arbeiten dran.", "Danke! Wir lassen den Kopf nicht hängen."], ["Thanks, that helps. We'll be back.", "Yeah, that hurt. Thank you.", "Thank you. We'll get it next time.", "Kind of you. We're working on it.", "Thanks! We won't let our heads drop."]),
    neutral: L(["Danke.", "Passiert. Weiter geht's.", "Ja, war nicht unser Tag.", "Danke, geht schon.", "Nächstes Mal."], ["Thanks.", "Happens. Moving on.", "Yeah, not our day.", "Thanks, I'm fine.", "Next time."]),
    cold: L(["Brauch dein Mitleid nicht.", "Schon klar.", "Lass gut sein.", "Kein Kommentar.", "Brauch ich nicht."], ["Don't need your pity.", "Sure.", "Leave it.", "No comment.", "Don't need it."]),
  },
  thanks: {
    warm: L(["Gerne! Du machst das echt gut.", "Logisch, du verdienst das.", "Klar! Ich schau gern zu.", "Gern, du bist einer der Guten.", "Immer! Mach weiter so."], ["Sure thing! You're doing really well.", "Of course, you deserve it.", "Sure! I like watching you.", "Sure, you're one of the good ones.", "Always! Keep it up."]),
    neutral: L(["Kein Ding.", "Passt schon.", "Gern.", "Kein Problem.", "Klar."], ["No problem.", "All good.", "Sure.", "No worries.", "Of course."]),
    cold: L(["Ok.", "Hm.", "Mhm.", "Ja ja.", "Schon recht."], ["Ok.", "Hm.", "Mhm.", "Yeah yeah.", "Fine."]),
  },
  sorry: {
    yes: L(["Schon gut. Vergessen.", "Ok, Schwamm drüber.", "Passt. Ich war auch nicht fair.", "Danke, dass du schreibst. Alles gut.", "Ok, Neuanfang."], ["It's fine. Forgotten.", "Ok, water under the bridge.", "Fine. I wasn't fair either.", "Thanks for writing. All good.", "Ok, fresh start."]),
    no: L(["Zu spät dafür.", "Netter Versuch.", "Sag das mal im Spiel.", "Glaub ich dir nicht.", "Mal sehen, ob du's ernst meinst."], ["Too late for that.", "Nice try.", "Say that in a game.", "I don't believe you.", "Let's see if you mean it."]),
  },
  trash: {
    hot: L(["Grosse Worte. Wir sehen uns.", "Lol. Träum weiter.", "Mach dir lieber Sorgen um dein eigenes Spiel.", "Rede nur. Das Spiel zählt.", "Du wirst schon sehen.", "Pass auf, was du schreibst."], ["Big words. See you there.", "Lol. Keep dreaming.", "Worry about your own game.", "Keep talking. The game is what counts.", "You'll see.", "Watch what you write."]),
    calm: L(["Ich lass lieber das Spiel sprechen.", "Wir werden sehen.", "Ok. Viel Glück.", "Schauen wir mal.", "Jeder, wie er will."], ["I'll let the game do the talking.", "We'll see.", "Ok. Good luck.", "Time will tell.", "Each to their own."]),
    funny: L(["Hast du das aus einem Film? 😂", "Schreib dir das auf, für wenn du verlierst 😄", "Mutig, das vor dem Spiel zu schreiben 😄", "Ich hab's mir gespeichert 😂", "Den musst du mir nochmal erklären 😄"], ["Did you get that from a movie? 😂", "Write that down for when you lose 😄", "Brave to write that before the game 😄", "Screenshotted it 😂", "You'll have to explain that one 😄"]),
  },
  duo: {
    yes: L(["Klar, bin dabei! Ich queue gleich.", "Sicher, los geht's.", "Hab grad Zeit. Bin dabei!", "Gern! Lass uns loslegen.", "Bin dabei, ich lade dich ein."], ["Sure, I'm in! Queueing now.", "Sure, let's go.", "Got time right now. I'm in!", "Sure! Let's get going.", "I'm in, sending an invite."]),
    tired: L(["Heute nicht, ich bin komplett platt.", "Sorry, zu müde heute.", "Bin heute durch, sorry.", "Mir fehlt heute die Energie."], ["Not today, I'm completely drained.", "Sorry, too tired today.", "I'm done for today, sorry.", "No energy left today."]),
    busy: L(["Sorry, ich spiel schon mit jemandem.", "Heute nicht, hab schon was vor.", "Bin schon in einer Party, sorry.", "Hab schon zugesagt, ein andermal."], ["Sorry, already playing with someone.", "Not today, got plans.", "Already in a party, sorry.", "Already said yes to someone, another time."]),
    rel: L(["Lieber nicht, ehrlich gesagt.", "Eher nicht.", "Nee, lass mal.", "Ich glaub nicht."], ["Rather not, honestly.", "I'll pass.", "Nah, leave it.", "I don't think so."]),
    gap: L(["Ich glaub, das passt vom Rang gerade nicht.", "Unsere Ränge liegen zu weit auseinander.", "Mit dem Rangunterschied wird das nichts.", "Wir sind gerade zu weit auseinander."], ["I don't think our ranks fit right now.", "Our ranks are too far apart.", "With that rank gap it won't work.", "We're too far apart right now."]),
    match: L(["Hab heute ein offizielles Match, sorry.", "Heute nicht, wir spielen heute noch.", "Wir spielen heute noch offiziell, sorry.", "Heute ist Matchtag bei uns."], ["Got an official match today, sorry.", "Not today, we play later.", "We still have an official match today, sorry.", "It's match day for us."]),
    no: L(["Heute nicht, sorry.", "Diesmal nicht.", "Heute nicht.", "Lieber ein andermal."], ["Not today, sorry.", "Not this time.", "Not today.", "Rather another time."]),
  },
  scrim: {
    yes: L(["Gern! Ich sag dem Team Bescheid. {day} passt.", "Deal. {day}, {mode} {bo}.", "Passt! {day}, {mode} {bo}.", "Gern, {day} ist gut für uns."], ["Sure! I'll tell the team. {day} works.", "Deal. {day}, {mode} {bo}.", "Works! {day}, {mode} {bo}.", "Sure, {day} is good for us."]),
    busy: L(["Sorry, unsere Woche ist voll.", "Diese Woche schaffen wir's nicht.", "Diese Woche ist bei uns voll.", "Wir haben keinen Termin frei, sorry."], ["Sorry, our week is full.", "We can't make it this week.", "Our week is packed.", "No slot free, sorry."]),
    rel: L(["Eher nicht.", "Lieber nicht, sorry.", "Nein, danke.", "Lass mal."], ["I'll pass.", "Rather not, sorry.", "No, thanks.", "Leave it."]),
    no: L(["Diesmal nicht.", "Gerade nicht, sorry.", "Diesmal passt es nicht.", "Ein andermal vielleicht."], ["Not this time.", "Not right now, sorry.", "It doesn't fit this time.", "Another time maybe."]),
  },
  challenge: {
    sent: L(["Mal sehen. Ich melde mich morgen.", "Hm, ich überleg's mir. Morgen weisst du mehr.", "Interessant. Ich sag dir morgen Bescheid.", "Lass mich drüber schlafen."], ["We'll see. I'll let you know tomorrow.", "Hm, I'll think about it. You'll know tomorrow.", "Interesting. I'll tell you tomorrow.", "Let me sleep on it."]),
    accepted: L(["Abgemacht. {day}, nur du und ich.", "Ok, du willst es so. {day}.", "Gut. {day}, bring dein bestes Spiel.", "Ich bin dabei. {day}."], ["Deal. {day}, just you and me.", "Ok, you asked for it. {day}.", "Good. {day}, bring your best game.", "I'm in. {day}."]),
    declined: L(["Nein, kein Interesse.", "Lass mal. Ich hab Besseres zu tun.", "Nein, diesmal nicht.", "Kein Bedarf."], ["No, not interested.", "I'll pass. Got better things to do.", "No, not this time.", "No need."]),
  },
  "re.thanks": { warm: L(["Gerne 💪", "Immer doch.", "Gern geschehen!", "Für dich immer.", "Hast du verdient."], ["Anytime 💪", "Of course.", "You're welcome!", "Always for you.", "You earned it."]), neutral: L(["👍", "Klar.", "Gern.", "Kein Ding."], ["👍", "Sure.", "You're welcome.", "No problem."]), cold: L(["Ok.", "Mhm.", "Ja.", "Schon gut."], ["Ok.", "Mhm.", "Yeah.", "Fine."]) },
  "re.yes": { warm: L(["Let's go! 🔥", "So will ich das hören.", "Genau so! Bis gleich.", "Wir holen das."], ["Let's go! 🔥", "That's what I like to hear.", "Exactly! See you soon.", "We've got this."]), neutral: L(["Los geht's.", "Gut.", "Ok, bis gleich.", "Dann los."], ["Let's go.", "Good.", "Ok, see you soon.", "Let's go then."]), cold: L(["Wir werden sehen.", "Hoffentlich.", "Zeig es im Spiel.", "Mal sehen."], ["We'll see.", "Hopefully.", "Show it in the game.", "Let's see."]) },
  "re.calm": { hot: L(["Wir sehen uns.", "Freu mich drauf.", "Darauf kannst du wetten.", "Ich warte."], ["See you there.", "Looking forward to it.", "You can bet on it.", "I'm waiting."]), calm: L(["Fair.", "Ok.", "Einverstanden.", "Gut so.", "Passt."], ["Fair.", "Ok.", "Agreed.", "Fair enough.", "Fine."]), funny: L(["😏", "Na gut 😄", "Langweilig 😜", "Wie du meinst 😏"], ["😏", "Fine 😄", "Boring 😜", "As you wish 😏"]) },
  "re.hello": { warm: L(["Bei mir auch! Lass mal wieder zusammen spielen.", "Alles top. Melde dich, wenn du Lust auf 2s hast.", "Freut mich! Wir sollten mal wieder spielen.", "Super, danke! Bis bald im Spiel."], ["Same here! Let's play together again.", "All great. Hit me up if you fancy 2s.", "Glad to hear! We should play again.", "Great, thanks! See you in game soon."]), neutral: L(["Passt, danke.", "Gut, danke.", "Ok, schön.", "Alles klar."], ["Fine, thanks.", "Good, thanks.", "Ok, nice.", "Alright."]), cold: L(["Ok.", "Mhm.", "Aha.", "Schön für dich."], ["Ok.", "Mhm.", "Aha.", "Good for you."]) },
};

/** what a player writes on his own */
const WRITE = {
  invite: L(["Lust auf {mode} heute? Ich bin on.", "Hey, {mode}? Ich hätte gerade Zeit.", "Hast du Zeit für {mode}? Ich wär dabei.", "Ich queue gleich {mode}. Kommst du mit?", "{mode} heute Abend? Ich such noch jemanden.", "Bock auf {mode}? Ich hab grad Lust zu spielen.", "Ein paar Runden {mode}? Wär cool.", "Ich hab Zeit. {mode} zusammen?"], ["Up for {mode} today? I'm on.", "Hey, {mode}? I've got time right now.", "Got time for {mode}? I'd be up for it.", "Queueing {mode} soon. Coming along?", "{mode} tonight? Looking for someone.", "Fancy {mode}? I feel like playing.", "A few rounds of {mode}? Would be cool.", "I've got time. {mode} together?"]),
  again: L(["Gestern lief's richtig gut. Nochmal {mode}?", "Nochmal {mode} wie gestern? Das hat Spass gemacht.", "Das letzte Mal hat gepasst. Wieder {mode}?", "Wir waren gut zusammen. Nochmal {mode}?", "Lust auf eine Fortsetzung? {mode}, gleiche Party.", "Ich will die Serie weiterziehen. {mode}?", "Gestern war stark. Heute wieder {mode}?", "Gleiches Duo wie letztes Mal? {mode}?"], ["Yesterday went really well. {mode} again?", "{mode} again like yesterday? That was fun.", "Last time worked. {mode} again?", "We were good together. {mode} again?", "Up for a sequel? {mode}, same party.", "I want to keep the streak going. {mode}?", "Yesterday was strong. {mode} again today?", "Same duo as last time? {mode}?"]),
  scrim: L(["Hey, Scrim am {day}? {mode} {bo}. Wir hätten Bock.", "Wir suchen einen Scrim für {day}, {mode} {bo}. Habt ihr Zeit?", "Scrim am {day}? {mode} {bo}, wir sind bereit.", "Wir hätten {day} Zeit für einen Scrim. {mode} {bo}?", "Lust auf einen Scrim gegen uns? {day}, {mode} {bo}.", "Unser Coach will einen Scrim am {day}. {mode} {bo}?", "{day} ein Scrim? {mode} {bo}, gute Übung für beide.", "Scrim-Anfrage: {day}, {mode} {bo}. Dabei?"], ["Hey, scrim on {day}? {mode} {bo}. We're up for it.", "We're looking for a scrim on {day}, {mode} {bo}. Got time?", "Scrim on {day}? {mode} {bo}, we're ready.", "We'd have time for a scrim on {day}. {mode} {bo}?", "Fancy a scrim against us? {day}, {mode} {bo}.", "Our coach wants a scrim on {day}. {mode} {bo}?", "A scrim on {day}? {mode} {bo}, good practice for both.", "Scrim request: {day}, {mode} {bo}. In?"]),
  won: L(["Glückwunsch zum Sieg gegen {opp}! Stark gespielt.", "Was für eine Serie gegen {opp}. GG!", "Stark gegen {opp}! So geht das.", "Gesehen, wie ihr {opp} geschlagen habt. Glückwunsch!", "Sieg gegen {opp}, verdient. Weiter so.", "{opp} hatte keine Chance. Stark!", "Was für ein Auftritt gegen {opp}. Glückwunsch!", "Glückwunsch! Gegen {opp} hast du richtig geliefert."], ["Congrats on the win over {opp}! Played well.", "What a series against {opp}. GG!", "Strong against {opp}! That's how it's done.", "Saw you beat {opp}. Congrats!", "A win over {opp}, deserved. Keep it up.", "{opp} had no chance. Strong!", "What a show against {opp}. Congrats!", "Congrats! You really delivered against {opp}."]),
  lost: L(["Kopf hoch nach {opp}. Nächstes Mal.", "Bitter gegen {opp}. Ihr kommt zurück.", "Gegen {opp} lief's nicht. Passiert den Besten.", "Lass dich von {opp} nicht runterziehen.", "Knapp gegen {opp}. Nächstes Mal klappt's.", "{opp} hatte einen guten Tag. Eurer kommt noch.", "Abhaken nach {opp}. Ihr seid besser als das.", "Hab das Spiel gegen {opp} gesehen. Kopf hoch."], ["Chin up after {opp}. Next time.", "Tough one against {opp}. You'll be back.", "It didn't go your way against {opp}. Happens to the best.", "Don't let {opp} get you down.", "Close one against {opp}. Next time it works.", "{opp} had a good day. Yours will come.", "Put {opp} behind you. You're better than that.", "Watched the game against {opp}. Chin up."]),
  matchday: L(["Heute zählt's gegen {opp}. Lass uns das holen.", "Bin bereit für {opp}. Du auch?", "Heute gegen {opp}. Volle Konzentration.", "Matchtag! {opp} wird nicht wissen, was passiert.", "Heute {opp}. Wir spielen unser Spiel.", "Bereit für heute? {opp} wartet.", "Gegen {opp} holen wir das. Bis gleich.", "Match gegen {opp} heute. Lass uns liefern."], ["It counts today against {opp}. Let's take it.", "Ready for {opp}. You too?", "Against {opp} today. Full focus.", "Match day! {opp} won't know what hit them.", "{opp} today. We play our game.", "Ready for today? {opp} is waiting.", "We take this against {opp}. See you soon.", "Match against {opp} today. Let's deliver."]),
  jab: L(["Gut gespielt... für deine Verhältnisse.", "Hast du den Ball überhaupt gesehen?", "Ich hab mehr erwartet.", "Schönes Spiel. Für uns.", "Das war's schon? Hätte mehr erwartet.", "Nächstes Mal vielleicht. Oder auch nicht.", "Danke für die leichten Punkte.", "Hast du schon wieder verloren? Schade.", "Training hilft. Nur so ein Tipp."], ["Played well... for you.", "Did you even see the ball?", "I expected more.", "Nice game. For us.", "That's it? Expected more.", "Maybe next time. Or not.", "Thanks for the easy points.", "Lost again? Too bad.", "Practice helps. Just saying."]),
  hello: L(["Hey, alles gut bei dir? Lange nichts gehört.", "Hab dein letztes Spiel gesehen. Starke Aktion!", "Na, wie läuft's bei dir?", "Hey! Was machst du so?", "Lange nicht mehr gequatscht. Alles gut?", "Wie läuft die Saison bei dir?", "Hey, bist du noch fit nach der Woche?", "Was geht bei dir? Viel Training?", "Kurzes Hallo. Hoffe, es läuft."], ["Hey, all good with you? Haven't heard from you in a while.", "Saw your last game. Strong play!", "How's it going for you?", "Hey! What are you up to?", "Haven't talked in ages. All good?", "How's your season going?", "Hey, still fresh after this week?", "What's up with you? Lots of practice?", "Just saying hi. Hope it's going well."]),
  welcome: L(["Willkommen bei {club}! Freu mich auf die Zeit.", "Endlich im selben Team. Willkommen!", "Willkommen bei {club}! Wir freuen uns.", "Schön, dass du jetzt bei {club} bist.", "Willkommen im Team! Melde dich, wenn du was brauchst.", "Neu bei {club}? Willkommen, wir zeigen dir alles.", "Endlich bist du da. Willkommen bei {club}!", "Herzlich willkommen! Auf eine gute Zeit bei {club}."], ["Welcome to {club}! Looking forward to it.", "Finally on the same team. Welcome!", "Welcome to {club}! Glad to have you.", "Great that you're at {club} now.", "Welcome to the team! Shout if you need anything.", "New at {club}? Welcome, we'll show you around.", "Finally here. Welcome to {club}!", "A warm welcome! To a good time at {club}."]),
};

/** the line under a conversation when something happened in it (a party, a scrim, a 1v1) */
const NOTE = {
  party: L("{name} ist in deiner Party ({mode}).", "{name} joined your party ({mode})."),
  partyNo: L("{name} spielt heute nicht mit dir.", "{name} won't play with you today."),
  declined: L("Du hast abgesagt.", "You said no."),
  scrim: L("Scrim abgemacht: {day}, {mode} {bo}.", "Scrim agreed: {day}, {mode} {bo}."),
  scrimNo: L("Kein Scrim diesmal.", "No scrim this time."),
  challenge: L("1v1-Herausforderung gesendet. Er antwortet morgen.", "1v1 challenge sent. He answers tomorrow."),
  read: L("Gelesen", "Read"),
  error: L("Das ging gerade nicht: {why}", "That did not work right now: {why}"),
};

/** why something did not work (the codes of ranked, rivals and ours) */
const WHY = {
  asks: L("Du hast heute schon genug Leute gefragt.", "You have asked enough people today."),
  asked: L("Du hast ihn heute schon gefragt.", "You already asked him today."),
  queued: L("Du bist gerade in der Suche.", "You are in the queue right now."),
  partyFull: L("Deine Party ist voll.", "Your party is full."),
  inParty: L("Er ist schon in deiner Party.", "He is in your party already."),
  start: L("Fang zuerst mit Ranked an.", "Start ranked first."),
  scrimBusy: L("Du hast schon einen Scrim abgemacht.", "You have a scrim agreed already."),
  scrimNoDay: L("Diese Woche ist kein Tag frei.", "There is no free day this week."),
  scrimWho: L("Mit ihm geht kein Scrim.", "No scrim possible with him."),
  noClub: L("Ohne Team gibt es keine Scrims.", "No scrims without a team."),
  open: L("Mit ihm läuft schon eine Herausforderung.", "A challenge with him is open already."),
  full: L("Du hast zu viele offene Herausforderungen.", "You have too many open challenges."),
  cooldown: L("Ihr habt euch erst gemessen.", "You only just played each other."),
  match: L("Nicht während eines Matches.", "Not during a match."),
  gone: L("Das ist nicht mehr offen.", "That is not open any more."),
  spam: L("Er liest nur noch mit.", "He has stopped answering."),
  error: L("Unbekannter Fehler.", "Unknown error."),
};

/**
 * The creators' DMs (the game's Y): what the user can write to a creator in the panel and how the creator answers.
 * Only talk: a deal (its offer, its terms, yes or no) stays the game's, in its own Y chat.
 */
const CREATOR = {
  say: {
    "c.thanks": { label: L("Danke für die Nachricht", "Thanks for the message"), hint: L("Freundlich zurückschreiben", "Write back"), text: L(["Danke für die Nachricht! Freut mich.", "Hey, danke, dass du dich meldest!", "Danke dir, schön von dir zu hören."], ["Thanks for the message! Glad to hear from you.", "Hey, thanks for reaching out!", "Thank you, nice to hear from you."]) },
    "c.details": { label: L("Klingt spannend", "Sounds interesting"), hint: L("Zum Angebot", "About the offer"), text: L(["Klingt spannend. Ich schau mir dein Angebot genau an.", "Interessant! Ich melde mich zum Angebot.", "Das klingt gut. Ich denk drüber nach."], ["Sounds interesting. I'll take a close look at your offer.", "Interesting! I'll get back to you about the offer.", "That sounds good. I'll think about it."]) },
    "c.content": { label: L("Starker Content", "Great content"), hint: L("Ein Kompliment", "A compliment"), text: L(["Dein letztes Video war richtig stark.", "Hab deinen Stream gesehen. Starker Content!", "Feier deinen Content, mach weiter so."], ["Your latest video was really good.", "Caught your stream. Great content!", "Love your content, keep it up."]) },
    "c.later": { label: L("Gerade viel los", "Busy right now"), hint: L("Später reden", "Talk later"), text: L(["Gerade ist viel los mit der Saison. Lass uns bald reden.", "Bin gerade voll im Training. Ich meld mich.", "Viel los gerade, aber ich hab's nicht vergessen."], ["A lot going on with the season. Let's talk soon.", "Deep in practice right now. I'll get back to you.", "Busy right now, but I haven't forgotten."]) },
  },
  answer: {
    "c.thanks": L(["Gerne! Freu mich auf mehr.", "Klar doch! Bis bald.", "Immer gerne. Wir bleiben in Kontakt."], ["Of course! Looking forward to more.", "Sure thing! Talk soon.", "Anytime. Let's stay in touch."]),
    "c.details": L(["Lass dir Zeit, alles steht im Angebot.", "Perfekt, die Details stehen im Deal.", "Cool! Sag einfach Bescheid."], ["Take your time, it's all in the offer.", "Perfect, the details are in the deal.", "Cool! Just let me know."]),
    "c.content": L(["Danke dir! Das nächste wird noch besser.", "Haha, danke! Das motiviert.", "Danke! Vielleicht bist du bald mal drin."], ["Thank you! The next one will be even better.", "Haha, thanks! That's motivating.", "Thanks! Maybe you'll be in one soon."]),
    "c.later": L(["Kein Stress, viel Erfolg!", "Alles klar, ich warte.", "Verstehe. Melde dich, wenn's passt."], ["No stress, good luck!", "Alright, I'll wait.", "Got it. Get back to me when it suits you."]),
  },
};

module.exports = { SAY, ANSWER, WRITE, NOTE, WHY, CREATOR };
