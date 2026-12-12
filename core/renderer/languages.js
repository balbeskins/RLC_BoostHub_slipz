"use strict";

/**
 * The window half of the language packs (the main half is boot/languages.js).
 *
 * The game draws its texts with window.I18N, which knows the languages in I18N.LANGS and reads each one's
 * texts from window.I18N_PACKS[code]. The core adds the packs' languages there, loads a pack's texts when it
 * is picked, and tells the core UI when the game's language changes: the core always shows the game's language.
 */
function setupLanguages({ boot, bridge, i18n, game, log, onChange }) {
  const info = boot.languages || { list: [], active: "en", pack: null };
  const I18N = window.I18N;
  const ours = new Map(info.list.map((l) => [l.code, l]));
  const loaded = new Set();

  function install(code, pack) {
    if (!pack) return;
    const packs = (window.I18N_PACKS = window.I18N_PACKS || {});
    const entry = ours.get(code);
    if (entry && entry.extends) packs[code] = Object.assign(packs[code] || {}, pack.game || {});
    else packs[code] = pack.game || {};
    if (code === "de") swissSpelling(packs.de);
    if (pack.core) i18n.addEnglish(code, pack.core);
    loaded.add(code);
  }

  // German in the whole game is written the Swiss way ("ss", never "ß"), like the core's own texts
  const swissed = window.I18N_PACKS && window.I18N_PACKS.de ? swissSpelling(window.I18N_PACKS.de) : 0;

  if (I18N && Array.isArray(I18N.LANGS)) {
    for (const l of info.list) {
      if (!l.extends && !I18N.LANGS.some((x) => x.code === l.code)) I18N.LANGS.push({ code: l.code, name: l.name, locale: l.locale, rtl: l.rtl });
    }
  }
  if (info.pack) install(info.active, info.pack);

  const current = () => (I18N && typeof I18N.getLanguage === "function" ? I18N.getLanguage() : info.active || "en");

  if (I18N && typeof I18N.setLanguage === "function" && !I18N.__rlcWrapped) {
    const original = I18N.setLanguage;
    const pending = new Map();
    I18N.setLanguage = function (code) {
      // a pack's language: fetch its texts first, then switch and redraw
      if (ours.has(code) && !loaded.has(code)) {
        if (!pending.has(code)) {
          pending.set(
            code,
            bridge
              .invoke("core", "lang.get", { code })
              .then((pack) => {
                install(code, pack);
                original.call(I18N, code);
                game.render();
                onChange(current());
              })
              .catch((e) => log.error(`language ${code} could not be loaded: ${e.message}`))
          );
        }
        return current();
      }
      const before = current();
      const result = original.call(I18N, code);
      if (result !== before) onChange(result);
      return result;
    };
    I18N.__rlcWrapped = true;
  }

  // The game read its language before the core was here and may have fallen back to English:
  // its next draw switches to the right one (the game syncs from its state on every draw).
  if ((info.active && info.active !== current()) || (swissed && current() === "de")) setTimeout(() => game.render(), 0);

  return {
    current,
    /**
     * switch the whole game (and the core) to a language. Through the game's I18N.setLanguage (our wrapper above:
     * a pack's language is fetched first, then switched and redrawn), then one redraw. A hidden "set-language"
     * button click did nothing: the game only acts on that action from its own settings screen. The click stays
     * as the fallback for a game without I18N.setLanguage. Returns the language now in use.
     */
    use(code) {
      if (!code) return current();
      if (I18N && typeof I18N.setLanguage === "function") {
        const before = current();
        const result = I18N.setLanguage(code);
        // a pack still loading redraws itself when it is there
        if (result === code && result !== before) {
          try {
            game.render();
          } catch (e) {
            log.warn(`language ${code}: redraw failed: ${e.message}`);
          }
        }
        return current();
      }
      const app = document.getElementById("app") || document.body;
      const b = document.createElement("button");
      b.type = "button";
      b.hidden = true;
      b.dataset.action = "set-language";
      b.dataset.code = code;
      app.appendChild(b);
      b.click();
      b.remove();
    },
    /** the languages the game offers, packs included */
    list() {
      return I18N && typeof I18N.languages === "function" ? I18N.languages() : [];
    },
  };
}

/** "ß" -> "ss" in every text of a language pack; returns how many texts changed */
function swissSpelling(pack) {
  let n = 0;
  if (!pack || typeof pack !== "object") return n;
  for (const k of Object.keys(pack)) {
    const v = pack[k];
    if (typeof v === "string" && /[ßẞ]/.test(v)) {
      pack[k] = v.replace(/ß/g, "ss").replace(/ẞ/g, "SS");
      n++;
    }
  }
  return n;
}

/** the game's translation of an English text in a language, if the game has one */
function gameText(en, lang) {
  const I18N = window.I18N;
  if (!I18N || typeof I18N.getLanguage !== "function" || I18N.getLanguage() !== lang) return null;
  try {
    if (!I18N.has(en)) return null;
    const out = I18N.tl(en);
    return out && out !== en ? out : null;
  } catch (e) {
    return null;
  }
}

module.exports = { setupLanguages, gameText, swissSpelling };
