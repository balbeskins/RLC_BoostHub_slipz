"use strict";

const book = require("./book");

/**
 * Records (main process): keeps the record book in the career save and reports broken records.
 *
 *  - first time on a save: built from everything the save holds (silently), plus what the old
 *    "records-book" addon kept, if the save has it (read only)
 *  - after every match and every simulated day: brought up to date; a broken record goes to the window
 *    (popup) and, if wanted, into the game's inbox (the game's own pushInbox)
 */
module.exports = function activate(ctx) {
  const store = ctx.store.define({ version: 1, defaults: () => book.empty() });

  const pushInbox = () => {
    const f = ctx.game.get("league", "pushInbox");
    return typeof f === "function" ? f : null;
  };
  if (!pushInbox()) ctx.log.warn("league pushInbox not found: no inbox mail for broken records");

  // the language of the window (sent with every snapshot), else the game's own i18n
  let winLang = null;
  ctx.events.on("game:snapshot", ({ snapshot }) => {
    if (snapshot && typeof snapshot.lang === "string") winLang = snapshot.lang;
  });
  const lang = () => {
    let l = winLang;
    try {
      const info = l ? null : ctx.game.get("main", "languageInfo");
      if (typeof info === "function") l = (info() || {}).lang || null;
      const i18n = l ? null : ctx.game.get("main", "I18N");
      if (i18n && typeof i18n.getLanguage === "function") l = i18n.getLanguage();
    } catch (e) {
      /* English below */
    }
    return l || null;
  };
  // texts in the window's language (ctx.t: other languages by the English text); by hand in tests without ctx.t
  const tx = (o, vars) => {
    const l = lang();
    if (typeof ctx.t === "function") return ctx.t(o, vars, l || undefined);
    return String(o[l === "de" ? "de" : "en"] || o.en).replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m));
  };

  /** what changes the book: played series, finished events, the season */
  function signature(state) {
    let played = 0;
    for (const f of state.fixtures || []) if (f && f.played) played++;
    let done = 0;
    for (const e of state.events || []) if (e && e.stage === "done") done++;
    for (const evs of Object.values(state.regionEvents || {})) for (const e of evs || []) if (e && e.stage === "done") done++;
    return [state.season, (state.seasonHistory || []).length, played, done, state.currentDate].join("|");
  }
  const lastSig = new WeakMap();

  /** bring the book up to date; true when something was broken */
  function refresh(state, notify) {
    if (!state || typeof state !== "object") return [];
    const sig = signature(state);
    if (lastSig.get(state) === sig) return [];
    const data = store.get(state);
    if (!data.built) {
      const old = book.importOld(state);
      if (old) {
        for (const [id, entries] of Object.entries(old)) data.books[id] = book.merge(data.books[id], entries);
        ctx.log.info("records: imported the old records-book entries of this save");
      }
    }
    const mode = ctx.settings.get("notify", state);
    const broken = book.update(data, state, {
      notify: notify && mode !== "off",
      minGames: Number(ctx.settings.get("minGames", state)) || 0,
    });
    lastSig.set(state, sig);
    if (!broken.length) return [];
    const ids = { userTeamId: state.userTeamId, userPlayerId: state.userPlayerId };
    const items = [];
    for (const br of broken) {
      const item = book.newsItem(data, br, state, ids);
      if (mode === "mine" && !item.mine) {
        item.seen = true; // kept in the book, but no popup or mail
        continue;
      }
      items.push(item);
    }
    if (!items.length) return [];
    // the career's shared memory: stories, rivals and replies can refer to it later
    for (const it of items) {
      ctx.career.remember({ type: "record", text: `${it.who}: ${it.cat} ${it.v}`, players: it.pid != null ? [it.pid] : [], teams: it.tid != null ? [it.tid] : [], data: { cat: it.cat, v: it.v, prev: it.prevV, mine: !!it.mine } });
    }
    mail(state, items);
    ctx.ui.push("broken", items);
    return items;
  }

  function mail(state, items) {
    if (ctx.settings.get("mail", state) === false) return;
    const f = pushInbox();
    if (!f) return;
    for (const it of items.slice(0, 3)) {
      const c = book.catById.get(it.cat);
      if (!c) continue;
      const who = it.team ? `${it.who} (${it.team})` : it.who;
      const was = it.prevTeam ? `${it.prevWho} (${it.prevTeam})` : it.prevWho;
      try {
        f(state, {
          type: "news",
          title: tx({ de: "Rekord: {cat}", en: "Record: {cat}" }, { cat: tx(c.label) }),
          body: tx(
            {
              de: "{who} stellt einen neuen Rekord auf: {v} {unit}. Der alte Rekord von {was} lag bei {old}. Alle Rekorde findest du unter Statistiken → Rekorde.",
              en: "{who} sets a new record: {v} {unit}. The old record by {was} was {old}. Every record is under Stats → Records.",
            },
            { who, v: it.v, unit: tx(c.unit), was, old: it.prevV }
          ),
        });
      } catch (e) {
        ctx.log.warn("inbox mail failed: " + e.message);
      }
    }
  }

  const guard = (fn) => (payload) => {
    try {
      fn(payload);
    } catch (e) {
      ctx.log.error("records update failed:", e);
    }
  };
  // a save played before this plugin: the book is built right away, without news
  ctx.events.on("game:career-loaded", guard(({ state }) => refresh(state, false)));
  ctx.events.on("game:day-advanced", guard(({ state }) => refresh(state, true)));
  ctx.events.on("game:match-finished", guard(({ state, ok }) => ok !== false && refresh(state, true)));

  // ---- for the window

  ctx.actions.register("book", () => {
    const state = ctx.game.state();
    if (!state) return null;
    refresh(state, true);
    const data = store.get(state);
    return {
      books: data.books,
      teams: book.teamsOf(state, data.books),
      games: data.games,
      season: state.season,
      userTeamId: state.userTeamId,
      userPlayerId: state.userPlayerId,
      saved: true,
    };
  });
  ctx.actions.register("news", () => {
    const state = ctx.game.state();
    if (!state) return [];
    return store.get(state).news.filter((n) => !n.seen).slice(-5);
  });
  ctx.actions.register("seen", (p) => {
    const state = ctx.game.state();
    if (!state) return false;
    const ids = p && Array.isArray(p.ids) ? p.ids : null;
    for (const n of store.get(state).news) if (!ids || ids.includes(n.id)) n.seen = true;
    return true;
  });
};
