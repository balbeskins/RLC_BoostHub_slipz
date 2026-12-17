// @ts-check
"use strict";

/**
 * Co-op (step 1: pairing, online, the link; ranked together builds on it).
 *
 * One setup, once: the host makes a code in a career (Social panel → Co-op), the friend enters it in their hub. From
 * then on the two hubs find each other by themselves whenever both run: over public Nostr relays (channel.js; sealed,
 * the relays see ciphertext only) for who is online and the messages, and a direct UDP link (link.js) for the game.
 *
 * The host is the one truth: the friend becomes a real player of the host's career, on the host's team (made with the
 * game's own makePlayer); only the host's hub ever writes the host's career.
 *
 * Global data (ctx.data, not in a save: the friend has no copy of the host's career):
 *   key       this hub's Nostr key (hex)
 *   hosting   pairings this hub hosts: { id, secret, code, created, careerId, careerName, friend: { pub, name, playerId } }
 *   joined    pairings this hub joined: { id, secret, created, host: { pub, name, career } }
 * Per career (ctx.store): careerId, a random id so a pairing knows its career.
 */

const C = require("./crypto");
const CODE = require("./code");
const R = require("./relays");
const { Channel } = require("./channel");
const { Link } = require("./link");
const P = require("./party");
const M = require("./match");
const { makeGame } = require("./game");
const CAREER = require("./career");

const MAX_FRIENDS = 20;
const INVITE_MS = 15 * 60 * 1000;
const ADDR_REFRESH_MS = 10 * 60 * 1000;

