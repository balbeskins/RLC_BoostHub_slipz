"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const vm = require("vm");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const { GameAdapter } = require("../core/game/adapter");
const C = require("../core/kernel/creators");
const R = require("../core/plugins/ranked/rating");
const W = require("../core/plugins/ranked/world");
const CR = require("../core/plugins/y-social/creators");
const engine = require("../core/plugins/y-social/engine");
const logic = require("../core/plugins/y-social/logic");

const Y_DIR = path.join(__dirname, "..", "core", "plugins", "y-social");
const roster = () => {
  const r = C.loadRoster();
  return new C.Roster(r.list, r.warnings);
};

// ------------------------------------------------------------------ the data file

test("creators: the roster file is complete, clean and editable", () => {
  const text = fs.readFileSync(C.DEFAULT_FILE, "utf8");
  assert.ok(!/[ßẞ]/.test(text), "Swiss spelling");
  const raw = JSON.parse(text);
  assert.ok(typeof raw.note === "string" && raw.note.length > 50, "the file says how to edit it");
  const { list, warnings } = C.loadRoster();
  assert.deepEqual(warnings, [], "every entry is valid as written");
  assert.equal(list.length, raw.creators.length);
  assert.ok(list.length >= 50, `many creators (${list.length})`);
  const ids = new Set(list.map((c) => c.id));
  const handles = new Set(list.map((c) => c.handle));
  assert.equal(ids.size, list.length);
  assert.equal(handles.size, list.length);
  for (const c of list) {
    assert.ok(c.name && c.handle && /^[a-z0-9_]+$/.test(c.handle), c.name);
    assert.ok(C.PLATFORMS.includes(c.platform) && C.FOCUS.includes(c.focus) && C.STYLES.includes(c.style) && C.REGIONS.includes(c.region), c.name);
    assert.ok(c.followers > 0, `${c.name} has a size`);
    assert.ok(c.tier >= 0 && c.tier <= 21, `${c.name} has a level`);
    assert.equal(c.key, `creator:${c.id}`);
    assert.ok(Object.isFrozen(c), "read only");
  }
  // every platform, both kinds of creators, every style is used; newcomers and the game's own creators are in it
  for (const p of C.PLATFORMS) assert.ok(list.some((c) => c.platform === p), p);
  for (const f of C.FOCUS) assert.ok(list.filter((c) => c.focus === f).length >= 5, f);
  for (const s of C.STYLES) assert.ok(list.some((c) => c.style === s), s);
  assert.ok(list.some((c) => c.isNew && c.focus === "variety"), "a variety streamer who just started Rocket League");
  const games = list.filter((c) => c.gameId != null);
  assert.ok(games.length >= 15, "linked to the game's own creators");
  assert.equal(new Set(games.map((c) => c.gameId)).size, games.length);
  // skill spreads from the newcomers to SSL, so every rank meets someone
  assert.ok(list.some((c) => c.tier <= C.tierOf("gold3")) && list.some((c) => c.tier === C.tierOf("ssl")));
});

test("creators: ranks read like players write them, on the ranked plugin's ladder", () => {
  assert.equal(C.TIER_KEYS.length, R.TIERS.length);
  C.TIER_KEYS.forEach((k, i) => {
    const t = R.TIERS[i];
    assert.equal(k, t.t === "ssl" ? "ssl" : t.t + t.n, `${k} is ${t.t} ${t.n}`);
    assert.equal(C.tierOf(k), i);
  });
  assert.equal(C.tierOf("GC III"), C.tierOf("gc3"));
  assert.equal(C.tierOf("Grand Champion 2"), C.tierOf("gc2"));
  assert.equal(C.tierOf("plat2"), C.tierOf("platinum2"));
  assert.equal(C.tierOf("champ"), C.tierOf("champion1"));
  assert.equal(C.tierOf("Supersonic Legend"), 21);
  assert.equal(C.tierOf(7), 7);
  assert.equal(C.tierOf("mythic"), null);
  assert.equal(C.tierOf(""), null);
});

