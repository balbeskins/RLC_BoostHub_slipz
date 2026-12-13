"use strict";

/**
 * Creator hub: the numbers behind the Social Hub. Pure functions, no game access (main.js, ui.js and the tests use them).
 *
 * Three channels per person: Y (the game's own followers, never written here), YouTube (subscribers) and Twitch
 * (followers). The game only knows Y, so:
 *   - for everyone else (pros, clubs, creators) YouTube and Twitch are derived from what the game knows, fixed per
 *     person (a seeded share of their Y followers), so the numbers never jump when the page opens again;
 *   - the user's own channels are stored in the save: they start from the same formula and then grow with the user's
 *     Y followers (and later with videos and streams).
 */

const PLATFORMS = ["y", "youtube", "twitch"];

/** FNV-1a: a stable number for a key */
function hash(key) {
  let h = 2166136261;
  const s = String(key);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** a fixed share between lo and hi for a key */
function share(key, lo, hi) {
  return lo + ((hash(key) % 10000) / 10000) * (hi - lo);
}
const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);

/**
 * YouTube and Twitch of a pro: older and famous players have more video, younger ones stream more. A few never
 * built a channel at all (zero), like in the real scene.
 * @param {any} p a player of the game ({ id, followers, age })
 */
function playerReach(p) {
  const y = Math.max(0, Math.round(num(p && p.followers)));
  const id = p && p.id != null ? p.id : "?";
  const age = num(p && p.age) || 22;
  const tube = hash(`yt:${id}`) % 7 === 0 ? 0 : share(`yt-share:${id}`, 0.2, 1.3) * (age >= 25 ? 1.25 : 1);
  const live = hash(`tw:${id}`) % 5 === 0 ? 0 : share(`tw-share:${id}`, 0.15, 1.0) * (age <= 21 ? 1.3 : 1);
  return { y, youtube: Math.round(y * tube), twitch: Math.round(y * live) };
}

/** YouTube and Twitch of a club: the org's channels */
function clubReach(t) {
  const y = Math.max(0, Math.round(num(t && t.followers)));
  const id = t && t.id != null ? t.id : "?";
  return { y, youtube: Math.round(y * share(`club-yt:${id}`, 0.35, 1.1)), twitch: Math.round(y * share(`club-tw:${id}`, 0.1, 0.5)) };
}

/**
 * A creator of the scene (core/data/creators.json): their main platform is their own number, the others a share.
 * @param {any} c { id, platform, followers }
 */
function creatorReach(c) {
  const f = Math.max(0, Math.round(num(c && c.followers)));
  const id = c && c.id ? c.id : "?";
  const main = c && c.platform;
  const out = {
    y: Math.round(f * share(`cr-y:${id}`, 0.15, 0.6)),
    youtube: Math.round(f * share(`cr-yt:${id}`, 0.1, 0.5)),
    twitch: Math.round(f * share(`cr-tw:${id}`, 0.05, 0.35)),
  };
  if (main === "youtube") out.youtube = f;
  else if (main === "twitch") out.twitch = f;
  else out.y = Math.max(out.y, Math.round(f * 0.5)); // TikTok: their Y is the closest the game has
  return out;
}

const total = (r) => num(r.y) + num(r.youtube) + num(r.twitch);

/**
 * The user's own channels when the save has none yet: the same formula as the pros, a bit lower (a fresh account
 * has fewer subscribers than a pro with the same Y), at least a handful.
 * @param {{ id: any, followers: number, age?: number }} me
 */
function startChannels(me, date) {
  const r = playerReach(me);
  return {
    youtube: { subs: Math.max(12, Math.round(r.youtube * 0.6)), views: 0, videos: [] },
    twitch: { followers: Math.max(8, Math.round(r.twitch * 0.6)), subs: 0, streams: [] },
    lastY: Math.max(0, Math.round(num(me.followers))),
    since: date || null,
  };
}

