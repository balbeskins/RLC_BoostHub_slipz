"use strict";

/**
 * The staff roles: what each one does per tier, what it needs and what it costs.
 * Pure data and small helpers, used by main.js and the tests. Texts are { de, en }.
 *
 * Effects marked as `scaled` follow the "Wirkung des Staffs" setting (easy +25 %, hard −25 %);
 * whole numbers (days, places, ± points) never change.
 */

const L = (de, en) => ({ de, en });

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
    text: (e) =>
      e.speed > 0
        ? L(`Beobachtung ${pct(e.speed)} kürzer · Potenzial auf ±${e.spread} genau`, `Scouting ${pct(e.speed)} shorter · potential within ±${e.spread}`)
        : L(`Normale Beobachtung · Potenzial auf ±${e.spread} genau`, `Normal scouting · potential within ±${e.spread}`),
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
    text: (e) => {
      const cut = e.cut ? L(` · Pause −${e.cut} ${e.cut === 1 ? "Tag" : "Tage"}`, ` · break −${e.cut} day${e.cut === 1 ? "" : "s"}`) : L("", "");
      const auto = e.autoFill ? L(" · Auto-Training mit Aufstellung", " · auto training picks players") : L(" · Auto-Training", " · auto training");
      return L(`+${pct(e.gain)} Trainingsgewinn${cut.de}${auto.de}`, `+${pct(e.gain)} training gains${cut.en}${auto.en}`);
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
    text: (e) =>
      L(
        `Moral-Verluste −${pct(e.cushion)} · Moral-Gewinne +${pct(e.boost)} · Formverlust nach Niederlagen −${pct(e.form)}`,
        `Morale losses −${pct(e.cushion)} · morale gains +${pct(e.boost)} · form loss after defeats −${pct(e.form)}`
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
    text: (e) =>
      L(
        `Passender Spielstil: ${pct(e.chance)} Chance pro gewonnener Serie auf +${e.gain.toFixed(2)}, halb so viel nach einer Niederlage`,
        `Matching playstyle: ${pct(e.chance)} chance per series won of +${e.gain.toFixed(2)}, half after a defeat`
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
    text: (e) => L(`Verletzungen und Krankheiten ${pct(e.shorten)} kürzer`, `Injuries and illness ${pct(e.shorten)} shorter`),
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
    text: (e) =>
      L(
        `Sponsoren +${pct(e.sponsor)} · Follower-Wachstum +${pct(e.followers)} · Pause nach Medienjobs −${e.rest} ${e.rest === 1 ? "Tag" : "Tage"}`,
        `Sponsors +${pct(e.sponsor)} · follower growth +${pct(e.followers)} · rest after media jobs −${e.rest} day${e.rest === 1 ? "" : "s"}`
      ),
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
    text: (e) => L(`Bau- und Ausbaukosten −${pct(e.discount)}`, `Building and upgrade costs −${pct(e.discount)}`),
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
    text: (e) =>
      L(`Lohnforderungen −${pct(e.cut)}${e.report ? " · Finanzbericht jeden Monat" : ""}`, `Wage demands −${pct(e.cut)}${e.report ? " · monthly finance report" : ""}`),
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
    text: (e) =>
      e.deep
        ? L("Monatsbericht · Gegner-Analyse mit Direktvergleich und Spielstilen", "Monthly report · opponent report with head-to-head and playstyles")
        : e.preview
          ? L("Monatsbericht · Gegner-Analyse vor jeder Serie", "Monthly report · opponent report before every series")
          : L("Monatsbericht mit Resultaten, besten Spielern und Baustellen", "Monthly report with results, best players and things to watch"),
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
    text: (e) =>
      L(
        `Spieler bis 21: ${pct(e.chance)} Chance pro Woche auf +${e.gain.toFixed(2)} · Akademie +${pct(e.academy)}`,
        `Players up to 21: ${pct(e.chance)} weekly chance of +${e.gain.toFixed(2)} · academy +${pct(e.academy)}`
      ),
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
    text: (e) =>
      L(
        `${e.capacity} ${e.capacity === 1 ? "Leihe" : "Leihen"} gleichzeitig · ${pct(e.chance)} Chance pro Spiel auf +${e.gain.toFixed(2)}`,
        `${e.capacity} loan${e.capacity === 1 ? "" : "s"} at once · ${pct(e.chance)} chance per game of +${e.gain.toFixed(2)}`
      ),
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
    text: (e) =>
      L(
        `Postet Ergebnisse und Titel · Kanäle +${pct(e.reach)}${e.announce ? " · kündigt Videos und Streams an" : ""}${e.calm ? " · beruhigt die Fans" : ""}`,
        `Posts results and titles · channels +${pct(e.reach)}${e.announce ? " · announces videos and streams" : ""}${e.calm ? " · calms the fans" : ""}`
      ),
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