test("creators: a broken entry is skipped or completed, never a crash", () => {
  const r = C.normalise({
    creators: [
      { name: "Good One", platform: "Twitch", followers: "1200", rank: "GC1", style: "hype" },
      { name: "good one" },
      null,
      { followers: 5 },
      { name: "Odd", platform: "myspace", style: "loud", region: "moon", rank: "mythic", gameId: 3 },
      { name: "Odd Two", handle: "odd", gameId: 3 },
    ],
  });
  assert.deepEqual(r.list.map((c) => c.id), ["goodone", "odd", "oddtwo"]);
  assert.equal(r.list[0].platform, "twitch");
  assert.equal(r.list[0].followers, 1200);
  assert.equal(r.list[0].tier, C.tierOf("gc1"));
  const odd = r.list[1];
  assert.deepEqual([odd.platform, odd.style, odd.region, odd.rank], ["youtube", "chill", "eu", "champion1"]);
  assert.equal(r.list[2].handle, "oddtwo", "a handle that is taken falls back to the id");
  assert.equal(r.list[2].gameId, null, "a game id that is taken is left out");
  assert.ok(r.warnings.length >= 6, r.warnings.join("\n"));
  assert.equal(C.loadRoster(path.join(os.tmpdir(), "no-such-creators.json")).list.length, 0);
});

test("creators: the roster finds a creator by id, key, handle, the game's follow key and name; picks are repeatable", () => {
  const r = roster();
  const leth = r.get("lethamyr");
  assert.ok(leth);
  assert.equal(r.get("creator:lethamyr"), leth);
  assert.equal(r.get("@Lethamyr"), leth);
  assert.equal(r.get(`k${leth.gameId}`), leth);
  assert.equal(r.get({ gameId: leth.gameId }), leth);
  assert.equal(r.get("Lethamyr"), leth);
  assert.equal(r.get("Fairy Peak").id, "fairypeak");
  assert.equal(r.get("nobody"), null);
  assert.equal(r.key("lethamyr"), "creator:lethamyr");
  assert.ok(r.isKey("creator:lethamyr") && !r.isKey("creator:nobody") && !r.isKey("club:3"));
  // filters, biggest first
  const variety = r.list({ focus: "variety" });
  assert.ok(variety.length && variety.every((c) => c.focus === "variety"));
  for (let i = 1; i < variety.length; i++) assert.ok(variety[i - 1].followers >= variety[i].followers);
  assert.ok(r.list({ minTier: 21 }).every((c) => c.tier === 21));
  assert.ok(!r.list({ skip: ["lethamyr"] }).includes(leth));
  // a pick: the same key gives the same creator; weight 0 leaves one out; nobody fits -> null
  const rand = (seed) => engine.rng(seed);
  assert.equal(r.pick(rand("a")), r.pick(rand("a")));
  for (let k = 0; k < 40; k++) assert.notEqual(r.pick(rand("w" + k), { weight: (c) => (c.id === "lethamyr" ? 0 : 1) }), leth);
  assert.equal(r.pick(rand("x"), { weight: () => 0 }), null);
  assert.equal(r.pick(rand("y"), { focus: "variety", minTier: 21 }), null);
  // bigger creators come up more often, but not by their follower count itself
  const n = {};
  for (let k = 0; k < 3000; k++) {
    const c = r.pick(rand("n" + k), { focus: "rl" });
    n[c.id] = (n[c.id] || 0) + 1;
  }
  assert.ok((n.amustycow || 0) > (n.ballatw || 0), "a big one more than a small one");
  assert.ok((n.ballatw || 0) > 0, "small ones come up too");
});

