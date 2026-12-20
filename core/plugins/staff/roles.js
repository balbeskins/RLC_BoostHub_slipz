"use strict";

/**
 * The staff roles: what each one does per tier, what it needs and what it costs.
 * Pure data and small helpers, used by main.js and the tests. Texts are { de, en }.
 * A role's text(e, t): without t the effect as { de, en }; with t (ctx.t from main.js) one string in the game's
 * language, the numbers as placeholders so other languages find it in the language packs.
 *
 * Effects marked as `scaled` follow the "Wirkung des Staffs" setting (easy +25 %, hard −25 %);
 * whole numbers (days, places, ± points) never change.
 */

const L = (de, en) => ({ de, en });
const fillIn = (s, vars, lang) =>
  String(s).replace(/\{(\w+)\}/g, (m, k) => {
    const v = vars && vars[k];
    if (v == null) return m;
    return String(v && typeof v === "object" ? v[lang] : v);
  });
/**
 * An effect text: through t if there is one (a string), else { de, en } filled. A var may be such a piece
 * itself (a string with t, { de, en } without).
 * @param {((text: any, vars?: any) => string) | undefined} t @param {string} de @param {string} en @param {Record<string, any>} [vars]
 */
const X = (t, de, en, vars) => (typeof t === "function" ? t({ de, en }, vars) : L(fillIn(de, vars, "de"), fillIn(en, vars, "en")));

/** tier I, II, III: wage multiplier on the game's own scout wage, signing fee in weeks of wage */
const TIER_WAGE = [1, 1.8, 3.2];
const TIER_FEE_WEEKS = [0, 4, 12];
const TIER_NAMES = ["I", "II", "III"];

const pct = (x) => `${Math.round(x * 100)} %`;

