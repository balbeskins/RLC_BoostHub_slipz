"use strict";

const logic = require("./logic");
const { texts } = require("./texts");

/**
 * Awards (main process).
 *
 *  - When the season is over (the game's own seasonComplete: Worlds and every other event done), the winners are
 *    picked once and stored; the window then shows the ceremony.
 *  - When the ceremony was seen (or skipped, or turned off, or the next season starts) the season is "settled":
 *    golden titles, prize money, news, posts and an inbox mail for the player's own awards.
 *  - Everything is kept in ctx.store (per career). Data of the old "First Touch Awards" add-on is imported once,
 *    read only.
 */
module.exports = function activate(ctx) {
  /** full ceremonies are kept for this many seasons, older ones keep their winners only */
  const KEEP_FULL = 12;
  /** season scores kept for Rookie / Golden Ascent */
  const KEEP_SCORES = 3;
  const OLD_ADDON = "first-touch-awards";

  const store = ctx.store.define({
    version: 1,
    defaults: () => ({ ceremonies: {}, awards: [], scores: {}, pending: null, settled: {}, imported: false }),
  });

  const fn = (scope, name) => {
    const v = ctx.game.get(scope, name);
    return typeof v === "function" ? v : null;
  };
  const league = (name) => fn("league", name);
  const env = () => ({
    playerById: league("playerById"),
    teamById: league("teamById"),
    rankingPoints: league("rankingPoints"),
    currentCup: league("currentCup"),
    seasonYear: fn("titles", "seasonYear"),
  });
  const g = () => logic.makeEnv(env());

  // ------------------------------------------------------------------ language of the texts we write

  let lang = null;
  function language() {
    if (lang) return lang;
    try {
      const info = fn("main", "languageInfo");
      const l = info && info();
      if (l && typeof l.lang === "string") return l.lang;
    } catch (e) {
      /* default */
    }
    return "de";
  }
  /** the texts in that language: ctx.t (other languages by the English text), by hand in tests without ctx.t */
  function textsNow() {
    const l = String(language() || "").toLowerCase();
    const code = l.startsWith("de") ? "de" : l || "en";
    return texts(l, typeof ctx.t === "function" ? (o) => ctx.t(o, undefined, code) : undefined);
  }

  // ------------------------------------------------------------------ golden titles in the game's list

  const addedKinds = [];
  const addedTiers = [];
  function registerTitles() {
    const KINDS = ctx.game.get("titles", "KINDS");
    const TIER = ctx.game.get("titles", "TIER");
    if (!KINDS || typeof KINDS !== "object") {
      ctx.log.warn("titles.KINDS not found: golden titles are off");
      return false;
    }
    // the gold of a world title, taken from the game's own World Champion title
    const base = KINDS.worlds_champion || Object.values(KINDS)[0];
    const baseId = base && base.id;
    const id = typeof baseId === "function" ? () => baseId() : () => baseId;
    for (const [k, def] of Object.entries(logic.TITLES)) {
      if (!KINDS[k]) {
        KINDS[k] = { id, text: def.text };
        addedKinds.push(k);
      }
      if (TIER && typeof TIER === "object" && TIER[k] == null) {
        TIER[k] = def.tier;
        addedTiers.push(k);
      }
    }
    return true;
  }
  const titlesReady = registerTitles();

  // ------------------------------------------------------------------ the season is over: pick the winners

  function seasonOver(state) {
    const complete = league("seasonComplete");
    if (complete) {
      try {
        return !!complete(state);
      } catch (e) {
        ctx.log.warn("seasonComplete failed: " + e.message);
        return false;
      }
    }
    const list = state.events || [];
    return list.length > 0 && list.every((ev) => ev && ev.stage === "done");
  }

  /** build the ceremony of the current season when it is due (force: even if the game says it is not over) */
  function check(state, force) {
    if (!state || !Array.isArray(state.players) || !Array.isArray(state.teams)) return null;
    if (!ctx.game.runsFor(state)) return null;
    const d = store.get(state);
    const season = Number(state.season);
    if (d.ceremonies[season]) return d.ceremonies[season];
    if (!force && !seasonOver(state)) return null;
    return build(state);
  }

  function build(state) {
    const d = store.get(state);
    const season = Number(state.season);
    const out = logic.computeSeason(state, env(), { scores: d.scores, awards: d.awards });
    d.ceremonies[season] = out.ceremony;
    d.awards = d.awards.filter((a) => a.s !== season).concat(out.awards);
    d.scores[season] = out.scores;
    for (const s of Object.keys(d.scores).map(Number).sort((a, b) => b - a).slice(KEEP_SCORES)) delete d.scores[s];
    for (const s of Object.keys(d.ceremonies).map(Number)) {
      if (s <= season - KEEP_FULL && !d.ceremonies[s].trimmed) d.ceremonies[s] = logic.trimCeremony(d.ceremonies[s]);
    }
    ctx.log.info(`season ${season}: ${out.awards.length} award(s) from ${out.ceremony.events} event(s)`);
    for (const a of out.awards) {
      ctx.career.remember({ type: "award", text: `${a.c}: ${a.n}`, players: a.p != null ? [a.p] : [], teams: a.t != null ? [a.t] : [], data: { cat: a.c, season, mine: !!a.u } });
    }
    if (!out.awards.length) {
      d.settled[season] = state.currentDate || true;
      return out.ceremony;
    }
    d.pending = season;
    if (ctx.settings.get("ceremony") === false) settle(state, season);
    ctx.ui.push("ready", { season });
    return out.ceremony;
  }

  // ------------------------------------------------------------------ settle: titles, prizes, news, posts, mail

  function settle(state, season) {
    const d = store.get(state);
    if (d.pending === season) d.pending = null;
    if (d.settled[season] || !d.ceremonies[season]) return false;
    d.settled[season] = state.currentDate || true;
    const won = d.awards.filter((a) => a.s === season);
    const cer = d.ceremonies[season];
    const step = (what, run) => {
      try {
        run();
      } catch (e) {
        ctx.log.error(`${what} failed:`, e);
      }
    };
    if (ctx.settings.get("titles", state) !== false) step("titles", () => grantTitles(state, won));
    const prizes = ctx.settings.get("prizes", state) !== false ? payPrizes(state, won) : { list: mineOf(state, won), cash: 0 };
    if (prizes.list.length) step("inbox", () => mail(state, cer, prizes));
    if (ctx.settings.get("posts", state) !== false) {
      step("posts", () => posts(state, cer));
      step("news", () => news(state, cer));
    }
    return true;
  }

  function grantTitles(state, won) {
    if (!titlesReady) return;
    const give = fn("titles", "give");
    for (const a of won) {
      const cat = logic.CAT[a.c];
      if (!cat || !cat.title || a.p == null || !a.y) continue;
      const p = g().playerById(state, a.p);
      if (!p) continue;
      const title = { k: cat.title, y: a.y };
      if (give) give(p, title);
      else {
        if (!Array.isArray(p.titles)) p.titles = [];
        if (!p.titles.some((x) => x && !x.id && x.k === title.k && x.y === title.y)) p.titles.push(title);
      }
    }
  }

  /** the awards that belong to the player (player career) or the club (manager career) */
  function mineOf(state, won) {
    const player = state.mode === "player";
    return won.filter((a) => {
      if (a.c === "squad") return a.t === state.userTeamId;
      if (player) return a.p != null && a.p === state.userPlayerId;
      const p = g().playerById(state, a.p);
      return !!p && p.teamId === state.userTeamId;
    });
  }

  /** prize money: club budgets get the full amount, a player's own wallet a fifth (wages are much smaller there) */
  const PLAYER_SHARE = 0.2;
  const prizeOf = (state, a) => {
    const full = (logic.CAT[a.c] && logic.CAT[a.c].prize) || 0;
    return state.mode === "player" ? Math.round((full * PLAYER_SHARE) / 500) * 500 : full;
  };

  function payPrizes(state, won) {
    // a career together: the host writes down the friends' awards, a friend's hub is paid by the host's word
    const tg = state.mode === "player" && ctx.services && ctx.services.has("together") ? ctx.services.get("together") : null;
    if (tg && typeof tg.prize === "function") {
      let away = false;
      for (const a of won) {
        const of = a.c === "squad" ? (state.players || []).filter((p) => p && p.teamId === a.t).map((p) => p.id) : a.p != null ? [a.p] : [];
        for (const pid of of) if (tg.prize(state, pid, { id: `award|${a.c}|${a.s}`, name: `RLC Awards ${a.y || a.s}`, amount: prizeOf(state, a) })) away = away || pid === state.userPlayerId;
      }
      if (away) return { list: mineOf(state, won).map((a) => ({ ...a, amount: 0 })), cash: 0 };
    }
    const list = mineOf(state, won).map((a) => ({ ...a, amount: prizeOf(state, a) }));
    let cash = 0;
    for (const a of list) cash += a.amount;
    if (!cash) return { list, cash: 0 };
    const label = `RLC Awards ${list[0].y || list[0].s}`;
    if (state.mode === "player") {
      if (!state.wallet || typeof state.wallet !== "object") state.wallet = { balance: 0 };
      state.wallet.balance = (Number(state.wallet.balance) || 0) + cash;
    } else {
      const team = g().teamById(state, state.userTeamId);
      if (!team) return { list, cash: 0 };
      team.budget = (Number(team.budget) || 0) + cash;
      const ledger = league("pushLedger");
      if (ledger) {
        try {
          ledger(state, "prize", cash, label);
        } catch (e) {
          ctx.log.warn("ledger entry failed: " + e.message);
        }
      }
    }
    return { list, cash };
  }

  function mail(state, cer, prizes) {
    const push = league("pushInbox");
    if (!push) return;
    const x = textsNow();
    const player = state.mode === "player";
    const year = cer.year || cer.season;
    const lines = prizes.list.map((a) => {
      const cat = logic.CAT[a.c];
      const prize = prizes.cash && a.amount ? ` (+${x.money(a.amount)})` : "";
      const who = player || a.c === "squad" ? "" : ` · ${a.n}`;
      return `- ${x.single(cat)}${who}${prize}`;
    });
    const body = [x.t(player ? "mailIntro" : "mailIntroClub", { year }), "", ...lines];
    if (prizes.cash) body.push("", x.t(player ? "mailPrize" : "mailPrizeClub", { cash: x.money(prizes.cash) }));
    push(state, { type: "news", title: x.t(player ? "mailTitle" : "mailTitleClub", { year }), body: body.join("\n") });
  }

  function valueText(x, cat, n) {
    if (cat.rate) return x.t("perGame", { v: Number(n.r).toFixed(2) });
    if (cat.key === "ascent") return x.t("plus", { v: n.v });
    return x.t("points", { v: n.v });
  }

  function posts(state, cer) {
    const pushPost = league("pushPost");
    if (!pushPost) return;
    const handleFor = league("handleFor");
    const x = textsNow();
    const year = cer.year || cer.season;
    const followers = 380000 + Object.keys(store.get(state).ceremonies).length * 8000;
    const official = (text) => pushPost(state, Math.random, { kind: "fan", authorId: -1, name: x.t("account"), handle: "rlcawards", club: "", followers, verified: true, text });
    const react = (a, award) => {
      const p = a.p != null ? g().playerById(state, a.p) : null;
      if (!p || p.isUser) return; // the player's own account stays the player's
      const team = p.teamId >= 0 ? g().teamById(state, p.teamId) : null;
      const handle = handleFor ? handleFor(p.name) : String(p.name).toLowerCase().replace(/[^a-z0-9]/g, "");
      pushPost(state, Math.random, {
        kind: "player",
        authorId: p.id,
        name: p.name,
        handle,
        club: team ? team.name : "",
        followers: Number(p.followers) || 0,
        verified: (Number(p.followers) || 0) >= 50000,
        text: x.reaction(Number(p.id) + Number(cer.season), { award, year }),
      });
    };
    for (const c of cer.cats) {
      const cat = logic.CAT[c.key];
      if (!cat) continue;
      if (c.key === "regional") {
        const list = (c.regions || []).filter((r) => r.nominees[0]).map((r) => `${r.name}: ${r.nominees[0].n} (${r.nominees[0].tm})`);
        if (list.length) official(x.t("postRegional", { year, list: list.join(" | ") }));
        continue;
      }
      const w = c.nominees && c.nominees[0];
      if (!w) continue;
      if (c.key === "squad") {
        official(x.t("postSquad", { year, team: w.tn, players: (w.ps || []).join(", "), value: x.t("points", { v: w.v }) }));
        continue;
      }
      const vars = { emoji: x.emoji(c.key), award: x.label(cat), year, name: w.n, team: w.tn || w.tm, value: valueText(x, cat, w), g: w.g, a: w.a, s: w.s, m: w.m, gp: w.gp, from: w.from };
      if (c.key === "wheel") official(x.t("postWheel", vars));
      else if (c.key === "superwheel") official(x.t("postSuper", { ...vars, value: w.v }));
      else official(x.t("postPlayer", vars));
      react({ p: w.p }, x.single(cat));
    }
  }

  function news(state, cer) {
    const pushNews = league("pushNews");
    const pushHeadline = league("pushHeadline");
    const x = textsNow();
    const year = cer.year || cer.season;
    const wheel = cer.cats.find((c) => c.key === "wheel");
    const w = wheel && wheel.nominees[0];
    const lines = cer.cats
      .map((c) => {
        const cat = logic.CAT[c.key];
        if (!cat) return null;
        if (c.key === "regional") {
          const list = (c.regions || []).filter((r) => r.nominees[0]).map((r) => `${r.name}: ${r.nominees[0].n}`);
          return list.length ? `${x.label(cat)}: ${list.join(", ")}` : null;
        }
        const n = c.nominees && c.nominees[0];
        if (!n) return null;
        return `${x.label(cat)}: ${c.key === "squad" ? n.tn : `${n.n} (${n.tm}), ${valueText(x, cat, n)}`}`;
      })
      .filter(Boolean);
    const intro = w ? x.t("newsAllBody", { season: cer.season, wheel: w.n }) : x.t("newsAllNoWheel", { season: cer.season });
    if (pushNews && lines.length) {
      pushNews(state, Math.random, {
        category: "result",
        headline: x.t("newsAllHead", { year }),
        body: intro,
        standfirst: intro,
        story: [intro, ...lines],
        playerId: w ? w.p : undefined,
        teamId: w ? w.t : undefined,
        data: { kind: "rlc-awards", season: cer.season },
      });
    }
    const big = (key, head, body, extra) => {
      const c = cer.cats.find((x2) => x2.key === key);
      const n = c && c.nominees[0];
      if (!n) return;
      const vars = { name: n.n, team: n.tn || n.tm, year, season: cer.season, g: n.g, a: n.a, s: n.s, m: n.m, gp: n.gp, value: n.v, from: n.from, to: cer.season, ...extra };
      const item = { headline: x.t(head, vars), body: x.t(body, vars), playerId: n.p, teamId: n.t };
      if (pushHeadline) pushHeadline(state, { kind: "rlc-awards", days: 6, standfirst: item.body, story: [item.body], ...item });
      if (pushNews) pushNews(state, Math.random, { category: "result", standfirst: item.body, story: [item.body], data: { kind: "rlc-awards", season: cer.season }, ...item });
    };
    big("wheel", "newsWheelHead", "newsWheelBody");
    big("superwheel", "newsSuperHead", "newsSuperBody");
  }

  // ------------------------------------------------------------------ data of the old add-on (read only)

  function importOld(state) {
    const d = store.get(state);
    if (d.imported) return;
    d.imported = true;
    const old = state.hubPlusData && state.hubPlusData[OLD_ADDON];
    if (!old || typeof old !== "object") return;
    try {
      const teamOf = (tid, cer) => {
        const t = (cer && cer.teamNames && cer.teamNames[tid]) || g().teamById(state, tid);
        return t ? { tm: t.abbrev || t.name || "", tn: t.name || t.abbrev || "" } : { tm: "", tn: "" };
      };
      const userP = state.userPlayerId;
      const userT = state.userTeamId;
      const nom = (n, cer) => ({
        p: n.pid,
        n: n.name,
        t: n.tid,
        ...teamOf(n.tid, cer),
        v: Number(n.score) || 0,
        gp: n.gp,
        g: n.g,
        a: n.a,
        s: n.s,
        m: n.m,
        ...(n.rate != null ? { r: n.rate } : null),
        ...(n.from != null ? { from: n.from, to: n.to } : null),
        ...(n.pid === userP ? { u: 1 } : null),
      });
      let count = 0;
      for (const [key, cer] of Object.entries(old.ceremonies || {})) {
        const season = Number(key);
        if (!cer || !Array.isArray(cer.cats) || d.ceremonies[season]) continue;
        const cats = [];
        for (const c of cer.cats) {
          if (!logic.CAT[c.key]) continue;
          if (c.key === "regional") {
            cats.push({ key: "regional", regions: (c.regions || []).map((r) => ({ id: r.id, name: r.name, nominees: (r.nominees || []).map((n) => nom(n, cer)) })) });
          } else if (c.key === "squad") {
            cats.push({
              key: "squad",
              nominees: (c.nominees || []).map((n) => ({
                t: n.tid,
                ...teamOf(n.tid, cer),
                v: Number(n.score) || 0,
                f: Number(n.stat) || 0,
                ps: (n.pids || []).map((x) => x.name).slice(0, 4),
                ...(n.tid === userT ? { u: 1 } : null),
              })),
            });
          } else {
            cats.push({ key: c.key, ...(c.needsHistory ? { needsHistory: 1 } : null), nominees: (c.nominees || []).map((n) => nom(n, cer)) });
          }
        }
        const sw = cer.superWheel;
        if (sw && sw.pid != null) {
          cats.push({ key: "superwheel", nominees: [{ p: sw.pid, n: sw.name, t: sw.tid, ...teamOf(sw.tid, cer), v: Number(sw.points) || 0, from: sw.start, ...(sw.pid === userP ? { u: 1 } : null) }] });
        }
        d.ceremonies[season] = { season, year: cer.year || null, date: cer.date || null, cats, imported: 1 };
        d.settled[season] = cer.date || true; // the add-on already paid and gave the titles
        count++;
      }
      const squadSeen = new Set();
      const ours = new Set(d.awards.map((a) => a.s)); // seasons with our own winners: those win
      for (const a of old.awards || []) {
        if (!a || !logic.CAT[a.cat]) continue;
        const season = Number(a.season);
        if (ours.has(season)) continue;
        if (a.cat === "squad") {
          if (squadSeen.has(season)) continue;
          squadSeen.add(season);
          const t = teamOf(a.tid, old.ceremonies && old.ceremonies[season]);
          d.awards.push({ s: season, y: a.year, c: "squad", p: null, n: t.tn, t: a.tid, tm: t.tm, ...(a.tid === userT ? { u: 1 } : null) });
          continue;
        }
        d.awards.push({ s: season, y: a.year, c: a.cat, p: a.pid, n: a.name, t: a.tid, tm: teamOf(a.tid).tm, ...(a.region ? { r: a.region } : null), ...(a.pid === userP ? { u: 1 } : null) });
      }
      if (count) ctx.log.info(`imported ${count} ceremony(ies) of the First Touch Awards add-on`);
    } catch (e) {
      ctx.log.warn("import of the old add-on's data failed: " + e.message);
    }
  }

  // ------------------------------------------------------------------ game events and hooks

  ctx.events.on("game:career-loaded", ({ state }) => {
    if (!state || !ctx.game.runsFor(state)) return;
    importOld(state);
    const d = store.get(state);
    // a ceremony of an earlier season that was never settled (the game was closed during it)
    for (const s of Object.keys(d.ceremonies).map(Number)) if (s < Number(state.season) && !d.settled[s]) settle(state, s);
    check(state, false);
  });
  ctx.events.on("game:day-advanced", ({ state }) => check(state, false));
  ctx.events.on("game:match-finished", ({ state }) => check(state, false));

  // the last chance: before the game rolls the season over (season stats are reset there)
  const nextSeasonHook = ["engine:startNextSeason", "league:startNextSeason"].find((id) => ctx.hooks.has(id));
  if (nextSeasonHook) {
    ctx.hooks.before(nextSeasonHook, (state) => {
      try {
        if (!state || typeof state !== "object") return;
        const cer = check(state, true);
        if (cer) settle(state, Number(state.season));
      } catch (e) {
        ctx.log.error("awards at the end of the season failed:", e);
      }
    });
  } else {
    ctx.log.warn("startNextSeason not found: awards are only given while the season is over and the game is running");
  }

  ctx.events.on("game:snapshot", ({ snapshot, state, core }) => {
    if (snapshot && typeof snapshot.lang === "string") lang = snapshot.lang;
    if (!state || !core || !core.plugins || !ctx.game.runsFor(state)) return;
    const d = store.has(state) ? store.get(state) : null;
    core.plugins[ctx.id] = {
      pending: d ? d.pending : null,
      seasons: d ? Object.keys(d.ceremonies).length : 0,
      auto: ctx.settings.get("ceremony") !== false,
    };
  });

  // ------------------------------------------------------------------ the window asks

  const meta = () =>
    logic.CATEGORIES.map((c) => ({ key: c.key, kind: c.kind, label: c.label, one: c.one || null, desc: c.desc, prize: c.prize, weight: c.weight, rate: c.rate || null }));

  function current() {
    const state = ctx.game.state();
    if (!state || !ctx.game.runsFor(state)) throw new Error("no career loaded");
    return state;
  }

  ctx.actions.register("overview", () => {
    const state = current();
    const d = store.get(state);
    const season = Number(state.season);
    const seasons = Object.keys(d.ceremonies)
      .map(Number)
      .sort((a, b) => b - a)
      .map((s) => {
        const c = d.ceremonies[s];
        return { season: s, year: c.year, imported: !!c.imported, winners: d.awards.filter((a) => a.s === s) };
      });
    return {
      season,
      seasonOver: seasonOver(state),
      hasCurrent: !!d.ceremonies[season],
      pending: d.pending,
      userPlayerId: state.userPlayerId,
      userTeamId: state.userTeamId,
      seasons,
      rankings: logic.rankings(d.awards, season),
      cats: meta(),
    };
  });

  ctx.actions.register("ceremony", (p) => {
    const state = current();
    const d = store.get(state);
    const season = Number(p && p.season);
    const cer = d.ceremonies[season];
    if (!cer) throw new Error("no ceremony for season " + season);
    return { ceremony: cer, cats: meta(), settled: !!d.settled[season] };
  });

  /** the ceremony was shown (or skipped): hand out titles and prizes, publish news and posts */
  ctx.actions.register("seen", (p) => {
    const state = current();
    const season = Number(p && p.season);
    const changed = settle(state, season);
    if (changed) {
      try {
        ctx.game.save();
      } catch (e) {
        ctx.log.warn("could not save: " + e.message);
      }
    }
    return { ok: true, changed };
  });

  /** start the ceremony by hand (from the Awards tab) once the season is over */
  ctx.actions.register("start", () => {
    const state = current();
    if (!seasonOver(state)) throw new Error("season not over");
    const cer = check(state, true);
    return { season: cer ? cer.season : null };
  });

  return {
    deactivate() {
      const KINDS = ctx.game.get("titles", "KINDS");
      const TIER = ctx.game.get("titles", "TIER");
      if (KINDS && typeof KINDS === "object") for (const k of addedKinds) delete KINDS[k];
      if (TIER && typeof TIER === "object") for (const k of addedTiers) delete TIER[k];
    },
  };
};
