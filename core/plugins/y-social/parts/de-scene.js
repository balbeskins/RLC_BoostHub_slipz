"use strict";

/**
 * Deutsche Teile, die Szene: Posts, die nicht vom Spieler handeln (Schweizer Schreibweise: "ss", nie "ß").
 * Gleiche Situationen, Töne, Platzhalter, Marken und Reihenfolge wie en-scene.js (so wird «Post übersetzen»
 * derselbe Post). Stimmen: Profis (scene_*), Vereine (org_*), Medien (media_*), Fans (fan_*).
 */
module.exports = {
  sits: {
    scene_win: {
      detail: ["Morgen geht's weiter.", "Gute Stimmung im Team.", "Auf zum nächsten."],
      warm: {
        core: ["Grosser Sieg für {myteam} heute", "gg {opp}, harte Serie. Zufrieden mit unserem Spiel", "Stolz auf {myteam} heute, alle waren da", "Der hat gutgetan. gg {opp}", "{myteam} ist angekommen. Danke für den Support", "[close]Puls immer noch bei 180. gg {opp}, was für eine Serie", "[close]Solche nehmen wir mit. gg {opp}, hätte so oder so ausgehen können", "[rout]Heute hat alles geklappt. gg {opp}"],
        detail: ["Liebe dieses Team.", "Die Fans waren laut heute."],
      },
      neutral: {
        core: ["Sieg gegen {opp}. Trotzdem viel aufzuräumen", "Sieg ist Sieg. gg {opp}", "Solide von {myteam}, nicht perfekt", "Serie durch, gg {opp}. Weiter", "[close]{score}. Nicht schön, aber wir nehmen es", "[rout]{score}. Sauber. Nächstes"],
        detail: ["Heute Abend VOD-Review.", "Kleine Fehler zum Abstellen."],
      },
      tease: {
        core: ["{opp} hat diese Woche viel geredet. Scoreboard", "Hab doch gesagt, {myteam} ist bereit", "Kann mal jemand nach {opp} schauen", "Ruhige Woche für {opp} nach dem Spiel", "[rout]{score}. Keine weiteren Fragen"],
        detail: ["Nur so.", "Nichts für ungut."],
      },
    },

    scene_loss: {
      detail: ["Wir kommen wieder.", "Zurück ins Labor.", "Lange Nacht mit VODs."],
      neutral: {
        core: ["[-rout]Nicht unser Tag. gg {opp}", "{opp} hat das verdient", "Bittere Niederlage für {myteam}. Wir lernen daraus", "gg {opp}, die waren heute besser", "Harte Serie. Wir kommen zurück", "[close]So knapp. Ein Tor von einem anderen Resultat entfernt. gg {opp}", "[rout]Keine Ausreden. {opp} war heute meilenweit besser", "[rout]{score}. Das geht auf uns. gg {opp}"],
        detail: ["Danke, dass ihr zu uns steht.", "Kopf hoch."],
      },
      salty: {
        core: ["Die Serie ärgert mich noch eine Woche", "So kann man gegen {opp} nicht spielen", "Nicht gut genug von {myteam}. Ich zuerst", "Gegen {opp} verloren. Nicht zufrieden", "[close]{score} und ich denke immer noch an den letzten Kickoff", "[rout]Von {opp} vorgeführt. Leider verdient"],
        detail: ["Keine Ausreden.", "Besser werden oder heimgehen."],
      },
    },

    scene_grind: {
      detail: ["Kaffee Nummer drei.", "Der Grind hört nie auf.", "Wer ist dabei für späte Scrims?"],
      warm: {
        core: ["Starker Trainingstag mit {myteam}", "Langer Trainingstag, das Team ist scharf", "Bester Trainingsblock seit Langem für {myteam}", "Alle bei {myteam} sind gerade hungrig", "Heute neue Ideen im Training. Freu mich", "Im Team-Call war es heute laut. Gutes laut"],
        detail: ["Gute Stimmung.", "Vertraut dem Prozess."],
      },
      neutral: {
        core: ["Trainingsblock durch. Viel zu analysieren", "Sechs Stunden Training, Kopf ist leer", "Den ganzen Tag Kickoffs geübt", "Free Play, Scrims, VODs. Wiederholen", "Heute Rotation geübt. Langweilig, aber nötig", "Zwei Stunden Schussübungen. Hände sind durch"],
        detail: ["Morgen wieder.", "Kleine Schritte."],
      },
    },

    scene_hype: {
      detail: ["Wir sehen uns.", "Schaltet ein.", "Kann's kaum erwarten."],
      warm: {
        core: ["Als Nächstes {myteam} gegen {opp}. Los geht's", "Grosse Woche für {myteam}", "Bereit für {opp}. Hab auf das Spiel gewartet", "Bald Matchday. {myteam} ist bereit", "Nervös und voller Vorfreude. Als Nächstes {opp}"],
        detail: ["Macht Lärm.", "Alles rein."],
      },
      tease: {
        core: ["Als Nächstes {opp}. Hoffentlich haben sie ihre Hausaufgaben gemacht", "Hab gehört, {opp} trainiert fleissig. Gut so, das brauchen sie", "{myteam} gegen {opp}. Einer geht traurig nach Hause", "Als Nächstes {opp}. Ich hab jedes VOD von denen gesehen"],
        detail: ["Mit Respekt.", "Nur ein bisschen Spass."],
      },
    },

    scene_banter: {
      detail: ["Liebe dich, Bro.", "Wir sehen uns im Bracket.", "Bald Revanche."],
      warm: {
        core: ["{other} ist so unterschätzt, schaut die VODs", "Respekt an {other}, irre Saison bis jetzt", "{other} hat {otherteam} wieder getragen. Unglaublich", "Shoutout an {other}, der netteste Typ der Szene", "Die Autokontrolle von {other} ist nicht menschlich", "Gegen {other} zu spielen ist ein Privileg. Ein schmerzhaftes"],
        detail: ["Verdient.", "Da kommt noch Grosses."],
      },
      tease: {
        core: ["{other} schuldet mir noch eine Revanche", "{other}, du weisst, das 1v1 kommt", "Sagt mal jemand {other}, dass die Decke keine Strategie ist", "{other} versteckt sich schon wieder im Free Play?", "{other} hat mich 2024 einmal gedemot und redet immer noch davon", "{other}, hör bitte auf mit Flip Resets in meinen Lobbys"],
        detail: ["lol.", "Ihr wisst, wer gemeint ist."],
      },
      salty: {
        core: ["{other} redet viel für jemanden bei {otherteam}", "Lustig, wie {other} nur auf Y auftaucht", "{other} gewinnt eine Serie und ist plötzlich ein Genie", "{other} und die Decke. Nenn mir ein schlimmeres Duo"],
        detail: ["Wir werden sehen.", "Egal."],
      },
    },

    scene_life: {
      plain: true,
      detail: ["Egal.", "Morgen wieder normal.", "Musste es einfach sagen."],
      warm: {
        core: ["Neun Stunden geschlafen. Neuer Mensch", "Endlich mal selbst gekocht. Fühlt sich an wie Ferien", "Freier Tag. Gehe raus an die frische Luft, wie versprochen", "Heute Abend Essen mit der Familie. Hab ich gebraucht", "Neuer Stuhl ist da. Mein Rücken sagt danke", "Zwei Stunden mit dem Hund unterwegs. Kopf frei"],
        detail: ["Guter Tag.", "Akku voll."],
      },
      neutral: {
        core: ["Viel im Kopf in letzter Zeit", "Ruhiger Tag. Denke über Sachen nach", "Weiss nicht mehr, welcher Tag heute ist", "Brauche eine neue Playlist für Scrims. Schickt Ideen", "Der Internet-Techniker kommt zwischen 8 und 18 Uhr. Betet für mich", "Regentag, perfekt für VODs"],
        detail: ["Alles gut aber.", "Bald zurück."],
      },
      tease: {
        core: ["Um 2 Uhr nachts Pasta gekocht. War Weltklasse", "Meine Mitspieler haben mir die Musik wieder verboten", "Hab mir gesagt: ein Spiel. Jetzt ist es 4 Uhr", "Hab eine Pflanze gekauft. Sie stirbt schon", "Meine Mutter fragt, ob ich jetzt Fussballer bin. Fast"],
        detail: ["Bereue nichts.", "Hilfe."],
      },
    },

    scene_clip: {
      plain: true,
      detail: ["Clip in den Antworten.", "Schon 40 Mal angeschaut.", "Ich poste ihn notfalls zweimal."],
      warm: {
        core: ["Bestes Tor meiner ganzen Saison. Zittere immer noch", "Den Double Tap in den Scrims geschafft. Endlich", "Der Pass, die Annahme, der Abschluss. Teamtor des Jahres", "Den Flip Reset getroffen, an dem ich seit Wochen arbeite"],
        detail: ["Die Arbeit zahlt sich aus.", "Musste ich teilen."],
      },
      tease: {
        core: ["Der Wavedash in den Schuss war geplant. Versprochen", "Der Ceiling Shot war zu 100 Prozent Absicht. Bitte nicht das Replay prüfen", "Musty Flick in den Scrims und niemand hat zugeschaut. Typisch", "Wollte ich genau so. Natürlich", "Der Ball sprang komisch und ging rein. Nenne es Skill"],
        detail: ["Vertraut mir.", "Keine Fragen."],
      },
    },

    scene_stream: {
      plain: true,
      detail: ["Link in der Bio.", "Kommt vorbei.", "Der Chat war wild."],
      warm: {
        core: ["In 10 Minuten live. Ranked-Grind und gute Stimmung", "Heute Abend Stream: 1v1s gegen den Chat", "Danke für 1000 Zuschauer gestern. Unglaublich", "Stream wieder um 4 Uhr beendet. Ihr seid die Besten", "Später live mit {other}. Duos, Chaos"],
        detail: ["Bis gleich.", "Bringt Snacks mit."],
      },
      neutral: {
        core: ["Heute kein Stream, brauche eine Pause", "Stream wird auf morgen verschoben, die Scrims gingen länger", "Kurzer Stream heute Abend. Danach VOD-Review", "Streame später die Scrim-VODs des Teams. Lernt mit"],
        detail: ["Bald zurück.", "Danke für euer Verständnis."],
      },
    },

    scene_ranked: {
      plain: true,
      detail: ["Die Leiter schläft nie.", "Noch ein Spiel.", "Die Wartezeiten sind ein Verbrechen."],
      warm: {
        core: ["{rank} im {mode} Ranked. Los geht's", "Endlich {rank} im {mode}. Der Grind hat sich gelohnt", "Zehn Siege in Folge im Ranked heute. Fühlt sich gut an", "Ranked macht wieder Spass. Nicht verschreien"],
        detail: ["Nächster Halt: ganz oben.", "Guter Tag."],
      },
      neutral: {
        core: ["Ranked-Grind vor den Scrims", "Drei Stunden {mode} Ranked. Wieder da, wo ich angefangen habe", "Im Ranked aufwärmen, dann Training", "{rank} im {mode}. Ein Anfang"],
        detail: ["Bis in der Queue.", "Weiter."],
      },
      salty: {
        core: ["Ranked ist gerade ehrlich unspielbar", "50 Punkte im {mode} verloren und ich will nicht darüber reden", "Wer queued um 3 Uhr nachts immer gegen mich", "Meine Mitspieler im Ranked sind eine andere Sportart"],
        detail: ["Für heute fertig.", "Nie wieder. Bis morgen."],
      },
    },

    scene_scrim: {
      plain: true,
      detail: ["Gutes Training.", "Beide Teams haben viel gelernt.", "Danke für die Spiele."],
      warm: {
        core: ["Scrims gegen {otherteam} heute Abend waren irre", "Starke Scrims mit {otherteam}. Intensiv", "Danke {otherteam} für die Scrims. Top-Niveau", "Scrim-Block gegen {otherteam} durch. Guter Test"],
        detail: ["Wir sehen uns im Bracket.", "Respekt."],
      },
      neutral: {
        core: ["Heute Scrims gegen {otherteam}. Viel zu analysieren", "{otherteam} hat in den Scrims jeden Fehler bestraft. Gut so", "Langer Scrim-Block mit {otherteam}. Jetzt VODs"],
        detail: ["Morgen weiter.", "Hilfreich."],
      },
      tease: {
        core: ["{otherteam} erzählt euch nichts von den Scrims, also tu ich es", "Gegen {otherteam} gescrimmt. Mehr darf ich nicht sagen", "{otherteam} hatte einen harten Scrim-Abend. Kein weiterer Kommentar"],
        detail: ["Lippen versiegelt.", "Ihr habt das nicht von mir."],
      },
    },

    scene_travel: {
      plain: true,
      detail: ["Reisetag.", "Flughafenessen ist ein Sport.", "Bis bald."],
      warm: {
        core: ["Bootcamp in {city} diese Woche. An die Arbeit", "In {city} gelandet. Das Teamhaus ist krass", "Wir fliegen zu {event}. Los geht's", "Unterwegs zu {event}. Die Jungs sind bereit"],
        detail: ["Kann's kaum erwarten.", "Nur gute Stimmung."],
      },
      neutral: {
        core: ["Sechs Stunden Flug. VODs im Flugzeug", "Das Hotel-WLAN ist eine Herausforderung", "Jetlag ist echt. Trotzdem Scrims", "Packe für {event}. Mauspad schon wieder vergessen"],
        detail: ["Bald zuhause.", "Fast da."],
      },
    },

    scene_getwell: {
      plain: true,
      detail: ["Wir sind für dich da.", "Lass dir Zeit.", "Das Team wartet auf dich."],
      warm: {
        core: ["Gute Besserung {other}, wir halten dir den Rücken frei", "Vermisse {other} jetzt schon im Training. Erhol dich", "{other}, nimm dir alle Zeit, die du brauchst. Wir halten die Stellung", "Ganz viel Liebe an {other}. Komm stark zurück"],
        detail: ["Familie zuerst.", "Bis bald."],
      },
    },

    scene_birthday: {
      plain: true,
      detail: ["Liebe dich, Bro.", "Auf viele weitere.", "Kuchen später."],
      warm: {
        core: ["Alles Gute zum Geburtstag {other}! Bester Mitspieler, den es gibt", "Happy Birthday an den einzigartigen {other}", "Noch ein Jahr, in dem {other} mich trägt. Alles Gute"],
        detail: ["Hab einen tollen Tag.", "Geniess den Tag."],
      },
      tease: {
        core: ["Alles Gute {other}. Jetzt bist du alt", "{other} ist ein Jahr älter und kann immer noch keinen Half Flip. Alles Gute", "Happy Birthday {other}. Der Kuchen ist im Team-Kühlschrank, Finger weg"],
        detail: ["lol.", "Hab dich trotzdem lieb."],
      },
    },

    scene_meme: {
      plain: true,
      detail: ["Jedes Mal.", "Keine Fragen.", "Ist halt so."],
      tease: {
        core: ["Jeder Kickoff im Pro-Bereich gerade: Fake, Fake, Fake", "Der Ball hat heute einen eigenen Willen", "Wer hat die Decke designt und warum", "Ich nach einem guten Ballkontakt: bester Spieler der Welt", "Das 50/50, das ich nie gewinne, ist mein Lieblingsteil des Spiels", "Coaches, wenn du auf den Ball gehst: warum"],
        detail: ["lol.", "Rocket League ist ein wunderschönes Spiel."],
      },
      neutral: {
        core: ["Bewertet meinen Kickoff von 1 bis 10. Nicht antworten", "Tor ist Tor. Ich nehme jedes", "Fliessendes Spiel. Liebe es, wenn es so aussieht", "Den Ball ins Netz zu schiessen ist wohl mein Job"],
        detail: ["Egal.", "Einfach."],
      },
    },

    scene_move_in: {
      plain: true,
      detail: ["Neues Kapitel.", "An die Arbeit.", "Kann's kaum erwarten."],
      warm: {
        core: ["Willkommen bei {myteam}, {other}. Holen wir Titel", "{other} kommt zu uns. Dieses Roster ist jetzt furchteinflössend", "Morgen erstes Training mit {other}. Hyped", "Herzlich willkommen {other}. Das Team ist gerade besser geworden"],
        detail: ["Willkommen zuhause.", "Grosses kommt."],
      },
      tease: {
        core: ["{other} ist jetzt Mitspieler. Keine Tore mehr gegen mich in den Scrims", "Willkommen {other}. Du bist für die Snacks zuständig", "{other} ist bei {myteam}. Endlich jemand, dem ich die Schuld geben kann"],
        detail: ["lol.", "Spass. Meistens."],
      },
    },

    scene_move_out: {
      plain: true,
      detail: ["Viel Glück.", "Danke für alles.", "Wir sehen uns im Bracket."],
      warm: {
        core: ["Werde {other} vermissen. Viel Glück bei {club}", "Danke {other} für alles bei {oldclub}. Brüder für immer", "{other} zu {club}. Die haben einen Grossen bekommen", "Ende einer Ära. Alles Gute {other}"],
        detail: ["Respekt.", "Nur Liebe."],
      },
      neutral: {
        core: ["{other} geht zu {club}. Das ist das Geschäft", "Neues Kapitel für {other}. Viel Glück", "{other} zieht weiter. Wir machen weiter"],
        detail: ["Weiter geht's.", "Passiert."],
      },
      salty: {
        core: ["{other} zu {club}. Hab ich nicht kommen sehen", "Vom Abgang von {other} auf Y erfahren. Super", "{other} verlässt {oldclub} mitten in der Saison. Na dann"],
        detail: ["Egal.", "Viel Glück, schätze ich."],
      },
    },

    org_matchday: {
      plain: true,
      detail: ["Los geht's.", "Schaltet ein.", "Macht Lärm."],
      warm: {
        core: ["Matchday. {myteam} gegen {opp}", "Als Nächstes {opp}. Wir sind bereit", "Es ist Spielzeit. {myteam} gegen {opp}", "Heute ein grosses Spiel: {myteam} gegen {opp}"],
        detail: ["Alles rein.", "Wir sehen uns."],
      },
    },

    org_news: {
      plain: true,
      detail: ["Bald mehr.", "Bleibt dran.", "Danke für den Support."],
      warm: {
        core: ["Das neue Trikot kommt am Freitag. Macht euch bereit", "Bootcamp-Woche für das Team. Viel Arbeit vor uns", "Das Behind-the-Scenes-Video ist online", "Danke für 100k. Das ist erst der Anfang", "Fan-Treffen am Wochenende. Kommt vorbei", "Unsere Spieler streamen die ganze Woche. Zeigt ihnen etwas Liebe"],
        detail: ["Link in der Bio.", "Los geht's."],
      },
      neutral: {
        core: ["Der Trainingsplan für die Woche steht", "Heute Media Day. Lächeln bitte", "Content-Tag. Erwartet Chaos", "Das Team ist zurück im Büro. Arbeitsmodus"],
        detail: ["Bald mehr.", "Bleibt dran."],
      },
    },

    org_welcome: {
      plain: true,
      detail: ["Willkommen zuhause.", "Schreiben wir Geschichte.", "Das Roster ist komplett."],
      warm: {
        core: ["Bitte heisst {other} bei {myteam} willkommen", "{other} gehört zu uns. Willkommen in der Familie", "Unterschrieben. {other} kommt zu {myteam}", "Neue Farben für {other}. Willkommen"],
        detail: ["Grosses kommt.", "Los geht's."],
      },
    },

    org_birthday: {
      plain: true,
      detail: ["Hab einen tollen Tag.", "Auf viele weitere.", "Kuchen im Teamhaus."],
      warm: {
        core: ["Alles Gute zum Geburtstag, {other}!", "Wir wünschen {other} einen wunderschönen Geburtstag", "Heute hat {other} Geburtstag. Schickt etwas Liebe"],
        detail: ["Von uns allen.", "Geniess es."],
      },
    },

    media_result: {
      plain: true,
      detail: ["Was für ein Tag.", "Das Bracket wird spannend.", "Da kommt noch mehr."],
      neutral: {
        core: ["{myteam} schlägt {opp}, {score}", "Resultat: {myteam} {score} {opp}", "{myteam} gewinnt die Serie gegen {opp}. {score}", "[close]{myteam} setzt sich knapp gegen {opp} durch, {score}. Das ging über die volle Distanz", "[rout]{myteam} fegt {opp} weg. {score}", "[rout]Ausrufezeichen: {myteam} {score} {opp}", "[upset]Überraschung. {myteam} schlägt {opp} {score}"],
        detail: ["Grosses Resultat.", "Notiert."],
      },
      tease: {
        core: ["{opp} wird sich das nicht nochmal anschauen wollen. {myteam} gewinnt {score}", "{myteam} schickt {opp} nach Hause. {score}", "[upset]Niemand hatte {myteam} gegen {opp} auf dem Zettel. {score}"],
        detail: ["Autsch.", "Grosse Sache."],
      },
    },

    media_rumour: {
      plain: true,
      detail: ["Bald mehr.", "Noch nichts unterschrieben.", "Wir bleiben dran."],
      neutral: {
        core: ["Wie man hört, schaut sich {club} {other} an", "Quellen: {club} hat wegen {other} Kontakt aufgenommen", "{other} und {club}? Es soll Gespräche geben", "Interesse an {other} von mehr als einem Team, {club} ist eines davon"],
        detail: ["Bleibt dran.", "Noch nichts offiziell."],
      },
      tease: {
        core: ["{other} zu {club}? Wo Rauch ist...", "Fans von {club}, behaltet {other} im Auge", "Die Gerüchte um {other} und {club} wollen nicht verschwinden"],
        detail: ["Nur so.", "Wir werden sehen."],
      },
    },

    media_ranked: {
      plain: true,
      detail: ["Die Leiter bewegt sich.", "Es geht aufwärts.", "Bleibt dran."],
      neutral: {
        core: ["{other} ist gerade {rank} im {mode} Ranked", "Leiter-Check: {other} steht {rank} im {mode}", "{other} klettert auf {rank} im {mode} Ranked"],
        detail: ["Am Grinden.", "Notiert."],
      },
    },

    media_hype: {
      plain: true,
      detail: ["Nicht verpassen.", "Erinnerung stellen.", "Grosse Woche."],
      neutral: {
        core: ["{myteam} gegen {opp} ist das Spiel der Woche", "Demnächst: {myteam} gegen {opp}", "{event} steht vor der Tür. Auf wen setzt ihr?", "{event} beginnt bald. Tipps in die Antworten"],
        detail: ["Einschalten.", "Kann's kaum erwarten."],
      },
    },

    fan_scene: {
      plain: true,
      detail: ["Keine Diskussion.", "Ich hab gesagt, was ich gesagt hab.", "Kommt doch."],
      warm: {
        core: ["{other} ist mein Lieblingsspieler und daran ändert keiner was", "{myteam} gegen {opp}, Snacks bereit. Los geht's", "Schaue schon wieder VODs von {other}, statt zu schlafen", "Fans von {otherteam}, wo seid ihr", "{other} hat den Clip der Woche, ganz klar"],
        detail: ["Liebe dieses Spiel.", "Was für eine Szene."],
      },
      tease: {
        core: ["{other} muss aufhören, auf meiner Timeline Flip Resets zu machen", "Die Fans von {otherteam} sind diese Woche zu leise", "Die Fans von {opp} sind schon in den Antworten, ich spür's", "{other} postet schon wieder um 3 Uhr nachts. Geh schlafen"],
        detail: ["lol.", "Ihr wisst es."],
      },
    },
  },
};