/**
 * The user's Y followers changed since the last day: a part of that follows to YouTube and Twitch (people who find
 * you on Y look you up). A loss costs a smaller part. Returns the change made, { youtube, twitch }.
 * @param {any} ch the stored channels (changed in place)
 * @param {number} yNow the Y followers today
 */
function organic(ch, yNow, boost) {
  const now = Math.max(0, Math.round(num(yNow)));
  const before = num(ch.lastY);
  ch.lastY = now;
  const d = now - before;
  if (!d) return { youtube: 0, twitch: 0 };
  // a social media manager makes gains bigger (boost 0.05 .. 0.4), losses stay
  const k = d > 0 ? 1 + Math.max(0, Math.min(0.4, num(boost))) : 0.4;
  const yt = Math.round(d * 0.22 * k);
  const tw = Math.round(d * 0.14 * k);
  ch.youtube.subs = Math.max(0, num(ch.youtube.subs) + yt);
  ch.twitch.followers = Math.max(0, num(ch.twitch.followers) + tw);
  return { youtube: yt, twitch: tw };
}

/**
 * "All channels": the most followed players, clubs or creators, by their reach on all three platforms together.
 * @param {any} state the career
 * @param {"players"|"clubs"|"creators"} kind
 * @param {{ limit?: number, creators?: any[], mine?: any, by?: "total"|"y"|"youtube"|"twitch" }} o mine: the user's own
 *   reach, for the user's row; by: what counts (all three together, or one platform)
 */
function rankings(state, kind, o = {}) {
  const limit = Math.max(1, Math.min(200, num(o.limit) || 10));
  /** @type {any[]} */
  let rows = [];
  if (kind === "clubs") {
    rows = (state.teams || [])
      .filter((t) => t && !t.national && t.name)
      .map((t) => ({ kind: "club", id: t.id, name: t.name, logo: t.logo || null, me: t.id === state.userTeamId, reach: clubReach(t) }));
  } else if (kind === "creators") {
    rows = (o.creators || []).map((c) => ({ kind: "creator", id: c.id, name: c.name, handle: c.handle, platform: c.platform, gameId: c.gameId == null ? null : c.gameId, me: false, reach: creatorReach(c) }));
  } else {
    const teams = new Map((state.teams || []).map((t) => [t.id, t]));
    rows = (state.players || [])
      .filter((p) => p && !p.retired && p.name)
      .map((p) => {
        const me = p.id === state.userPlayerId;
        const t = teams.get(p.teamId);
        return { kind: "player", id: p.id, name: p.name, team: t ? t.name : null, me, reach: me && o.mine ? o.mine : playerReach(p) };
      });
  }
  const by = PLATFORMS.includes(o.by) ? o.by : "total";
  for (const r of rows) {
    r.total = total(r.reach);
    r.score = by === "total" ? r.total : num(r.reach[by]);
    r.verified = r.total >= 100000 || r.kind === "club";
  }
  if (by !== "total") rows = rows.filter((r) => r.score > 0 || r.me);
  rows.sort((a, b) => b.score - a.score || String(a.name).localeCompare(String(b.name)));
  rows.forEach((r, i) => (r.rank = i + 1));
  const top = rows.slice(0, limit);
  const mine = rows.find((r) => r.me);
  return { by, rows: top, mine: mine && !top.includes(mine) ? mine : null, count: rows.length };
}

/** 35000 -> "35K", 1234567 -> "1.2M", 950 -> "950" */
function compact(n) {
  const v = Math.round(num(n));
  const abs = Math.abs(v);
  const cut = (x, unit) => {
    const s = x >= 100 ? String(Math.round(x)) : (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, "");
    return s + unit;
  };
  if (abs >= 1e9) return cut(v / 1e9, "B");
  if (abs >= 1e6) return cut(v / 1e6, "M");
  if (abs >= 1e4) return cut(v / 1e3, "K");
  if (abs >= 1e3) return cut(v / 1e3, "K");
  return String(v);
}

module.exports = { PLATFORMS, hash, share, playerReach, clubReach, creatorReach, total, startChannels, organic, rankings, compact };
