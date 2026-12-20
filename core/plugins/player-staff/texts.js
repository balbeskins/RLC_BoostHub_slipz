"use strict";

/**
 * Personal staff: every line a staff member says, by key, in German (Swiss spelling, "ss") and English.
 * The save keeps keys and numbers only, so a message shows in the language the game has now.
 */

const L = (de, en) => ({ de, en });

const ROLE = {
  coach: L("Persönlicher Coach", "Personal coach"),
  mental: L("Mentalcoach", "Mental coach"),
  physio: L("Physio", "Physio"),
  analyst: L("Analyst", "Analyst"),
  social: L("Social-Media-Manager", "Social media manager"),
};
const MANNER = {
  calm: L("ruhig", "calm"),
  demanding: L("fordernd", "demanding"),
  easy: L("locker", "easy-going"),
  analytical: L("analytisch", "analytical"),
};

/** what each one says: {name} their name, {user} the user, {mate} a team-mate, {opp} the opponent and numbers */
const LINES = {
  // hired, let go, leaving
  hired: L("Freut mich, {user}. Ab heute bin ich dein {role}. Lass uns das gut machen.", "Glad to be here, {user}. From today I'm your {role}. Let's do this right."),
  fired: L("Schade. Ich wünsche dir trotzdem alles Gute.", "A pity. I wish you all the best anyway."),
  "quit.unpaid": L("Zwei Wochen ohne Lohn: ich höre auf. Melde dich, wenn es wieder geht.", "Two weeks without pay: I'm out. Get in touch when things are better."),
  "quit.mood": L("Ich glaube nicht mehr, dass wir zusammenpassen. Ich gehe.", "I don't think we fit together any more. I'm leaving."),
  unpaid: L("Mein Lohn ist diese Woche nicht gekommen. Einmal geht das, zweimal nicht.", "My wage didn't come this week. Once is fine, twice is not."),

  // asked for advice
  "physio.rest": L("Deine Belastung steht bei {fatigue}. Ein ruhiger Tag bringt dir jetzt mehr als noch eine Session.", "Your load is at {fatigue}. A quiet day does more for you now than one more session."),
  "physio.body": L("Der Körper ist bei {fitness}. Wir machen diese Woche Handgelenk und Rücken, nichts Wildes.", "Your body is at {fitness}. We'll work on wrist and back this week, nothing wild."),
  "physio.fine": L("Körperlich bist du gut drauf. Schlaf genug, dann bleibt das so.", "Physically you're in good shape. Sleep enough and it stays that way."),
  "mental.low": L("Dein Kopf ist bei {mind}. Reden wir nach dem Training kurz, ohne Druck.", "Your head is at {mind}. Let's talk briefly after training, no pressure."),
  "mental.match": L("In {days} Tagen geht es los. Ein Plan für die ersten Minuten, dann spielst du frei.", "In {days} days it starts. A plan for the first minutes, then you play freely."),
  "mental.fine": L("Du wirkst klar im Kopf. Behalte deine Routine bei.", "You seem clear-headed. Keep your routine."),
  "analyst.next": L("In {days} Tagen kommt die nächste Serie. Den Bericht hast du vorher im Postfach.", "The next series is in {days} days. You'll have the report in your inbox before it."),
  "analyst.form": L("Deine Form steht bei {form}. Ich schau mir deine letzten Spiele genauer an.", "Your form is at {form}. I'll take a closer look at your last games."),
  "social.match": L("In {days} Tagen spielst du. Ich bereite die Posts vor, du konzentrierst dich aufs Spiel.", "You play in {days} days. I'll get the posts ready, you focus on the game."),
  "social.low": L("Gerade läuft es nicht. Ich halte die Kanäle ruhig, keine Kommentare zu Ergebnissen von dir.", "Things aren't going well right now. I'll keep the channels calm, no comments on results from you."),
  "social.fine": L("Die Kanäle laufen gut. Ein Video oder ein Stream diese Woche würde helfen.", "The channels are doing well. A video or a stream this week would help."),
  "coach.tired": L("Du bist müde. Heute nur Freeplay und Kickoffs, kurz und sauber.", "You're tired. Only freeplay and kickoffs today, short and clean."),
  "coach.form": L("Die Form ist nicht da. Zurück zu den Basics: Touches, Recoveries, Kickoffs.", "The form isn't there. Back to the basics: touches, recoveries, kickoffs."),
  "coach.drill": L("Gutes Niveau. Diese Woche Aerial-Kontrolle und Wall Reads.", "Good level. This week aerial control and wall reads."),

  // what the user writes to them (the chat in the △ panel shows both sides)
  "me.advice": L("Hast du einen Rat für mich?", "Got any advice for me?"),
  "me.praise": L("Gute Arbeit in letzter Zeit. Danke dir.", "Good work lately. Thank you."),
  "me.push": L("Ich erwarte mehr von dir.", "I expect more from you."),
  "me.raise": L("Du bekommst ab jetzt 10 % mehr.", "You get 10 % more from now on."),
  "me.work": L("Kannst du die nächsten Tage auch mit {mate} arbeiten?", "Can you work with {mate} too over the next few days?"),
  "me.club": L("Wir halten uns an den Clubplan.", "We stick to the club's plan."),
  "me.own": L("Ich bleibe bei deinem Plan.", "I'm sticking with your plan."),

  // talks
  praise: L("Danke, das bedeutet mir was.", "Thanks, that means a lot."),
  "push.focus": L("Verstanden. Ich ziehe die nächsten Wochen an.", "Understood. I'll step it up the next few weeks."),
  "push.hurt": L("So redest du nicht mit mir.", "Don't talk to me like that."),
  raise: L("Danke für das Vertrauen. Das merkst du.", "Thanks for the trust. You'll notice it."),
  work: L("Ich arbeite die nächsten Tage auch mit {mate}.", "I'll work with {mate} too over the next few days."),

  // on their own, with team-mates
  "physio.mate": L("{mate} war ziemlich durch, ich habe kurz behandelt. Lässt grüssen.", "{mate} was pretty worn out, so I did a quick treatment. Says thanks."),
  "mental.mate": L("{mate} hing etwas durch. Wir haben geredet, es geht schon besser.", "{mate} was a bit down. We talked, it's already better."),
  "coach.session": L("Ich hatte eine Session mit dir und {mate}: ihr lest euch langsam besser.", "I ran a session with you and {mate}: you two are starting to read each other better."),

  // the club coach and the personal coach
  "clash.ask": L("Dein Clubtrainer mag meine Übungen nicht und will, dass du nur den Clubplan machst. Wie willst du es?", "Your club coach doesn't like my drills and wants you to do the club's plan only. How do you want it?"),
  "clash.club": L("Okay, der Clubplan zuerst. Ich halte mich zurück.", "Okay, the club's plan first. I'll hold back."),
  "clash.own": L("Danke. Ich passe auf, dass sich dein Clubtrainer nicht übergangen fühlt.", "Thanks. I'll make sure your club coach doesn't feel passed over."),

  // after a series
  "coach.win": L("Gut gespielt. Die Rotation war heute sauber.", "Well played. The rotation was clean today."),
  "coach.bigwin": L("Das war stark. Genau so trainieren wir weiter.", "That was strong. That's exactly how we keep training."),
  "coach.loss": L("Knapp. Wir schauen uns die zwei, drei Szenen morgen an.", "Close. We'll look at the two or three moments tomorrow."),
  "coach.bigloss": L("Nicht dein Tag. Morgen fangen wir bei den Basics an.", "Not your day. Tomorrow we start with the basics."),
  "mental.win": L("Schön, wie ruhig du geblieben bist.", "Nice how calm you stayed."),
  "mental.bigwin": L("Geniess das. Und dann wieder Routine.", "Enjoy it. And then back to the routine."),
  "mental.loss": L("Abhaken. Eine Niederlage sagt nichts über dich.", "Let it go. One defeat says nothing about you."),
  "mental.bigloss": L("Das tut weh, ich weiss. Lass uns morgen in Ruhe reden.", "That hurts, I know. Let's talk calmly tomorrow."),
  "physio.win": L("Gut. Jetzt Auslaufen und Handgelenke kühlen.", "Good. Now cool down and ice the wrists."),
  "physio.bigwin": L("Starkes Spiel. Denk trotzdem an die Erholung.", "Strong game. Still, think about recovery."),
  "physio.loss": L("Kopf hoch. Heute Abend Erholung, morgen locker.", "Chin up. Recovery tonight, easy tomorrow."),
  "physio.bigloss": L("Lange Serie. Morgen machen wir nur Mobility.", "Long series. Tomorrow only mobility."),
  "social.win": L("Der Sieg ist gepostet. Die Leute feiern mit.", "The win is posted. People are celebrating with you."),
  "social.bigwin": L("Starker Abend. Die Posts gehen gerade richtig gut.", "Strong night. The posts are doing really well."),
  "social.loss": L("Ergebnis ist draussen. Ich halte die Kommentare im Blick.", "The result is out. I'm keeping an eye on the comments."),
  "social.bigloss": L("Die Fans sind sauer. Ich kümmere mich drum, lies heute besser nichts.", "The fans are angry. I'll handle it, better not read anything today."),
  "analyst.win": L("Die Zahlen passen: mehr Schüsse, weniger Ballverluste.", "The numbers add up: more shots, fewer lost balls."),
  "analyst.bigwin": L("Klar besser in fast jeder Statistik. Weiter so.", "Clearly better in almost every stat. Keep it up."),
  "analyst.loss": L("Knapp verloren, die Zahlen waren aber okay. Bericht folgt.", "Lost narrowly, but the numbers were okay. Report to follow."),
  "analyst.bigloss": L("Sie waren uns heute in den Rotationen voraus. Ich schreibe dir zusammen, was auffällt.", "They were ahead of us in rotation today. I'll write up what stands out."),
};