test("creators: every plugin gets the same roster as ctx.career.creators (and the SDK's test career too)", () => {
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", dataDir: fs.mkdtempSync(path.join(os.tmpdir(), "rlc-creators-")), logger, pluginDirs: [] });
  const a = kernel.career.forPlugin("a", () => true).creators;
  const b = kernel.career.forPlugin("b", () => true).creators;
  assert.equal(a, b, "one roster");
  assert.ok(a.size >= 50);
  assert.ok(a.get("jynxzi").isNew);
  const sdk = require("../sdk/testing");
  const main = sdk.loadMain(path.join(__dirname, "..", "sdk", "examples", "hello-world"));
  assert.ok(main.ctx.career.creators.get("lethamyr"), "the SDK's fake career has the real roster");
});

// ------------------------------------------------------------------ ranked: creators as opponents

function fakeMatch(mmr) {
  return { mates: [{ key: "r1", kind: "r", id: 1, mmr }], opps: [{ key: "p9", kind: "p", id: 9, mmr: mmr + 10 }, { key: "a1", kind: "a", id: null, mmr: mmr - 5 }] };
}
const ranked = (o) => ({ mode: 2, season: 1, today: "2026-01-10", seen: {}, mmrOfTier: R.mmrOfTier, ...o });

test("ranked creators: now and then one whose level fits the user's MMR takes an unknown opponent's place", () => {
  const list = roster().list({ opponent: true });
  // never when switched off
  assert.equal(W.withCreator(fakeMatch(1500), list, ranked({ userMmr: 1500, rand: engine.rng("off"), chance: 0 })), null);
  // forced: a creator near the user's MMR, in the place of the anonymous player (the pro stays)
  for (const [mmr, label] of [[620, "platinum"], [1000, "diamond"], [1500, "gc"], [1880, "ssl"]]) {
    for (let k = 0; k < 30; k++) {
      const m = fakeMatch(mmr);
      const e = W.withCreator(m, list, ranked({ userMmr: mmr, rand: engine.rng(`${label}:${k}`), chance: 1 }));
      if (!e) continue;
      assert.equal(e.kind, "c");
      assert.equal(e.key, "c:" + e.id);
      assert.ok(Math.abs(e.mmr - mmr) <= 160, `${e.id} at ${e.mmr} for ${mmr}`);
      assert.equal(m.opps[1], e, "the unknown player made room");
      assert.equal(m.opps[0].kind, "p", "the pro stays");
    }
  }
  // low ranks meet the variety streamers, the top the Rocket League creators
  const who = (mmr) => {
    const out = new Set();
    for (let k = 0; k < 60; k++) {
      const e = W.withCreator(fakeMatch(mmr), list, ranked({ userMmr: mmr, rand: engine.rng(`who:${mmr}:${k}`), chance: 1 }));
      if (e) out.add(roster().get(e.id).focus);
    }
    return out;
  };
  assert.deepEqual([...who(560)], ["variety"]);
  assert.deepEqual([...who(1900)], ["rl"]);
  // nobody fits far below every creator
  assert.equal(W.withCreator(fakeMatch(100), list, ranked({ userMmr: 100, rand: engine.rng("low"), chance: 1 })), null);
});

test("ranked creators: rare by default, the same creator not again for days, repeatable", () => {
  const list = roster().list({ opponent: true });
  let n = 0;
  for (let k = 0; k < 2000; k++) if (W.withCreator(fakeMatch(1500), list, ranked({ userMmr: 1500, rand: engine.rng("rate" + k), chance: W.CREATOR_CHANCE.normal }))) n++;
  assert.ok(n > 2000 * 0.05 && n < 2000 * 0.11, `about 8 % (${n} of 2000)`);
  assert.ok(W.CREATOR_CHANCE.rare < W.CREATOR_CHANCE.normal && W.CREATOR_CHANCE.normal < W.CREATOR_CHANCE.often && W.CREATOR_CHANCE.off === 0);
  // met two days ago: not again; a week ago: again
  const only = list.filter((c) => c.id === "lethamyr");
  const mmr = W.creatorMmr(only[0], 2, 1, R.mmrOfTier);
  assert.equal(W.withCreator(fakeMatch(mmr), only, ranked({ userMmr: mmr, rand: engine.rng("gap"), chance: 1, seen: { lethamyr: "2026-01-08" } })), null);
  assert.ok(W.withCreator(fakeMatch(mmr), only, ranked({ userMmr: mmr, rand: engine.rng("gap"), chance: 1, seen: { lethamyr: "2026-01-02" } })));
  const a = W.withCreator(fakeMatch(1500), list, ranked({ userMmr: 1500, rand: engine.rng("same"), chance: 1 }));
  const b = W.withCreator(fakeMatch(1500), list, ranked({ userMmr: 1500, rand: engine.rng("same"), chance: 1 }));
  assert.deepEqual(a, b);
  // a creator's MMR sits in their rank, a little different each season
  for (const c of list) {
    const m = W.creatorMmr(c, 2, 3, R.mmrOfTier);
    assert.equal(R.rankOf(m, 2).i, c.tier, `${c.id}: ${m} for ${c.rank}`);
  }
});

