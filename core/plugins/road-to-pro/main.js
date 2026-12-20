"use strict";

/**
 * Road to Pro (main process, player careers): start without a club and earn your first contract.
 *
 * RL Career Hub's player career always starts at a club, and its own "free agent" is a screen that stops the calendar
 * until you sign. Here the calendar runs: you are on a team of your own, "Free Agent", that plays no event (the game's
 * views need a club, so the user is never without one). You grind ranked, play the game's open 1v1/2v2 events, and
 * clubs of your region notice you (logic.js: your ranked rank, your rating, the region ladder against the bar of
 * their starting spots). A club invites you to a trial: you play it in Rocket League (one game with two of their
 * players against a sparring side) or let it be simulated. A good trial brings an offer; you sign it through the
 * game's own free-agent signing (league joinFreeAgentClub: contract, role, the coach's trust, news, the welcome mail).
 * A bid the game itself makes for you (its career offers) is signed the same way once you agree to it.
 *
 * The "Free Agent" team is kept out of the game's own running: its AI does not manage it (no players added or sold,
 * league aiManages), it pays no wage and its contract never runs out (top-up at each new season). It leaves the save
 * when you sign. Started from the career setup (career-setup "roadToPro"), never for a career that is under way.
 *
 * Data (save scope): { active, teamId, since, invite, trial, offer, cool: { clubId: date }, history: [], signed }
 */

const L = require("./logic");

const TRIAL_HOOKS = ["league:withIntlStats", "league:applySeriesResult", "league:adjustUserStrength", "league:socialAfterMatch", "league:openUserPostPrompt", "league:nextUserSeries", "league:applyUserResult"];
const TOP = 5000; // outermost, as ranked's and the showmatches': no other plugin around these sees our trial
const INVITE_DAYS = 5;
const OFFER_DAYS = 7;
const COOL_DAYS = 30;
const MAX_HISTORY = 20;

