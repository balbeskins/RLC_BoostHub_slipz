"use strict";

/**
 * German parts for Y posts (Swiss spelling: "ss", never "ß"). Structure and placeholders as in en.js.
 * When a situation is missing here, the engine takes the English one.
 * No pronouns for the player (the game lets the user choose them): write around them.
 */
module.exports = {
  open: {
    warm: ["Ehrlich,", "Ganz ehrlich:", "Riesenrespekt,", "Wow.", "Okay,", "Mann,", "Sprachlos.", "Muss man sagen:", "Was für ein Tag."],
    neutral: ["Okay.", "Naja,", "Also,", "Wie auch immer,", "Gut,", "Jo,", "Kurz:", "Fürs Protokoll:"],
    tease: ["lol", "Lustig,", "Kleiner Reminder:", "Fun Fact:", "Nur so nebenbei:", "Ich sag's mal so:", "Breaking:", "Seien wir ehrlich,"],
    salty: ["Klar.", "Na dann.", "Wow.", "Super,", "Natürlich,", "Schön,", "Aha.", "Da haben wir's,"],
    hostile: ["Mal ehrlich,", "Breaking News:", "Zur Erinnerung:", "Fakten:", "Hört zu,", "Für die hinteren Reihen:", "Sagen wir's, wie es ist:"],
  },
  close: {
    warm: ["Respekt.", "Gut gespielt.", "Verdient.", "Weiter so.", "Bis bald.", "Darum lieben wir dieses Game.", "Stolz auf diese Szene.", "Grosses kommt."],
    neutral: ["Weiter geht's.", "Nächstes.", "Das war's.", "Abhaken.", "Zurück an die Arbeit.", "Viel zu lernen.", "Auf zum nächsten."],
    tease: ["Nur so.", "Nichts für ungut.", "Egal.", "Weitermachen.", "Fürs Protokoll.", "Ihr wisst Bescheid.", "Bleib bescheiden."],
    salty: ["Egal.", "Naja, weiter.", "Cool cool.", "Notiert.", "Schon gut.", "Wir werden sehen.", "Nächstes Mal."],
    hostile: ["Scoreboard.", "Bleib sauer.", "Nicht mal knapp.", "Fakten.", "Speichert den Post.", "Reden ist billig.", "Wir sehen uns im Bracket."],
  },
  emoji: {
    warm: ["🙏", "👏", "💪", "🫡", "❤️", "🔥", "🤝"],
    neutral: ["🤝", "👍", "🎮", "📈", "⚽"],
    tease: ["😏", "🤭", "👀", "😂", "💀"],
    salty: ["🙄", "😐", "🤷", "😒"],
    hostile: ["🥱", "🤡", "😴", "🧂"],
  },
  slang: {
    funny: ["lol", "haha", "ich kann nicht mehr"],
    cocky: ["easy", "safe", "locker"],
    hype: ["LETS GO", "W", "KRASS"],
    salty: ["naja", "unglaublich"],
    humble: [],
    pro: [],
  },

  sits: {
    lost_to_you: {
      detail: ["{score} tut weh.", "Zurück ins Labor.", "Viel zu tun vor {event}."],
      warm: {
        core: [
          "GGs {target}, ihr wart heute einfach besser",
          "gg {target}. Keine Ausreden, verdient gewonnen",
          "Respekt an {target} und {team}, perfekt gespielt",
          "Bitter für uns, aber {target} war heute auf einem anderen Level",
          "gg {team}. {target} war heute überall",
          "Ehre, wem Ehre gebührt: {target} hat uns abgekocht",
          "gg wp {target}, hoffentlich sehen wir uns später im Bracket wieder",
          "Hut ab, {target}. Das war eine Lehrstunde",
          "gg {target}. Gegen dich zu spielen macht alle besser", "[close]gg {target}. Ein Tor von einer anderen Geschichte entfernt", "[rout]gg {target}. Heute haben wir eine Lektion bekommen",
        ],
        detail: ["{score} geht in Ordnung.", "{stat} von {target}, mehr gibt's nicht zu sagen.", "Viel Glück bei {event}.", "Wir kommen wieder.", "Stolz auf mein Team trotzdem."],
      },
      neutral: {
        core: [
          "gg {team}, wir waren heute nicht da. {target} schon",
          "Das geht auf uns. gg {target}",
          "Nicht unser Tag. gg an {team} und {target}",
          "Gegen {team} verloren. VODs, schlafen, weiter. gg {target}",
          "gg {target}. Nächstes Mal",
          "{team} war heute schärfer. gg {target}", "[rout]Keine Ausreden. {target} und {team} waren meilenweit besser", "[rout]Das war eine Abreibung. gg {target}", "[close]So knapp. gg {target}, ein Abpraller von einem anderen Resultat entfernt",
          "[-rout]gg {target}, wir hatten unsere Chancen",
        ],
        detail: ["{score}. Wir kommen wieder.", "Viel zu verbessern bis zur nächsten Serie.", "Weiter geht's bei {event}."],
      },
      salty: {
        core: [
          "gg, schätze ich. {target} hat Schüsse getroffen, die so nie wieder reingehen",
          "{team} hatte heute jeden Abpraller. gg {target}",
          "gg {target}. Geniess es, der Ball ist nächstes Mal nicht so nett",
          "Verloren gegen das Highlight-Video von {target}. Super",
          "Witzig, wie {target} nur gegen uns auftaucht",
          "gg. Würde gern sehen, wie {target} das auf einem normalen Server macht",
          "Glückwunsch {target} zum Glücks-Ceiling-Shot",
          "gg {target}. Jeder 50/50 ging heute an euch", "[close]gg. {target} hatte den letzten Abpraller, das ist die ganze Geschichte",
        ],
        detail: ["[-rout]{score} sagt nicht alles.", "Wir sehen uns im Rückspiel.", "Verliere deswegen keinen Schlaf.", "Eine Serie, chillt."],
      },
      hostile: {
        core: [
          "{target} gewinnt eine Serie und die Timeline tut, als wär's ein WM-Titel",
          "gg {target}. Angst hab ich trotzdem keine",
          "Einmal geschlagen, {target}. Gewöhn dich nicht dran",
          "{target} feiert, als wär das schwer gewesen. War es nicht. Wir waren schlecht",
          "Schon wieder gegen {target} verloren und ich bin mehr genervt als traurig",
          "{target}, das war Glück und das weisst du",
          "!{target} brauchte das Glück des ganzen Brackets, um uns zu schlagen",
        ],
        detail: ["{rivalHistory}, das ist noch nicht vorbei.", "Bis zum nächsten Mal, {target}.", "Spar dir das Feiern für etwas, das zählt."],
      },
    },

    beat_you: {
      detail: ["{score}.", "Weiter zu {event}."],
      warm: {
        core: [
          "[-rout]gg {target}, das war eine richtige Serie",
          "[-rout]gg {team}. {target} hat uns für jedes Tor schwitzen lassen",
          "[-rout]Hart umkämpft. Respekt {target}",
          "gg {target}, nächstes Mal erwischt ihr uns",
          "Hat Spass gemacht. gg {team}, gl {target}",
          "Grossen Respekt an {target}, niemand hat es uns diesen Split schwerer gemacht",
          "gg {target}. So ein Niveau will ich in jeder Serie", "[close]gg {target}, das hätte in beide Richtungen gehen können", "[rout]gg {target}. Nicht dein Tag, du kommst zurück",
        ],
        detail: ["[-rout]{score}, aber knapper als es aussieht.", "{stat} von {target}, gefährlich.", "Viel Glück für den Rest."],
      },
      neutral: {
        core: [
          "[-rout]gg {team}. Erledigt. {target} hat es schwer gemacht",
          "W gegen {team}. Weiter. gg {target}",
          "gg {target}. Nehmen wir mit",
          "Solider Sieg gegen {team}. gg {target}",
          "{team} geschlagen. gg {target}, bis bald", "[rout]{team} ist nie ins Spiel gekommen. gg {target}", "[close]Das haben wir überlebt. gg {target}",
        ],
        detail: ["{score}, zufrieden damit.", "Morgen wieder an die Arbeit.", "Guter Test vor {event}."],
      },
      tease: {
        core: [
          "gg {target}, ich schick dir das Replay, damit du siehst, wo der Ball hin ist",
          "Sorry {target}, musste sein",
          "{target} kam mit einem Plan. Wir hatten einen besseren",
          "gg {team}. {target}, du kannst dein Mikro wieder anmachen",
          "{target} hat das Selbstvertrauen mitgebracht, wir die Tore",
          "Kann mal jemand nach {target} schauen?",
          "{target}, der Ball ist rund. Haben wir geprüft",
          "gg {target}. Beim Kickoff fährt man übrigens zum Ball", "[rout]gg {target}. Das war eine Lehrstunde, mach dir Notizen",
        ],
        detail: ["{score}. Keine grosse Sache.", "Gleiche Zeit nächste Woche?", "Das Replay gibt's gratis."],
      },
      hostile: {
        core: [
          "{target} hat die ganze Woche geredet. Scoreboard",
          "Hab's dir gesagt, {target}. Nicht mal knapp",
          "{target} ist gut auf Y, weniger gut auf dem Platz",
          "Wer hat {target} nochmal gehypt? Frage für {myteam}",
          "{target} braucht eine neue Ausrede für das hier",
          "Das passiert, wenn man redet, {target}",
          "!{target} wurde vorgeführt und die ganze Timeline hat's gesehen", "[rout]{score}. {target} hat geredet, wir haben getroffen",
        ],
        detail: ["{score}. Zweimal lesen.", "{rivalHistory}, und es geht weiter.", "Bis nächsten Split."],
      },
    },

    title: {
      detail: ["{streak} noch dazu.", "Bis zum nächsten Turnier."],
      warm: {
        core: [
          "Gratuliere {target} und {team}, Sieger von {event}. Verdient",
          "Riesengratulation an {target}. Dieser Lauf bei {event} war speziell",
          "{event}-Champions. Gut gespielt {target}, jedes bisschen verdient",
          "{target} mit einem Pokal. Schön zu sehen",
          "Mega {event} von {team}. {target}, du warst unwirklich",
          "Gratuliere {target}. Hasse es, gegen dich zu spielen, liebe es, dir zuzuschauen", "{target} hat {event} gewonnen, völlig verdient. Was für ein Lauf",
        ],
        detail: ["Geniess jede Sekunde.", "{stat} im Final, verrückt.", "Das hat die Szene gebraucht."],
      },
      neutral: {
        core: ["Gratulation an {team} zu {event}. gg {target}", "{event} geht an {team}. Gratuliere {target}", "Tja, {team} hat {event} gewonnen. Gratuliere {target}", "{team} holt {event}. Gratuliere {target}"],
        detail: ["Bis zum nächsten Event.", "Für den Rest von uns geht's zurück an die Arbeit."],
      },
      salty: {
        core: [
          "Gratuliere {target} zu {event}. Schwaches Bracket, aber Pokal ist Pokal",
          "{target} gewinnt {event} und meine Timeline ist jetzt unerträglich",
          "Gratuliere {team}. Die Auslosung war nett, aber trotzdem. gg {target}",
          "{event}-Sieger {target}. Mal sehen, wie das am nächsten Major aussieht", "{target} hat {event} gewonnen. Okay. Nächstes",
        ],
        detail: ["Ein Titel, chillt.", "Der nächste wird nicht so einfach."],
      },
      hostile: {
        core: [
          "{target} gewinnt {event} und jetzt will die Timeline eine Statue. Chillt",
          "Geniess es {target}, zweimal passiert das nicht",
          "Der {event}-Pokal ist bei {target}. Ich geh raus",
          "{target} hat {event} gewonnen. Ich nehme trotzdem {myteam} in einer Bo7", "!{target} mit einem Pokal ist gefährlich für meine Timeline",
        ],
        detail: ["{rivalHistory}, vergiss das nicht.", "Bis nächsten Split."],
      },
    },

    big_game: {
      detail: ["{team} meint es ernst.", "Aufpassen."],
      warm: {
        core: [
          "{target} mit {stat}. Schauen wir das gleiche Spiel?",
          "{stat} von {target} heute. Lächerlich gut",
          "Jemand muss {target} auf ein Poster drucken. {stat}",
          "{target} war heute auf einem anderen Planeten. {stat}",
          "{target} macht {stat} gegen {opp}. Ich brauch kurz",
          "{stat}. {target} ist nicht normal", "{target} gegen {opp}: {stat}. Alles clippen",
        ],
        detail: ["{streak}.", "Gerade die Nummer eins der Region?", "Die Clips sind krank."],
      },
      neutral: {
        core: ["{target}: {stat} gegen {opp}", "Solide Zahlen von {target} heute. {stat}", "{target} mit {stat}. Notiert", "{stat} für {target} gegen {opp}"],
        detail: ["Konstant.", "Im Auge behalten."],
      },
      salty: {
        core: [
          "{target} sammelt Stats gegen {opp}. Weckt mich, wenn's ein echtes Team ist",
          "{stat} gegen {opp}? Mach das gegen ein Topteam, {target}",
          "{target} macht {stat} und die Timeline dreht durch",
          "Schöne Zahlen {target}. Jetzt mach das in einem Final",
        ],
        detail: ["Chillt alle.", "Eine gute Serie."],
      },
    },

    upset: {
      detail: ["{score}.", "Was für ein Tag für {team}."],
      warm: {
        core: [
          "Niemand hatte {team} gegen {opp} auf dem Zettel. {target} hat das Drehbuch nicht gelesen",
          "ÜBERRASCHUNG. {team} schlägt {opp} und {target} war der Grund",
          "{team} haut {opp} raus! {target}, was für eine Serie", "Wer heute gegen {team} gewettet hat, ist selbst schuld. {target} 👏",
          "{opp} verliert gegen {team}. {target}, Legende",
        ],
        detail: ["{stat} von {target}.", "Das Bracket ist jetzt offen."],
      },
      neutral: {
        core: ["Überraschung: {team} schlägt {opp}. {target} ging voran", "{team} schlägt {opp}. Hat keiner kommen sehen. {target} 👀", "{team} schlägt {opp}, {target} in Form"],
        detail: ["{score}.", "Spannender Split."],
      },
      tease: {
        core: ["{opp} verliert gegen {team}?? {target} war wie besessen", "{target} schlägt {opp} und jetzt hören wir die ganze Woche davon", "Fans von {opp}, wie geht's uns? {target} lässt grüssen"],
        detail: ["{score}. Autsch.", "Kein Kommentar."],
      },
    },

    record: {
      detail: ["Geschichte.", "Einrahmen."],
      warm: {
        core: ["Neuer Rekord für {target}: {record}", "{target} hat gerade den Rekord gebrochen. {record}", "Geschichte geschrieben: {target} mit {record}", "Einrahmen. {record} von {target}", "{record}. {target} schreibt das Rekordbuch neu"],
        detail: ["{team} kann stolz sein.", "Unglaubliche Saison."],
      },
      neutral: {
        core: ["Rekord-Ticker: {target} mit {record}", "{target} hält jetzt einen Rekord: {record}", "Neuer Eintrag im Rekordbuch: {target}, {record}"],
        detail: ["Notiert.", "Das Buch ändert sich."],
      },
    },

    award: {
      detail: ["Was für eine Saison.", "Verdient."],
      warm: {
        core: ["{award}: {target}. Keine Diskussion", "Gratuliere {target} zu {award}, absolut verdient", "{target} holt {award}. Was für eine Saison", "{award} an {target}. Niemand war auch nur nah dran"],
        detail: ["{team} kann stolz sein.", "Die Arbeit hat sich gelohnt."],
      },
      neutral: {
        core: ["{award} geht an {target}", "{target} ist {award}", "{award}: {target} von {team}"],
        detail: ["Gratulation.", "Notiert."],
      },
      salty: {
        core: ["{target} als {award}? Die Jury war beschäftigt", "{award} an {target}. Ich hatte jemand anderen, aber okay", "{target} bekommt {award}. Klar"],
        detail: ["Egal.", "Meine Stimme ging woanders hin."],
      },
    },

    transfer: {
      detail: ["Neues Kapitel.", "Grosser Wechsel."],
      warm: {
        core: ["Willkommen bei {club}, {target}! Grosses kommt", "{target} zu {club}. Los geht's", "{target} kommt zu {club}. Dieses Roster ist jetzt furchteinflössend", "{club} hat sich {target} geholt. Bester Transfer des Fensters"],
        detail: ["Kann die erste Serie kaum erwarten.", "Das Trikot passt."],
      },
      neutral: {
        core: ["{target} wechselt zu {club}. Interessant", "{target} verlässt {oldclub} für {club}", "{target} spielt jetzt für {club}"],
        detail: ["Mal sehen, wie es passt.", "Volles Transferfenster."],
      },
      salty: {
        core: ["{target} verlässt {oldclub} einfach so. Na dann", "Die Fans von {oldclub} vergessen das nicht, {target}", "{target} jagt bei {club} einem grösseren Logo nach. Mal sehen", "{target} zu {club}. Loyalität ist tot"],
        detail: ["Viel Glück, schätze ich.", "Wir merken uns das."],
      },
    },

    challenge: {
      detail: ["Bring dein bestes Auto mit.", "DMs sind offen.", "First to 5.", "Mit Stream."],
      warm: {
        core: ["{target}, 1v1 irgendwann? Nur zum Spass", "Schaue mir die Clips von {target} an. 1v1 mich, ganz ohne Druck", "{target}, freundliches 1v1 diese Woche? Ich bring Snacks"],
        detail: ["Kein Druck.", "Alles Liebe."],
      },
      neutral: {
        core: ["{target}, 1v1. First to 5. Dabei?", "Bin gespannt, wie {target} im 1v1 ist. Angebot steht", "{target}, Showmatch 1v1? Die Leute wollen es"],
        detail: ["Wann du willst.", "Nenn den Tag."],
      },
      tease: {
        core: [
          "{target}, ich würde dich im 1v1 schlagen und wir wissen es beide",
          "{target} sieht mit zwei Mitspielern super aus. 1v1 mich",
          "Glaubt irgendwer, dass {target} ein 1v1 gegen mich gewinnt? Dachte ich mir",
          "{target}, first to 5, wer verliert, postet 'du bist besser als ich'. Deal?", "{target}, ich hab deinen 1s-Rang gesehen. Komm schon",
        ],
        detail: ["{rivalHistory}, klären wir das.", "Wer verliert, zahlt das Essen."],
      },
      salty: {
        core: ["{target} kriegt den ganzen Hype. Steck mich mit {target} in ein 1v1 und schau zu", "Hab genug von {target} gehört. 1v1, jeder Tag diese Woche", "{target} gewinnt nur mit Hilfe. Ein 1v1 beweist es"],
        detail: ["{rivalHistory}.", "Keine Mitspieler zum Verstecken."],
      },
      hostile: {
        core: ["{target} würde im 1v1 gegen mich keine fünf Minuten überleben", "{target}, 1v1. Oder bist du nur auf Y mutig?", "{target} weicht mir immer aus. 1v1, first to 7, mit Stream", "!{target} im 1v1 gegen mich wäre ein Charity-Stream"],
        detail: ["{rivalHistory}, klären wir's.", "Ich warte."],
      },
    },

    callout: {
      detail: ["Nur so.", "Überzeugt mich vom Gegenteil."],
      tease: {
        core: ["{target} ist gut, aber nicht so gut wie die Edits", "Der Fanclub von {target} ist heute laut", "Ist {target} überbewertet oder spinn ich?", "{target} rotiert, als würde ihm der Ball Geld schulden", "{target} hat einen guten Clip und sehr viel Selbstvertrauen"],
        detail: ["Beweis mir das Gegenteil.", "Die Stats lügen nicht."],
      },
      salty: {
        core: ["Warte immer noch darauf, dass {target} etwas gewinnt, das zählt", "{target} wird von {team} getragen und alle nennen es Skill", "{target} und {team} machen viel Lärm für diese Resultate", "{target} wäre ganz okay mit einem Pass ab und zu"],
        detail: ["Schaut auf die Tabelle.", "Viel Lärm."],
      },
      hostile: {
        core: ["{target} ist der überbewertetste Spieler der Liga und es ist nicht mal knapp", "{target}: mehr Posts als Pässe", "Sagt {target} bitte, dass Highlight-Videos keine Serien gewinnen", "!{target} ist ein Ranked-Held. Pro ist ein anderes Spiel"],
        detail: ["Fakten.", "Tut mir nicht leid."],
      },
    },

    shoutout: {
      detail: ["Unterschätzt.", "Im Auge behalten."],
      warm: {
        core: ["Niemand liest das Spiel wie {target}", "{target} ist der Grund, warum ich nachts Freeplay grinde", "Behaltet {target} diesen Split im Auge", "{target} ist unterschätzt. So, jetzt ist es gesagt", "Gegen {target} zu spielen ist das Beste und Schlimmste zugleich", "{target} hat gerade die saubersten Ballkontakte der Liga"],
        detail: ["Grosse Zukunft.", "Respekt."],
      },
      neutral: {
        core: ["{target} ist den ganzen Split still und konstant", "Schön, {target} wieder gut spielen zu sehen", "{target} ist einer der konstantesten Spieler da draussen"],
        detail: ["Solide.", "Notiert."],
      },
    },

    fan_praise: {
      detail: ["{team} hat Glück.", "Die beste Wahl."],
      warm: {
        core: [
          "{target} ist der beste Spieler bei {team} und es ist nicht mal knapp",
          "{target} rettet jede Woche meine Laune",
          "Wenn {target} spielt, schau ich zu",
          "Wertschätzungs-Post für {target}. Das war's",
          "{target}, wegen dir hab ich das Trikot gekauft",
          "Niemand spielt mit mehr Herz als {target}",
          "{target}, {streak}. Unglaublich", "Mein ganzer Freundeskreis ist jetzt Fan von {target}",
        ],
        detail: ["Weiter so.", "Nie gezweifelt."],
      },
    },

    fan_hate: {
      detail: ["{team} hat Besseres verdient.", "Bitter."],
      salty: {
        core: ["{target} ist seit Wochen unsichtbar", "Was ist mit {target} los? Frage als Fan", "{target} auf die Bank. Ich hab's gesagt", "{target} braucht eine Pause, {team} braucht Resultate", "{target}, du kannst mehr. Zeig es", "{target}, {streak}. Es muss sich was ändern"],
        detail: ["Traurig anzusehen.", "Aufwachen."],
      },
      hostile: {
        core: ["{target} ist das Problem bei {team}", "{target} hat vielleicht die schlechteste Rotation, die ich im Pro-Bereich gesehen habe", "Diese Woche {target} zuzuschauen war schmerzhaft", "{team} verliert wieder und {target} postet GIFs", "!{target} sollte uns das Zuschauen zurückzahlen"],
        detail: ["Fertig.", "Entfolgt."],
      },
    },

    mate_hype: {
      detail: ["Liebe dieses Team.", "Weiter."],
      warm: {
        core: ["Mein Mitspieler {target} ist anders", "Neben {target} zu spielen ist wie ein Cheat-Code", "Schon wieder {target}. Ich passe nur und schaue zu", "Niemanden hätte ich lieber auf meinem Flügel als {target}", "{target} hat getragen, ich hab nur gevibet", "{target} liest meine Pässe, bevor ich sie spiele", "Stolz, mit {target} im gleichen Team zu sein"],
        detail: ["{stat} noch dazu.", "{streak}."],
      },
    },

    mate_cold: {
      detail: ["Wir brauchen alle.", "Nächstes Mal."],
      neutral: {
        core: ["Manche von uns waren heute da. Oder, {target}?", "Wir müssen alle am gleichen Strang ziehen. Alle. {target}", "Schön, dass {target} Spass hatte da draussen", "Teamspiel, {target}. Teamspiel"],
        detail: ["VOD-Review morgen.", "Reden wir später."],
      },
      salty: {
        core: ["Vielleicht passt {target} ja nächstes Mal", "{target} spielt Solo Queue in einem offiziellen Match", "Starke Serie von zwei von uns, {target}", "{target} jagt Stats, während wir dem Ball nachjagen"],
        detail: ["Nur so.", "Ändert das."],
      },
    },

    rival_jab: {
      detail: ["{rivalHistory}.", "Nicht vergessen."],
      tease: {
        core: ["{target} ist seit unserer letzten Serie ziemlich still. Interessant", "Hoffe, {target} ist bereit. Wir sind es", "Jedes Mal, wenn {target} gehypt wird, denk ich an unsere letzte Serie", "Bald wieder {target} gegen mich. Ihr wisst, wie das endet"],
        detail: ["{rivalHistory}.", "Kann's kaum erwarten."],
      },
      salty: {
        core: ["Denke immer noch an den Jubel von {target}. Komisch", "{target} postet Gym-Bilder, während ich VODs von diesen Fehlern schaue", "{target} hatte letztes Mal Glück. Mehr sag ich nicht"],
        detail: ["{rivalHistory}.", "Wir werden sehen."],
      },
      hostile: {
        core: ["{target} ist mein Lieblingsgegner. Leicht zu lesen", "{target} redet weiter, ich gewinne weiter. Einfach", "!{target} braucht einen Rivalen, der nicht ich bin, das wird langsam traurig"],
        detail: ["{rivalHistory}.", "Bis bald."],
      },
    },

    feud_news: {
      detail: ["🍿", "Das nächste Bracket kann nicht früh genug kommen."],
      neutral: {
        core: [
          "Der Beef zwischen {target} und {author} wird ernst",
          "{author} gegen {target} ist die Rivalität des Splits, da kann mir keiner was erzählen",
          "{author} und {target} schon wieder hin und her. Lieben wir", "{target} und {author} schon wieder auf der Timeline. Die nächste Serie ist Pflicht",
        ],
        detail: ["{rivalHistory}.", "Popcorn holen."],
      },
    },
  },

  reply: {
    praise: {
      nett: ["Danke, das bedeutet mir viel", "Danke dir! Von dir bedeutet mir das noch mehr", "Danke, wir sehen uns im Bracket", "Liebe das. Danke", "Danke für die netten Worte", "Danke! Wir bauen weiter"],
      cool: ["Danke dir", "Haha, danke. Mach nur mein Ding", "Danke. Da kommt noch mehr", "Merci. Zurück an den Grind", "Notiert und geschätzt"],
      elegant: ["Danke. Der Respekt geht in beide Richtungen", "Nette Worte von einem starken Spieler. Danke", "Bedeutet mir viel. Du machst die Szene besser", "Danke. Wir pushen uns alle gegenseitig", "Dankbar. Wir sehen uns auf der grossen Bühne"],
      mutig: ["Danke. Und das ist erst der Anfang", "Danke. Wart ab, was noch kommt", "Danke, aber ich bin noch nicht fertig", "Schön, dass es jemand merkt. Da kommt mehr", "Danke. Nächster Halt: der Pokal"],
      kritisch: ["Danke, aber wir haben noch viel zu verbessern", "Danke, aber das war nicht mein Bestes", "Nette Worte. Resultate zählen aber mehr", "Danke. Ich bin mit meinem Spiel noch nicht zufrieden"],
      feindlich: ["Spar dir die Komplimente, ich will deinen Platz auch", "Danke. Ich schlag dich trotzdem nächstes Mal", "Netter Versuch, freundlich zu sein. Immer noch keine Freunde", "Süss. Wir sehen uns im Bracket"],
    },
    gg_won: {
      nett: ["gg! Ihr habt es uns richtig schwer gemacht", "gg, starke Serie. Viel Glück für den Rest", "gg wp, hat Spass gemacht", "gg, ihr kommt sicher zurück", "Danke, gg. War mir ein Vergnügen"],
      cool: ["gg", "gg. Gute Serie", "gg, bis zum nächsten Mal", "gg wp", "gg, nehmen wir mit"],
      elegant: ["gg. Ihr habt uns bis zum Schluss gefordert, Respekt", "gg. Ein Sieg gegen euch bedeutet immer etwas", "gg, eine Ehre, den Platz zu teilen", "gg. Ihr habt uns heute besser gemacht"],
      mutig: ["gg. Gewöhnt euch dran", "gg. Wir fangen gerade erst an", "gg. Nächstes Mal das gleiche Resultat", "gg. So läuft das diesen Split"],
      kritisch: ["gg, aber mit diesen Rotationen habt ihr es uns leicht gemacht", "gg. Die Defensive müsst ihr reparieren", "gg. Ehrlich, hab mehr von euch erwartet", "gg. Das war nicht euer Bestes, oder?"],
      feindlich: ["gg. Das Scoreboard sagt alles", "gg. Vielleicht weniger reden nächstes Mal", "gg. Bleib bescheiden", "Heul doch. gg"],
    },
    gg_lost: {
      nett: ["gg, verdient", "gg, ihr wart heute das bessere Team", "gg wp, viel Glück in der nächsten Runde", "gg. Viel gelernt aus dieser Serie", "Gratuliere, verdient"],
      cool: ["gg. Nächstes Mal", "gg", "gg. Weiter geht's", "gg, fair", "gg. Notiert"],
      elegant: ["gg. Ihr wart besser, so einfach ist das. Gratuliere", "gg. Respekt, wir lernen daraus", "gg. So schliesst man eine Serie ab. Respekt", "gg. Verdient, und viel Glück"],
      mutig: ["gg. Geniesst es, das Rückspiel gehört mir", "gg. Passiert nicht nochmal", "gg. Wir sehen uns in den Playoffs, dann sind wir bereit", "gg. Revanche, wann immer ihr wollt"],
      kritisch: ["gg. Ein paar glückliche Abpraller, aber okay", "gg. Auch nicht euer sauberster Sieg", "gg. Wir haben die Serie hergeschenkt", "gg. Wir haben uns mehr selbst geschlagen als ihr uns"],
      feindlich: ["gg. Geniess deinen einen Sieg", "Glück gehabt. gg, schätze ich", "gg. Zweimal habt ihr nicht so viel Glück", "gg. Gewöhn dich nicht dran"],
    },
    attack: {
      nett: ["Alles gut, wir sehen uns auf dem Platz", "Fair, ich arbeite weiter", "Jeder hat eine Meinung. Schönen Tag noch", "Notiert. Viel Glück diesen Split", "Ich lass mein Spiel reden. Mach's gut"],
      cool: ["Okay", "Notiert.", "lol okay", "Wenn du meinst", "Schöne Geschichte. Zurück ins Training", "Interessante Meinung"],
      elegant: ["Ich antworte auf dem Platz", "Die Resultate werden antworten", "Bei allem Respekt, wir sehen uns im Bracket", "Jeder darf eine Meinung haben. Meine steht in den Stats", "Ich gewinne lieber, als zu streiten. Bis bald"],
      mutig: ["Sag das nochmal nach unserer nächsten Serie", "Grosse Worte. Mal sehen, wer zuletzt lacht", "Komm und find's raus", "Speicher dir das. Wir reden nochmal", "Ich warte im Bracket"],
      kritisch: ["Schau vielleicht zuerst auf deine eigenen Resultate", "Check die Tabelle, bevor du postest", "Das sagt genau der Richtige", "Lustige Meinung von jemandem, der in der Tabelle unter uns steht", "Deine Stats sagen was anderes"],
      feindlich: ["Wer hat gefragt?", "Grosse Worte von der Ersatzbank", "Lass meinen Namen aus deinem Mund", "Gewinn erst mal etwas", "Ganz schön laut für jemanden ohne Pokale", "Niemand erinnert sich an deine letzte Serie. Du auch nicht"],
    },
    challenge: {
      nett: ["Klingt lustig! Nenn die Zeit", "Klar, wäre ein gutes. Schreib mir", "Bin dabei. Freundliches First to 5?", "Spiele immer gern. Machen wir es aus"],
      cool: ["Klar. Such einen Tag aus", "Okay. First to 5", "Jederzeit", "Passt. DMs offen"],
      elegant: ["Angenommen. Möge der Bessere gewinnen", "Gerne. Machen wir eine Show draus", "Herausforderung angenommen, mit Respekt", "Machen wir es richtig. Mit Stream"],
      mutig: ["Los geht's. Wer verliert, entschuldigt sich öffentlich", "Jederzeit, überall. Bring dein Bestes", "Du wolltest es so. First to 7", "Mach's klar. Ich bin da"],
      kritisch: ["Gewinn erst was, dann frag nochmal", "Gerade nicht meine Zeit wert", "Konzentrier dich auf dein Team, nicht auf mich", "Verdien es dir zuerst im Bracket"],
      feindlich: ["Du würdest im 1v1 kein Spiel gegen mich holen. Mach's klar", "Okay. Bring Taschentücher mit", "Ich mach's kurz. Nenn den Tag", "1v1? Ich schlag dich mit geschlossenen Augen"],
    },
  },
  replyClose: {
    nett: ["Bis bald.", "Mach's gut.", "Alles Gute."],
    cool: ["Zurück an die Arbeit.", "Merci."],
    elegant: ["Wir sehen uns auf dem Platz.", "Respekt."],
    mutig: ["Merk dir das.", "Bleibt dran."],
    kritisch: ["Nur ehrlich.", "Denk mal drüber nach."],
    feindlich: ["Tschüss.", "Nächster."],
  },
  replyEmoji: {
    nett: ["🙏", "❤️", "🤝"],
    cool: ["🤝", "😎", "🤷"],
    elegant: ["🫡", "🤝"],
    mutig: ["😤", "🔥", "😏"],
    kritisch: ["🤔", "📉"],
    feindlich: ["🥱", "😴", "🤡"],
  },

  answer: {
    warm: ["Schätze ich, alles Liebe", "Respekt. Wir sehen uns", "Starke Antwort. Viel Glück", "Das ist Klasse. Respekt", "Fair, gl für den Rest", "Alles gut, bis im Bracket"],
    laugh: ["lol, fair", "Okay, das war lustig", "Da bin ich reingelaufen", "Haha okay, die Runde geht an dich", "Da kann ich nicht mal sauer sein", "Okay, erwischt"],
    defend: ["Ich steh zu dem, was ich gesagt habe", "Falsch ist es aber nicht", "Nur eine Meinung, chill", "Die Resultate geben mir recht", "Wir sehen am Ende des Splits", "Fakten sind Fakten"],
    escalate: ["Grosse Worte von dir", "Screenshot, wir sehen, wer recht hat", "Tipp weiter, ich gewinne weiter", "Darum spielt niemand gern gegen dich", "Sag das im Bracket", "Ganz schön empfindlich für einen Profi", "!Die Timeline weiss, wer hier recht hat"],
    retreat: ["Nicht hier auf Y", "Okay, lassen wir es auf dem Platz", "Fair, vielleicht war das zu viel", "Weiter geht's. gl", "Klären wir das auf dem Platz"],
    accept: ["Abgemacht. DMs offen", "Deal. Diese Woche, first to 5", "Endlich. Ich organisiere es", "Ihr habt es gehört. 1v1 kommt", "Perfekt. Kneif nicht", "Es geht los. Such die Arena aus"],
    dodge: ["Dachte ich mir", "Angst, verstanden", "Schon die ersten Ausreden", "Das Angebot steht, wenn du deinen Mut findest", "Ausgewichen. Notiert"],
  },

  fan: {
    cheer: ["{target} mit der perfekten Antwort", "W Antwort {target}", "Darum lieben wir {target}", "{target} trifft immer, auf dem Platz und hier", "Klasse von {target}", "{target} hat mit der Antwort abgeliefert"],
    boo: ["{target}, das war unnötig", "{target}, nimm das L auf dich", "Kein guter Look, {target}", "{target} chill, ist nur ein Post", "{target}, lass nächstes Mal das Spiel reden"],
    popcorn: ["Dieser Thread 🍿", "Hole Popcorn", "Die Timeline kocht heute", "Macht mal jemand einen Screenshot", "Kann nicht warten, bis die zwei sich wieder treffen", "Die Storylines schreiben sich selbst"],
  },

  ignore: "(nicht antworten)",

  words: {
    goals: ["Tor", "Tore"],
    assists: ["Vorlage", "Vorlagen"],
    saves: ["Parade", "Paraden"],
    mvp: "MVP",
    streakWin: "{n} Siege in Folge",
    streakLoss: "{n} Niederlagen in Folge",
    h2h: "{n} Duelle diese Saison",
    h2hScore: "{a}:{b} in unseren Duellen diese Saison",
    feud: "nach allem, was gesagt wurde",
    awards: {
      rookie: "Rookie des Jahres", wheel: "Spieler des Jahres", superwheel: "Spieler des Jahres", savior: "Verteidiger des Jahres",
      playmaker: "Spielmacher des Jahres", striker: "Torjäger des Jahres", squad: "Team des Jahres", ascent: "Durchstarter des Jahres",
      regional: "eine regionale Auszeichnung", mvp: "Event-MVP",
    },
    award: "eine Auszeichnung",
    record: "ein neuer Rekord",
    records: { goals: "Tore", assists: "Vorlagen", saves: "Paraden", points: "Punkte", mvps: "MVPs", games: "Spiele", wins: "Serien-Siege", streak: "Serien in Folge", titles: "Titel" },
  },
};
