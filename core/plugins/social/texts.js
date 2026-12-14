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
  "re.thanks": { label: L("Danke!", "Thanks!"), hint: L("Bedank dich", "Say thanks"), text: L(["Danke dir! Bedeutet mir viel.", "Merci, ehrlich! 🙏", "Danke, das tut gut."], ["Thank you! Means a lot.", "Thanks, honestly! 🙏", "Thanks, that helps."]) },
  "re.yes": { label: L("Auf jeden Fall", "Absolutely"), hint: L("Zeig, dass du bereit bist", "Show you are ready"), text: L(["Auf jeden Fall. Wir holen das heute.", "Bin bereit. Let's go!"], ["Absolutely. We take this today.", "Ready. Let's go!"]) },
  "re.calm": { label: L("Ruhig bleiben", "Stay calm"), hint: L("Nicht darauf einsteigen", "Don't bite"), text: L(["Wir sehen uns im Spiel.", "Lass uns das im Spiel klären."], ["See you in game.", "Let's settle it in game."]) },
  "re.hello": { label: L("Antworten", "Answer"), hint: L("Freundlich zurückschreiben", "Write back"), text: L(["Alles gut, danke! Und bei dir?", "Läuft bei mir. Bei dir alles klar?"], ["All good, thanks! And you?", "Going well. All good with you?"]) },
  // the user starts something
  smalltalk: { label: L("Wie läuft's?", "How's it going?"), hint: L("Locker plaudern", "Small talk"), text: L(["Hey, alles gut bei dir?", "Na, wie läuft's bei dir gerade?", "Was geht? Lange nichts gehört."], ["Hey, all good with you?", "How's it going for you lately?", "What's up? Haven't heard from you in a while."]) },
  gg: { label: L("GG", "GG"), hint: L("Nach eurem letzten Spiel", "After your last game"), text: L(["GG von neulich. Starke Leistung.", "GG! Das war ein gutes Spiel."], ["GG the other day. Strong game.", "GG! That was a good one."]) },
  congrats: { label: L("Glückwunsch", "Congrats"), hint: L("Sein Team hat gewonnen", "His team won"), text: L(["Glückwunsch zum Sieg gegen {opp}! Verdient.", "Starke Serie gegen {opp}, Glückwunsch!"], ["Congrats on the win over {opp}! Deserved.", "Strong series against {opp}, congrats!"]) },
  chin: { label: L("Kopf hoch", "Chin up"), hint: L("Sein Team hat verloren", "His team lost"), text: L(["Kopf hoch nach {opp}. Ihr holt das nächste.", "Bitter gegen {opp}. Ihr kommt zurück."], ["Chin up after {opp}. You'll get the next one.", "Tough one against {opp}. You'll bounce back."]) },
  thanks: { label: L("Danke für den Support", "Thanks for the support"), hint: L("Er folgt dir", "He follows you"), text: L(["Danke für den Support, das bedeutet mir echt viel.", "Hab gesehen, dass du mir folgst. Danke dir!"], ["Thanks for the support, really means a lot.", "Saw you follow me. Thank you!"]) },
  duo: { label: L("Lust auf 2s?", "Up for 2s?"), hint: L("Ranked 2v2 als Party", "Ranked 2v2 as a party"), text: L(["Lust auf ein paar Runden 2s?", "2s heute? Ich hätte Bock."], ["Up for a few rounds of 2s?", "2s today? I'm up for it."]) },
  trio: { label: L("Lust auf 3s?", "Up for 3s?"), hint: L("Ranked 3v3 als Party", "Ranked 3v3 as a party"), text: L(["Bock auf 3s? Wir hätten noch einen Platz.", "Uns fehlt ein Dritter für 3s. Dabei?"], ["Fancy some 3s? We've got a spot.", "We need a third for 3s. You in?"]) },
  scrim: { label: L("Scrim anfragen", "Ask for a scrim"), hint: L("3v3 Bo3 gegen sein Team", "3v3 Bo3 against his team"), text: L(["Scrim gegen euch diese Woche? 3v3, Bo3.", "Habt ihr Zeit für einen Scrim? 3v3 Bo3."], ["Scrim against you this week? 3v3, Bo3.", "Got time for a scrim? 3v3 Bo3."]) },
  challenge: { label: L("1v1 fordern", "Challenge to a 1v1"), hint: L("Showmatch, er antwortet morgen", "A showmatch, he answers tomorrow"), text: L(["1v1? Zeig mal, was du drauf hast.", "Lust auf ein 1v1? Nur du und ich."], ["1v1? Show me what you've got.", "Fancy a 1v1? Just you and me."]) },
  sorry: { label: L("Entschuldigen", "Apologise"), hint: L("Die Stimmung ist schlecht", "Things are bad between you"), text: L(["Hey, sorry wegen neulich. War nichts Persönliches.", "Ich glaub, wir haben schlecht angefangen. Sorry."], ["Hey, sorry about the other day. Nothing personal.", "I think we got off on the wrong foot. Sorry."]) },
  trash: { label: L("Sticheln", "Trash talk"), hint: L("Er nimmt es dir übel", "He will hold it against you"), text: L(["Bis zum nächsten Mal. Ich hoffe, du hast trainiert.", "Bereit für die nächste Lektion?"], ["See you next time. Hope you've been practising.", "Ready for the next lesson?"]) },
};

