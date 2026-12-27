// @ts-check
"use strict";

/**
 * Which BoostHub plugin does what an add-on of the RLC Hub Addon Manager did (issue 86). Pure: main.js reads the
 * folders and the career, the page draws what comes out of here.
 *
 *  has   "yes" BoostHub does the same, "part" a part of it, "no" not in BoostHub
 *  by    the BoostHub plugin that does it ("" when the game itself or the menu does)
 *  data  "yes": the BoostHub plugin takes over what the add-on kept in the career
 *  note  one plain line, when it needs one
 */

const L = (/** @type {string} */ de, /** @type {string} */ en) => ({ de, en });

/** by the add-on's id */
const BY_ID = {
  archives: { has: "yes", by: "archives" },
  "first-touch-awards": { has: "yes", by: "awards", data: "yes" },
  "car-presets": { has: "yes", by: "car-presets", data: "yes" },
  "club-business": { has: "yes", by: "club-business", data: "yes" },
  "club-offers": { has: "yes", by: "club-offers", data: "yes" },
  "duel-titles": { has: "yes", by: "titles" },
  ewc: { has: "yes", by: "ewc" },
  "keep-rl-open": { has: "yes", by: "keep-rl-open" },
  "multi-world-champion": { has: "yes", by: "titles" },
  "my-career": { has: "yes", by: "career-history" },
  "play-as-pro": { has: "yes", by: "play-as-pro", data: "yes" },
  "records-book": { has: "yes", by: "records", data: "yes" },
  "rlc-events": { has: "yes", by: "ewc", note: L("Hilfsteil anderer Addons, hier nicht nötig.", "A helper of other add-ons, not needed here.") },
  "rlcs-1v1-2v2": { has: "yes", by: "duo-picks" },
  "sim-rest": { has: "yes", by: "sim-rest" },
  "staff-rework": { has: "yes", by: "staff" },
  "title-pick": { has: "yes", by: "titles", data: "yes" },
  "youth-academy": { has: "yes", by: "youth-academy", data: "yes" },
};

/** by words of its name: versions of an add-on differ in their ids, and the Modifier is many add-ons in one */
const BY_NAME = [
  [/away on orange/i, { has: "no", by: "", note: L("RL Career Hub stellt dich in Karrierespielen immer auf Blau. Dagegen anzukämpfen könnte Ergebnisse verfälschen.", "RL Career Hub always puts you on blue in career matches. Fighting that could spoil results.") }],
  [/quick sim|fast sim/i, { has: "part", by: "career-ui", note: L("«Bis zum nächsten Termin» schaltet den Kalender Tag für Tag weiter.", "\"To next event\" moves the calendar day by day.") }],
  [/keep (game|rl|rocket league) open/i, { has: "yes", by: "keep-rl-open" }],
  [/sim the rest/i, { has: "yes", by: "sim-rest" }],
  [/first touch awards/i, { has: "yes", by: "awards", data: "yes" }],
  [/title pick/i, { has: "yes", by: "titles", data: "yes" }],
  [/world champion title/i, { has: "yes", by: "titles" }],
  [/1v1 (&|and) 2v2 titles/i, { has: "yes", by: "titles" }],
  [/rlcs 1v1/i, { has: "yes", by: "duo-picks" }],
  [/esports world cup/i, { has: "yes", by: "ewc" }],
  [/world editor/i, { has: "part", by: "world-plus", note: L("Der World-Editor von World plus kommt ohne dieses Addon aus.", "World plus's own World editor does without this add-on.") }],
  [/pro camera/i, { has: "no", by: "" }],
  [/transfer budget/i, { has: "no", by: "" }],
  [/modifier: betting/i, { has: "yes", by: "lifestyle" }],
  [/modifier: (matches|season tab|office)/i, { has: "yes", by: "career-ui", note: L("BoostHub hat eigene Seiten dafür.", "BoostHub has pages of its own for this.") }],
  [/modifier: tournaments/i, { has: "yes", by: "tournaments" }],
  [/modifier: y feed/i, { has: "yes", by: "y-social" }],
  [/modifier: season almanac/i, { has: "yes", by: "archives" }],
  [/modifier: ceremonies/i, { has: "yes", by: "awards" }],
  [/modifier: music/i, { has: "yes", by: "menu-music" }],
  [/modifier: settings/i, { has: "yes", by: "career-settings" }],
  [/^(rl career )?modifier/i, { has: "no", by: "" }],
  [/archives/i, { has: "yes", by: "archives" }],
  [/club business/i, { has: "yes", by: "club-business", data: "yes" }],
  [/club offers/i, { has: "yes", by: "club-offers", data: "yes" }],
  [/my career/i, { has: "yes", by: "career-history" }],
  [/staff rework/i, { has: "yes", by: "staff" }],
  [/youth academy/i, { has: "yes", by: "youth-academy", data: "yes" }],
  [/records? book/i, { has: "yes", by: "records", data: "yes" }],
  [/car presets/i, { has: "yes", by: "car-presets", data: "yes" }],
  [/play as a pro/i, { has: "yes", by: "play-as-pro", data: "yes" }],
];