/** the mail texts of the analyst */
const MAIL = {
  reportTitle: L("Analyse: {opp}", "Report: {opp}"),
  reportIntro: L("Von {name}, deinem Analysten, zur Serie am {date} (Best of {bo}).", "From {name}, your analyst, for the series on {date} (best of {bo})."),
  strength: L("Stärke: ihr {ours}, sie {theirs}.", "Strength: you {ours}, them {theirs}."),
  fav: L("Ihr seid klar Favorit.", "You are clear favourites."),
  under: L("Sie sind Favorit: ein Sieg wäre eine Überraschung.", "They are favourites: a win would be an upset."),
  even: L("Ausgeglichen: die Tagesform entscheidet.", "Even: the form on the day decides."),
  best: L("Ihr Bester: {who} (Wertung {r}, {g} Tore diese Saison).", "Their best: {who} (rating {r}, {g} goals this season)."),
  you: L("Du: Wertung {r}, Form {f}. {tip}", "You: rating {r}, form {f}. {tip}"),
  tipGood: L("Spiel dein Spiel.", "Play your game."),
  tipLow: L("Einfach halten, sichere Pässe.", "Keep it simple, safe passes."),
  hiredTitle: L("{name} ist dein neuer {role}", "{name} is your new {role}"),
  leftTitle: L("{name} hat aufgehört", "{name} has left"),
};

/**
 * a text in `lang` with {placeholders} filled. `lang` may also be the main process's ctx.t (a function): then the
 * text comes in the game's language, any of them (a { de, en } var too)
 */
function fill(text, lang, vars = {}) {
  if (typeof lang === "function") {
    const v = {};
    for (const k of Object.keys(vars || {})) v[k] = vars[k] && typeof vars[k] === "object" ? lang(vars[k]) : vars[k];
    return lang(text && typeof text === "object" ? text : String(text || ""), v);
  }
  const s = text && typeof text === "object" ? text[lang === "de" ? "de" : "en"] || text.en : String(text || "");
  return s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? (vars[k] && typeof vars[k] === "object" ? vars[k][lang === "de" ? "de" : "en"] : String(vars[k])) : m));
}
const line = (key, lang, vars) => fill(LINES[key] || key, lang, vars);

module.exports = { ROLE, MANNER, LINES, MAIL, fill, line };