// ------------------------------------------------------------------ Y: the creators' words

const SLOTS = { target: "@me", score: "3-1", mode: "2v2", rank: { en: "Supersonic Legend", de: "Supersonic Legend" }, pos: "12", event: "Winter Major", award: { en: "MVP", de: "MVP" } };

test("y creators: every line in both languages, Swiss spelling, the user always tagged", () => {
  const all = CR.allTexts();
  assert.ok(all.length > 80, `lines: ${all.length}`);
  for (const l of all) {
    assert.ok(l.en && l.de, JSON.stringify(l));
    assert.ok(!/[ßẞ]/.test(l.de), l.de);
    const slots = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
    assert.equal(slots(l.en), slots(l.de), `same slots: ${l.en} | ${l.de}`);
  }
  for (const sit of CR.SIT_KEYS) for (const mode of [1, 2]) for (const l of CR.linesOf(sit, mode)) assert.ok(l.en.includes("{target}") && l.de.includes("{target}"), l.en);
  for (const s of Object.values(CR.FAMILY)) assert.ok(logic.FAMILIES.includes(s), s);
  for (const p of Object.values(CR.PERSONA)) assert.ok(engine.PERSONAS.includes(p), p);
  for (const s of C.STYLES) assert.ok(CR.OPEN[s] && CR.CLOSE[s] && CR.PERSONA[s], `style ${s} has words`);
  for (const p of C.PLATFORMS) assert.ok(CR.PLATFORM_CLOSE[p], `platform ${p} has words`);
});

test("y creators: a post fits the situation, the style and the platform, and carries both languages", () => {
  const seen = new Set();
  for (const sit of CR.SIT_KEYS)
    for (const style of C.STYLES)
      for (const platform of C.PLATFORMS)
        for (const lang of ["en", "de"]) {
          const w = CR.write({ sit, style, platform, mode: 1, slots: SLOTS, seed: `${sit}:${style}:${platform}`, lang });
          assert.ok(w, `${sit} ${style}`);
          assert.equal(w.text, lang === "de" ? w.textDe : w.textEn);
          for (const t of [w.textEn, w.textDe]) {
            assert.ok(t.includes("@me"), t);
            assert.ok(!/\{\w+\}/.test(t), `every slot filled: ${t}`);
            assert.ok(t.length <= 280, t);
          }
          assert.equal(w.family, CR.FAMILY[sit]);
          seen.add(w.textEn);
        }
  assert.ok(seen.size > 100, `variety (${seen.size})`);
  // the same seed writes the same post; a used text is avoided
  const o = { sit: "title", style: "hype", platform: "twitch", slots: SLOTS, seed: "same", lang: "en" };
  assert.equal(CR.write(o).text, CR.write(o).text);
  const used = [];
  engine.remember(used, CR.write(o).text);
  assert.notEqual(CR.write({ ...o, used }).text, CR.write(o).text);
  assert.equal(CR.write({ ...o, sit: "nothing" }), null);
});

// ------------------------------------------------------------------ Y: creators post, the user answers