/** was there something of it in this career, and did it really come along? st: the career */
function cameAlong(/** @type {any} */ st, /** @type {string} */ id, /** @type {any} */ kept, /** @type {any} */ x) {
  if (!x || x.data !== "yes") return false;
  // these two kept theirs in a place of their own
  if (x.by === "club-business") return !!st.rlcBiz;
  if (x.by === "club-offers") return !!st.rlcJobs;
  if (!(id in kept)) return false;
  // an academy built in BoostHub already stays; only one that was taken over has the mark
  if (x.by !== "youth-academy") return true;
  const own = st.rlcCore && st.rlcCore.plugins && st.rlcCore.plugins["youth-academy"];
  return !!(own && own.data && own.data.fromAddon);
}

/** a readable name from an id: "records-book" -> "Records book" */
const nameFrom = (/** @type {string} */ id) => {
  const s = String(id).replace(/[-_]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

/** what BoostHub has for one add-on, or null when it is not known here @param {{ id: string, name?: string }} a */
function find(a) {
  const id = String((a && a.id) || "");
  if (Object.prototype.hasOwnProperty.call(BY_ID, id)) return /** @type {any} */ (BY_ID)[id];
  const name = String((a && a.name) || "");
  for (const text of [name, nameFrom(id)]) for (const [re, x] of BY_NAME) if (text && /** @type {RegExp} */ (re).test(text)) return x;
  return null;
}

/** the few fields of an addon.json the page shows, all of them short plain texts */
function clean(/** @type {any} */ j) {
  const s = (/** @type {any} */ v, /** @type {number} */ n) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, n) : "");
  const id = s(j && j.id, 60);
  if (!/^[A-Za-z0-9._-]+$/.test(id)) return null;
  return { id, name: s(j.name, 80) || nameFrom(id), version: s(j.version, 20), author: s(j.author, 40), license: s(j.license, 80), hidden: j.hidden === true };
}

/**
 * The page's rows: every add-on this career was played with, then the others that are installed.
 * @param {{ installed: any[], state: any, plugins: { id: string, enabled: boolean, title?: any, name?: string }[] }} o
 */
function rows(o) {
  const st = o.state && typeof o.state === "object" ? o.state : {};
  const kept = st.hubPlusData && typeof st.hubPlusData === "object" ? st.hubPlusData : {};
  const on = new Set([...(st.hubPlus && Array.isArray(st.hubPlus.on) ? st.hubPlus.on : []), ...Object.keys(kept)].filter((x) => typeof x === "string"));
  const by = new Map(o.installed.map((a) => [a.id, a]));
  const plugins = new Map((o.plugins || []).map((p) => [p.id, p]));
  const out = [];
  for (const id of new Set([...on, ...by.keys()])) {
    const a = by.get(id) || clean({ id });
    if (!a || (a.hidden && !on.has(id))) continue;
    const x = find(a);
    const p = x && x.by ? plugins.get(x.by) : null;
    out.push({
      id,
      name: a.name,
      version: a.version,
      author: a.author,
      license: a.license,
      career: on.has(id),
      has: x ? x.has : "unknown",
      by: p ? { id: p.id, title: p.title || p.name || p.id, on: p.enabled !== false } : null,
      data: cameAlong(st, id, kept, x) ? "yes" : null,
      note: (x && x.note) || null,
    });
  }
  const order = { yes: 0, part: 1, no: 2, unknown: 3 };
  return out.sort((a, b) => Number(b.career) - Number(a.career) || order[/** @type {keyof typeof order} */ (a.has)] - order[/** @type {keyof typeof order} */ (b.has)] || a.name.localeCompare(b.name));
}

module.exports = { BY_ID, BY_NAME, find, clean, rows, nameFrom };