module.exports = function activate(ctx) {
  const log = ctx.log;
  const store = ctx.store.define({
    version: 1,
    defaults: () => ({ active: false, teamId: null, since: null, invite: null, trial: null, offer: null, cool: {}, history: [], signed: null, seq: 0 }),
  });
  const data = (state) => {
    const d = store.get(state);
    if (!d.cool || typeof d.cool !== "object" || Array.isArray(d.cool)) d.cool = {};
    if (!Array.isArray(d.history)) d.history = [];
    if (!Number.isFinite(d.seq)) d.seq = 0;
    return d;
  };
  const fn = (scope, name) => {
    const f = ctx.game.get(scope, name);
    return typeof f === "function" ? f : null;
  };
  const league = (name) => fn("league", name);
  const safe = (what, run, fallback) => {
    try {
      return run();
    } catch (e) {
      log.error(`${what} failed:`, e);
      return fallback;
    }
  };
  const setting = (key, state) => {
    try {
      return ctx.settings.get(key, state);
    } catch (e) {
      return undefined;
    }
  };
  const t = (o, vars) => (typeof ctx.t === "function" ? ctx.t(o, vars) : String((o && (o.en || o.de)) || "").replace(/\{(\w+)\}/g, (m, k) => (vars && k in vars ? String(vars[k]) : m)));
  const player = (state, id) => (state.players || []).find((p) => p && p.id === id) || null;
  const team = (state, id) => (state.teams || []).find((x) => x && x.id === id) || null;
  const user = (state) => player(state, state.userPlayerId);
  const isPlayerCareer = (state) => !!state && Array.isArray(state.teams) && state.userPlayerId != null && ctx.career.isPlayer(state);
  const faTeam = (state) => (state && Array.isArray(state.teams) ? state.teams.find((x) => x && x.rlcFreeAgent) : null) || null;
  /** the user is on our Free Agent team right now */
  const onRoad = (state) => {
    if (!isPlayerCareer(state)) return false;
    const fa = faTeam(state);
    const u = user(state);
    return !!fa && !!u && u.teamId === fa.id && state.userTeamId === fa.id;
  };
  const ratingOf = (p) => {
    const eff = league("effRating");
    return Number(eff ? safe("effRating", () => eff(p), p.rating) : p.rating) || 0;
  };
  function inbox(state, title, body, extra) {
    const push = league("pushInbox");
    if (push) safe("pushInbox", () => push(state, { type: "news", title, body, ...(extra || {}) }));
  }
  function remember(state, d, kind, data2) {
    d.history.unshift({ kind, date: state.currentDate, ...data2 });
    if (d.history.length > MAX_HISTORY) d.history.length = MAX_HISTORY;
  }

  // ------------------------------------------------------------------ the start

  /**
   * A new career starts on the road: the user leaves the club the game gave him for a team of his own, "Free Agent".
   * Only for a player career that has not started (the setup calls this right after the game made it).
   */
  /** fresh: a career just made for the road (the setup's mode), whose club the user never picked */
  function startNew(state, fresh) {
    if (!isPlayerCareer(state) || faTeam(state)) return { ok: false, why: "career" };
    const u = user(state);
    const from = u ? team(state, u.teamId) : null;
    if (!u || !from) return { ok: false, why: "career" };
    const id = Math.max(...state.teams.map((x) => Number(x.id) || 0)) + 1;
    const fa = {
      ...from,
      id,
      name: "Free Agent",
      abbrev: "FA",
      logo: null,
      colors: ["#6b7280", "#2b2f36"],
      playerIds: [u.id],
      lineup: [u.id],
      budget: 0,
      wageBudget: 0,
      followers: 0,
      manager: from.manager && typeof from.manager === "object" ? { ...JSON.parse(JSON.stringify(from.manager)), id: -1, name: "-", pressure: 0 } : null,
      rlcFreeAgent: true,
    };
    // the club's other lists (history, rivals ...) are not ours
    for (const k of Object.keys(fa)) if (Array.isArray(fa[k]) && !["playerIds", "lineup", "colors"].includes(k)) fa[k] = [];
    state.teams.push(fa);
    from.playerIds = (from.playerIds || []).filter((x) => x !== u.id);
    if (Array.isArray(from.lineup)) from.lineup = from.lineup.filter((x) => x !== u.id);
    u.teamId = id;
    u.contractSeasons = 9;
    u.wage = 0;
    state.userTeamId = id;
    state.careerRole = { clubId: id, role: "starter", season: state.season };
    // the game's own welcome to the club it gave him: he never joined it
    if (Array.isArray(state.inbox)) state.inbox = state.inbox.filter((m) => !(m && m.type === "welcome"));
    const d = data(state);
    Object.assign(d, { active: true, teamId: id, since: state.currentDate, invite: null, trial: null, offer: null, cool: {}, signed: null });
    // a new career from the setup's Road to Pro: the club the game made it from was never the user's pick
    if (fresh) remember(state, d, "start-new", {});
    else remember(state, d, "start", { from: from.name });
    inbox(
      state,
      t({ de: "Road to Pro: du bist Free Agent", en: "Road to Pro: you are a free agent" }),
      t({
        de: "Kein Verein, kein Vertrag: nur du und die Rangliste. Spiel Ranked, steig auf, spiel die offenen 1v1- und 2v2-Turniere. Die Clubs deiner Region schauen zu. Wer dich gut genug findet, lädt dich zum Probetraining ein.",
        en: "No club, no contract: just you and the ladder. Play ranked, climb, enter the open 1v1 and 2v2 events. The clubs of your region are watching. The ones that rate you invite you to a trial.",
      })
    );
    log.info(`road to pro: ${u.name} starts as a free agent (left ${from.name}, team ${id})`);
    return { ok: true, teamId: id };
  }

  // The career setup asks for the road when the game makes the league (engine generateLeague); the player career
  // itself (mode, the user's start rating and wage) is set right after, by startPlayerCareer: the road starts there.
  const ARM_MS = 10 * 60 * 1000;
  let armed = 0;
  function armNew(state) {
    if (isPlayerCareer(state) && state.userTeamId != null && user(state)) return startNew(state, true);
    armed = Date.now();
    log.info("road to pro: armed for the new player career");
    return { ok: true, armed: true };
  }
  for (const id of ["engine:startPlayerCareer", "league:startPlayerCareer"]) {
    if (!ctx.hooks.has(id)) continue;
    ctx.hooks.after(
      id,
      (r, args) => {
        const state = args && args[0];
        if (armed && Date.now() - armed < ARM_MS && state && typeof state === "object") {
          armed = 0;
          safe("startNew", () => startNew(state, true));
        }
        return r;
      },
      { anyCareer: true }
    );
  }

  // ------------------------------------------------------------------ keeping the Free Agent team out of the game's running

  if (ctx.hooks.has("league:aiManages")) ctx.hooks.around("league:aiManages", (next, state, tm, ...rest) => (tm && tm.rlcFreeAgent ? false : next(state, tm, ...rest)), { anyCareer: true, priority: TOP });
  else log.warn("league aiManages not found: the game's AI may fill the Free Agent team");
  if (ctx.hooks.has("league:startNextSeason")) {
    ctx.hooks.after(
      "league:startNextSeason",
      (r, args) => {
        const state = args && args[0];
        if (onRoad(state)) {
          const u = user(state);
          u.contractSeasons = 9;
          u.wage = 0;
        }
        return r;
      },
      { anyCareer: true }
    );
  }
  // a bid the game itself made for the user (its career offers): the Free Agent team lets him go, at no fee
  if (ctx.hooks.has("league:careerClubDecides")) {
    ctx.hooks.around(
      "league:careerClubDecides",
      (next, state, offer, ...rest) => {
        if (!onRoad(state) || !offer) return next(state, offer, ...rest);
        const r = sign(state, { clubId: offer.clubId, role: offer.role, wage: offer.wage, seasons: offer.seasons, id: offer.id }, "bid");
        if (r.ok) offer.status = "done";
        else offer.status = "expired";
        return undefined;
      },
      { anyCareer: true, priority: TOP }
    );
  }

  /** the signing, the game's own free-agent way; the Free Agent team leaves the save */
  function sign(state, o, via) {
    const join = league("joinFreeAgentClub");
    const fa = faTeam(state);
    const club = team(state, o.clubId);
    if (!join || !fa || !club) return { ok: false, why: "game" };
    const offerId = Number(o.id) || 1;
    state.freeAgency = { from: fa.id, on: state.currentDate, listed: false, offers: [{ id: offerId, clubId: club.id, role: o.role === "starter" ? "starter" : "squad", wage: Math.max(0, Math.round(Number(o.wage) || 0)), seasons: Math.max(1, Math.min(4, Number(o.seasons) || 1)) }] };
    const r = safe("joinFreeAgentClub", () => join(state, offerId), null);
    if (!r || r.ok === false) {
      state.freeAgency = null;
      log.warn(`road to pro: signing with ${club.name} failed: ${r && r.error}`);
      return { ok: false, why: "game" };
    }
    state.teams = state.teams.filter((x) => x !== fa);
    const d = data(state);
    Object.assign(d, { active: false, invite: null, trial: null, offer: null, signed: { clubId: club.id, club: club.name, date: state.currentDate, via, role: o.role } });
    remember(state, d, "signed", { club: club.name, role: o.role, via });
    ctx.career.remember({ type: "road:signed", text: `${(user(state) || {}).name} signs with ${club.name} after the road to pro`, players: [state.userPlayerId], teams: [club.id], data: { via, role: o.role } });
    ctx.ui.push("signed", { club: club.name, role: o.role });
    log.info(`road to pro: signed with ${club.name} (${o.role}, ${o.wage} a week, ${o.seasons} seasons, ${via})`);
    return { ok: true, club: club.name };
  }

  // ------------------------------------------------------------------ the scouts

  function standing() {
    const rk = ctx.services.has("ranked") ? ctx.services.get("ranked") : null;
    return rk && typeof rk.standing === "function" ? safe("ranked standing", () => rk.standing(), null) : null;
  }
  function read(state) {
    const u = user(state);
    return L.scoutLevel(standing(), u ? ratingOf(u) : 55);
  }
  /** clubs of the user's region that could sign him: with their bar */
  function clubs(state) {
    const fa = faTeam(state);
    const auto = league("autoLineup");
    return (state.teams || [])
      .filter((x) => x && !x.rlcFreeAgent && !x.national && !x.duelSide && Array.isArray(x.playerIds) && x.playerIds.length > 0 && x.playerIds.length < 7 && (!fa || x.region === fa.region))
      .map((x) => {
        const ids = auto ? safe("autoLineup", () => auto(state, x), x.playerIds) : x.playerIds;
        const ratings = (ids || x.playerIds).map((id) => player(state, id)).filter(Boolean).map(ratingOf);
        return { team: x, bar: L.clubBar(ratings) };
      })
      .filter((c) => c.bar > 0);
  }

  function daily(state) {
    if (!onRoad(state)) return;
    const d = data(state);
    const today = state.currentDate;
    if (d.invite && L.daysBetween(d.invite.expires, today) > 0) {
      remember(state, d, "invite-lapsed", { club: d.invite.club });
      d.cool[d.invite.clubId] = L.addDays(today, COOL_DAYS);
      d.invite = null;
    }
    if (d.offer && L.daysBetween(d.offer.expires, today) > 0) {
      remember(state, d, "offer-lapsed", { club: d.offer.club });
      d.cool[d.offer.clubId] = L.addDays(today, COOL_DAYS);
      d.offer = null;
    }
    if (d.invite || d.trial || d.offer) return;
    const me = read(state);
    // the scouts look at the ladder: with no ranked mode placed yet there is nothing of you on it
    if (!me.best) return;
    const pace = setting("pace", state) || "normal";
    // a streamer with a real following gets noticed a little earlier (creator-hub: streams and videos, last 30 days)
    const visibility = visibilityOf(state);
    const rand = L.seeded(`road:${state.userPlayerId}:${today}`);
    const list = clubs(state).filter((c) => !(d.cool[c.team.id] && L.daysBetween(today, d.cool[c.team.id]) > 0));
    // the strongest club that rates you calls first
    list.sort((a, b) => b.bar - a.bar);
    for (const c of list) {
      const p = L.noticeChance(me.level, c.bar, { pace, roster: c.team.playerIds.length, visibility });
      if (p <= 0 || rand() >= p) continue;
      invite(state, d, c, me, visibility >= STREAM_SEEN);
      return;
    }
  }

  /** creator-hub's read of the user's streams and videos (0..1), 0 without it */
  function visibilityOf(state) {
    const ch = ctx.services.has("creator-hub") ? ctx.services.get("creator-hub") : null;
    const v = ch && typeof ch.visibility === "function" ? safe("visibility", () => ch.visibility(state), 0) : 0;
    return Number.isFinite(Number(v)) ? Math.max(0, Math.min(1, Number(v))) : 0;
  }
  /** the visibility from which the scouts say they saw the streams */
  const STREAM_SEEN = 0.35;

  function invite(state, d, c, me, stream) {
    d.seq++;
    d.invite = { id: d.seq, clubId: c.team.id, club: c.team.name, bar: c.bar, level: me.level, date: state.currentDate, expires: L.addDays(state.currentDate, INVITE_DAYS) };
    if (stream) d.invite.stream = true;
    remember(state, d, "invite", stream ? { club: c.team.name, stream: true } : { club: c.team.name });
    inbox(
      state,
      t({ de: "{club} lädt dich zum Probetraining ein", en: "{club} invite you to a trial" }, { club: c.team.name }),
      t(
        {
          de: "Die Scouts von {club} haben dich auf der Rangliste gesehen. Sie wollen dich bei einem Probetraining sehen: ein Spiel mit zwei ihrer Spieler. Sag bis {date} zu (Karriere → Road to Pro).",
          en: "{club}'s scouts have seen you on the ladder. They want to see you in a trial: one game with two of their players. Say yes by {date} (Career → Road to Pro).",
        },
        { club: c.team.name, date: d.invite.expires }
      ) + (stream ? " " + t({ de: "Deine Streams haben sie auch gesehen.", en: "They have watched your streams too." }) : "")
    );
    ctx.ui.push("invite", { club: c.team.name });
    log.info(`road to pro: ${c.team.name} invite the user to a trial (level ${me.level}, bar ${c.bar})`);
  }

  // ------------------------------------------------------------------ the trial

  function trialResult(state, d, played) {
    const tr = d.trial;
    const rand = L.seeded(`road-trial:${tr.id}:${state.currentDate}`);
    const me = read(state);
    const p = L.trialChance(me.level, tr.bar, played);
    const passed = rand() < p;
    d.trial = null;
    if (!passed) {
      d.cool[tr.clubId] = L.addDays(state.currentDate, COOL_DAYS);
      remember(state, d, "trial-failed", { club: tr.club, played: !!played });
      inbox(
        state,
        t({ de: "{club}: diesmal nicht", en: "{club}: not this time" }, { club: tr.club }),
        t({ de: "{club} hat sich nach dem Probetraining gegen dich entschieden. Bleib dran: andere Clubs schauen weiter zu.", en: "{club} decided against you after the trial. Keep at it: other clubs are still watching." }, { club: tr.club })
      );
      return { ok: true, passed: false, club: tr.club, chance: Math.round(p * 100) };
    }
    const o = L.offerFor(me.level, tr.bar, rand);
    d.offer = { id: tr.id, clubId: tr.clubId, club: tr.club, ...o, date: state.currentDate, expires: L.addDays(state.currentDate, OFFER_DAYS) };
    remember(state, d, "trial-passed", { club: tr.club, played: !!played });
    inbox(
      state,
      t({ de: "{club} wollen dich verpflichten", en: "{club} want to sign you" }, { club: tr.club }),
      t(
        o.role === "starter"
          ? { de: "Das Probetraining hat überzeugt. {club} bieten dir einen Vertrag als Stammspieler: {wage} pro Woche für {n} Saison(en). Das Angebot steht bis {date} (Karriere → Road to Pro).", en: "The trial did it. {club} offer you a contract as a starter: {wage} a week for {n} season(s). The offer stands until {date} (Career → Road to Pro)." }
          : { de: "Das Probetraining hat überzeugt. {club} bieten dir einen Vertrag als Kaderspieler: {wage} pro Woche für {n} Saison(en). Du fängst auf der Bank an. Das Angebot steht bis {date} (Karriere → Road to Pro).", en: "The trial did it. {club} offer you a contract as a squad player: {wage} a week for {n} season(s). You start on the bench. The offer stands until {date} (Career → Road to Pro)." },
        { club: tr.club, wage: `$${o.wage}`, n: o.seasons, date: d.offer.expires }
      ) + (tr.stream ? " " + t({ de: "Wir haben deinen Stream gesehen: die Fans sind schon da.", en: "We saw your stream: the fans are already there." }) : "")
    );
    ctx.ui.push("offer", { club: tr.club, role: o.role });
    return { ok: true, passed: true, club: tr.club, offer: d.offer, chance: Math.round(p * 100) };
  }

  // the trial in Rocket League: our own fixture, one game, kept out of the season (as ranked's and the showmatches')
  let liveOff = null;
  let inTrial = 0;
  const isTrial = (fx) => !!(fx && fx.rlcTrial);
  function installLive() {
    if (liveOff) return true;
    if (!TRIAL_HOOKS.every((id) => ctx.hooks.has(id))) return false;
    const any = { anyCareer: true };
    const top = { anyCareer: true, priority: TOP };
    const offs = [];
    offs.push(
      ctx.hooks.around(
        "league:withIntlStats",
        (next, s, fx, lineups, f, ...rest) => {
          if (!isTrial(fx)) return next(s, fx, lineups, f, ...rest);
          const swapped = [];
          for (const id of new Set([].concat(...(lineups || [])))) {
            const p = player(s, id);
            if (!p) continue;
            swapped.push([p, p.season]);
            p.season = { games: 0, goals: 0, assists: 0, saves: 0, shots: 0, mvps: 0, wins: 0, losses: 0 };
          }
          inTrial++;
          try {
            return f();
          } finally {
            inTrial--;
            for (const [p, season] of swapped) p.season = season;
          }
        },
        any
      )
    );
    offs.push(ctx.hooks.around("league:applySeriesResult", (next, ...a) => (inTrial > 0 ? undefined : next(...a)), top));
    offs.push(ctx.hooks.around("league:adjustUserStrength", (next, ...a) => (inTrial > 0 ? undefined : next(...a)), top));
    offs.push(ctx.hooks.around("league:socialAfterMatch", (next, s, r, fx, ...rest) => (isTrial(fx) ? undefined : next(s, r, fx, ...rest)), top));
    offs.push(ctx.hooks.around("league:openUserPostPrompt", (next, s, r, fx, ...rest) => (isTrial(fx) ? undefined : next(s, r, fx, ...rest)), top));
    offs.push(
      ctx.hooks.around(
        "league:nextUserSeries",
        (next, s, r, fid, ...rest) => {
          const fx = (s && Array.isArray(s.fixtures) ? s.fixtures : []).find((f) => f && f.id === fid);
          return isTrial(fx) ? null : next(s, r, fid, ...rest);
        },
        top
      )
    );
    if (ctx.hooks.has("main:raiseCurtain")) offs.push(ctx.hooks.around("main:raiseCurtain", (next, fx, kind, ...rest) => (isTrial(fx) && (kind === "game" || kind === "series") ? Promise.resolve() : next(fx, kind, ...rest)), top));
    if (ctx.hooks.has("main:scoreBugSpec")) {
      offs.push(
        ctx.hooks.after(
          "main:scoreBugSpec",
          (spec, args) => {
            const fx = args && args[0];
            if (!isTrial(fx) || !spec || typeof spec !== "object") return spec;
            const left = { ...(spec.left || {}), name: fx.rlcTrial.club, abbrev: String(fx.rlcTrial.club || "TRY").replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 4) };
            return { ...spec, header: ["TRIAL"], left };
          },
          any
        )
      );
    }
    offs.push(
      ctx.hooks.after(
        "league:applyUserResult",
        (r, args) => {
          const s = args[0];
          const fx = args[1];
          if (isTrial(fx) && fx.played && !fx.rlcTrial.done) safe("trial result", () => finishLive(s, fx));
          return r;
        },
        any
      )
    );
    liveOff = offs;
    return true;
  }
  function uninstallLive() {
    if (!liveOff) return;
    for (const off of liveOff) safe("unhook", () => off());
    liveOff = null;
  }
  const trialFixtures = (state) => (state && Array.isArray(state.fixtures) ? state.fixtures.filter(isTrial) : []);

  /** can a trial be played in Rocket League now */
  function liveStatus(state) {
    if (setting("trialInRL", state) === false) return { ok: false, why: "off" };
    if (!fn("main", "playMatch") || !TRIAL_HOOKS.every((id) => ctx.hooks.has(id))) return { ok: false, why: "game" };
    if (state.pendingMatch != null || ctx.game.matchRunning()) return { ok: false, why: "match" };
    const rb = fn("main", "rlbotAvailable");
    if (rb && !safe("rlbotAvailable", () => !!rb(), true)) return { ok: false, why: "bots" };
    return { ok: true };
  }

  function playLive(state, d) {
    const tr = d.trial;
    const st = liveStatus(state);
    if (!st.ok) return { ok: false, why: st.why };
    const fa = faTeam(state);
    const club = team(state, tr.clubId);
    const auto = league("autoLineup");
    if (!fa || !club) return { ok: false, why: "club" };
    const mates = (auto ? safe("autoLineup", () => auto(state, club), club.playerIds) : club.playerIds).filter((id) => id !== state.userPlayerId).slice(0, 2);
    // a sparring side of about the club's level from the same region
    const sparring = clubs(state)
      .filter((c) => c.team.id !== club.id)
      .sort((a, b) => Math.abs(a.bar - tr.bar) - Math.abs(b.bar - tr.bar))[0];
    if (!sparring || mates.length < 2) return { ok: false, why: "club" };
    const opp = (auto ? safe("autoLineup", () => auto(state, sparring.team), sparring.team.playerIds) : sparring.team.playerIds).slice(0, 3);
    const fid = state.nextId++;
    const fx = {
      id: fid,
      kickoff: true,
      teamSize: 3,
      lineups: { [fa.id]: [state.userPlayerId, ...mates], [sparring.team.id]: opp },
      homeId: fa.id,
      awayId: sparring.team.id,
      date: state.currentDate,
      played: false,
      overtime: false,
      userPlayed: false,
      bestOf: 1,
      games: [],
      homeWins: 0,
      awayWins: 0,
      homeGoals: 0,
      awayGoals: 0,
      scorerIds: [],
      assistIds: [],
      stage: "trial",
      mode: "trial",
      round: 0,
      rlcTrial: { id: tr.id, clubId: club.id, club: club.name, done: false, at: Date.now() },
    };
    state.fixtures.push(fx);
    if (!installLive()) {
      state.fixtures = state.fixtures.filter((f) => f !== fx);
      return { ok: false, why: "game" };
    }
    tr.fixtureId = fid;
    try {
      const r = fn("main", "playMatch")(fid, false);
      if (r && typeof r.then === "function") r.catch((e) => log.warn("playMatch: " + (e && e.message)));
    } catch (e) {
      log.error("trial: playMatch failed:", e);
      tr.fixtureId = null;
      state.fixtures = state.fixtures.filter((f) => f !== fx);
      if (!trialFixtures(state).length) uninstallLive();
      return { ok: false, why: "game" };
    }
    log.info(`road to pro: trial with ${club.name} in Rocket League (fixture ${fid}, vs ${sparring.team.name})`);
    return { ok: true, started: true };
  }

  let lastLive = null;
  function finishLive(state, fx) {
    fx.rlcTrial.done = true;
    const d = data(state);
    if (!d.trial || d.trial.id !== fx.rlcTrial.id) return;
    const g = (fx.games || [])[0] || {};
    const mine = Number(g.homeGoals) || 0;
    const theirs = Number(g.awayGoals) || 0;
    const r = trialResult(state, d, { won: mine > theirs, diff: mine - theirs });
    lastLive = { at: Date.now(), r };
    ctx.ui.push("trial", r);
    const later = typeof queueMicrotask === "function" ? queueMicrotask : (f) => Promise.resolve().then(f);
    later(() => safe("purge", () => purge(ctx.game.state())));
  }
  // With Rocket League still closed, the game's match start reports "finished" at once and opens the game, then
  // loads the match: a fixture that was just started and is not played yet stays for a while (it was taken away
  // before the game could load it, and the trial never started; seen 2026-12-20).
  const STARTING_MS = 3 * 60 * 1000;
  function purge(state, fresh) {
    if (!state) return;
    for (const fx of trialFixtures(state)) {
      if (state.pendingMatch === fx.id) continue;
      if (!fresh && !fx.played && fx.rlcTrial.at && Date.now() - fx.rlcTrial.at < STARTING_MS) continue;
      if (!fx.played) {
        const d = data(state);
        if (d.trial && d.trial.fixtureId === fx.id) d.trial.fixtureId = null;
        log.info(`road to pro: trial fixture ${fx.id} not played: the trial still waits`);
      }
      state.fixtures = state.fixtures.filter((f) => f !== fx);
    }
    if (!trialFixtures(state).length) uninstallLive();
  }

  // ------------------------------------------------------------------ events

  ctx.events.on("game:day-advanced", ({ state }) => safe("day", () => daily(state)));
  ctx.events.on("game:career-loaded", ({ state }) =>
    safe("load", () => {
      if (state && state.pendingMatch == null && trialFixtures(state).length) purge(state, true);
    })
  );
  ctx.events.on("game:match-finished", ({ state, ok }) =>
    safe("match", () => {
      // a start that failed or was cancelled (ok false) goes at once; a "finished" right after the start may be the
      // game opening Rocket League first (purge keeps a fresh fixture for a while)
      if (state && state.pendingMatch == null && trialFixtures(state).length) purge(state, ok === false);
    })
  );

  // ------------------------------------------------------------------ the window

  function view(state) {
    if (!isPlayerCareer(state)) return { on: false };
    const d = data(state);
    const road = onRoad(state);
    const me = road ? read(state) : null;
    const st = road ? liveStatus(state) : { ok: false };
    return {
      on: true,
      road,
      since: d.since,
      signed: d.signed,
      level: me ? me.level : null,
      rank: me ? me.rank : null,
      ladder: me ? me.ladder : 0,
      best: me && me.best ? { mode: me.best.mode, tier: me.best.tier, div: me.best.div } : null,
      placed: !!(me && me.best),
      watching: road ? clubs(state).filter((c) => !(d.cool[c.team.id] && L.daysBetween(state.currentDate, d.cool[c.team.id]) > 0)).map((c) => ({ id: c.team.id, name: c.team.name, bar: Math.round(c.bar), close: me.level >= c.bar - 7 })).sort((a, b) => a.bar - b.bar).slice(0, 12) : [],
      invite: d.invite,
      trial: d.trial ? { ...d.trial, canPlay: st.ok, why: st.why || null } : null,
      offer: d.offer,
      history: d.history.slice(0, 10),
      date: state.currentDate,
    };
  }

  const ERR = (why) => ({ ok: false, why });
  ctx.actions.register("view", () => view(ctx.game.state()));
  ctx.actions.register("accept", () => {
    const state = ctx.game.state();
    if (!onRoad(state)) return ERR("road");
    const d = data(state);
    if (!d.invite) return ERR("invite");
    d.trial = { ...d.invite };
    d.invite = null;
    remember(state, d, "invite-accepted", { club: d.trial.club });
    safe("save", () => ctx.game.save());
    return { ok: true };
  });
  ctx.actions.register("decline", () => {
    const state = ctx.game.state();
    if (!onRoad(state)) return ERR("road");
    const d = data(state);
    const x = d.invite || d.trial;
    if (!x) return ERR("invite");
    d.cool[x.clubId] = L.addDays(state.currentDate, COOL_DAYS);
    remember(state, d, "invite-declined", { club: x.club });
    d.invite = null;
    d.trial = null;
    safe("save", () => ctx.game.save());
    return { ok: true };
  });
  ctx.actions.register("play", (q) => {
    const state = ctx.game.state();
    if (!onRoad(state)) return ERR("road");
    if (ctx.game.matchRunning()) return ERR("match");
    const d = data(state);
    if (!d.trial) return ERR("trial");
    if (q && q.how === "rl") return playLive(state, d);
    const r = trialResult(state, d, null);
    safe("save", () => ctx.game.save());
    return r;
  });
  ctx.actions.register("sign", () => {
    const state = ctx.game.state();
    if (!onRoad(state)) return ERR("road");
    if (ctx.game.matchRunning()) return ERR("match");
    const d = data(state);
    if (!d.offer) return ERR("offer");
    const r = sign(state, d.offer, "trial");
    if (r.ok) safe("save", () => ctx.game.save());
    return r;
  });
  ctx.actions.register("refuse", () => {
    const state = ctx.game.state();
    if (!onRoad(state)) return ERR("road");
    const d = data(state);
    if (!d.offer) return ERR("offer");
    d.cool[d.offer.clubId] = L.addDays(state.currentDate, COOL_DAYS);
    remember(state, d, "offer-refused", { club: d.offer.club });
    d.offer = null;
    safe("save", () => ctx.game.save());
    return { ok: true };
  });
  ctx.actions.register("lastLive", () => (lastLive && Date.now() - lastLive.at < 60000 ? lastLive.r : null));

  ctx.services.provide("road-to-pro", {
    /** a new player career starts as a free agent: now (a player career already) or right after startPlayerCareer */
    armNew: (state) => safe("armNew", () => armNew(state), { ok: false }),
    /** a player career starts as a free agent right now */
    startNew: (state) => safe("startNew", () => startNew(state), { ok: false }),
    /** is the user on the road (on the Free Agent team) */
    onRoad: (state) => safe("onRoad", () => onRoad(state || ctx.game.state()), false),
    /** what happened on the road, newest first ([{ kind, date, club? }]: invite, trial-passed, trial-failed, signed …) */
    history: (state) => safe("history", () => (isPlayerCareer(state || ctx.game.state()) ? data(state || ctx.game.state()).history.map((x) => ({ ...x })) : []), []),
  });

  return { startNew, onRoad, daily, sign };
};