function fakeLeague() {
  const sandbox = vm.createContext({});
  vm.runInContext(
    `
    var state = {
      mode: "player", currentDate: "2026-01-17", startDate: "2025-10-01", nextId: 1000, userTeamId: 10, userPlayerId: 3, pendingMatch: null,
      wallet: { balance: 0 }, inbox: [], news: [],
      teams: [{ id: 10, name: "GHT", playerIds: [3, 41], lineup: [3, 41], followers: 9000 }],
      players: [
        { id: 3, name: "ikwy", teamId: 10, rating: 69, isUser: true, followers: 8000, morale: 70 },
        { id: 41, name: "Hyderr", teamId: 10, rating: 70, followers: 3000, morale: 70 },
      ],
      events: [], fixtures: [], social: { posts: [], prompt: null },
    };
    function isPlayerCareer(s) { return s.mode === "player"; }
    function playerById(s, id) { return s.players.find((p) => p.id === id) || null; }
    function handleFor(n) { return String(n).toLowerCase().replace(/[^a-z0-9]/g, ""); }
    function adjustMorale(p, d) { p.morale += d; }
    function bumpFollowers(s, p, amount, rand) { const g = Math.round(amount * 20); p.followers += g; return g; }
    function pushPost(s, rand, item) {
      s.social.posts.unshift({ id: s.nextId++, date: s.currentDate, likes: 100, reposts: 0, replies: 0, views: 1000, ...item });
      return s.social.posts[0];
    }
    function findPost(s, id) { return s.social.posts.find((p) => p.id === id) || null; }
    function canReplyTo(s, p) { return !!p && !p.mine && !p.answered && p.targetId != null && p.targetId === s.userPlayerId && (p.tone === "callout" || p.mention); }
    function replyOptions(s, post) { return [{ tone: "respect", text: "@" + post.handle + " all love" }]; }
    function replyToPost(s, id, text, tone) {
      const post = findPost(s, Number(id));
      if (!canReplyTo(s, post)) return { ok: false, error: "nothing to answer" };
      const me = playerById(s, s.userPlayerId);
      const mine = pushPost(s, null, { kind: "player", authorId: me.id, name: me.name, handle: handleFor(me.name), text: "@" + post.handle + " " + text, mine: true, own: true, tone, replyTo: post.id });
      post.answered = true;
      return { ok: true, gain: 0, post: mine, back: null };
    }
  `,
    sandbox
  );
  const run = (c, v) => {
    sandbox.__v = v;
    return vm.runInContext(c, sandbox);
  };
  return { sandbox, run };
}

function bootY(league, settings = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-ycreators-"));
  const dir = path.join(base, "builtin");
  fs.mkdirSync(dir, { recursive: true });
  fs.cpSync(Y_DIR, path.join(dir, "y-social"), { recursive: true });
  const logger = new Logger({ console: false });
  const kernel = new Kernel({ coreVersion: "0.1.0", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger, pluginDirs: [{ path: dir, source: "builtin" }] });
  new GameAdapter({ kernel, scopes: { main: league.run, league: league.run }, engine: {}, logger: logger.child("game") }).attach();
  kernel.start();
  for (const [k, v] of Object.entries(settings)) kernel.settings.set("y-social", k, v);
  return kernel;
}