module.exports = function activate(ctx) {
  const log = ctx.log;
  const safe = (what, run, fallback) => {
    try {
      return run();
    } catch (e) {
      log.error(`${what} failed:`, e);
      return fallback;
    }
  };
  const league = (name) => {
    try {
      const f = ctx.game.get("league", name);
      return typeof f === "function" ? f : null;
    } catch (e) {
      return null;
    }
  };
  const setting = (k) => ctx.settings.get(k);

  const store = ctx.store.define({ version: 1, defaults: () => ({ careerId: null }) });

  // ------------------------------------------------------------------ global data

  function data() {
    const d = ctx.data.get();
    if (!d.key || !/^[0-9a-f]{64}$/.test(d.key)) {
      d.key = C.newSecret().toString("hex");
      ctx.data.saveNow();
    }
    if (!Array.isArray(d.hosting)) d.hosting = [];
    if (!Array.isArray(d.joined)) d.joined = [];
    return d;
  }
  const save = () => ctx.data.save();
  const keyBuf = () => Buffer.from(data().key, "hex");

  // ------------------------------------------------------------------ the career open now

  const state = () => {
    try {
      return ctx.game.state();
    } catch (e) {
      return null;
    }
  };
  const isCareer = (s) => !!s && Array.isArray(s.players) && Array.isArray(s.teams);
  const playerOf = (s, id) => (s && Array.isArray(s.players) ? s.players.find((p) => p && p.id === Number(id)) : null) || null;
  const teamOf = (s, id) => (s && Array.isArray(s.teams) ? s.teams.find((t) => t && t.id === Number(id)) : null) || null;
  const userOf = (s) => playerOf(s, s && s.userPlayerId);
  function careerId(s) {
    if (!isCareer(s)) return null;
    const box = store.get(s);
    if (!box.careerId) box.careerId = C.hex(require("crypto").randomBytes(8));
    return box.careerId;
  }
  function careerName(s) {
    const u = userOf(s);
    const t = u ? teamOf(s, u.teamId) : teamOf(s, s && s.userTeamId);
    return (t && t.name) || (s && s.leagueName) || "";
  }

  // ------------------------------------------------------------------ network

  let pool = null;
  let link = null;
  let myAddrs = [];
  let addrTimer = null;
  /** @type {Map<string, { ch: any, role: "host"|"friend", entry: any }>} */
  const lines = new Map();

  let partySig = "";
  function pushView() {
    safe("push", () => ctx.ui.push("changed", { at: Date.now() }));
    // other plugins (ranked: the friend's Play page) follow the party, only when it really changed: this runs on every
    // relay and link status too, and a Play page drawn again each time cannot be clicked (beta.52: inviting failed)
    const st = friend.state || {};
    const sig = friend.party ? JSON.stringify([friend.party, st.mode, st.kind, st.phase, st.mates, friend.game && friend.game.state, friend.match && friend.match.stage]) : "";
    if (sig === partySig) return;
    partySig = sig;
    safe("party event", () => ctx.events.emit("coop:friend-party", { in: !!friend.party }));
  }

  async function startNet() {
    if (pool || setting("enabled") === false) return;
    const d = data();
    if (!d.hosting.length && !d.joined.length) return;
    const relays = String(setting("relays") || "")
      .split(/[\s,]+/)
      .filter((u) => /^wss?:\/\//.test(u));
    pool = new R.Pool({ relays: relays.length ? relays : undefined, log }).start();
    pool.on("status", () => pushView());
    link = new Link({ port: Number(setting("port")) || 0, log, stunServers: setting("stun") === false ? [] : undefined });
    await link.start().catch((e) => log.warn("link: " + (e && e.message)));
    link.on("up", (id) => {
      pushView();
      ctx.ui.push("link", { id, up: true });
    });
    link.on("down", (id) => pushView());
    await refreshAddrs();
    addrTimer = setInterval(() => refreshAddrs(), ADDR_REFRESH_MS);
    addrTimer.unref && addrTimer.unref();
    for (const e of d.hosting) open(e, "host");
    for (const e of d.joined) open(e, "friend");
    log.info(`co-op: ${d.hosting.length} hosted, ${d.joined.length} joined; link on port ${link.port}`);
  }

  async function refreshAddrs() {
    if (!link || !link.sock) return;
    const stunOn = setting("stun") !== false;
    myAddrs = stunOn ? await link.addresses({ upnp: setting("upnp") !== false }).catch(() => []) : await require("./net").candidates(link.port, []).catch(() => []);
    if (setting("localhost")) myAddrs = [`127.0.0.1:${link.port}`]; // tests: both hubs on one PC
    for (const l of lines.values()) publish(l);
  }

  function stopNet() {
    for (const l of lines.values()) safe("close", () => l.ch.stop(true));
    lines.clear();
    clearInterval(addrTimer);
    if (link) link.stop();
    link = null;
    // a moment for the "offline" states to leave
    const p = pool;
    pool = null;
    if (p) setTimeout(() => p.stop(), 300);
  }

  /** one pairing on the relays (and the link once both know where the other is) */
  function open(entry, role) {
    if (!pool || lines.has(entry.id)) return;
    const secret = Buffer.from(entry.secret, "hex");
    const peer = role === "host" ? (entry.friend && entry.friend.pub) || null : (entry.host && entry.host.pub) || null;
    const ch = new Channel({ pool, secret, key: keyBuf(), role, peer }).start();
    const l = { ch, role, entry };
    lines.set(entry.id, l);
    ch.on("bound", (pub) => {
      if (role === "host") entry.friend = { ...(entry.friend || {}), pub };
      else entry.host = { ...(entry.host || {}), pub };
      save();
    });
    ch.on("state", (st) => onState(l, st));
    ch.on("online", (on) => {
      pushView();
      // host: a friend of the ranked party went offline or came back (ranked calls off a match that is not on yet)
      if (role === "host" && host.members.has(entry.id)) ctx.events.emit("coop:party", { kind: "online", id: entry.id, playerId: entry.friend ? entry.friend.playerId ?? null : null, online: !!on });
    });
    ch.on("message", (type, body) => onMessage(l, type, body));
    publish(l);
  }

  /** what we tell the other side about us */
  function publish(l) {
    const s = state();
    const u = isCareer(s) ? userOf(s) : null;
    const d = data();
    const base = { online: true, addrs: myAddrs, name: (u && u.name) || d.name || "" };
    if (l.role === "host") {
      const open = isCareer(s) && careerId(s) === l.entry.careerId;
      const you = open && l.entry.friend && l.entry.friend.playerId != null ? playerOf(s, l.entry.friend.playerId) : null;
      l.ch.setState({ ...base, career: l.entry.careerName, careerOpen: open, you: you ? { playerId: you.id, name: you.name, rating: you.rating, team: careerName(s) } : null });
    } else {
      l.ch.setState({ ...base, rating: u ? Number(u.rating) || null : null });
    }
  }

  function onState(l, st) {
    if (l.role === "host") {
      const f = (l.entry.friend = { ...(l.entry.friend || {}), name: String(st.name || "").slice(0, 32) || (l.entry.friend && l.entry.friend.name) || "" });
      if (st.rating) f.rating = Number(st.rating);
      safe("friend player", () => ensureFriendPlayer(l.entry));
      if (st.online) setTimeout(() => safe("career:you", () => sendYou(l.entry, true)), 1000);
    } else {
      l.entry.host = { ...(l.entry.host || {}), name: String(st.name || ""), career: String(st.career || ""), careerOpen: !!st.careerOpen, you: st.you || null };
    }
    save();
    if (link && Array.isArray(st.addrs) && st.addrs.length) link.connect(l.entry.id.slice(0, 12), CODE.derive(Buffer.from(l.entry.secret, "hex")).link, l.role, st.addrs);
    pushView();
  }

  function onMessage(l, type, body) {
    if (/^(party|match|career):/.test(type)) {
      const b = P.clean(type, body);
      if (!b) return log.warn(`co-op: a message "${String(type).slice(0, 30)}" that does not fit was dropped`);
      safe(type, () => (l.role === "host" ? hostGot(l, type, b) : friendGot(l, type, b)));
      return;
    }
    ctx.events.emit("coop:message", { id: l.entry.id, role: l.role, type, body });
    ctx.ui.push("message", { id: l.entry.id, role: l.role, type, body });
  }

  // ------------------------------------------------------------------ ranked together
  //
  // The party lives in the host's career (ranked's party, the friend as one of its mates); what is live (who was
  // invited, who answered, whose Rocket League is ready, the match start) lives here, in memory. Ranked asks through
  // the service below and hears back through events: coop:party { kind: join | leave | game, id, playerId },
  // coop:stage { match, stage, msg }, coop:result { match, ... }, coop:failed { match, why }.

  const bmSvc = () => (ctx.services.has("bm-plugin") ? safe("bm-plugin", () => ctx.services.get("bm-plugin"), null) : null);
  const game = makeGame({ ctx, log, bm: bmSvc });
  const bmSend = (body) => {
    const b = bmSvc();
    const { cmd, ...rest } = body;
    return !!(b && safe("bm send", () => b.send(cmd || "coop", rest), false));
  };
  const say = (msg) => ctx.ui.push("game", { msg: String(msg || "") });

  const host = {
    invited: new Map(), // pairing id -> { mode, at }
    members: new Set(), // pairing ids in the party (they said yes)
    game: new Map(), // pairing id -> { state, why }
    phase: "idle",
    mode: 2,
    kind: "ranked", // what the party is for: ranked (a queue) or career (the career's matches)
    match: null, // { id, num, mode, friends, cancelled, joined: Map, failed: Map, stage, names }
  };
  const friend = {
    invites: new Map(), // pairing id -> { mode, host, career, at }
    party: null, // pairing id of the host whose party we are in
    state: null, // the host's last party:state
    game: { state: "off", why: "" },
    preparing: false,
    match: null, // { id, num, stage, cancelled, why }
    result: null, // the last match:result
  };
  const entryOfPlayer = (pid) => data().hosting.find((e) => e.friend && Number(e.friend.playerId) === Number(pid)) || null;
  const lineOf = (id) => lines.get(id) || null;
  const tell = (id, type, body) => {
    const l = lineOf(id);
    if (l) l.ch.send(type, body).catch(() => {});
  };

  /** a mate's rank in the party's mode, from ranked (useMateInfo): { mmr, tier, div } or nothing */
  let mateInfo = null;
  const rankOf = (pid) => {
    if (!mateInfo || pid == null) return {};
    return safe("mate info", () => mateInfo(Number(pid), host.mode), null) || {};
  };
  /** what the friends of the party see of it (sent on every change) */
  function partyTo(id, extra) {
    const s = state();
    const u = isCareer(s) ? userOf(s) : null;
    const mates = [{ name: (u && u.name) || data().name || "", game: "ready", host: true, you: false, ...rankOf(u && u.id) }];
    for (const m of host.members) {
      const e = data().hosting.find((x) => x.id === m);
      if (e) mates.push({ name: (e.friend && e.friend.name) || "", game: (host.game.get(m) || {}).state || "off", you: m === id, host: false, ...rankOf(e.friend && e.friend.playerId) });
    }
    tell(id, "party:state", { mode: host.mode, kind: host.kind, phase: host.phase, mates, ...(extra || {}) });
  }
  const partyToAll = () => host.members.forEach((id) => partyTo(id));

  function hostGot(l, type, b) {
    const id = l.entry.id;
    const pid = l.entry.friend && l.entry.friend.playerId;
    if (type === "party:answer") {
      const inv = host.invited.get(id);
      host.invited.delete(id);
      if (!b.yes || !inv) {
        ctx.ui.push("party", { kind: "declined", name: l.entry.friend && l.entry.friend.name });
        return;
      }
      host.members.add(id);
      host.mode = inv.mode;
      if (inv.kind) host.kind = inv.kind;
      ctx.events.emit("coop:party", { kind: "join", id, playerId: pid, mode: inv.mode, for: inv.kind || "ranked" });
      sendYou(l.entry);
      ctx.ui.push("party", { kind: "join", name: l.entry.friend && l.entry.friend.name });
      partyToAll();
    } else if (type === "party:leave") {
      if (!host.members.delete(id)) return;
      host.game.delete(id);
      ctx.events.emit("coop:party", { kind: "leave", id, playerId: pid });
      ctx.ui.push("party", { kind: "leave", name: l.entry.friend && l.entry.friend.name });
      if (host.match && host.match.friends.some((f) => f.id === id)) host.match.failed.set(id, "left");
      partyToAll();
    } else if (type === "party:game") {
      host.game.set(id, { state: b.state, why: b.why });
      ctx.events.emit("coop:party", { kind: "game", id, playerId: pid, state: b.state });
      ctx.ui.push("party", { kind: "game" });
      partyToAll();
    } else if (type === "match:joined") {
      if (host.match && host.match.id === b.match) host.match.joined.set(id, { name: b.name });
    } else if (type === "match:failed") {
      if (host.match && host.match.id === b.match) host.match.failed.set(id, b.why || "join");
    }
  }

  function friendGot(l, type, b) {
    const id = l.entry.id;
    const hostName = (l.entry.host && l.entry.host.name) || "";
    if (type === "party:invite") {
      if (friend.party === id) return; // in it already
      friend.invites.set(id, { mode: b.mode, kind: b.kind, host: b.host || hostName, career: b.career, at: Date.now() });
      ctx.ui.push("invite", { id, mode: b.mode, kind: b.kind, host: b.host || hostName });
      pushView();
    } else if (type === "party:state") {
      if (friend.party !== id) return;
      if (b.kicked || b.closed) {
        friend.party = null;
        friend.state = null;
        ctx.ui.push("party", { kind: b.kicked ? "kicked" : "closed", name: hostName });
      } else friend.state = b;
      pushView();
    } else if (type === "match:join") {
      if (friend.party !== id) return;
      joinNow(l, b);
    } else if (type === "match:stage") {
      if (friend.match && friend.match.id === b.match) friend.match.stage = b.stage;
      else friend.match = { id: b.match, num: M.numOf(b.match), stage: b.stage, cancelled: false, why: "" };
      pushView();
    } else if (type === "match:over") {
      if (friend.match && friend.match.id === b.match) {
        friend.match.cancelled = true;
        friend.match.why = b.why || "";
        bmSend({ cmd: "coop", action: "stop", match: friend.match.num });
      }
      ctx.ui.push("party", { kind: "over", why: b.why });
      friend.match = null;
      pushView();
    } else if (type === "career:you") {
      // the friend's own path in the host's career: kept with the pairing (shown while the host is offline too)
      const had = l.entry.host && l.entry.host.path;
      l.entry.host = { ...(l.entry.host || {}), path: b };
      save();
      if (had && had.last && b.last && b.last[0] && (!had.last[0] || had.last[0].date !== b.last[0].date)) ctx.ui.push("career", { host: hostName, last: b.last[0], team: b.team && b.team.name });
      pushView();
    } else if (type === "match:result") {
      friend.result = { ...b, host: hostName, at: Date.now() };
      friend.match = null;
      bmSend({ cmd: "coop", action: "stop", match: M.numOf(b.match) });
      ctx.ui.push("result", friend.result);
      pushView();
    }
  }

  // ---- the friend's side

  /** the friend's Rocket League: opened by the hub when they join a party, its state sent to the host */
  async function prepareFriendGame() {
    if (friend.preparing) return;
    friend.preparing = true;
    setGame("starting", "");
    try {
      const r = await game.prepare("friend", say, () => !friend.party);
      if (!friend.party) return;
      setGame(r.ok ? P.gameState(game.pluginStatus(), false) : "failed", r.ok ? "" : r.why || "");
    } finally {
      friend.preparing = false;
    }
  }
  function setGame(st, why) {
    if (friend.game.state === st && friend.game.why === why) return;
    friend.game = { state: st, why };
    if (friend.party) tell(friend.party, "party:game", friend.game);
    pushView();
  }
  // while in a party: the game's state follows the plugin (closed, back in the menu, in a match)
  const gameWatch = setInterval(
    () =>
      safe("game watch", () => {
        if (!friend.party || friend.preparing || friend.game.state === "failed") return;
        setGame(P.gameState(game.pluginStatus(), false), "");
      }),
    3000
  );
  gameWatch.unref && gameWatch.unref();

  /** before a co-op match: the game runs BoostHub's current plugin (Keep RL Open never closes the game, so an update
   *  would otherwise wait forever and host and friend run different plugins). Swapped in the menu, in a second. */
  async function freshPlugin() {
    const svc = bmSvc();
    if (!svc || typeof svc.installNow !== "function") return;
    try {
      const st = await svc.installNow();
      if (st && st.dll && !st.same) log.warn("co-op: the game still runs an older BoostHub plugin" + (st.last && st.last.why ? ` (${st.last.why})` : ""));
    } catch (e) {
      log.warn("co-op: plugin check: " + ((e && e.message) || e));
    }
  }

  async function joinNow(l, b) {
    log.info(`co-op: the host's lobby for ${b.match} is open: joining`);
    const m = { id: b.match, num: M.numOf(b.match), stage: "joining", cancelled: false, why: "" };
    friend.match = m;
    pushView();
    await freshPlugin();
    const r = await M.joinMatch({ id: b.match, mode: b.mode }, {
      num: m.num,
      openJoin: () => (link ? link.openJoin(l.entry.id.slice(0, 12)) : Promise.resolve(false)),
      bmSend,
      status: () => game.pluginStatus(),
      cancelled: () => m.cancelled || friend.match !== m,
    });
    if (friend.match !== m) return;
    log.info(`co-op: join ${b.match}: ${r.ok ? `in the host's match as ${r.name || "?"}` : `failed (${r.why})`}`);
    if (r.ok) {
      m.stage = "joined";
      tell(l.entry.id, "match:joined", { match: b.match, name: r.name || "" });
    } else {
      m.why = r.why || "join";
      tell(l.entry.id, "match:failed", { match: b.match, why: m.why });
      log.warn(`co-op: could not join ${b.match}: ${m.why}`);
    }
    pushView();
  }

  ctx.actions.register(
    "answer",
    (q) => {
      const id = q && q.id;
      const inv = friend.invites.get(id);
      if (!inv) return { ok: false, error: "gone" };
      friend.invites.delete(id);
      const yes = !!(q && q.yes);
      tell(id, "party:answer", { yes });
      if (yes) {
        if (friend.party && friend.party !== id) tell(friend.party, "party:leave", {});
        friend.party = id;
        friend.state = { mode: inv.mode, kind: inv.kind || "ranked", phase: "idle", mates: [], kicked: false, closed: false };
        friend.result = null;
        // a ranked party plays at once: Rocket League gets ready now. A career party waits for the host's next match.
        if (inv.kind !== "career") prepareFriendGame().catch((e) => log.warn("co-op: game: " + (e && e.message)));
      }
      pushView();
      return { ok: true };
    },
    { duringMatch: true }
  );
  ctx.actions.register(
    "partyLeave",
    () => {
      if (!friend.party) return { ok: true };
      tell(friend.party, "party:leave", {});
      if (friend.match) bmSend({ cmd: "coop", action: "stop", match: friend.match.num });
      friend.party = null;
      friend.state = null;
      friend.match = null;
      pushView();
      return { ok: true };
    },
    { duringMatch: true }
  );
  /** "try again" after the game could not be opened */
  ctx.actions.register("gameRetry", () => {
    if (!friend.party) return { ok: false };
    friend.game = { state: "off", why: "" };
    prepareFriendGame().catch(() => {});
    return { ok: true };
  });
  ctx.actions.register("resultSeen", () => {
    friend.result = null;
    pushView();
    return { ok: true };
  }, { duringMatch: true });

  // ---- the host's side: the match

  async function startMatch(m) {
    if (host.match) return { ok: false, why: "busy" };
    const run = { ...m, num: M.numOf(m.id), cancelled: false, joined: new Map(), failed: new Map(), stage: "game", names: null };
    host.match = run;
    host.phase = "starting";
    partyToAll();
    log.info(`co-op: start of ${run.id} (${run.mode}v${run.mode}, with ${run.friends.map((f) => f.name).join(", ")}, ${run.cars.length} bots, plugin match ${run.num})`);
    const stage = (st, info) => {
      if (info && info.msg && info.msg !== run.lastMsg) {
        run.lastMsg = info.msg;
        log.info(`co-op: ${run.id} ${st}: ${info.msg}`);
      }
      if (st !== run.stage || !run.logged) {
        run.logged = true;
        log.info(`co-op: ${run.id} -> ${st}`);
        run.stage = st;
        for (const f of run.friends) tell(f.id, "match:stage", { match: run.id, stage: st });
      }
      ctx.events.emit("coop:stage", { match: run.id, stage: st, msg: (info && info.msg) || "" });
    };
    await freshPlugin();
    const r = await M.hostMatch(run, {
      prepare: (sayIt, cancelled) => game.prepare("host", sayIt, cancelled),
      spawnBots: (cars) => game.spawnBots(cars, run.num),
      bmSend,
      status: () => game.pluginStatus(),
      tell,
      joined: () => run.joined,
      failed: () => run.failed,
      stage,
      cancelled: () => run.cancelled,
      log,
    });
    if (host.match !== run) return { ok: false, why: "cancelled" };
    if (!r.ok) {
      host.match = null;
      host.phase = "idle";
      for (const f of run.friends) tell(f.id, "match:over", { match: run.id, why: r.why });
      partyToAll();
      log.warn(`co-op: the start of ${run.id} was given up: ${r.why}`);
      ctx.events.emit("coop:failed", { match: run.id, why: r.why });
      return r;
    }
    run.names = r.names;
    host.phase = "playing";
    partyToAll();
    // while it is on: Rocket League closed or the hosted match gone without a result = it did not happen
    let gone = 0;
    run.watch = setInterval(
      () =>
        safe("match watch", () => {
          if (host.match !== run) return clearInterval(run.watch);
          const st = game.pluginStatus();
          const c = st.coop && Number(st.coop.match) === run.num ? st.coop : null;
          const lost = !st.alive || !c || c.phase === "left" || c.phase === "failed";
          gone = lost ? gone + 1 : 0;
          if (gone < 5) return; // 10 s: a moment without the status file is no loss (the result may be on its way)
          clearInterval(run.watch);
          host.match = null;
          host.phase = "idle";
          bmSend({ cmd: "coop", action: "stop", match: run.num });
          for (const f of run.friends) tell(f.id, "match:over", { match: run.id, why: "left" });
          partyToAll();
          log.warn(`co-op: ${run.id} ended without a result (${!st.alive ? "Rocket League closed" : (c && c.why) || "the match is gone"})`);
          ctx.events.emit("coop:failed", { match: run.id, why: !st.alive ? "game: closed" : `game: ${(c && c.why) || "left"}` });
        }),
      2000
    );
    run.watch.unref && run.watch.unref();
    log.info(`co-op: ${run.id} is on (${run.friends.map((f) => f.name).join(", ")} with the host)`);
    return { ok: true };
  }

  // the hosted match ended in the game: ranked counts it
  ctx.events.on("bm:coop-result", (ev) =>
    safe("coop result", () => {
      const run = host.match;
      if (!run || Number(ev && ev.match) !== run.num) return;
      const res = M.readResult(ev, run.names);
      clearInterval(run.watch);
      host.match = null;
      host.phase = "result";
      bmSend({ cmd: "coop", action: "stop", match: run.num });
      partyToAll();
      ctx.events.emit("coop:result", { match: run.id, ...res });
    })
  );

  ctx.events.on("core:stopping", () => clearInterval(gameWatch));

  // ------------------------------------------------------------------ the friend in the host's career

  /** the friend as a player of the host's career, on the host's team (once; again if the career lost them) */
  function ensureFriendPlayer(entry) {
    const s = state();
    if (!isCareer(s) || careerId(s) !== entry.careerId || !entry.friend || !entry.friend.name) return null;
    const have = entry.friend.playerId != null ? playerOf(s, entry.friend.playerId) : null;
    if (have && have.rlcCoop === entry.id) return have;
    const make = league("makePlayer");
    const host = userOf(s);
    if (!make || !host) return null;
    const usedFn = league("usedNamesSet");
    const used = usedFn ? safe("usedNamesSet", () => usedFn(s), new Set()) : new Set(s.players.map((p) => p && p.name));
    const id = s.players.reduce((max, p) => Math.max(max, Number(p && p.id) || 0), 0) + 1;
    const rating = Math.max(40, Math.min(99, Math.round(Number(entry.friend.rating) || Number(host.rating) || 70)));
    const rand = ctx.career.rand(`coop:${entry.id}`);
    const p = safe("makePlayer", () => make(rand, used, { id, teamId: host.teamId, age: Number(host.age) || 20, rating, name: entry.friend.name, nation: host.nation }), null);
    if (!p || typeof p !== "object") return null;
    p.name = entry.friend.name; // their own name, never one the game made up
    p.teamId = host.teamId;
    p.rlcCoop = entry.id;
    s.players.push(p);
    entry.friend.playerId = p.id;
    save();
    ctx.career.remember({ type: "coop.joined", text: `${p.name} joined ${host.name}'s career (co-op)`, players: [host.id, p.id], teams: [host.teamId] });
    log.info(`co-op: ${p.name} is now a player of the career (id ${p.id}, team ${host.teamId})`);
    try {
      ctx.game.save();
    } catch (e) {
      /* the game saves at its next step */
    }
    const l = lines.get(entry.id);
    if (l) publish(l);
    return p;
  }

  ctx.events.on("game:career-loaded", ({ state: s }) => {
    safe("career loaded", () => {
      const u = userOf(s);
      // the name the friends see: the career's player, unless one was chosen for co-op (setName)
      if (u && !data().nameChosen) {
        data().name = u.name;
        save();
      }
      for (const e of data().hosting) ensureFriendPlayer(e);
      for (const l of lines.values()) publish(l);
    });
  });
  ctx.events.on("game:career-closed", () => safe("career closed", () => lines.forEach((l) => publish(l))));

  // ------------------------------------------------------------------ a career together: each friend's own path

  const lastYou = new Map(); // pairing id -> when career:you went out
  /** host: the friend's part of the career (career.js), when the career is open and the friend is online */
  function sendYou(entry, force) {
    const s = state();
    if (!entry || !isCareer(s) || careerId(s) !== entry.careerId || !entry.friend || entry.friend.playerId == null) return false;
    const l = lineOf(entry.id);
    if (!l || !l.ch.online) return false;
    if (!force && Date.now() - (lastYou.get(entry.id) || 0) < 3000) return false;
    const humans = data()
      .hosting.filter((e) => e.careerId === entry.careerId && e.friend && e.friend.playerId != null)
      .map((e) => Number(e.friend.playerId));
    const body = safe("career:you", () => CAREER.youOf(s, entry.friend.playerId, { careerName: careerName(s), humans, eventName: (f) => eventLabel(s, f) }), null);
    if (!body) return false;
    lastYou.set(entry.id, Date.now());
    tell(entry.id, "career:you", body);
    return true;
  }
  const sendYouAll = () => {
    const s = state();
    const cid = isCareer(s) ? careerId(s) : null;
    if (cid) for (const e of data().hosting) if (e.careerId === cid) sendYou(e);
  };
  /** an event's name for a fixture, as far as the career knows it */
  function eventLabel(s, f) {
    if (!f) return "";
    const ev = f.eventId != null && Array.isArray(s.events) ? s.events.find((x) => x && x.id === f.eventId) : null;
    return (ev && (ev.name || ev.title)) || f.round || "";
  }
  ctx.events.on("game:day-advanced", () => safe("career:you", () => sendYouAll()));
  ctx.events.on("game:career-loaded", () => setTimeout(() => safe("career:you", () => sendYouAll()), 1500));

  /** host: invite a friend of the career into the party from the Co-op tab (for the career's matches) */
  ctx.actions.register("partyInvite", (q) => {
    const s = state();
    if (!isCareer(s)) return { ok: false, error: "career" };
    const e = data().hosting.find((x) => x.id === (q && q.id) && x.careerId === careerId(s));
    if (!e || !e.friend || e.friend.playerId == null) return { ok: false, error: "stranger" };
    const l = lineOf(e.id);
    if (!l || !l.ch.online) return { ok: false, error: "offline" };
    if (host.members.has(e.id)) return { ok: false, error: "inParty" };
    if (host.members.size >= 2) return { ok: false, error: "partyFull" };
    const u = userOf(s);
    host.invited.set(e.id, { mode: 3, kind: "career", at: Date.now() });
    tell(e.id, "party:invite", { mode: 3, kind: "career", host: (u && u.name) || "", career: careerName(s) });
    pushView();
    return { ok: true };
  });
  /** host: send a friend out of the party */
  ctx.actions.register("partyRemove", (q) => {
    const e = data().hosting.find((x) => x.id === (q && q.id));
    if (!e || !host.members.delete(e.id)) return { ok: false };
    host.game.delete(e.id);
    ctx.events.emit("coop:party", { kind: "leave", id: e.id, playerId: e.friend ? e.friend.playerId : null });
    partyTo(e.id, { kicked: true });
    partyToAll();
    pushView();
    return { ok: true };
  });

  // ------------------------------------------------------------------ actions for the window

  function view() {
    const s = state();
    const cid = isCareer(s) ? careerId(s) : null;
    const d = data();
    const lineOf = (id) => lines.get(id);
    // an invite is for now: after 15 minutes it is gone
    for (const [id, x] of friend.invites) if (Date.now() - x.at > INVITE_MS) friend.invites.delete(id);
    for (const [id, x] of host.invited) if (Date.now() - x.at > INVITE_MS) host.invited.delete(id);
    const invites = [...friend.invites.entries()].map(([id, x]) => ({ id, mode: x.mode, kind: x.kind || "ranked", host: x.host, career: x.career }));
    const fp = friend.party
      ? {
          id: friend.party,
          host: ((d.joined.find((e) => e.id === friend.party) || {}).host || {}).name || "",
          mode: (friend.state && friend.state.mode) || 2,
          kind: (friend.state && friend.state.kind) || "ranked",
          phase: (friend.state && friend.state.phase) || "idle",
          mates: (friend.state && friend.state.mates) || [],
          game: friend.game,
          match: friend.match ? { id: friend.match.id, stage: friend.match.stage, why: friend.match.why } : null,
        }
      : null;
    return {
      invites,
      party: fp,
      result: friend.result,
      relays: pool ? pool.connected : 0,
      myName: d.name || "",
      // host: the party as it is now (for the party list beside the friends)
      hostParty: cid ? { kind: host.kind, phase: host.phase, size: host.members.size, max: 2 } : null,
      inCareer: !!cid,
      careerName: cid ? careerName(s) : "",
      max: MAX_FRIENDS,
      hosting: d.hosting
        .filter((e) => e.careerId === cid)
        .map((e) => {
          const l = lineOf(e.id);
          return {
            id: e.id,
            code: e.friend && e.friend.pub ? null : e.code,
            created: e.created,
            friend: e.friend ? { name: e.friend.name || "", playerId: e.friend.playerId ?? null } : null,
            online: !!(l && l.ch.online),
            linked: !!(link && link.linked(e.id.slice(0, 12))),
            inParty: host.members.has(e.id),
            invited: host.invited.has(e.id),
            game: (host.game.get(e.id) || {}).state || "off",
          };
        }),
      joined: d.joined.map((e) => {
        const l = lineOf(e.id);
        return {
          id: e.id,
          host: e.host ? { name: e.host.name || "", career: e.host.career || "", careerOpen: !!e.host.careerOpen, you: e.host.you || null } : null,
          path: (e.host && e.host.path) || null,
          online: !!(l && l.ch.online),
          linked: !!(link && link.linked(e.id.slice(0, 12))),
        };
      }),
    };
  }

  ctx.actions.register("view", () => view(), { duringMatch: true });
  /** your name in your friends' careers (a friend without a career of their own has none) */
  ctx.actions.register("setName", (q) => {
    const name = String((q && q.name) || "")
      .replace(/[\u0000-\u001f"\\]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 24);
    if (name.length < 2) return { ok: false, error: "name" };
    const d = data();
    d.name = name;
    d.nameChosen = true;
    save();
    for (const l of lines.values()) publish(l);
    pushView();
    return { ok: true, name };
  });

  ctx.actions.register("invite", () => {
    const s = state();
    if (!isCareer(s)) return { ok: false, error: "career" };
    const cid = careerId(s);
    const d = data();
    if (d.hosting.filter((e) => e.careerId === cid).length >= MAX_FRIENDS) return { ok: false, error: "full" };
    const { code, secret } = CODE.create();
    const entry = { id: CODE.derive(secret).id, secret: secret.toString("hex"), code, created: new Date().toISOString(), careerId: cid, careerName: careerName(s), friend: null };
    d.hosting.push(entry);
    ctx.data.saveNow();
    try {
      ctx.game.save(); // the career's id is in the save now
    } catch (e) {
      /* later */
    }
    startNet().then(() => open(entry, "host"));
    log.info(`co-op: new invite ${entry.id} for ${entry.careerName}`);
    return { ok: true, code, id: entry.id };
  });

  ctx.actions.register("redeem", (q) => {
    const r = CODE.decode(q && q.code);
    if (r.error) return { ok: false, error: r.error };
    const id = CODE.derive(r.secret).id;
    const d = data();
    if (d.hosting.some((e) => e.id === id)) return { ok: false, error: "own" };
    if (d.joined.some((e) => e.id === id)) return { ok: true, id, already: true };
    const entry = { id, secret: r.secret.toString("hex"), created: new Date().toISOString(), host: null };
    d.joined.push(entry);
    ctx.data.saveNow();
    startNet().then(() => open(entry, "friend"));
    log.info(`co-op: joined pairing ${id}`);
    return { ok: true, id };
  });

  /** the host ends a pairing (the friend's player stays in the career, as an ordinary player) */
  ctx.actions.register("revoke", (q) => {
    const d = data();
    const i = d.hosting.findIndex((e) => e.id === (q && q.id));
    if (i < 0) return { ok: false };
    const [e] = d.hosting.splice(i, 1);
    // out of the ranked party too
    host.invited.delete(e.id);
    host.game.delete(e.id);
    if (host.members.delete(e.id)) ctx.events.emit("coop:party", { kind: "leave", id: e.id, playerId: e.friend && e.friend.playerId });
    const l = lines.get(e.id);
    if (l) {
      l.ch.send("revoked", null).finally(() => l.ch.stop(true));
      lines.delete(e.id);
    }
    if (link) link.forget(e.id.slice(0, 12));
    const s = state();
    const p = e.friend && e.friend.playerId != null ? playerOf(s, e.friend.playerId) : null;
    if (p) delete p.rlcCoop;
    ctx.data.saveNow();
    return { ok: true };
  });

  /** the friend leaves a pairing */
  ctx.actions.register("leave", (q) => {
    const d = data();
    const i = d.joined.findIndex((e) => e.id === (q && q.id));
    if (i < 0) return { ok: false };
    const [e] = d.joined.splice(i, 1);
    friend.invites.delete(e.id);
    if (friend.party === e.id) {
      tell(e.id, "party:leave", {});
      friend.party = null;
      friend.state = null;
      friend.match = null;
    }
    const l = lines.get(e.id);
    if (l) {
      l.ch.stop(true);
      lines.delete(e.id);
    }
    if (link) link.forget(e.id.slice(0, 12));
    ctx.data.saveNow();
    return { ok: true };
  });

  ctx.events.on("coop:message", ({ id, type }) => {
    if (type !== "revoked") return;
    const d = data();
    const i = d.joined.findIndex((e) => e.id === id);
    if (i >= 0) {
      d.joined.splice(i, 1);
      const l = lines.get(id);
      if (l) l.ch.stop(false);
      lines.delete(id);
      ctx.data.saveNow();
      pushView();
    }
  });

  // what the window draws at once (the Social panel's co-op row)
  ctx.ui.snapshot(() => {
    const v = safe("snapshot", () => view(), null);
    if (!v) return null;
    return { relays: v.relays, hosting: v.hosting.map((h) => ({ id: h.id, name: h.friend && h.friend.name, online: h.online })), joined: v.joined.map((j) => ({ id: j.id, name: j.host && j.host.name, online: j.online })) };
  });

  // other plugins (ranked): who is linked, and a line to send on
  /** a hosted friend for ranked: { id, playerId, name, online, inParty, invited, game, why } */
  function friendOf(e) {
    const l = lineOf(e.id);
    const g = host.game.get(e.id) || { state: "off", why: "" };
    return { id: e.id, playerId: e.friend ? e.friend.playerId ?? null : null, name: (e.friend && e.friend.name) || "", online: !!(l && l.ch.online), inParty: host.members.has(e.id), invited: host.invited.has(e.id), game: g.state, why: g.why };
  }
  ctx.services.provide("coop", {
    version: 2,
    /** the friends of the career open now (paired, with their player) */
    friends: () => {
      const s = state();
      const cid = isCareer(s) ? careerId(s) : null;
      return data().hosting.filter((e) => e.careerId === cid && e.friend && e.friend.playerId != null).map(friendOf);
    },
    /** the friend behind a player of this career, or null */
    friendOfPlayer: (pid) => {
      const e = entryOfPlayer(pid);
      return e ? friendOf(e) : null;
    },
    /** host: invite the friend behind a player into the ranked party */
    invite: (pid, mode, careerLabel) => {
      const e = entryOfPlayer(pid);
      if (!e) return { ok: false, error: "stranger" };
      const l = lineOf(e.id);
      if (!l || !l.ch.online) return { ok: false, error: "offline" };
      if (host.members.has(e.id)) return { ok: false, error: "inParty" };
      const s = state();
      const u = isCareer(s) ? userOf(s) : null;
      host.invited.set(e.id, { mode: Number(mode) === 3 ? 3 : 2, at: Date.now() });
      tell(e.id, "party:invite", { mode: Number(mode) === 3 ? 3 : 2, host: (u && u.name) || "", career: careerLabel || careerName(s) });
      return { ok: true, name: (e.friend && e.friend.name) || "" };
    },
    /** host: the friend leaves the party (ranked ended it, or the host sent them off) */
    remove: (pid, why) => {
      const e = entryOfPlayer(pid);
      if (!e || !host.members.delete(e.id)) return false;
      host.game.delete(e.id);
      partyTo(e.id, why === "closed" ? { closed: true } : { kicked: true });
      partyToAll();
      return true;
    },
    /** host: the party's phase for the friends' screens (idle, searching, found, result) */
    phase: (ph, mode) => {
      if (P.PHASES.includes(ph)) host.phase = ph;
      if (mode) host.mode = Number(mode) === 3 ? 3 : 2;
      partyToAll();
    },
    /** host: start a match with the friends of the party; resolves { ok, why } once it is on (or given up) */
    startMatch: (m) => startMatch(m),
    /** host: give up the start (or the running match: nothing is counted) */
    cancelMatch: (id) => {
      const run = host.match;
      if (!run || (id && run.id !== id)) return false;
      run.cancelled = true;
      clearInterval(run.watch);
      host.match = null;
      host.phase = "idle";
      bmSend({ cmd: "coop", action: "stop", match: run.num });
      for (const f of run.friends) tell(f.id, "match:over", { match: run.id, why: "cancelled" });
      partyToAll();
      return true;
    },
    running: () => (host.match ? { id: host.match.id, stage: host.match.stage } : null),
    /** ranked: a player's rank in a mode for the party's screens ((pid, mode) -> { mmr, tier, div }) */
    useMateInfo: (fn) => {
      mateInfo = typeof fn === "function" ? fn : null;
      partyToAll();
    },
    /**
     * this hub is a friend in someone's party: { host, mode, kind, phase, mates, game, match } or null. In a party only
     * the host searches; the friend's own ranked must not queue on its own (it would play alone, with a bot).
     */
    friendParty: () => {
      if (!friend.party) return null;
      const e = data().joined.find((x) => x.id === friend.party);
      const st = friend.state || {};
      return { id: friend.party, host: ((e && e.host) || {}).name || "", mode: st.mode || 2, kind: st.kind || "ranked", phase: st.phase || "idle", mates: st.mates || [], game: friend.game, match: friend.match ? { stage: friend.match.stage } : null };
    },
    /** the friend: open (or try again to open) Rocket League for the host's party, the hub's own way */
    prepareGame: () => {
      if (!friend.party) return false;
      if (friend.game.state !== "ready") {
        friend.game = { state: "off", why: "" };
        prepareFriendGame().catch(() => {});
      }
      return true;
    },
    /** the friend leaves the party they are in */
    leaveParty: () => {
      if (!friend.party) return false;
      tell(friend.party, "party:leave", {});
      friend.party = null;
      friend.state = null;
      pushView();
      return true;
    },
    /** host: the counted result to one friend (their MMR in it) */
    sendResult: (pid, body) => {
      const e = entryOfPlayer(pid);
      if (e) tell(e.id, "match:result", body);
    },
    view: () => view(),
    /** send a message to the other side of a pairing; resolves true once delivered */
    send: (id, type, body) => {
      const l = lines.get(id);
      return l ? l.ch.send(type, body) : Promise.resolve(false);
    },
    /** the friend side of a pairing: open the local game port for Rocket League to join */
    openJoin: (id) => (link ? link.openJoin(id.slice(0, 12)) : Promise.resolve(false)),
    linked: (id) => !!(link && link.linked(id.slice(0, 12))),
  });

  ctx.events.on("core:stopping", () => safe("stop", () => stopNet()));
  setTimeout(() => startNet().catch((e) => log.warn("co-op: " + (e && e.message))), 0);
  log.info("ready");
  return { _internal: { view, lines, get link() { return link; }, get pool() { return pool; }, ensureFriendPlayer, startNet, stopNet } };
};