/** his answers */
const ANSWER = {
  smalltalk: {
    warm: L(["Alles gut! Bei dir? Sieht stark aus, was du gerade spielst.", "Läuft! Wir müssen mal wieder zusammen zocken.", "Gut gut. Viel Training, aber macht Spass. Bei dir?"], ["All good! You? What you're playing lately looks strong.", "Going well! We should play together again.", "Good good. Lots of practice, but fun. You?"]),
    neutral: L(["Ja, passt. Viel Training gerade.", "Alles ok, danke. Bei dir?"], ["Yeah, fine. Lots of practice right now.", "All ok, thanks. You?"]),
    cold: L(["Ok.", "Was willst du?"], ["Ok.", "What do you want?"]),
  },
  gg: {
    warm: L(["GG! Das war richtig eng.", "GG, nächstes Mal hol ich mir die Revanche 😄"], ["GG! That was really close.", "GG, next time I get my revenge 😄"]),
    neutral: L(["GG.", "gg wp"], ["GG.", "gg wp"]),
    cold: L(["Spar dir das.", "..."], ["Save it.", "..."]),
  },
  congrats: {
    warm: L(["Danke dir! Hat sich richtig gut angefühlt.", "Danke! Jetzt einfach so weiter."], ["Thank you! Felt really good.", "Thanks! Now we keep it going."]),
    neutral: L(["Danke.", "Merci."], ["Thanks.", "Cheers."]),
    cold: L(["Danke, schätze ich.", "Ok, danke."], ["Thanks, I guess.", "Ok, thanks."]),
  },
  chin: {
    warm: L(["Danke, das tut gut. Wir kommen zurück.", "Ja, war bitter. Danke dir."], ["Thanks, that helps. We'll be back.", "Yeah, that hurt. Thank you."]),
    neutral: L(["Danke.", "Passiert. Weiter geht's."], ["Thanks.", "Happens. Moving on."]),
    cold: L(["Brauch dein Mitleid nicht.", "Schon klar."], ["Don't need your pity.", "Sure."]),
  },
  thanks: {
    warm: L(["Gerne! Du machst das echt gut.", "Logisch, du verdienst das."], ["Sure thing! You're doing really well.", "Of course, you deserve it."]),
    neutral: L(["Kein Ding.", "Passt schon."], ["No problem.", "All good."]),
    cold: L(["Ok.", "Hm."], ["Ok.", "Hm."]),
  },
  sorry: {
    yes: L(["Schon gut. Vergessen.", "Ok, Schwamm drüber.", "Passt. Ich war auch nicht fair."], ["It's fine. Forgotten.", "Ok, water under the bridge.", "Fine. I wasn't fair either."]),
    no: L(["Zu spät dafür.", "Netter Versuch.", "Sag das mal im Spiel."], ["Too late for that.", "Nice try.", "Say that in a game."]),
  },
  trash: {
    hot: L(["Grosse Worte. Wir sehen uns.", "Lol. Träum weiter.", "Mach dir lieber Sorgen um dein eigenes Spiel."], ["Big words. See you there.", "Lol. Keep dreaming.", "Worry about your own game."]),
    calm: L(["Ich lass lieber das Spiel sprechen.", "Wir werden sehen."], ["I'll let the game do the talking.", "We'll see."]),
    funny: L(["Hast du das aus einem Film? 😂", "Schreib dir das auf, für wenn du verlierst 😄"], ["Did you get that from a movie? 😂", "Write that down for when you lose 😄"]),
  },
  duo: {
    yes: L(["Klar, bin dabei! Ich queue gleich.", "Sicher, los geht's.", "Hab grad Zeit. Bin dabei!"], ["Sure, I'm in! Queueing now.", "Sure, let's go.", "Got time right now. I'm in!"]),
    tired: L(["Heute nicht, ich bin komplett platt.", "Sorry, zu müde heute."], ["Not today, I'm completely drained.", "Sorry, too tired today."]),
    busy: L(["Sorry, ich spiel schon mit jemandem.", "Heute nicht, hab schon was vor."], ["Sorry, already playing with someone.", "Not today, got plans."]),
    rel: L(["Lieber nicht, ehrlich gesagt.", "Eher nicht."], ["Rather not, honestly.", "I'll pass."]),
    gap: L(["Ich glaub, das passt vom Rang gerade nicht.", "Unsere Ränge liegen zu weit auseinander."], ["I don't think our ranks fit right now.", "Our ranks are too far apart."]),
    match: L(["Hab heute ein offizielles Match, sorry.", "Heute nicht, wir spielen heute noch."], ["Got an official match today, sorry.", "Not today, we play later."]),
    no: L(["Heute nicht, sorry.", "Diesmal nicht."], ["Not today, sorry.", "Not this time."]),
  },
  scrim: {
    yes: L(["Gern! Ich sag dem Team Bescheid. {day} passt.", "Deal. {day}, {mode} {bo}."], ["Sure! I'll tell the team. {day} works.", "Deal. {day}, {mode} {bo}."]),
    busy: L(["Sorry, unsere Woche ist voll.", "Diese Woche schaffen wir's nicht."], ["Sorry, our week is full.", "We can't make it this week."]),
    rel: L(["Eher nicht.", "Lieber nicht, sorry."], ["I'll pass.", "Rather not, sorry."]),
    no: L(["Diesmal nicht.", "Gerade nicht, sorry."], ["Not this time.", "Not right now, sorry."]),
  },
  challenge: {
    sent: L(["Mal sehen. Ich melde mich morgen.", "Hm, ich überleg's mir. Morgen weisst du mehr."], ["We'll see. I'll let you know tomorrow.", "Hm, I'll think about it. You'll know tomorrow."]),
    accepted: L(["Abgemacht. {day}, nur du und ich.", "Ok, du willst es so. {day}."], ["Deal. {day}, just you and me.", "Ok, you asked for it. {day}."]),
    declined: L(["Nein, kein Interesse.", "Lass mal. Ich hab Besseres zu tun."], ["No, not interested.", "I'll pass. Got better things to do."]),
  },
  "re.thanks": { warm: L(["Gerne 💪", "Immer doch."], ["Anytime 💪", "Of course."]), neutral: L(["👍"], ["👍"]), cold: L(["Ok."], ["Ok."]) },
  "re.yes": { warm: L(["Let's go! 🔥", "So will ich das hören."], ["Let's go! 🔥", "That's what I like to hear."]), neutral: L(["Los geht's."], ["Let's go."]), cold: L(["Wir werden sehen."], ["We'll see."]) },
  "re.calm": { hot: L(["Wir sehen uns.", "Freu mich drauf."], ["See you there.", "Looking forward to it."]), calm: L(["Fair.", "Ok."], ["Fair.", "Ok."]), funny: L(["😏"], ["😏"]) },
  "re.hello": { warm: L(["Bei mir auch! Lass mal wieder zusammen spielen.", "Alles top. Melde dich, wenn du Lust auf 2s hast."], ["Same here! Let's play together again.", "All great. Hit me up if you fancy 2s."]), neutral: L(["Passt, danke."], ["Fine, thanks."]), cold: L(["Ok."], ["Ok."]) },
};

