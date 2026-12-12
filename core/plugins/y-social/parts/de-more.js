"use strict";

/**
 * Deutsche Teile, zweiter Satz: 1v1-Duelle (mit dem Rivalen-Plugin) und eigene Posts (Composer).
 * Gleiche Regeln wie de.js, Schweizer Schreibweise (ss statt ß).
 */
module.exports = {
  sits: {
    duel_accept: {
      detail: ["First to 5.", "Such die Arena aus.", "Mit Stream.", "Keine Ausreden danach."],
      warm: {
        core: ["{target}, bin dabei. Freundliches 1v1, nenn den Tag", "Mega, {target}. 1v1 angenommen, gl", "{target}, angenommen. Wird ein lustiges", "{target}, ja! 1v1, machen wir eine Show"],
        detail: ["Alles Liebe.", "gl hf."],
      },
      neutral: {
        core: ["{target}, 1v1 angenommen. First to 5", "Okay {target}, es geht los", "{target}, Deal. 1v1 diese Woche", "{target}, angenommen. Machen wir es aus"],
        detail: ["DMs offen.", "Wann es dir passt."],
      },
      tease: {
        core: ["{target} fragt endlich. Angenommen", "{target}, bist du sicher? Angenommen", "{target}, 1v1 angenommen. Plan schon mal die Niederlage ein", "{target}, angenommen. Hoffe, deine Fans halten das aus"],
        detail: ["Bring Taschentücher.", "Jetzt nicht kneifen."],
      },
      hostile: {
        core: ["{target}, angenommen. Das wird kurz", "{target}, willst du das wirklich? Okay. Ich mach's schnell", "!{target}, angenommen. Hoffe, deine Fans mögen Niederlagen", "{target}, angenommen. Bleib danach weg von Y"],
        detail: ["{rivalHistory}.", "Bis dann."],
      },
    },

    duel_decline: {
      detail: ["Vielleicht nach dem Split.", "Fokus."],
      neutral: {
        core: ["{target}, diese Woche geht nicht, vielleicht nach dem Event", "{target}, Kalender ist voll. Ein andermal", "{target}, nicht jetzt. Das Team geht vor"],
        detail: ["Nichts für ungut.", "gl diese Woche."],
      },
      tease: {
        core: ["{target}, 1v1? Verdien es dir zuerst im Bracket", "{target}, heute nicht. Gewinn erst mal was", "{target}, süsse Herausforderung. Nein"],
        detail: ["lol.", "Vielleicht nächste Saison."],
      },
      salty: {
        core: ["{target}, ich mache keine PR-Aktionen", "{target} will Klicks. Nein danke", "{target} postet Herausforderungen statt zu trainieren. Nein"],
        detail: ["Egal.", "Kein Interesse."],
      },
    },

    duel_won: {
      detail: ["Revanche jederzeit.", "Gutes Training."],
      warm: {
        core: ["gg {target}, lustiges 1v1. {score}", "{score} gegen {target}. Gute Spiele, Revanche jederzeit", "gg {target}, das war knapp. {score}", "gg {target}, knapper als das Resultat sagt"],
        detail: ["Respekt.", "Gut gespielt."],
      },
      tease: {
        core: ["{score}. Danke fürs Training, {target}", "{target}, das 1v1 lief genau wie angekündigt. {score}", "{target}, das 1v1 ist erledigt. {score}", "{target}, hab's ja gesagt. gg trotzdem"],
        detail: ["Bis zum nächsten Mal.", "Screenshot machen."],
      },
      hostile: {
        core: ["{score}. {target} hat viel geredet dafür", "Hab's gesagt, {target}. {score}, nicht mal knapp", "{target} wollte das 1v1. Bitte schön", "!{target}, das 1v1 war am Ende doch ein Charity-Stream"],
        detail: ["Scoreboard.", "Nächster."],
      },
    },

    duel_lost: {
      detail: ["Revanche bald.", "Zurück ins Training."],
      warm: {
        core: ["gg {target}, das hast du dir verdient", "{target} war heute zu gut. Respekt, {score}", "gg {target}. {score}, faires Resultat", "gg {target}, du warst heute schärfer"],
        detail: ["Respekt.", "Gut gespielt."],
      },
      neutral: {
        core: ["{target} holt sich das 1v1. gg", "{score}. {target} war heute besser", "{target} gewinnt das 1v1. Notiert", "gg {target}. Zurück ans Reissbrett"],
        detail: ["Nächstes Mal.", "Fair."],
      },
      salty: {
        core: ["{target} gewinnt das 1v1. Glückliche Abpraller, aber okay", "{score}. Revanche, {target}, das hol ich mir zurück", "{target} hat das 1v1. Geniess es, solange es dauert", "gg {target}. Nicht mein Tag"],
        detail: ["Wir gehen nochmal.", "Nicht vorbei."],
      },
    },

    transfer_bye: {
      detail: ["Wir sehen uns im Bracket.", "Danke für alles."],
      warm: {
        core: ["Viel Glück bei {club}, {target}. War mir eine Ehre", "Werde dich im Call vermissen, {target}. Hol dir bei {club} Titel", "{target} geht zu {club}. Danke für alles, Bruder", "Stolz auf dich {target}. {club} hat einen Grossen bekommen"],
        detail: ["Respekt.", "Bleiben wir in Kontakt."],
      },
      neutral: {
        core: ["{target} geht zu {club}. Viel Glück", "Ende eines Kapitels. Alles Gute bei {club}, {target}", "{target} zu {club}. So ist das Geschäft"],
        detail: ["Weiter geht's.", "Passiert."],
      },
      salty: {
        core: ["Vom Abgang von {target} auf Y erfahren. Schön", "{target} hat sich für {club} entschieden. Na dann", "{target} ist weg zu {club}. Wir sehen uns im Bracket, schätze ich"],
        detail: ["Egal.", "Viel Glück, schätze ich."],
      },
    },

    fan_support: {
      detail: ["Weiter geht's.", "{team} bis zum Schluss."],
      warm: {
        core: ["Kopf hoch {target}, ein schlechter Tag ändert gar nichts", "Immer noch bei dir {target}. Immer", "{target}, wir glauben an dich. Nächstes", "Bittere Niederlage, aber {target} hat alles gegeben. Stolz", "[rout]Harter Tag, {target}. Wir sind immer noch da", "[close]So knapp {target}. Nächstes Mal fällt er für dich"],
        detail: ["Trotzdem stolz.", "Das nächste gehört uns."],
      },
    },

    rumour: {
      plain: true,
      detail: ["Noch nichts unterschrieben.", "Wir bleiben dran.", "Bald mehr."],
      neutral: {
        core: ["Wie man hört, ist {club} an {target} interessiert", "Quellen: {club} hat sich nach {target} erkundigt", "{target} und {club}? Die Gespräche sollen noch am Anfang stehen", "{club} hat {target} im Auge, heisst es"],
        detail: ["Bleibt dran.", "Nichts Offizielles."],
      },
      tease: {
        core: ["{target} zu {club}? Da ist Rauch", "Fans von {club}, behaltet {target} im Auge", "{target} liked um 2 Uhr nachts Posts von {club}. Nur so"],
        detail: ["Nur so.", "Wir werden sehen."],
      },
    },
  },

  replyDecline: ["Diese Woche nicht, sorry. Ein andermal", "Muss mich gerade aufs Team konzentrieren. Vielleicht später", "Diesmal nicht. gl diese Woche", "Geht gerade nicht. Holen wir nach"],

  compose: {
    announce: {
      cool: ["Ruhige Woche. Lautes Wochenende", "Kopf runter, arbeiten", "Fokussiert. Mehr gibt's nicht", "Zurück im Labor", "{target}, bis am Wochenende"],
      mutig: ["Dieser Split gehört uns", "Schaut am Wochenende zu", "Diesmal hält uns niemand auf", "Pokal oder nichts", "{target}, du bist der Nächste"],
      elegant: ["Dankbar für jedes Spiel. Weiter zum nächsten", "Grosser Respekt an alle in dieser Szene. Jetzt wird gespielt", "Lassen wir die Spiele sprechen", "{target}, freue mich auf eine starke Serie"],
      feindlich: ["Die Timeline ist laut für Leute ohne Titel", "Manche hier sollten mehr trainieren und weniger posten", "!Ein paar Teams kriegen bald einen Realitätscheck", "{target}, geniess deine letzte gute Woche"],
    },
    challenge: {
      nett: ["{target}, freundliches 1v1 irgendwann? Wäre lustig", "{target}, Lust auf ein 1v1 diese Woche? Alles Liebe", "{target}, 1v1 zum Spass, first to 5?"],
      cool: ["{target}, 1v1. First to 5. Dabei?", "{target}, 1v1 diese Woche?", "{target}, Showmatch 1v1? Die Leute wollen es"],
      elegant: ["{target}, ein 1v1 zwischen uns, für die Fans. Nimmst du an?", "{target}, 1v1, mit Respekt. Machen wir eine Show", "{target}, die Besten der Szene, zeigen wir es im 1v1"],
      mutig: ["{target}, 1v1. First to 7. Wer verliert, entschuldigt sich öffentlich", "{target}, komm ins 1v1. Keine Mitspieler zum Verstecken", "{target}, klären wir das. 1v1, mit Stream", "{target}, 1v1 mich. Jeder Tag diese Woche"],
      feindlich: ["{target}, 1v1. Oder bist du nur auf Y mutig?", "{target} weicht mir dauernd aus. 1v1, jetzt", "{target}, 1v1, und alle sehen, was du bist", "!{target}, 1v1. Bring Taschentücher mit"],
    },
    praise: {
      nett: ["{target}, was für eine Saison. Verdient", "Shoutout an {target}, gegen dich spielt man immer gern", "{target} wird immer besser. Respekt", "Grosser Respekt an {target}"],
      cool: ["{target} ist der Echte", "{target} liefert gerade ab", "{target} ist gerade auf einem anderen Level", "{target} hat die Serie ehrlich gehalten"],
      elegant: ["{target}, einer der Besten der Szene. Eine Ehre, den Platz zu teilen", "Wie {target} das Spiel liest. Klasse", "{target} macht alle um sich herum besser. Respekt"],
    },
    critic: {
      kritisch: ["{target} redet viel für diese Resultate", "{target} sollte erst die Rotationen fixen, dann posten", "{target} ist überschätzt und die Stats sehen es auch so", "{target}, diese Defensive letzte Woche, ehrlich"],
      feindlich: ["{target} wird getragen und alle wissen es", "{target}, bitte weg von Y und trainieren", "!{target}, deine VODs anzuschauen ist eine Strafe", "{target}, das Bracket wird dich auf den Boden holen"],
      cool: ["{target}, noch nicht überzeugt", "{target}, wir werden sehen", "{target}, interessante Entscheidungen zuletzt", "{target}, hm."],
    },
    mood: {
      nett: ["Toller Tag. Danke an alle, die mitfiebern", "Ich liebe dieses Team", "Dankbar. Morgen geht's weiter", "Gute Stimmung bei uns"],
      cool: ["Ein Spiel nach dem anderen", "Zurück an die Arbeit", "Jeden Tag lernen", "Nächstes."],
      mutig: ["Wir sind nicht fertig. Nicht mal nah dran", "Dieses Team geht weit", "Druck ist ein Privileg", "Das Beste kommt noch"],
      kritisch: ["Nicht gut genug von mir. Geht auf mich", "Wir müssen besser sein, so einfach", "Harte Woche. Viel zu fixen", "Genug Ausreden, meine eingeschlossen"],
    },
  },
};
