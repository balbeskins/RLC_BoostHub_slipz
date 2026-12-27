// @ts-check
"use strict";

/**
 * Creator career (main process): what turns the channels of the creator hub into a career of its own. The rules are in
 * logic.js; here they meet the game.
 *
 *  - Moments come from the match as it is played in Rocket League ("bm:match-event", our BakkesMod plugin through
 *    car-presets) and from the user's numbers in a series the hub played itself. When the plugin "clips" recorded the
 *    match, a moment knows its video.
 *  - The channels stay the creator hub's (service "creator-hub": numbers, add); only TikTok lives here.
 *  - Money, mails, posts on Y, fatigue and relations go through ctx.career like everywhere else.
 *  - The load of a week full of content takes a part of the training (ctx.career.modify("training")), only for the user's
 *    own player.
 */

const C = require("./logic");
const { daysBetween, addDays, L } = C;

const BRANDS = ["Northwind Energy", "Pixelforge", "Velocity Gear", "Apex Hydration", "Nimbus Hosting", "Kraken Peripherals", "Helix Labs", "Orbit Snacks", "Vanta Apparel", "Quantum Seats", "Lumen Displays", "Cobalt Telecom"];

module.exports = function activate(/** @type {any} */ ctx) {
  const log = ctx.log;
  const store = ctx.store.define({
    version: 1,
    defaults: () => ({ owner: null, seq: 0, moments: [], posts: [], tiktok: null, have: [], week: null, streak: 0, deals: [], dealFrom: null, kept: 0, acts: [], seen: null, scanned: [] }),
  });
  const safe = (/** @type {string} */ what, /** @type {Function} */ run, /** @type {any} */ fallback) => {
    try {
      return run();
    } catch (e) {
      log.error(`${what} failed:`, e);
      return fallback;
    }
  };
  const hub = () => (ctx.services.has("creator-hub") ? ctx.services.get("creator-hub") : null);
  const numbers = (/** @type {any} */ state) => {
    const h = hub();
    return h && typeof h.numbers === "function" ? h.numbers(state) : null;
  };
  const german = () => safe("language", () => ctx.game.language() === "de", false);
  const fill = (/** @type {string} */ s, /** @type {any} */ vars) => String(s).replace(/\{(\w+)\}/g, (all, k) => (vars && vars[k] != null ? String(vars[k]) : all));
  const tr = (/** @type {any} */ o, /** @type {any} */ vars) => (typeof ctx.t === "function" ? ctx.t(o, vars) : fill(german() ? o.de : o.en, vars));
  const money = (/** @type {number} */ n) => `$${Math.round(n).toLocaleString("en-US")}`;
  const nice = (/** @type {number} */ n) => Math.round(n).toLocaleString(german() ? "de-CH" : "en-US");
  const mail = (/** @type {any} */ state, /** @type {any} */ title, /** @type {any} */ body, /** @type {any} */ vars) => ctx.career.mail({ title: tr(title, vars), body: tr(body, vars) }, state);
  const fail = (/** @type {any} */ text, /** @type {any} */ vars) => ({ ok: false, error: tr(text, vars) });
  const teamOf = (/** @type {any} */ state, /** @type {any} */ id) => (state.teams || []).find((/** @type {any} */ t) => t && t.id === id) || null;
  const playerOf = (/** @type {any} */ state, /** @type {any} */ id) => (state.players || []).find((/** @type {any} */ p) => p && p.id === id) || null;

  // ------------------------------------------------------------------ the career's data

  /** the data of whoever the channels belong to now, or null without the creator hub */
  function data(/** @type {any} */ state) {
    const n = state ? numbers(state) : null;
    if (!n) return null;
    const d = store.get(state);
    const who = `${n.owner.kind}:${n.owner.id}`;
    if (d.owner !== who) {
      // a new career, or the manager moved to another club: channels of their own
      const share = 0.12 + ctx.career.rand(`cc:tiktok:${who}`)() * 0.35;
      Object.assign(d, { owner: who, moments: [], posts: [], tiktok: { followers: Math.max(5, Math.round(n.owner.followers * share)), views: 0, unpaid: 0, earned: 0, month: String(state.currentDate || "").slice(0, 7) }, week: null, streak: 0, deals: [], dealFrom: addDays(state.currentDate, 5), acts: [], seen: { streams: n.twitch.streams, videos: n.youtube.videos } });
      // what a big name already has is no news
      d.have = C.reached(reachOf(n, d), []).map((m) => m.id);
    }
    for (const k of ["moments", "posts", "have", "deals", "acts", "scanned", "titled"]) if (!Array.isArray(d[k])) d[k] = [];
    return { d, n };
  }
  const reachOf = (/** @type {any} */ n, /** @type {any} */ d) => ({ y: n.owner.followers, youtube: n.youtube.subs, twitch: n.twitch.followers, tiktok: (d.tiktok && d.tiktok.followers) || 0 });
  const totalOf = (/** @type {any} */ r) => r.y + r.youtube + r.twitch + r.tiktok;

  /** how known the user is among the RLCS: his level, his titles of this career */
  function fameOf(/** @type {any} */ state, /** @type {any} */ n) {
    const p = n.owner.kind === "player" ? playerOf(state, n.owner.id) : null;
    const team = teamOf(state, n.owner.teamId);
    const titles = safe("titles", () => ctx.career.memory({ type: "tournament:placings", limit: 60 }).filter((/** @type {any} */ x) => x.data && Array.isArray(x.data.places) && x.data.places[0] === n.owner.teamId).length, 0) + ((p && Array.isArray(p.titles) && p.titles.length) || 0);
    const rating = p ? Number(p.rating) || 60 : team ? Math.max(60, ...(team.playerIds || []).map((/** @type {any} */ id) => Number((playerOf(state, id) || {}).rating) || 0)) : 60;
    return C.fame({ rating, titles, rlcs: !!(team && !team.rlcFreeAgent && !team.national) });
  }

  // ------------------------------------------------------------------ moments

  /** the match running in Rocket League: what was seen so far */
  let live = /** @type {any} */ (null);
  const plain = (/** @type {any} */ s) => String(s || "").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "").toLowerCase();
  function isMine(/** @type {any} */ n) {
    const me = plain(n.owner.name);
    // the career's name may carry a clan tag in the game
    return (/** @type {any} */ ev) => ev.my === true && (n.owner.kind === "club" || ev.you === true || (!!me && plain(ev.player).includes(me)));
  }
  function add(/** @type {any} */ state, /** @type {any} */ d, /** @type {any} */ m, /** @type {any} */ about) {
    d.seq += 1;
    const one = { id: d.seq, kind: m.kind, date: state.currentDate, opp: about.opp || null, event: about.event || null, score: m.score || about.score || null, ot: !!m.ot, left: m.left == null ? null : m.left, n: m.n || null, at: m.at || null, clip: m.clip || null };
    d.moments.push(one);
    return one;
  }
  function aboutMatch(/** @type {any} */ state, /** @type {any} */ n, /** @type {any} */ f) {
    if (!f) return {};
    // a cup of Road to Pro: the clubs of the fixture only stand in for the two teams
    if (f.rlcRoadCup) return { opp: f.rlcRoadCup.oppTeam || null, event: f.rlcRoadCup.eventTitle || null };
    // ranked and 6Mans: the club on the other side is a stand-in, nobody played against it
    if (f.rlcRanked || f.rlcSixMans) return {};
    if (f.rlcShow) return { opp: (playerOf(state, f.rlcShow.pid) || {}).name || null, event: null };
    // (the user may play for his country, too)
    const sideOf = safe("side", () => ctx.game.get("league", "userSideId"), null);
    const said = typeof sideOf === "function" ? safe("side", () => sideOf(state, f), null) : null;
    const side = said != null && (said === f.homeId || said === f.awayId) ? said : n.owner.teamId;
    const opp = teamOf(state, f.homeId === side ? f.awayId : f.homeId);
    const ev = f.rlcEvent && f.rlcEvent.name ? f.rlcEvent : (state.events || []).find((/** @type {any} */ e) => e && e.id === f.eventId);
    return { opp: opp ? opp.name : null, event: ev ? ev.name : null };
  }
  /** the plugin inside Rocket League only sends moments when somebody asks for them */
  const listen = () => {
    const c = ctx.services.has("commentator") ? ctx.services.get("commentator") : null;
    if (c && typeof c.needMoments === "function") c.needMoments("creator-career", true);
  };
  ctx.events.on("core:started", listen);
  ctx.events.on("game:match-starting", () => {
    listen();
    live = { list: [], at: Date.now() };
  });
  ctx.events.on("bm:match-event", (/** @type {any} */ ev) =>
    safe("moment", () => {
      const state = ctx.game.state();
      const x = data(state);
      if (!x) return;
      // (one that was announced and never came to its end lets no other match in later)
      if (ev.type === "kickoff" && live && (live.ended || (!ctx.game.matchRunning() && Date.now() - live.at > 5 * 60 * 1000))) live = null;
      // a match the player opened in Rocket League himself is not one of the career
      if (!live && !ctx.game.matchRunning()) return;
      if (!live) live = { list: [], at: Date.now() };
      const m = C.momentOf(ev, isMine(x.n));
      if (m) live.list.push({ ...m, at: ev.at || Date.now() });
      if (ev.type === "end") matchOver(state, x);
    })
  );
  /** full time in Rocket League: the best of it is kept */
  function matchOver(/** @type {any} */ state, /** @type {any} */ x) {
    if (!live || live.ended) return;
    live.ended = true;
    const f = state.pendingMatch != null ? (state.fixtures || []).find((/** @type {any} */ y) => y && y.id === state.pendingMatch) : null;
    const about = aboutMatch(state, x.n, f);
    const rand = ctx.career.rand(`cc:funny:${state.currentDate}:${x.d.seq}`);
    const list = live.list.slice();
    if (list.length && rand() < 0.15) list.push({ kind: "funny", at: list[Math.floor(rand() * list.length)].at });
    const got = C.pickMoments(list);
    const clips = ctx.services.has("clips") ? ctx.services.get("clips") : null;
    for (const m of got) {
      const clip = clips && typeof clips.at === "function" ? safe("clip", () => clips.at(m.at), null) : null;
      add(state, x.d, { ...m, clip: clip ? clip.id : null }, about);
    }
    // (nothing recognised: the numbers of the series still tell something, see scan)
    if (f && got.length) x.d.scanned = x.d.scanned.concat(`${f.id}`).slice(-60);
    x.d.moments = C.keep(x.d.moments, state.currentDate);
    if (got.length) push(state);
  }
  /** a clip that was saved after its moment: it gets its video (clips tells: "clips:saved") */
  ctx.events.on("clips:saved", (/** @type {any} */ c) =>
    safe("clip saved", () => {
      const x = data(ctx.game.state());
      if (!x || !c || !c.id) return;
      const clips = ctx.services.has("clips") ? ctx.services.get("clips") : null;
      if (!clips || typeof clips.at !== "function") return;
      // only the clip that holds the scene's own second: most are saved while the match still runs and its scenes come later
      const own = x.d.moments.filter((/** @type {any} */ y) => !y.clip && y.at && (clips.at(y.at) || {}).id === c.id);
      for (const m of own) m.clip = c.id;
      if (own.length) push(ctx.game.state());
    })
  );

  /**
   * Did this series win the user's club the event? The final is the match's own word ("final"; the event's "stage" is
   * how far the event is). A cup of the tournaments plugin can have a second final (bracket reset): it says who won.
   */
  function wonEvent(/** @type {any} */ state, /** @type {any} */ n, /** @type {any} */ f, /** @type {any} */ ev) {
    const cup = f.rlcEvent && f.rlcEvent.name ? f.rlcEvent : null;
    if (!["final", "grand-final"].includes(f.stage || (cup && cup.stage))) return false;
    if (cup && cup.owner === "tournaments") return safe("placings", () => ctx.career.memory({ type: "tournament:placings", limit: 60 }).some((/** @type {any} */ y) => y.data && y.data.id === cup.event && Array.isArray(y.data.places) && y.data.places[0] === n.owner.teamId), false);
    return !ev || ev.championId == null || ev.championId === n.owner.teamId;
  }
  /** the days' series: a title, and for those played without Rocket League the scenes from the user's numbers in them */
  function scan(/** @type {any} */ state, /** @type {any} */ x) {
    const { d, n } = x;
    const events = new Map((state.events || []).map((/** @type {any} */ e) => [e && e.id, e]));
    for (const f of state.fixtures || []) {
      if (!f || !f.played || (f.homeId !== n.owner.teamId && f.awayId !== n.owner.teamId)) continue;
      const age = daysBetween(f.date, state.currentDate);
      if (!(age >= 0 && age <= 2)) continue;
      const home = f.homeId === n.owner.teamId;
      const won = (Number(home ? f.homeWins : f.awayWins) || 0) > (Number(home ? f.awayWins : f.homeWins) || 0);
      const key = f.rlcEvent && f.rlcEvent.event != null ? `${f.rlcEvent.owner || ""}:${f.rlcEvent.event}` : `${state.season}:${f.eventId == null ? `f${f.id}` : f.eventId}`;
      const title = won && !d.titled.includes(key) && wonEvent(state, n, f, events.get(f.eventId));
      if (title) {
        d.titled = d.titled.concat(key).slice(-60);
        add(state, d, { kind: "title" }, { ...aboutMatch(state, n, f), score: null });
      }
      // (played in Rocket League: its scenes were seen there)
      if (d.scanned.includes(`${f.id}`)) continue;
      d.scanned = d.scanned.concat(`${f.id}`).slice(-60);
      let best = { goals: 0, saves: 0, ot: false, won: false };
      for (const g of Array.isArray(f.games) ? f.games : []) {
        const lines = g && (home ? g.homeLines : g.awayLines);
        if (!Array.isArray(lines)) continue;
        const mine = n.owner.kind === "club" ? lines : lines.filter((/** @type {any} */ l) => l && l.id === n.owner.id);
        for (const l of mine) if ((Number(l.goals) || 0) * 2 + (Number(l.saves) || 0) > best.goals * 2 + best.saves) best = { goals: Number(l.goals) || 0, saves: Number(l.saves) || 0, ot: !!g.overtime, won };
      }
      for (const m of C.seriesMoments({ ...best, won }).slice(0, title ? 1 : 2)) add(state, d, m, aboutMatch(state, n, f));
    }
    d.moments = C.keep(d.moments, state.currentDate);
  }

  // ------------------------------------------------------------------ what was made: streams, videos, clips

  function did(/** @type {any} */ state, /** @type {any} */ x, /** @type {string} */ kind, /** @type {number} */ n) {
    const { d } = x;
    if (n <= 0) return;
    d.acts = d.acts.concat({ d: state.currentDate, k: kind, n }).filter((/** @type {any} */ a) => daysBetween(a.d, state.currentDate) < 7).slice(-40);
    if (d.week) d.week.done[kind] = (Number(d.week.done[kind]) || 0) + n;
    for (const deal of d.deals) {
      if (deal.status !== "open" || deal.task !== kind) continue;
      deal.done = Math.min(deal.n, (Number(deal.done) || 0) + n);
      if (deal.done >= deal.n) dealKept(state, x, deal);
    }
    weekCheck(state, x);
  }
  /** streams and videos are made on the creator hub's pages: what is new there since the last look */
  function notice(/** @type {any} */ state, /** @type {any} */ x) {
    const { d, n } = x;
    // a stream counts with a game in it, one a day; "played" is new, a count of before starts there
    const played = n.twitch.played != null;
    const now = { streams: played ? n.twitch.played : n.twitch.streams, videos: n.youtube.videos, played };
    const was = d.seen && !!d.seen.played === played ? d.seen : { streams: now.streams, videos: d.seen ? d.seen.videos : now.videos };
    d.seen = now;
    did(state, x, "streams", now.streams - was.streams);
    did(state, x, "videos", now.videos - was.videos);
  }

  function weekCheck(/** @type {any} */ state, /** @type {any} */ x) {
    const { d, n } = x;
    if (!d.week || d.week.paid || !C.weekDone(d.week)) return;
    d.week.paid = true;
    d.streak = (Number(d.streak) || 0) + 1;
    const r = reachOf(n, d);
    const more = { youtube: C.weekPush(r.youtube, d.streak - 1), twitch: C.weekPush(r.twitch, d.streak - 1), tiktok: C.weekPush(r.tiktok, d.streak - 1) };
    hub().add(state, more);
    d.tiktok.followers += more.tiktok;
    mail(state, L("Wochenziele erreicht", "Weekly goals reached"), L("Alles geschafft, was du dir für diese Woche vorgenommen hast. Deine Kanäle wachsen: YouTube +{yt}, Twitch +{tw}, TikTok +{tt}. Wochen am Stück: {n}.", "You did everything you set out to do this week. Your channels grow: YouTube +{yt}, Twitch +{tw}, TikTok +{tt}. Weeks in a row: {n}."), { yt: nice(more.youtube), tw: nice(more.twitch), tt: nice(more.tiktok), n: d.streak });
  }

  // ------------------------------------------------------------------ deals

  function dealKept(/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ deal) {
    deal.status = "kept";
    deal.closed = state.currentDate;
    x.d.kept = (Number(x.d.kept) || 0) + 1;
    safe("deal money", () => ctx.career.money(deal.pay, deal.brand, state), null);
    mail(state, L("{brand}: abgemacht und bezahlt", "{brand}: done and paid"), L("Du hast geliefert, was abgemacht war. {brand} überweist {money}.", "You delivered what was agreed. {brand} pays {money}."), { brand: deal.brand, money: money(deal.pay) });
  }
  function deals(/** @type {any} */ state, /** @type {any} */ x) {
    const { d, n } = x;
    const today = state.currentDate;
    for (const deal of d.deals) {
      if (deal.status === "offer" && today > deal.until) {
        deal.status = "gone";
        d.ignored = (Number(d.ignored) || 0) + 1;
      } else if (deal.status === "open" && today > deal.due) {
        deal.status = "broken";
        deal.closed = today;
        d.kept = 0;
        // a brand that waited in vain talks: the next offer takes longer
        d.dealFrom = addDays(today, 30);
        mail(state, L("{brand}: der Deal ist geplatzt", "{brand}: the deal is off"), L("Die Frist ist vorbei und es fehlte noch etwas. {brand} zahlt nichts, und andere Marken fragen eine Weile nicht an.", "The deadline is over and something was still missing. {brand} pays nothing, and other brands will not ask for a while."), { brand: deal.brand });
      }
    }
    d.deals = d.deals.filter((/** @type {any} */ y) => ["offer", "open"].includes(y.status) || (y.closed && daysBetween(y.closed, today) <= 30)).slice(-10);
    if (d.deals.some((/** @type {any} */ y) => y.status === "offer") || d.deals.filter((/** @type {any} */ y) => y.status === "open").length >= C.DEALS_OPEN || today < (d.dealFrom || today)) return;
    const rand = ctx.career.rand(`cc:deal:${d.owner}:${today}`);
    d.dealFrom = addDays(today, 9 + Math.floor(rand() * 10));
    d.seq += 1;
    const deal = C.makeDeal({ id: d.seq, total: totalOf(reachOf(n, d)), brands: BRANDS, today, kept: d.kept }, rand);
    if (!deal) return;
    d.deals.push(deal);
    // three offers in a row without an answer: the next ones only stand on the page
    if ((Number(d.ignored) || 0) < 3) mail(state, L("Anfrage von {brand}", "A request from {brand}"), L("{brand} zahlt {money} für {what} innerhalb von {days} Tagen. Die Anfrage gilt bis {until} und steht unter Karriere → Creator.", "{brand} pays {money} for {what} within {days} days. The request stands until {until}, under Career → Creator."), { brand: deal.brand, money: money(deal.pay), what: `${deal.n} ${tr(C.TASKS[/** @type {keyof typeof C.TASKS} */ (deal.task)])}`, days: deal.days, until: dateText(deal.until) });
  }
  function dateText(/** @type {string} */ iso) {
    const [y, m, d] = iso.split("-");
    if (german()) return `${Number(d)}.${Number(m)}.${y}`;
    return `${Number(d)} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m) - 1]} ${y}`;
  }

  // ------------------------------------------------------------------ posting

  function titleFor(/** @type {any} */ moments, /** @type {string} */ platform, /** @type {any} */ own) {
    const text = String(own || "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, 80);
    if (text) return text;
    const m = moments[0];
    if (platform === "montage") return tr(L("Montage: {n} Clips{vs}", "Montage: {n} clips{vs}"), { n: moments.length, vs: m.event ? ` · ${m.event}` : "" });
    const name = tr(C.KINDS[/** @type {keyof typeof C.KINDS} */ (m.kind)].name);
    return m.opp ? tr(L("{what} gegen {opp}", "{what} against {opp}"), { what: name, opp: m.opp }) : name;
  }
  /** one day of a post, into its channel */
  function take(/** @type {any} */ state, /** @type {any} */ d, /** @type {any} */ post) {
    const got = C.growPost(post);
    if (post.platform === "tiktok") {
      d.tiktok.followers += got.followers;
      d.tiktok.views += got.views;
      if (d.tiktok.followers >= 10000) d.tiktok.unpaid += got.views;
    } else hub().add(state, { youtube: got.followers });
    return got;
  }
  function post(/** @type {any} */ state, /** @type {any} */ p) {
    const x = data(state);
    if (!x) return fail(L("Dafür braucht es den Social Hub.", "This needs the Social Hub."));
    const { d, n } = x;
    const platform = p.platform === "y" || Object.prototype.hasOwnProperty.call(C.PLATFORMS, p.platform) ? p.platform : null;
    if (!platform) return fail(L("Diese Plattform gibt es nicht.", "There is no such platform."));
    const ids = [...new Set(Array.isArray(p.moments) ? p.moments.map(Number) : [])];
    const moments = ids.map((id) => d.moments.find((/** @type {any} */ m) => m.id === id)).filter(Boolean);
    if (platform === "montage" ? moments.length < C.MONTAGE_MIN : moments.length !== 1) return platform === "montage" ? fail(L("Eine Montage braucht mindestens {n} Clips.", "A montage needs at least {n} clips."), { n: C.MONTAGE_MIN }) : fail(L("Wähle einen Clip aus.", "Choose a clip."));
    if (moments.length > C.MONTAGE_MAX) return fail(L("Höchstens {n} Clips.", "{n} clips at most."), { n: C.MONTAGE_MAX });
    const today = d.posts.filter((/** @type {any} */ y) => y.date === state.currentDate);
    if (platform === "montage" && today.some((/** @type {any} */ y) => y.platform === "montage")) return fail(L("Heute ist schon eine Montage online.", "A montage went up today already."));
    const title = titleFor(moments, platform, p.title);
    d.moments = d.moments.filter((/** @type {any} */ m) => !moments.includes(m));
    let out = null;
    if (platform === "y") {
      yPost(state, n, title);
      safe("fans", () => ctx.career.relate("fans", n.owner.kind === "player" ? n.owner.id : `club:${n.owner.id}`, 0.5, "creator-career: posted a clip on Y"), null);
    } else {
      d.seq += 1;
      const rand = ctx.career.rand(`cc:post:${d.owner}:${state.currentDate}:${d.seq}`);
      const r = reachOf(n, d);
      out = C.makePost({ id: d.seq, platform, date: state.currentDate, moments, title, followers: platform === "tiktok" ? r.tiktok : r.youtube, fame: fameOf(state, n), postsToday: today.length, edit: !!p.montage, montage: p.montage || null }, rand);
      d.posts.unshift(out);
      d.posts.length = Math.min(d.posts.length, C.POSTS_KEPT);
      take(state, d, out);
    }
    if (n.owner.kind === "player") safe("fatigue", () => ctx.career.nudge(playerOf(state, n.owner.id), { fatigue: platform === "montage" ? 3 : 0.6 }, "creator-career: edited a clip"), null);
    did(state, x, platform === "montage" ? "videos" : "clips", 1);
    milestones(state, x);
    return { ok: true, title, post: out ? postOut(state, x, out) : null };
  }
  function yPost(/** @type {any} */ state, /** @type {any} */ n, /** @type {string} */ title) {
    const p = n.owner.kind === "player" ? playerOf(state, n.owner.id) : null;
    const t = teamOf(state, n.owner.teamId);
    const handle = plain(n.owner.name).slice(0, 15) || "player";
    const text = `🎬 ${title}`;
    if (p) ctx.career.post({ kind: "player", authorId: p.id, name: p.name, handle, club: t ? t.name : "Free agent", followers: Number(p.followers) || 0, verified: (Number(p.followers) || 0) >= 50000, mine: true, text }, state);
    else ctx.career.post({ kind: "club", authorId: -1, clubId: n.owner.id, name: n.owner.name, handle: (t && t.handle) || handle, followers: n.owner.followers, verified: true, text }, state);
  }

  // ------------------------------------------------------------------ milestones and the day

  function milestones(/** @type {any} */ state, /** @type {any} */ x) {
    const { d } = x;
    const n = numbers(state);
    if (!n) return;
    for (const m of C.reached(reachOf(n, d), d.have)) {
      d.have.push(m.id);
      if (m.money) safe("milestone money", () => ctx.career.money(m.money, tr(m.name), state), null);
      mail(state, L("Geschafft: {name}", "You made it: {name}"), m.money ? L("{n} Follower. Dafür gibt es {money}.", "{n} followers. That comes with {money}.") : L("{n} Follower. Ab jetzt gehörst du zum Programm.", "{n} followers. From now on you are part of the programme."), { name: tr(m.name), n: nice(m.at), money: money(m.money) });
      if (n.owner.kind === "player") safe("mind", () => ctx.career.nudge(playerOf(state, n.owner.id), { mind: 2 }, "creator-career: a milestone"), null);
      if (m.big) ctx.career.news({ headline: tr(L("{who}: {name}", "{who}: {name}"), { who: n.owner.name, name: tr(m.name) }), body: tr(L("{who} gehört zu den grossen Namen der Szene, auch ausserhalb des Feldes.", "{who} is one of the big names of the scene, off the pitch too."), { who: n.owner.name }), category: "club", teamId: n.owner.teamId }, state);
      safe("remember", () => ctx.career.remember({ type: "creator-career.milestone", text: `${n.owner.name}: ${m.name.en}`, players: n.owner.kind === "player" ? [n.owner.id] : [], teams: n.owner.teamId != null ? [n.owner.teamId] : [], data: { id: m.id } }), null);
    }
  }
  function payTiktok(/** @type {any} */ state, /** @type {any} */ d) {
    const month = String(state.currentDate || "").slice(0, 7);
    if (!month || d.tiktok.month === month) return;
    const amount = Math.round((d.tiktok.unpaid / 1000) * C.TIKTOK_RPM);
    d.tiktok.month = month;
    d.tiktok.unpaid = 0;
    if (amount <= 0 || !ctx.career.money(amount, "TikTok", state)) return;
    d.tiktok.earned += amount;
    mail(state, L("TikTok-Auszahlung: {money}", "TikTok payout: {money}"), L("Der Creator-Fonds zahlt für die Aufrufe des letzten Monats.", "The creator fund pays for last month's views."), { money: money(amount) });
  }
  function daily(/** @type {any} */ state) {
    const x = data(state);
    if (!x) return;
    const { d } = x;
    const today = state.currentDate;
    for (const p of d.posts) {
      if (p.date === today || p.age >= C.SHARE.length) continue;
      take(state, d, p);
      if (p.fate === "viral" && !p.told && p.age >= 1) {
        p.told = true;
        mail(state, L("Dein Clip geht viral", "Your clip is going viral"), L("«{title}» läuft gerade überall: schon {n} Aufrufe auf {where}.", '"{title}" is everywhere right now: {n} views on {where} already.'), { title: p.title, n: nice(p.views), where: C.PLATFORMS[/** @type {keyof typeof C.PLATFORMS} */ (p.platform)].name });
      }
    }
    notice(state, x);
    scan(state, x);
    // a new week: the goals fit the size of today; a week that was not finished ends the run
    if (!d.week || daysBetween(d.week.from, today) >= 7) {
      if (d.week && !d.week.paid) d.streak = 0;
      d.week = C.newWeek(today, totalOf(reachOf(numbers(state) || x.n, d)));
    }
    // the first week that costs training says so: streams and videos were free of that before
    if (!d.loadTold && x.n.owner.kind === "player" && ctx.settings.get("load", state) !== false && C.loadLoss(d.acts, today).loss > 0) {
      d.loadTold = true;
      mail(state, L("Viel Content, weniger Training", "A lot of content, less training"), L("Mit so vielen Streams, Videos und Clips in einer Woche bringt dein Training bis zu 20 % weniger. Wie viel es gerade ist, steht unter Karriere → Creator. In den Einstellungen lässt es sich ausschalten.", "With that many streams, videos and clips in a week your training brings up to 20% less. Career → Creator shows how much it is right now. The settings can switch it off."));
    }
    if (ctx.settings.get("deals", state) !== false) deals(state, x);
    payTiktok(state, d);
    milestones(state, x);
  }
  ctx.events.on("game:day-advanced", (/** @type {any} */ e) => safe("daily", () => daily(e.state), null));
  ctx.events.on("game:match-finished", () => safe("series", () => {
    const state = ctx.game.state();
    const x = data(state);
    // the game says so as soon as the match has started, too: its scenes are only over when it runs no more
    if (!ctx.game.matchRunning()) live = null;
    if (x) scan(state, x);
  }, null));

  // a week full of content: less is left for training (the user's own player only)
  ctx.career.modify(
    "training",
    (/** @type {any} */ player, /** @type {number} */ gain) => {
      const state = ctx.game.state();
      if (!state || !player || player.id !== state.userPlayerId || !ctx.store.has(state) || ctx.settings.get("load", state) === false) return gain;
      return gain * (1 - C.loadLoss(store.get(state).acts, state.currentDate).loss);
    },
    tr(L("Viel Content in dieser Woche", "A lot of content this week"))
  );

  // ------------------------------------------------------------------ the window

  const push = (/** @type {any} */ state) => safe("push", () => ctx.ui.push("changed", { moments: (store.get(state).moments || []).length }), null);
  const postOut = (/** @type {any} */ state, /** @type {any} */ x, /** @type {any} */ p) => ({
    id: p.id, platform: p.platform, where: C.PLATFORMS[/** @type {keyof typeof C.PLATFORMS} */ (p.platform)].name, title: p.title, date: p.date, dateText: dateText(p.date), views: p.views, likes: p.likes, comments: p.comments, gained: p.gained, fate: p.age >= 1 ? p.fate : "normal", clip: p.clip, montage: p.montage, fresh: p.age < C.SHARE.length - 1,
    texts: C.commentsOf(p, german() ? "de" : "en", ctx.career.rand(`cc:comments:${p.id}`), x.n.owner.name),
  });
  function view() {
    const state = ctx.game.state();
    const x = data(state);
    if (!x) return { ok: false };
    notice(state, x);
    const { d, n } = x;
    const today = state.currentDate;
    const r = reachOf(numbers(state) || n, d);
    if (!d.week) d.week = C.newWeek(today, totalOf(r));
    const load = C.loadLoss(d.acts, today);
    return {
      ok: true,
      kind: n.owner.kind,
      name: n.owner.name,
      reach: r,
      total: totalOf(r),
      moments: d.moments.slice().sort((/** @type {any} */ a, /** @type {any} */ b) => C.KINDS[/** @type {keyof typeof C.KINDS} */ (b.kind)].q - C.KINDS[/** @type {keyof typeof C.KINDS} */ (a.kind)].q || b.id - a.id).map((/** @type {any} */ m) => ({ ...m, title: titleFor([m], "tiktok", ""), stars: Math.max(1, Math.round(C.qualityOf([m], today) * 5)), dateText: dateText(m.date), daysLeft: C.MOMENT_DAYS - daysBetween(m.date, today) })),
      posts: d.posts.map((/** @type {any} */ p) => postOut(state, x, p)),
      week: { goals: d.week.goals, done: d.week.done, paid: d.week.paid, daysLeft: Math.max(0, 7 - daysBetween(d.week.from, today)), streak: Number(d.streak) || 0 },
      deals: d.deals.filter((/** @type {any} */ y) => y.status === "offer" || y.status === "open").map((/** @type {any} */ y) => ({ ...y, untilText: dateText(y.status === "open" ? y.due : y.until) })),
      dealsOpen: d.deals.filter((/** @type {any} */ y) => y.status === "open").length,
      dealMin: C.DEAL_MIN_REACH,
      next: C.nextMilestones(r, d.have),
      have: C.MILESTONES.filter((m) => d.have.includes(m.id)).map((m) => ({ id: m.id, name: m.name, platform: m.platform })),
      load: ctx.settings.get("load", state) === false || n.owner.kind !== "player" ? null : { sum: load.sum, loss: load.loss },
      rules: { montageMin: C.MONTAGE_MIN, montageMax: C.MONTAGE_MAX, perDay: C.PER_DAY },
      postsToday: d.posts.filter((/** @type {any} */ p) => p.date === today).length,
      tasks: C.TASKS,
    };
  }
  const ERR = () => fail(L("Das hat nicht geklappt.", "That did not work."));
  ctx.actions.register("view", () => safe("view", view, { ok: false }));
  ctx.actions.register("post", (/** @type {any} */ p) => safe("post", () => post(ctx.game.state(), p || {}), ERR()), { saves: true });
  ctx.actions.register("deal", (/** @type {any} */ p) =>
    safe("deal", () => {
      const state = ctx.game.state();
      const x = data(state);
      const deal = x && x.d.deals.find((/** @type {any} */ y) => y.id === Number(p && p.id) && y.status === "offer");
      if (!deal) return fail(L("Diese Anfrage gilt nicht mehr.", "This request no longer stands."));
      if (p.yes && x.d.deals.filter((/** @type {any} */ y) => y.status === "open").length >= C.DEALS_OPEN) return fail(L("Du hast schon {n} Deals offen.", "You have {n} deals open already."), { n: C.DEALS_OPEN });
      x.d.ignored = 0;
      if (p.yes) Object.assign(deal, { status: "open", due: addDays(state.currentDate, deal.days), done: 0 });
      else Object.assign(deal, { status: "no", closed: state.currentDate });
      return { ok: true };
    }, ERR()), { saves: true });
  ctx.ui.snapshot((/** @type {any} */ state) => safe("snapshot", () => (ctx.store.has(state) ? { moments: (store.get(state).moments || []).length, offers: (store.get(state).deals || []).filter((/** @type {any} */ y) => y.status === "offer").length } : { moments: 0, offers: 0 }), null));

  return { daily, post, view, data, scan };
};
