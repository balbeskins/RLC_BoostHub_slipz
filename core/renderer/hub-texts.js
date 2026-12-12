"use strict";

/**
 * Game texts that reach the window already written out in English, so the game's own language pack never
 * sees them: the objectives ("Score 3 goals", "Season-long") come from the main process as finished
 * sentences, and the mails about them repeat those sentences. The German pack has every one of them as
 * a template ("Score {n} goal||Score {n} goals"), so here the finished sentence is matched back to its
 * template and written with the pack's German. Only while the game speaks German; nothing is stored.
 *
 * Mails the save keeps in English (written before the game's language was known, or by a sentence the pack
 * lacks) are read the same way, sentence by sentence; the core and plugins add the sentences the pack does
 * not have with addGameTexts({ "English {x}": "Deutsch {x}" }).
 */

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * @param {() => Record<string, any> | null} getPack  the pack of the game's current language
 */
function createResolver(getPack) {
  let pack = null;
  let templates = [];
  const cache = new Map();
  const extra = {};
  let extraSeen = 0;
  let extraVersion = 0;

  function build(p) {
    pack = p;
    extraSeen = extraVersion;
    cache.clear();
    templates = [];
    const all = Object.assign({}, extra, p || {});
    for (const key of Object.keys(all)) {
      if (key.indexOf("{") < 0) continue;
      const value = all[key];
      const forms = key.split("||");
      forms.forEach((form, i) => {
        const names = [];
        const src = form
          .split(/(\{[a-zA-Z0-9_]+\})/)
          .map((part) => {
            const m = /^\{([a-zA-Z0-9_]+)\}$/.exec(part);
            if (!m) return esc(part);
            names.push(m[1]);
            // a value never runs over the end of a sentence
            return m[1] === "n" ? "(\\d[\\d,.'’]*)" : "((?:(?![.!?]\\s+[A-ZÄÖÜ]).)+?)";
          })
          .join("");
        // a template that is only placeholders ("{a} {b}") would match any sentence
        if (form.replace(/\{[a-zA-Z0-9_]+\}/g, "").replace(/[^A-Za-z]/g, "").length < 4) return;
        let re;
        try {
          re = new RegExp("^" + src + "$");
        } catch (e) {
          return;
        }
        const plural = forms.length > 1 ? (i === 0 ? "one" : "other") : null;
        const weight = form.replace(/\{[a-zA-Z0-9_]+\}/g, "").replace(/[^A-Za-z]/g, "").length;
        templates.push({ re, names, value, plural, weight });
      });
    }
  }

  function fill(text, vars) {
    return String(text).replace(/\{([a-zA-Z0-9_]+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  }

  /** the pack's text for a finished English sentence, or null */
  function translate(en, depth) {
    const p = getPack();
    if (!p) return null;
    if (p !== pack || extraSeen !== extraVersion) build(p);
    if (cache.has(en)) return cache.get(en);
    let out = null;
    const direct = typeof p[en] === "string" ? p[en] : extra[en];
    if (typeof direct === "string") out = direct;
    else {
      // the template with the most own words wins ("{a} in {b}" must not beat a whole sentence)
      let best = null;
      let bestM = null;
      for (const tpl of templates) {
        if (best && tpl.weight <= best.weight) continue;
        const m = tpl.re.exec(en);
        if (m) {
          best = tpl;
          bestM = m;
        }
      }
      for (const tpl of best ? [best] : []) {
        const m = bestM;
        const vars = {};
        // a value inside can be a known text too ("Record: {cat}" with an English category)
        // (only phrases with a lowercase word in them: names like "Team Vitality" stay as they are)
        const phrase = (v) => / [a-z]{3,}/.test(v) || /^[a-z]{3,}$/.test(v);
        tpl.names.forEach((n, i) => (vars[n] = (!depth && n !== "n" && phrase(m[i + 1]) && translate(m[i + 1], 1)) || m[i + 1]));
        let v = tpl.value;
        if (v && typeof v === "object") {
          const n = Number(String(vars.n || "").replace(/[,.'’]/g, ""));
          v = v[n === 1 ? "one" : "other"] || v.other || v.one;
        }
        if (typeof v === "string") {
          out = fill(v, vars);
          break;
        }
      }
    }
    if (out === en) out = null;
    cache.set(en, out);
    return out;
  }

  /** more texts the pack lacks: { "English {x}": "Deutsch {x}" } (plurals: "a {n}||b {n}": { one, other }) */
  function add(map) {
    Object.assign(extra, map || {});
    extraVersion++;
  }

  return { translate, add };
}

/** sentences of the game the German pack does not have */
const CORE_DE = {
  "{from} have accepted {fee}, and you have joined {club} on {wage} a week for {n} season.||{from} have accepted {fee}, and you have joined {club} on {wage} a week for {n} seasons.": {
    one: "{from} hat {fee} angenommen, und du spielst jetzt bei {club}, für {wage} pro Woche und {n} Saison.",
    other: "{from} hat {fee} angenommen, und du spielst jetzt bei {club}, für {wage} pro Woche und {n} Saisons.",
  },
  "You were signed to start: you are in the team from the first game.": "Du wurdest als Stammspieler geholt: Du stehst ab dem ersten Spiel im Team.",
};

/** the finished English sentences of the objectives in a snapshot */
function objectivePhrases(S) {
  const groups = (S && S.player && S.player.objectives && S.player.objectives.groups) || [];
  const out = new Set();
  for (const g of groups) {
    if (g && g.name) out.add(g.name);
    for (const o of (g && g.objectives) || []) if (o && o.text) out.add(o.text);
  }
  return [...out];
}

/**
 * Write the objectives' sentences in German wherever the game shows them (objectives page, mails, home).
 * @param {{ hooks: any, game: any, log: any }} RLC
 */
function installHubTexts(RLC) {
  const lang = () => (window.I18N && window.I18N.getLanguage ? window.I18N.getLanguage() : "en");
  const resolver = createResolver(() => (lang() === "de" && window.I18N_PACKS ? window.I18N_PACKS.de : null));
  resolver.add(CORE_DE);

  function run() {
    if (lang() !== "de") return;
    const app = document.getElementById("app");
    if (!app) return;
    const pairs = objectivePhrases(RLC.game.snapshot())
      .map((en) => [en, resolver.translate(en)])
      .filter(([en, de]) => de && de !== en)
      .sort((a, b) => b[0].length - a[0].length);
    const walker = document.createTreeWalker(app, NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n);
    for (const node of nodes) {
      let text = node.nodeValue;
      if (!text || !/[A-Za-zß]/.test(text)) continue;
      let changed = false;
      // texts the save already holds (old mails, news) keep their "ß": shown the Swiss way like the rest
      if (text.indexOf("ß") >= 0) {
        text = text.replace(/ß/g, "ss");
        changed = true;
      }
      for (const [en, de] of pairs) {
        if (text.indexOf(en) < 0) continue;
        text = text.split(en).join(de);
        changed = true;
      }
      if (changed) node.nodeValue = text;
    }
    // mails: each sentence on its own
    for (const box of app.querySelectorAll(".msg-title, .msg-body, .msg-text")) {
      const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      const list = [];
      for (let n = w.nextNode(); n; n = w.nextNode()) list.push(n);
      for (const node of list) {
        const text = node.nodeValue;
        if (!text || !/[A-Za-z]{3}/.test(text)) continue;
        const parts = text.split(/(?<=[.!?])(\s+)(?=[A-ZÄÖÜ])/);
        let changed = false;
        for (let i = 0; i < parts.length; i += 2) {
          const de = parts[i] && parts[i].trim() ? resolver.translate(parts[i].trim()) : null;
          if (de) {
            parts[i] = parts[i].replace(parts[i].trim(), () => de);
            changed = true;
          }
        }
        if (changed) node.nodeValue = parts.join("");
      }
    }
  }

  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      try {
        run();
      } catch (e) {
        RLC.log.warn("game texts:", e);
      }
    });
  };
  try {
    RLC.hooks.around("hub:render", "core", (next, ...args) => {
      const out = next(...args);
      queue();
      return out;
    });
  } catch (e) {
    RLC.log.warn("game texts: hub:render not found");
  }
  // parts of a screen are drawn on their own (the agency's mails, the inbox): watch for new text
  const app = document.getElementById("app");
  if (app) new MutationObserver(queue).observe(app, { childList: true, subtree: true });
  queue();
  return { translate: (en) => resolver.translate(en), add: (map) => (resolver.add(map), queue()), run };
}

module.exports = { createResolver, objectivePhrases, installHubTexts };