/** what a player writes on his own */
const WRITE = {
  invite: L(["Lust auf {mode} heute? Ich bin on.", "Hey, {mode}? Ich hätte gerade Zeit."], ["Up for {mode} today? I'm on.", "Hey, {mode}? I've got time right now."]),
  again: L(["Gestern lief's richtig gut. Nochmal {mode}?", "Nochmal {mode} wie gestern? Das hat Spass gemacht."], ["Yesterday went really well. {mode} again?", "{mode} again like yesterday? That was fun."]),
  scrim: L(["Hey, Scrim am {day}? {mode} {bo}. Wir hätten Bock.", "Wir suchen einen Scrim für {day}, {mode} {bo}. Habt ihr Zeit?"], ["Hey, scrim on {day}? {mode} {bo}. We're up for it.", "We're looking for a scrim on {day}, {mode} {bo}. Got time?"]),
  won: L(["Glückwunsch zum Sieg gegen {opp}! Stark gespielt.", "Was für eine Serie gegen {opp}. GG!"], ["Congrats on the win over {opp}! Played well.", "What a series against {opp}. GG!"]),
  lost: L(["Kopf hoch nach {opp}. Nächstes Mal.", "Bitter gegen {opp}. Ihr kommt zurück."], ["Chin up after {opp}. Next time.", "Tough one against {opp}. You'll be back."]),
  matchday: L(["Heute zählt's gegen {opp}. Lass uns das holen.", "Bin bereit für {opp}. Du auch?"], ["It counts today against {opp}. Let's take it.", "Ready for {opp}. You too?"]),
  jab: L(["Gut gespielt... für deine Verhältnisse.", "Hast du den Ball überhaupt gesehen?", "Ich hab mehr erwartet."], ["Played well... for you.", "Did you even see the ball?", "I expected more."]),
  hello: L(["Hey, alles gut bei dir? Lange nichts gehört.", "Hab dein letztes Spiel gesehen. Starke Aktion!", "Na, wie läuft's bei dir?"], ["Hey, all good with you? Haven't heard from you in a while.", "Saw your last game. Strong play!", "How's it going for you?"]),
  welcome: L(["Willkommen bei {club}! Freu mich auf die Zeit.", "Endlich im selben Team. Willkommen!"], ["Welcome to {club}! Looking forward to it.", "Finally on the same team. Welcome!"]),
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

module.exports = { SAY, ANSWER, WRITE, NOTE, WHY };
