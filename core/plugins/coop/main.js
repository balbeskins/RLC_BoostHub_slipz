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

const MAX_FRIENDS = 20;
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

  function pushView() {
    safe("push", () => ctx.ui.push("changed", { at: Date.now() }));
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
    ch.on("online", () => pushView());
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
    } else {
      l.entry.host = { ...(l.entry.host || {}), name: String(st.name || ""), career: String(st.career || ""), careerOpen: !!st.careerOpen, you: st.you || null };
    }
    save();
    if (link && Array.isArray(st.addrs) && st.addrs.length) link.connect(l.entry.id.slice(0, 12), CODE.derive(Buffer.from(l.entry.secret, "hex")).link, l.role, st.addrs);
    pushView();
  }

  function onMessage(l, type, body) {
    ctx.events.emit("coop:message", { id: l.entry.id, role: l.role, type, body });
    ctx.ui.push("message", { id: l.entry.id, role: l.role, type, body });
  }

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
      if (u) {
        data().name = u.name;
        save();
      }
      for (const e of data().hosting) ensureFriendPlayer(e);
      for (const l of lines.values()) publish(l);
    });
  });
  ctx.events.on("game:career-closed", () => safe("career closed", () => lines.forEach((l) => publish(l))));

  // ------------------------------------------------------------------ actions for the window

  function view() {
    const s = state();
    const cid = isCareer(s) ? careerId(s) : null;
    const d = data();
    const lineOf = (id) => lines.get(id);
    return {
      relays: pool ? pool.connected : 0,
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
          };
        }),
      joined: d.joined.map((e) => {
        const l = lineOf(e.id);
        return {
          id: e.id,
          host: e.host ? { name: e.host.name || "", career: e.host.career || "", careerOpen: !!e.host.careerOpen, you: e.host.you || null } : null,
          online: !!(l && l.ch.online),
          linked: !!(link && link.linked(e.id.slice(0, 12))),
        };
      }),
    };
  }

  ctx.actions.register("view", () => view(), { duringMatch: true });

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
  ctx.services.provide("coop", {
    version: 1,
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
