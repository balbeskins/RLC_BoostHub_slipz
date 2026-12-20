"use strict";

const fun = [
  { tag: "AIR", name: "Air Time" },
  { tag: "GG", name: "Good Games" },
  { tag: "OT", name: "Overtime" },
  { tag: "BUMP", name: "Bumper Cars" },
];
function suggestions(team) {
  const clean = (s) =>
    String(s || "")
      .replace(/[^a-z0-9]/gi, "")
      .toUpperCase();
  const n = clean(team.name) || "RL";
  return [
    ...new Set(
      [
        clean(team.abbrev),
        clean(
          team.name
            .split(/\s+/)
            .map((w) => w[0])
            .join(""),
        ),
        n,
        n.slice(0, 2) + "G",
        n[0] + n.slice(-1),
        "RL" + n,
      ]
        .map((x) => x.slice(0, 4))
        .filter((x) => x.length >= 2),
    ),
  ].slice(0, 3);
}

module.exports = function activate(ctx) {
  const store = ctx.store.define({
    version: 1,
    defaults: () => ({
      clans: [],
      next: 1,
      seen: {},
      former: [],
      invites: [],
      declined: {},
      show: true,
    }),
  });
  const enabled = (s) => s && Array.isArray(s.players) && Array.isArray(s.teams) && ctx.game.runsFor(s);
  const user = (s) => (ctx.career.isPlayer(s) ? s.userPlayerId : null);
  const day = (s) => Math.floor(Date.parse(s.currentDate) / 86400000);
  const roll = (key) => ctx.career.rand("clan:" + key)();
  const score = (a, b) => Number(ctx.career.score(a, b)) || 0;
  const find = (d, id) => d.clans.find((c) => c.members.includes(id));
  const mine = (s, d) => (user(s) == null ? d.clans.find((c) => c.managed && c.team === s.userTeamId) : find(d, user(s)));
  const player = (s, id) => s.players.find((p) => p.id === id);
  const club = (s) =>
    !s.freeAgency &&
    s.teams.find(
      (t) =>
        !t.rlcFreeAgent &&
        t.id >= 0 &&
        t.id === (user(s) == null ? s.userTeamId : player(s, user(s))?.teamId) &&
        !t.national &&
        !t.duelSide,
    );
  const roster = (s, t) =>
    (t.playerIds || []).filter((id) => {
      const p = player(s, id);
      return p && p.teamId === t.id && !p.retired && p.role !== "coach";
    });
  function create(d, tag, name, team, leader) {
    const c = { id: d.next++, tag, name, team, leader, members: [], cooldown: {}, games: 0, wins: 0, partners: {}, history: [] };
    d.clans.push(c);
    return c;
  }
  function remove(c, id) {
    c.members = c.members.filter((x) => x !== id);
    if (c.leader === id) c.leader = c.members[0] ?? null;
  }
  function join(d, c, id) {
    const before = find(d, id);
    if (before) remove(before, id);
    c.members.push(id);
    c.leader ??= id;
    delete c.cooldown[id];
  }
  function invite(s, d, c, p) {
    const id = p.id,
      now = day(s);
    if (c.cooldown[id] > now) return { error: "Wait before inviting again", days: c.cooldown[id] - now };
    const old = find(d, id);
    const me = player(s, user(s));
    const rel = score(id, me?.id ?? "coach:" + c.team);
    const ties = c.members.reduce((v, x) => v + score(id, x), 0) / Math.max(1, c.members.length);
    const base = rel >= 40 ? 0.84 : d.former.includes(id) ? 0.55 : 0.18;
    const chance =
      c.team != null
        ? old?.team === null || rel < -60
          ? 0.925
          : 1
        : Math.max(0.03, Math.min(0.98, base + rel / 500 + ties / 600 + ((me?.rating || 60) - (p.rating || 60)) / 180 - (old ? 0.1 : 0)));
    if (roll([c.id, id, now]) >= chance) {
      const days = rel < -40 ? 30 : rel < 20 ? 14 : rel < 60 ? 10 : 5;
      c.cooldown[id] = now + days;
      return { ok: true, refused: true, days, reason: old ? "Playing with friends" : "Tags aren't for me", tag: old?.tag };
    }
    join(d, c, id);
    return { ok: true };
  }

  function sync(s) {
    const d = store.get(s),
      uid = user(s),
      t = club(s) || null;
    const teams = new Map(s.teams.filter((x) => x.id >= 0 && !x.rlcFreeAgent && !x.national && !x.duelSide).map((x) => [x.id, x]));
    const players = new Map(s.players.map((p) => [p.id, p]));
    const own = t ? roster(s, t) : [];
    for (const id of d.roster || []) if (id !== uid && !own.includes(id) && !d.former.includes(id)) d.former.push(id);
    d.roster = own;
    for (const c of d.clans) {
      const team = teams.get(c.team);
      if (team) c.name = team.name;
      if (c.managed && c.team !== t?.id) c.managed = false;
      for (const id of [...c.members]) {
        const p = players.get(id);
        if (!p || p.retired || (c.team != null && ((id === uid && !t) || !team?.playerIds?.includes(id) || p.teamId !== c.team)))
          remove(c, id);
      }
    }
    const occupied = new Set(d.clans.flatMap((c) => c.members));
    for (const team of teams.values()) {
      if (d.seen[team.id] || !team.playerIds?.length) continue;
      d.seen[team.id] = true;
      if (roll("team:" + team.id) > 0.67) continue;
      const ids = team.playerIds.filter(
        (id) => id !== uid && !occupied.has(id) && players.get(id)?.teamId === team.id && !players.get(id).retired,
      );
      if (!ids.length) continue;
      const c = create(d, suggestions(team)[0], team.name, team.id, ids[0]);
      c.members = ids;
      c.roster = [...team.playerIds];
      ids.forEach((id) => occupied.add(id));
      if (uid == null && t === team) c.managed = true;
    }
    if (!d.seeded) {
      d.seeded = true;
      const pool = s.players.filter((p) => p.id !== uid && !p.retired && !occupied.has(p.id) && roll("fan:" + p.id) < 0.18);
      for (let i = 0; i < pool.length; i += 4) {
        const f = fun[(i / 4) % fun.length];
        create(d, f.tag, f.name, null, pool[i].id).members = pool.slice(i, i + 4).map((p) => p.id);
      }
    }
    for (const c of d.clans) {
      if (c.team == null) continue;
      const team = teams.get(c.team);
      if (!team) continue;
      if (uid == null && t === team) c.managed = true;
      for (const id of team.playerIds || []) {
        if (id === uid || c.roster?.includes(id) || c.members.includes(id)) continue;
        const p = players.get(id);
        if (p && !p.retired && p.teamId === team.id) {
          if (!occupied.has(id)) {
            c.members.push(id);
            c.leader ??= id;
            occupied.add(id);
          } else invite(s, d, c, p);
        }
      }
      c.roster = [...(team.playerIds || [])];
    }
    d.clans = d.clans.filter((c) => c.members.length || c.managed);
    d.invites = d.invites.filter((id) => d.clans.some((c) => c.id === id && (c.team == null ? c.members.length < 20 : c.team === t?.id)));
    if (uid != null) {
      const c = t && d.clans.find((x) => x.team === t.id);
      if (c && !c.members.includes(uid) && own.includes(uid) && !d.declined[c.id] && !d.invites.includes(c.id)) d.invites.push(c.id);
    }
    return d;
  }
  function offers(s, d) {
    return d.invites
      .map((id) => d.clans.find((c) => c.id === id))
      .filter(Boolean)
      .map((c) => ({
        kind: "clan",
        id: c.id,
        pid: c.leader,
        name: "[" + c.tag + "] " + c.name,
        busy: !!mine(s, d),
      }));
  }
  function action(s, q = {}) {
    if (!q || typeof q !== "object") return { error: "Unavailable" };
    if (!enabled(s) || ctx.game.matchRunning()) return { error: "Unavailable during a match" };
    const d = sync(s),
      c = mine(s, d),
      uid = user(s),
      t = club(s);
    const leader = c && (c.managed || c.leader === uid);
    const fail = { error: "Unavailable" };
    if (q.op === "request") {
      const team = t && d.clans.find(x => x.team === t.id);
      if (c || !team || !d.declined[team.id] || !roster(s,t).includes(uid)) return fail;
      delete d.declined[team.id];
      sync(s);
    } else if (q.op === "answer") {
      const next = d.clans.find((x) => x.id === q.id && d.invites.includes(x.id));
      if (!next || uid == null) return fail;
      if (q.yes) {
        if (c || (next.team == null ? next.members.length >= 20 : !t || next.team !== t.id || !roster(s, t).includes(uid))) return fail;
        join(d, next, uid);
      } else d.declined[next.id] = true;
      d.invites = d.invites.filter((id) => id !== next.id);
    } else if (q.op === "create" || q.op === "edit") {
      if (q.op === "create" ? c : !leader) return fail;
      const team = c ? c.team != null : !!q.team;
      if (team && (!t || (uid != null && !roster(s, t).includes(uid)) || (!c && d.clans.some((x) => x.team === t.id)))) return fail;
      if (!team && uid == null) return fail;
      const tag = typeof q.tag === "string" ? q.tag.trim() : "",
        name = team ? t.name : typeof q.name === "string" ? q.name.trim() : "";
      if (!/^[a-z0-9]{2,4}$/i.test(tag)) return { error: "Use 2–4 letters A–Z or digits" };
      if (!team && (name.length < 3 || name.length > 32 || /[\x00-\x1f]/.test(name))) return { error: "Use 3–32 characters" };
      const next = c || create(d, tag, name, team ? t.id : null, uid);
      Object.assign(next, { tag: tag.toUpperCase(), name });
      if (!c) {
        if (uid != null) join(d, next, uid);
        else next.managed = true;
        if (team) sync(s);
      }
    } else if (!c) return fail;
    else if (q.op === "show") d.show = !d.show;
    else if (q.op === "leave" && !c.managed) {
      remove(c, uid);
      d.declined[c.id] = true;
    } else if (!leader) return fail;
    else if (q.op === "disband") d.clans = d.clans.filter((x) => x !== c);
    else if (q.op === "invite") {
      const p = player(s, q.id);
      if (
        !p ||
        p.retired ||
        p.id === uid ||
        c.members.includes(p.id) ||
        (c.team == null ? c.members.length >= 20 : !t || !roster(s, t).includes(p.id))
      )
        return fail;
      return invite(s, d, c, p);
    } else return fail;
    return { ok: true };
  }
  function view(s, q = {}) {
    if (!enabled(s)) return null;
    const d = sync(s),
      c = mine(s, d),
      uid = user(s),
      t = club(s);
    const name = (id) => player(s, id)?.name || "?";
    const leader = c && (c.managed || c.leader === uid);
    const best = c && Object.keys(c.partners).sort((a, b) => c.partners[b] - c.partners[a])[0];
    const query = String(q?.search || "").toLowerCase();
    const candidates =
      leader && q?.search != null
        ? s.players
            .filter(
              (p) =>
                !p.retired &&
                !c.members.includes(p.id) &&
                (c.team == null || d.roster.includes(p.id)) &&
                p.name.toLowerCase().includes(query),
            )
            .map((p) => ({
              id: p.id,
              name: p.name,
              rel: uid == null ? 0 : score(uid, p.id),
              days: Math.max(0, (c.cooldown[p.id] || 0) - day(s)),
            }))
            .sort((a, b) => b.rel - a.rel)
            .slice(0, 60)
        : [];
    return {
      c,
      leader,
      manager: uid == null,
      me: uid == null ? t?.name : name(uid),
      team: t?.name,
      suggestions: t ? suggestions(t) : [],
      existing: t && d.clans.some((x) => x.team === t.id),
      declined: t && d.clans.some(x => x.team === t.id && d.declined[x.id]),
      show: d.show,
      invites: offers(s, d),
      candidates,
      names: c?.members.map(name),
      best: best && name(Number(best)),
    };
  }
  ctx.actions.register("view", (q) => view(ctx.game.state(), q));
  ctx.actions.register("change", (q) => {
    const r = action(ctx.game.state(), q);
    if (r.ok) ctx.game.save();
    return r;
  });
  if (ctx.hooks.has("league:socialTransfer")) {
    ctx.hooks.after("league:socialTransfer", (_, args) => {
      if (enabled(args[0])) sync(args[0]);
    });
  }
  ctx.events.on("game:career-loaded", ({ state }) => {
    if (enabled(state)) sync(state);
  });
  ctx.events.on("game:day-advanced", ({ state: s }) => {
    if (!enabled(s)) return;
    const d = sync(s),
      c = mine(s, d),
      uid = user(s);
    if (d.lastDay === s.currentDate || uid == null) return;
    d.lastDay = s.currentDate;
    // A squad without a clan can form one later in the season.
    const current = club(s);
    if (current && !d.clans.some(x=>x.team===current.id) && roll("form:"+d.lastDay)<.004) {
      const mates = d.roster.filter(id=>id!==uid && !find(d,id));
      if (mates.length >= 2) {
        const team = create(d,suggestions(current)[0],current.name,current.id,mates[0]);
        team.members = mates;
        team.roster = [...d.roster];
        d.invites.push(team.id);
      }
    }
    if (c)
      for (const id of [...c.members]) {
        if (id === uid || id === c.leader) continue;
        const p = player(s, id);
        const team = c.team == null && d.clans.find((x) => x.team != null && x.team === p.teamId && x.roster.includes(id));
        if ((score(id, uid) < -65 || team) && roll(["exit", id, d.lastDay]) < 0.003) {
          if (team) join(d, team, id);
          else remove(c, id);
        }
      }
    if (d.invites.length < 3 && roll("offer:" + d.lastDay) < 0.04) {
      const x = d.clans.find(
        (x) =>
          x.team == null &&
          x !== c &&
          x.members.length < 20 &&
          !d.declined[x.id] &&
          !d.invites.includes(x.id) &&
          x.members.some((id) => score(id, uid) > 25 || d.former.includes(id)),
      );
      if (x) d.invites.push(x.id);
    }
  });

  function visible(s, d, id) {
    const c = find(d, id);
    if (id !== user(s) && ctx.settings.get("npc", s) === false) return null;
    return c && (d.show || (id !== user(s) && !c.managed)) ? c : null;
  }
  function match(s, p) {
    if (!enabled(s) || !p || p.scrim != null || !Array.isArray(p.mates) || !Array.isArray(p.opps)) return null;
    const d = sync(s);
    const clanScored = ctx.settings.get("scored", s) === true;
    const clanChat = ctx.settings.get("chat", s) === true;
    const clanNames = [];
    const side = (rows, key) => {
      const stack = roll([p.id, key, "stack"]) < 0.12;
      const tags = rows.map((e) => {
        if (e.kind === "p" || e.kind === "u") return visible(s, d, e.id);
        if (e.kind !== "r" || ctx.settings.get("npc", s) === false) return null;
        const n = roll(stack ? [p.id, key] : ["random", e.key]);
        return stack || n < 0.22 ? fun[Math.floor(n * 100) % fun.length] : null;
      });
      const full =
        rows.length === Number(p.mode) && tags[0] && tags.every((x) => x?.tag === tags[0].tag) && ctx.settings.get("rename", s) !== false;
      const names = rows.map((e, i) => {
        if (!tags[i]) return e.name;
        const tagged = "[" + tags[i].tag + "] " + e.name;
        clanNames.push({ name: e.name, tagged });
        return tagged;
      });
      return {
        name: full ? tags[0].name : null,
        tag: full ? tags[0].tag : null,
        names,
        gameNames: clanScored ? names : rows.map(e => e.name),
      };
    };
    return { blue: side([{ kind: "u", id: user(s), name: player(s, user(s))?.name }, ...p.mates], "blue"), orange: side(p.opps, "orange"), clanScored, clanChat, clanNames };
  }
  ctx.services.provide("clan-tag", {
    match,
    chatEnabled: () => ctx.settings.get("chat", ctx.game.state()) === true,
    offers: (s) => (enabled(s) ? offers(s, store.get(s)) : []),
    answer: (s, q) => action(s, { ...q, op: "answer" }),
    name(s, id, name) {
      if (!enabled(s)) return name;
      const d = store.get(s),
        c = visible(s, d, id);
      return c ? "[" + c.tag + "] " + name : name;
    },
  });
  ctx.events.on("ranked:game", (e) => {
    const s = ctx.game.state();
    if (!enabled(s)) return;
    const d = sync(s),
      c = mine(s, d);
    const ids = (e.clanMates || []).filter((id) => c?.members.includes(id));
    if (!ids.length) return;
    c.games++;
    if (e.won) c.wins++;
    for (const id of ids) c.partners[id] = (c.partners[id] || 0) + 1;
    c.history.unshift({ date: s.currentDate, won: e.won, names: ids.map((id) => player(s, id).name) });
    c.history.length = Math.min(12, c.history.length);
    if (
      d.show &&
      c.games % 8 === 0 &&
      (c.team != null || c.wins >= c.games / 2) &&
      day(s) - (d.posted ?? -Infinity) >= 21 &&
      roll(["post", c.id, c.games]) < 0.35
    ) {
      d.posted = day(s);
      const text = ctx.t(
        c.team == null
          ? { en: "[{tag}] keep winning together in Ranked. Great chemistry!", de: "[{tag}] gewinnt zusammen in Ranked. Starke Chemie!" }
          : {
              en: "Great atmosphere at {name}. The squad keeps queuing together in Ranked.",
              de: "Beste Stimmung bei {name}. Das Team spielt oft zusammen Ranked.",
            },
        { name: c.name, tag: c.tag },
      );
      ctx.career.post({ kind: "fan", authorId: -1, viewer: true, name: "Ranked Watch", handle: "rankedwatch", text }, s);
    }
  });
};