const ROLES = [
  {
    key: "scout",
    name: L("Scout", "Scout"),
    icon: "target",
    max: 3,
    wage: 1,
    hq: [0, 2, 4],
    summary: L(
      "Beobachtet Spieler schneller und schätzt ihr Potenzial genauer ein. Die Nachwuchs-Akademie sucht mit deinen Scouts nach Talenten.",
      "Watches players faster and judges their potential more precisely. The youth academy searches for talents with your scouts."
    ),
    tiers: [
      { speed: 0, spread: 3, academy: 8 },
      { speed: 0.2, spread: 2, academy: 5 },
      { speed: 0.35, spread: 1, academy: 3 },
    ],
    scaled: ["speed"],
    limits: { speed: 0.5 },
    text: (e, t) =>
      e.speed > 0
        ? X(t, "Beobachtung {speed} kürzer · Potenzial auf ±{spread} genau", "Scouting {speed} shorter · potential within ±{spread}", { speed: pct(e.speed), spread: e.spread })
        : X(t, "Normale Beobachtung · Potenzial auf ±{spread} genau", "Normal scouting · potential within ±{spread}", { spread: e.spread }),
  },
  {
    key: "assistant_coach",
    name: L("Co-Trainer", "Assistant coach"),
    icon: "dumbbell",
    max: 1,
    wage: 1.2,
    hq: [0, 2, 4],
    summary: L(
      "Holt mehr aus jeder Trainingseinheit heraus, verkürzt die Pause zwischen den Einheiten und kann das Training selbst leiten.",
      "Gets more out of every training session, shortens the break between sessions and can run training on his own."
    ),
    tiers: [
      { gain: 0.05, cut: 0, autoFill: false },
      { gain: 0.1, cut: 1, autoFill: true },
      { gain: 0.15, cut: 2, autoFill: true },
    ],
    scaled: ["gain"],
    limits: { gain: 0.5 },
    text: (e, t) => {
      const cut = !e.cut ? "" : e.cut === 1 ? X(t, " · Pause −{n} Tag", " · break −{n} day", { n: e.cut }) : X(t, " · Pause −{n} Tage", " · break −{n} days", { n: e.cut });
      const auto = e.autoFill ? X(t, " · Auto-Training mit Aufstellung", " · auto training picks players") : X(t, " · Auto-Training", " · auto training");
      return X(t, "+{gain} Trainingsgewinn{cut}{auto}", "+{gain} training gains{cut}{auto}", { gain: pct(e.gain), cut, auto });
    },
  },
  {
    key: "mental_coach",
    name: L("Mentaltrainer", "Mental coach"),
    icon: "chat",
    max: 1,
    wage: 1,
    hq: [0, 3, 5],
    summary: L(
      "Fängt Rückschläge bei der Moral auf, verstärkt gute Stimmung im Team und sorgt dafür, dass eine verlorene Serie nicht so oft auf die Form schlägt.",
      "Cushions morale setbacks, strengthens a good mood in the team and keeps a lost series from hurting form as often."
    ),
    tiers: [
      { cushion: 0.15, boost: 0.05, form: 0.1 },
      { cushion: 0.25, boost: 0.1, form: 0.2 },
      { cushion: 0.35, boost: 0.15, form: 0.3 },
    ],
    scaled: ["cushion", "boost", "form"],
    limits: { cushion: 0.6, boost: 0.4, form: 0.6 },
    text: (e, t) =>
      X(
        t,
        "Moral-Verluste −{cushion} · Moral-Gewinne +{boost} · Formverlust nach Niederlagen −{form}",
        "Morale losses −{cushion} · morale gains +{boost} · form loss after defeats −{form}",
        { cushion: pct(e.cushion), boost: pct(e.boost), form: pct(e.form) }
      ),
  },
  {
    key: "playstyle_coach",
    name: L("Spielstil-Coach", "Playstyle coach"),
    icon: "play",
    max: 1,
    wage: 1.1,
    hq: [0, 3, 4],
    summary: L(
      "Arbeitet mit den Spielern, deren Spielstil zu seinem Schwerpunkt passt (Haupt- oder Nebenstil). Nach jeder Serie, in der sie gespielt haben, können sie sich verbessern, nach einem Sieg doppelt so oft wie nach einer Niederlage.",
      "Works with the players whose playstyle matches his focus (main or extra style). After every series they played in they can improve, twice as often after a win as after a defeat."
    ),
    tiers: [
      { chance: 0.25, gain: 0.05 },
      { chance: 0.35, gain: 0.07 },
      { chance: 0.45, gain: 0.1 },
    ],
    scaled: ["chance"],
    limits: { chance: 0.8 },
    text: (e, t) =>
      X(
        t,
        "Passender Spielstil: {chance} Chance pro gewonnener Serie auf +{gain}, halb so viel nach einer Niederlage",
        "Matching playstyle: {chance} chance per series won of +{gain}, half after a defeat",
        { chance: pct(e.chance), gain: e.gain.toFixed(2) }
      ),
  },
  {
    key: "physio",
    name: L("Physiotherapeut", "Physiotherapist"),
    icon: "pulse",
    max: 1,
    wage: 1,
    hq: [0, 3, 5],
    summary: L("Bringt verletzte und kranke Spieler schneller zurück.", "Brings injured and ill players back sooner."),
    tiers: [{ shorten: 0.15 }, { shorten: 0.25 }, { shorten: 0.4 }],
    scaled: ["shorten"],
    limits: { shorten: 0.6 },
    text: (e, t) => X(t, "Verletzungen und Krankheiten {pct} kürzer", "Injuries and illness {pct} shorter", { pct: pct(e.shorten) }),
  },
  {
    key: "media_trainer",
    name: L("Medientrainer", "Media trainer"),
    icon: "news",
    max: 1,
    wage: 1,
    hq: [0, 1, 3],
    summary: L(
      "Macht den Club für Sponsoren attraktiver, lässt die Follower deiner Spieler schneller wachsen und bringt sie nach einem Medienjob früher wieder für den nächsten in Frage.",
      "Makes the club more attractive to sponsors, grows your players' followers faster and gets them ready for the next media job sooner."
    ),
    tiers: [
      { sponsor: 0.08, followers: 0.1, rest: 1 },
      { sponsor: 0.15, followers: 0.2, rest: 2 },
      { sponsor: 0.25, followers: 0.3, rest: 3 },
    ],
    scaled: ["sponsor", "followers"],
    limits: { sponsor: 0.5, followers: 0.6 },
    text: (e, t) =>
      e.rest === 1
        ? X(t, "Sponsoren +{sponsor} · Follower-Wachstum +{followers} · Pause nach Medienjobs −{n} Tag", "Sponsors +{sponsor} · follower growth +{followers} · rest after media jobs −{n} day", { sponsor: pct(e.sponsor), followers: pct(e.followers), n: e.rest })
        : X(t, "Sponsoren +{sponsor} · Follower-Wachstum +{followers} · Pause nach Medienjobs −{n} Tage", "Sponsors +{sponsor} · follower growth +{followers} · rest after media jobs −{n} days", { sponsor: pct(e.sponsor), followers: pct(e.followers), n: e.rest }),
  },
  {
    key: "engineer",
    name: L("Ingenieur", "Engineer"),
    icon: "gear",
    max: 1,
    wage: 0.9,
    hq: [0, 0, 0],
    summary: L(
      "Plant Bauprojekte günstiger: Hauptquartier und Nachwuchs-Akademie kosten weniger. Braucht kein HQ, hilft also schon beim ersten Bau.",
      "Plans building projects for less: the headquarters and the youth academy cost less. Needs no HQ, so he helps with the very first build."
    ),
    tiers: [{ discount: 0.1 }, { discount: 0.2 }, { discount: 0.3 }],
    scaled: ["discount"],
    limits: { discount: 0.5 },
    text: (e, t) => X(t, "Bau- und Ausbaukosten −{pct}", "Building and upgrade costs −{pct}", { pct: pct(e.discount) }),
  },
  {
    key: "financial_director",
    name: L("Finanzdirektor", "Financial director"),
    icon: "coin",
    max: 1,
    wage: 1.1,
    hq: [0, 0, 0],
    summary: L(
      "Verhandelt die Löhne herunter: Spieler verlangen bei Transfers, Verlängerungen und als Free Agents weniger, Content Creator ebenso. Ab Stufe II schickt er jeden Monat einen Finanzbericht. Braucht kein HQ.",
      "Talks wages down: players ask for less in transfers, renewals and as free agents, and so do content creators. From tier II he sends a finance report every month. Needs no HQ."
    ),
    tiers: [
      { cut: 0.05, report: false },
      { cut: 0.1, report: true },
      { cut: 0.15, report: true },
    ],
    scaled: ["cut"],
    limits: { cut: 0.3 },
    text: (e, t) =>
      e.report
        ? X(t, "Lohnforderungen −{pct} · Finanzbericht jeden Monat", "Wage demands −{pct} · monthly finance report", { pct: pct(e.cut) })
        : X(t, "Lohnforderungen −{pct}", "Wage demands −{pct}", { pct: pct(e.cut) }),
  },
  {
    key: "data_analyst",
    name: L("Datenanalyst", "Data analyst"),
    icon: "chart",
    max: 1,
    wage: 1,
    hq: [0, 0, 0],
    summary: L(
      "Wertet deine Spiele aus: jeden Monat ein Bericht mit Resultaten, besten Spielern und Baustellen. Ab Stufe II eine Gegner-Analyse vor jeder Serie, ab Stufe III mit Direktvergleich und den Spielstilen des Gegners. Braucht kein HQ.",
      "Breaks down your games: every month a report with results, best players and things to watch. From tier II a scouting report before every series, from tier III with the head-to-head and the opponents' playstyles. Needs no HQ."
    ),
    tiers: [
      { monthly: true, preview: false, deep: false },
      { monthly: true, preview: true, deep: false },
      { monthly: true, preview: true, deep: true },
    ],
    text: (e, t) =>
      e.deep
        ? X(t, "Monatsbericht · Gegner-Analyse mit Direktvergleich und Spielstilen", "Monthly report · opponent report with head-to-head and playstyles")
        : e.preview
          ? X(t, "Monatsbericht · Gegner-Analyse vor jeder Serie", "Monthly report · opponent report before every series")
          : X(t, "Monatsbericht mit Resultaten, besten Spielern und Baustellen", "Monthly report with results, best players and things to watch"),
  },
  {
    key: "youth_coach",
    name: L("Nachwuchstrainer", "Youth coach"),
    icon: "star",
    max: 1,
    wage: 1,
    hq: [0, 2, 4],
    summary: L(
      "Fördert junge Spieler bis 21 im Kader jede Woche zusätzlich und beschleunigt das Wachstum in der Nachwuchs-Akademie.",
      "Gives young players up to 21 in the squad extra development every week and speeds up growth in the youth academy."
    ),
    tiers: [
      { chance: 0.2, gain: 0.15, academy: 0.1 },
      { chance: 0.3, gain: 0.15, academy: 0.2 },
      { chance: 0.45, gain: 0.15, academy: 0.3 },
    ],
    scaled: ["chance", "academy"],
    limits: { chance: 0.8, academy: 0.5 },
    text: (e, t) =>
      X(t, "Spieler bis 21: {chance} Chance pro Woche auf +{gain} · Akademie +{academy}", "Players up to 21: {chance} weekly chance of +{gain} · academy +{academy}", {
        chance: pct(e.chance),
        gain: e.gain.toFixed(2),
        academy: pct(e.academy),
      }),
  },
  {
    key: "loan_manager",
    name: L("Leihmanager", "Loan manager"),
    icon: "briefcase",
    max: 1,
    wage: 0.9,
    hq: [0, 2, 4],
    summary: L(
      "Verleiht Absolventen der Nachwuchs-Akademie an andere Clubs, wo sie Spielpraxis sammeln. Ohne ihn sind keine Leihen möglich.",
      "Loans youth academy graduates to other clubs where they get game time. Without him no loans are possible."
    ),
    tiers: [
      { capacity: 1, chance: 0.25, gain: 0.2 },
      { capacity: 2, chance: 0.35, gain: 0.2 },
      { capacity: 3, chance: 0.5, gain: 0.2 },
    ],
    scaled: ["chance"],
    limits: { chance: 0.8 },
    text: (e, t) =>
      e.capacity === 1
        ? X(t, "{n} Leihe gleichzeitig · {chance} Chance pro Spiel auf +{gain}", "{n} loan at once · {chance} chance per game of +{gain}", { n: e.capacity, chance: pct(e.chance), gain: e.gain.toFixed(2) })
        : X(t, "{n} Leihen gleichzeitig · {chance} Chance pro Spiel auf +{gain}", "{n} loans at once · {chance} chance per game of +{gain}", { n: e.capacity, chance: pct(e.chance), gain: e.gain.toFixed(2) }),
  },
  {
    // read by the Social Hub (creator-hub): what it posts, the reach and the calm are applied there
    key: "social_media",
    name: L("Social-Media-Manager", "Social media manager"),
    icon: "globe",
    max: 1,
    wage: 0.9,
    hq: [0, 1, 3],
    summary: L(
      "Postet für den Club auf Y: Ergebnisse, Titel und Meilensteine, ab Stufe II auch neue Videos und Streams. Lässt die Kanäle des Clubs schneller wachsen und beruhigt ab Stufe III die Fans nach Niederlagen.",
      "Posts for the club on Y: results, titles and milestones, from tier II also new videos and streams. Grows the club's channels faster and from tier III calms the fans after defeats."
    ),
    tiers: [
      { reach: 0.05, announce: false, calm: false },
      { reach: 0.1, announce: true, calm: false },
      { reach: 0.18, announce: true, calm: true },
    ],
    scaled: ["reach"],
    limits: { reach: 0.4 },
    text: (e, t) =>
      X(t, "Postet Ergebnisse und Titel · Kanäle +{reach}{announce}{calm}", "Posts results and titles · channels +{reach}{announce}{calm}", {
        reach: pct(e.reach),
        announce: e.announce ? X(t, " · kündigt Videos und Streams an", " · announces videos and streams") : "",
        calm: e.calm ? X(t, " · beruhigt die Fans", " · calms the fans") : "",
      }),
  },
];