test("y creators: after a ranked game a creator posts in their own voice; the user answers and the creator remembers", () => {
  const league = fakeLeague();
  const kernel = bootY(league);
  const state = league.sandbox.state;
  const inst = kernel.plugins.get("y-social").instance;
  const y = kernel.services.get("y-posts");
  // a creator the game knows: posted as the game's own creator account (its photo), tagging the user
  const id = y.post({ creator: "lethamyr", kind: "creator", vars: { sit: "lost_to_you", mode: 1, score: [3, 1], userWon: true }, mention: true });
  const post = state.social.posts.find((p) => p.id === id);
  assert.ok(post, "posted");
  assert.equal(post.kind, "creator");
  assert.equal(post.authorId, kernel.career.creators.get("lethamyr").gameId);
  assert.equal(post.creatorId, "lethamyr");
  assert.equal(post.targetId, 3);
  assert.ok(post.mention && post.text.includes("@ikwy") && post.textEn && post.textDe);
  assert.ok(post.textEn.includes("3-1") && post.textDe.includes("3:1"), post.textEn + " | " + post.textDe);
  assert.equal(inst._internal.familyOf(state, post), "gg_won");
  // a creator the game does not know: an account of its own
  const id2 = y.post({ creator: "jynxzi", vars: { sit: "beat_you", mode: 2, score: [2, 1], userWon: false } });
  const p2 = state.social.posts.find((p) => p.id === id2);
  assert.equal(p2.kind, "fan");
  assert.equal(p2.name, "Jynxzi");
  assert.equal(p2.handle, "jynxzi");
  assert.equal(inst._internal.familyOf(state, p2), "tease");
  // unknown creator or situation: nothing
  assert.equal(y.post({ creator: "nobody", vars: { sit: "title" } }), null);
  assert.equal(y.post({ creator: "lethamyr", vars: { sit: "nothing" } }), null);
  // the answers are a person's (not the fans'), and the answer moves the creator's view of the user
  const opts = league.run("replyOptions(state, __v)", post);
  assert.ok(opts.length >= 3);
  const before = kernel.career.score("creator:lethamyr", 3);
  const nice = opts.find((o) => /Nett|Nice/.test(o.tone)) || opts[0];
  const res = league.run("replyToPost(state, __v.id, __v.text, __v.tone)", { id: post.id, text: nice.text, tone: nice.tone });
  assert.ok(res && res.ok);
  assert.ok(kernel.career.score("creator:lethamyr", 3) > before, "a nice answer: the creator likes the user more");
  assert.equal(kernel.career.score("fans", 3) >= 0, true);
  if (res.back) assert.equal(res.back.creatorId, "lethamyr", "the creator answers as themself");
  const mem = kernel.career.memory({ type: ["y:creator", "y:reply"] });
  assert.ok(mem.some((m) => m.type === "y:creator" && m.data.creator === "lethamyr"));
  assert.ok(mem.some((m) => m.type === "y:reply" && m.data.author === "creator:lethamyr"));
  kernel.stop();
});

test("y creators: big moments (a ranked milestone, a title) bring a creator's post now and then, one a day at most", () => {
  const league = fakeLeague();
  const kernel = bootY(league, { frequency: "high" });
  const state = league.sandbox.state;
  const posts = () => state.social.posts.filter((p) => p.creatorId);
  let days = 0;
  for (let k = 0; k < 30 && !posts().length; k++, days++) {
    state.currentDate = new Date(Date.parse("2026-01-18T00:00:00Z") + k * 86400000).toISOString().slice(0, 10);
    kernel.career.remember({ type: "ranked:tier", text: "SSL", players: [3], data: { mode: 2, tier: "ssl", season: k } });
    // nothing until the ranked game is through: a creator in that very game speaks first
    assert.equal(posts().length, 0);
    kernel.events.emit("ranked:game", { mode: 2, won: true });
  }
  assert.ok(posts().length === 1, `a creator reacted (after ${days} tries)`);
  const p = posts()[0];
  assert.ok(/Supersonic Legend/.test(p.textEn) && /Supersonic Legend/.test(p.textDe), p.textEn);
  assert.ok(p.mention && p.targetId === 3);
  // the same day: no second creator post
  kernel.career.remember({ type: "ranked:no1", text: "#1", players: [3], data: { mode: 2, pos: 1 } });
  kernel.events.emit("ranked:game", { mode: 2, won: true });
  assert.equal(posts().length, 1);
  // champion -> no rank-up post (only GC and SSL count)
  state.currentDate = "2026-03-01";
  for (let k = 0; k < 20; k++) {
    kernel.career.remember({ type: "ranked:tier", text: "Champion", players: [3], data: { mode: 2, tier: "champion" } });
    kernel.events.emit("ranked:game", { mode: 2, won: true });
  }
  assert.equal(posts().length, 1);
  kernel.stop();
});