const BY_KEY = new Map(ROLES.map((r) => [r.key, r]));

/** "easy" | "normal" | "hard" -> factor for scaled effects */
function strengthOf(difficulty) {
  return difficulty === "easy" ? 1.25 : difficulty === "hard" ? 0.75 : 1;
}

/** the effect numbers of a role at a tier (1..3), with the strength applied */
function effectOf(roleKey, tier, strength = 1) {
  const role = BY_KEY.get(roleKey);
  const t = clampTier(tier);
  if (!role || !t) return null;
  const out = { ...role.tiers[t - 1] };
  for (const k of role.scaled || []) {
    const limit = role.limits && role.limits[k] != null ? role.limits[k] : 1;
    out[k] = Math.min(limit, Math.round(out[k] * strength * 1000) / 1000);
  }
  return out;
}

/** tier from a save: 1..3, also the words an older staff mod used */
function tierOf(member) {
  if (!member) return 0;
  const raw = member.tier;
  if (raw === "bad") return 1;
  if (raw === "mid") return 2;
  if (raw === "best") return 3;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 1 ? Math.min(3, Math.floor(n)) : 1;
}

function clampTier(t) {
  const n = Math.floor(Number(t));
  return n >= 1 && n <= 3 ? n : 0;
}

// first and last names for new staff (made up for this plugin)
const FIRST = ["Lena", "Jonas", "Mara", "Elias", "Noemi", "Luca", "Selin", "Matteo", "Alva", "Ruben", "Ines", "Timo", "Yara", "Nico", "Lia", "Samuel", "Zoe", "Jan", "Nora", "Levin", "Amira", "Oskar", "Ella", "Dario", "Hana", "Malik", "Sina", "Teo"];
const LAST = ["Keller", "Brunner", "Meier", "Huber", "Fischer", "Weber", "Baumann", "Graf", "Frei", "Moser", "Roth", "Steiner", "Kunz", "Suter", "Lehmann", "Vogel", "Marti", "Bachmann", "Costa", "Novak", "Laurent", "Haddad", "Okafor", "Lindqvist", "Sato", "Ferreira"];

/** a name nobody on the staff has yet */
function pickName(used, rand = Math.random) {
  const taken = new Set([...used].map((n) => String(n).toLowerCase()));
  for (let i = 0; i < 60; i++) {
    const name = `${FIRST[Math.floor(rand() * FIRST.length)]} ${LAST[Math.floor(rand() * LAST.length)]}`;
    if (!taken.has(name.toLowerCase())) return name;
  }
  return `${FIRST[0]} ${LAST[0]} ${taken.size + 1}`;
}

module.exports = { ROLES, BY_KEY, TIER_WAGE, TIER_FEE_WEEKS, TIER_NAMES, L, strengthOf, effectOf, tierOf, clampTier, pickName };
