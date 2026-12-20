"use strict";

// Friends & messages: who the user knows, what he can write, how they answer, what they write on their own,
// the invites answered in a message; and the texts (every message in German and English, Swiss "ss").

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { validateManifest } = require("../core/kernel/manifest");
const { Kernel } = require("../core/kernel/kernel");
const { Logger } = require("../core/kernel/logger");
const S = require("../core/plugins/social/logic");
const T = require("../core/plugins/social/texts");

const PLUGIN_DIR = path.join(__dirname, "..", "core", "plugins", "social");

test("social: the manifest is valid; every text in German and English with as many variants; no sharp s", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "plugin.json"), "utf8"));
  assert.deepEqual(validateManifest(raw).errors, []);
  for (const f of fs.readdirSync(PLUGIN_DIR)) assert.ok(!fs.readFileSync(path.join(PLUGIN_DIR, f), "utf8").includes("ß"), f);
  const pair = (x, where) => {
    assert.ok(x && x.de && x.en, where);
    if (Array.isArray(x.en)) assert.equal(x.de.length, x.en.length, `${where}: as many German as English variants`);
  };
  for (const [k, s] of Object.entries(T.SAY)) {
    pair(s.label, `SAY.${k}.label`);
    pair(s.hint, `SAY.${k}.hint`);
    pair(s.text, `SAY.${k}.text`);
  }
  for (const [k, moods] of Object.entries(T.ANSWER)) for (const [m, x] of Object.entries(moods)) pair(x, `ANSWER.${k}.${m}`);
  for (const [k, x] of Object.entries(T.WRITE)) pair(x, `WRITE.${k}`);
  for (const [k, x] of Object.entries(T.NOTE)) pair(x, `NOTE.${k}`);
  for (const [k, x] of Object.entries(T.WHY)) pair(x, `WHY.${k}`);
  // every social message has an answer for every mood it can get
  for (const k of ["smalltalk", "gg", "congrats", "chin", "thanks", "re.thanks", "re.yes", "re.hello"]) for (const m of ["warm", "neutral", "cold"]) assert.ok(T.ANSWER[k][m], `${k}:${m}`);
  for (const m of ["hot", "calm", "funny"]) assert.ok(T.ANSWER.trash[m] && T.ANSWER["re.calm"][m], m);
  for (const why of ["yes", "tired", "busy", "rel", "gap", "match", "no"]) assert.ok(T.ANSWER.duo[why], why);
});

test("social: the groups, the moods, the texts in the game's language", () => {
  assert.equal(S.groupOf({ party: true, him: -60 }), "party", "in the party is in the party");
  assert.equal(S.groupOf({ him: -45 }), "rivals");
  assert.equal(S.groupOf({ rival: true, mutual: true }), "rivals", "a rivalry beats a follow");
  assert.equal(S.groupOf({ mutual: true }), "friends");
  assert.equal(S.groupOf({ him: 35, me: 25 }), "friends");
  assert.equal(S.groupOf({ him: 35, me: 5, team: true }), "team", "liked one way only: just a team-mate");
  assert.equal(S.groupOf({ sessions: 2 }), "friends", "regular party partners");
  assert.equal(S.groupOf({}), "known");
  assert.equal(S.moodFor("smalltalk", 40, "pro"), "warm");
  assert.equal(S.moodFor("smalltalk", 0, "pro"), "neutral");
  assert.equal(S.moodFor("smalltalk", -20, "pro"), "cold");
  assert.equal(S.moodFor("sorry", -30, "pro"), "yes");
  assert.equal(S.moodFor("sorry", -60, "pro"), "no", "too late for that");
  assert.equal(S.moodFor("trash", -10, "funny"), "funny");
  assert.equal(S.moodFor("trash", 10, "cocky"), "hot");
  assert.equal(S.moodFor("trash", 10, "humble"), "calm");
  assert.equal(S.effectOf("sorry", "yes"), S.EFFECT.sorryYes);
  assert.equal(S.effectOf("sorry", "no"), 0);
  assert.ok(S.effectOf("trash", "hot") < 0);
  assert.equal(S.effectOf("smalltalk", "cold"), 0, "a cold answer: nothing gained");
  assert.equal(S.partyNo("tired"), "tired");
  assert.equal(S.partyNo("mode"), "no");
  // texts: by key and variant, in German or English
  assert.equal(S.messageText({ by: "me", key: "congrats", v: 0, vars: { opp: "KC" } }, "de"), "Glückwunsch zum Sieg gegen KC! Verdient.");
  assert.equal(S.messageText({ by: "me", key: "congrats", v: 0, vars: { opp: "KC" } }, "en"), "Congrats on the win over KC! Deserved.");
  assert.equal(S.messageText({ by: "them", key: "duo:gap", v: 1 }, "de"), "Unsere Ränge liegen zu weit auseinander.");
  assert.equal(S.messageText({ by: "them", key: "won", v: 0, vars: { opp: "G2" } }, "en-GB"), "Congrats on the win over G2! Played well.");
  assert.match(S.messageText({ by: "note", key: "error", vars: { why: "asks" } }, "de"), /genug Leute gefragt/);
  assert.equal(S.personaOf(7), S.personaOf(7), "the same personality every time");
});

test("social: what the user can write: the fitting answer first, play together, news, limits and pauses", () => {
  const base = { today: "2026-02-10", him: 10 };
  assert.deepEqual(S.presets(base), ["smalltalk"], "a stranger: small talk");
  assert.equal(S.presets({ ...base, lastThem: "won" })[0], "re.thanks", "he congratulated: say thanks first");
  assert.equal(S.presets({ ...base, lastThem: "matchday" })[0], "re.yes");
  assert.equal(S.presets({ ...base, lastThem: "jab" })[0], "re.calm");
  const all = S.presets({ ...base, party: { 2: "ok", 3: "asked" }, canScrim: true, canChallenge: true, recent: { won: "KC", gg: true }, followsMe: true });
  assert.deepEqual(all, ["duo", "scrim", "congrats", "gg", "thanks", "smalltalk", "challenge"]);
  assert.ok(!S.presets({ ...base, recent: { lost: "KC" } }).includes("congrats"));
  assert.ok(S.presets({ ...base, recent: { lost: "KC" } }).includes("chin"));
  // cold: an apology and a jab are there; a warm friend gets neither
  assert.ok(S.presets({ ...base, him: -30 }).includes("sorry"));
  assert.ok(S.presets({ ...base, him: -30 }).includes("trash"));
  assert.ok(!S.presets({ ...base, him: 30 }).includes("sorry"));
  assert.ok(!S.presets({ ...base, him: 30 }).includes("trash"));
  assert.ok(!S.presets({ ...base, him: -5, followsMe: true }).includes("thanks"), "no thanks to someone who dislikes you");
  // pauses: the same thing not again too soon
  assert.ok(!S.presets({ ...base, recent: { gg: true }, used: { gg: "2026-02-09" } }).includes("gg"));
  assert.ok(S.presets({ ...base, recent: { gg: true }, used: { gg: "2026-02-06" } }).includes("gg"));
  assert.ok(!S.presets({ ...base, used: { smalltalk: "2026-02-10" } }).includes("smalltalk"), "small talk once a day");
  assert.ok(!S.presets({ ...base, him: -30, used: { sorry: "2026-02-01" } }).includes("sorry"), "an apology again only after two weeks");
  // enough for today
  assert.deepEqual(S.presets({ ...base, sentToday: S.LIMIT.perDay }), []);
  // conversations stay small
  const list = Array.from({ length: S.LIMIT.keep + 10 }, (_, i) => ({ id: i }));
  assert.equal(S.trim(list).length, S.LIMIT.keep);
  assert.equal(S.trim(list)[0].id, 10, "the oldest go");
  const threads = {};
  for (let i = 0; i < S.LIMIT.threads + 5; i++) threads[i] = { last: `2026-01-${String((i % 28) + 1).padStart(2, "0")}:${i}`, unread: i === 0 ? 1 : 0 };
  S.pruneThreads(threads);
  assert.equal(Object.keys(threads).length, S.LIMIT.threads);
  assert.ok(threads[0], "an unread conversation stays");
});

// ------------------------------------------------------------------ the plugin in a career

function career() {
  return {
    mode: "player",
    season: 1,
    currentDate: "2026-02-10",
    userPlayerId: 1,
    userTeamId: 10,
    teams: [
      { id: 10, name: "GHT", abbrev: "GHT", playerIds: [1, 2] },
      { id: 20, name: "Karmine Corp", abbrev: "KC", playerIds: [3] },
      { id: 30, name: "G2", abbrev: "G2", playerIds: [4] },
    ],
    players: [
      { id: 1, name: "ikwy", isUser: true, teamId: 10, rating: 74, followers: 5000 },
      { id: 2, name: "Hyderr", teamId: 10, rating: 74, followers: 2000 },
      { id: 3, name: "juicy", teamId: 20, rating: 88, followers: 200000 },
      { id: 4, name: "Rival", teamId: 30, rating: 80, followers: 9000 },
      { id: 5, name: "Stranger", teamId: 30, rating: 70, followers: 100 },
    ],
    fixtures: [
      // yesterday: KC beat G2, the user's GHT lost to G2
      { id: 1, homeId: 20, awayId: 30, date: "2026-02-09", played: true, homeWins: 3, awayWins: 1 },
      { id: 2, homeId: 10, awayId: 30, date: "2026-02-09", played: true, homeWins: 1, awayWins: 3 },
    ],
    social: { follows: ["p3"], followedBy: [{ key: "p3" }, { key: "p5" }], posts: [] },
    inbox: [],
    news: [],
  };
}

function boot(state) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-social-"));
  fs.cpSync(PLUGIN_DIR, path.join(base, "builtin", "social"), { recursive: true });
  const kernel = new Kernel({ coreVersion: "0.2.0-beta.20", gameVersion: "0.2.0-beta.38", dataDir: path.join(base, "data"), logger: new Logger({ console: false }), pluginDirs: [{ path: path.join(base, "builtin"), source: "builtin" }] });
  let saves = 0;
  kernel.game = { state: () => state, careerType: (s) => (s ? (s.mode === "player" ? "player" : "manager") : null), save: () => (saves++, true), scopeGet: () => undefined, scopeSet: () => {}, scopes: {} };
  kernel.language = () => "de";
  // ranked and rivals as the social plugin sees them (their own rules are tested in their tests)
  const rk = {
    invites: [],
    scrimOffers: [],
    next: null,
    asked: [],
    party: [],
  };
  kernel.services.provide("ranked", "test", {
    pals: () => [],
    party: () => (rk.party.length ? { mates: rk.party.map((id) => ({ id })) } : null),
    of: () => ({ rank: { de: "Champion II", en: "Champion II" } }),
    invites: () => rk.invites.map((x) => ({ ...x, name: (state.players.find((p) => p.id === x.pid) || {}).name })),
    invite: (pid, mode) => {
      rk.asked.push({ pid, mode });
      if (rk.invites.some((x) => x.pid === pid) || pid === 2) {
        rk.invites = rk.invites.filter((x) => x.pid !== pid);
        rk.party.push(pid);
        return { ok: true, yes: true, name: "x" };
      }
      return { ok: true, yes: false, why: "tired" };
    },
    declineInvite: (pid) => ((rk.invites = rk.invites.filter((x) => x.pid !== pid)), { ok: true }),
    partyStatus: (pid) => (rk.party.includes(pid) ? { 3: "inParty" } : { 2: "ok", 3: "ok" }),
    scrims: () => ({ offers: rk.scrimOffers, next: rk.next }),
    canScrim: (pid) => pid === 3 && !rk.next,
    answerScrim: (id, yes) => {
      const o = rk.scrimOffers.find((x) => x.id === id);
      rk.scrimOffers = rk.scrimOffers.filter((x) => x.id !== id);
      if (yes) rk.next = o;
      return { ok: true, yes };
    },
    askScrim: (pid, mode, bestOf) => ({ ok: true, yes: true, name: "juicy", scrim: { date: "2026-02-12", mode, bestOf } }),
  });
  const rv = { open: [], seq: 0 };
  kernel.services.provide("rivals", "test", {
    open: () => rv.open,
    rivalry: (pid) => (pid === 4 ? { level: "rival" } : null),
    challenge: (o) => {
      const c = { id: ++rv.seq, from: o.from, to: o.to, format: "1v1", status: "pending" };
      rv.open.push(c);
      return { ok: true, id: c.id };
    },
    answer: (id, how) => {
      const c = rv.open.find((x) => x.id === id);
      if (!c) return { ok: false, error: "unknown" };
      if (how === "accept") c.status = "scheduled";
      else rv.open = rv.open.filter((x) => x !== c);
      return { ok: true, when: how === "accept" ? "2026-02-11" : undefined };
    },
  });
  kernel.start();
  const p = kernel.plugins.get("social");
  assert.equal(p.status, "active", p.problems.join("; "));
  const pushed = [];
  kernel.events.on("ui:push", (m) => pushed.push(m));
  kernel.events.emit("game:career-loaded", { state, type: "player" });
  const inv = (a, q) => kernel.invoke("social", a, q);
  return { kernel, rk, rv, pushed, inv, saves: () => saves };
}

test("social: the people the user knows, grouped, with what he is up to", async () => {
  const state = career();
  const { kernel, inv } = boot(state);
  kernel.career.relate(4, 1, -50, "test: hates the user");
  kernel.career.relate(5, 1, 3, "test: met in ranked");
  const v = await inv("view");
  assert.equal(v.ok, true);
  const names = (g) => v.people[g].map((p) => p.name);
  assert.deepEqual(names("friends"), ["juicy"], "you follow each other");
  assert.deepEqual(names("team"), ["Hyderr"]);
  assert.deepEqual(names("rivals"), ["Rival"]);
  assert.deepEqual(names("known"), ["Stranger"], "he follows the user and met him");
  const juicy = v.people.friends[0];
  assert.equal(juicy.org, "KC");
  assert.equal(juicy.mutual, true);
  assert.equal(juicy.status, "Ranked 2v2 · Champion II");
  assert.ok(!JSON.stringify(v.people).includes('"name":"ikwy"'), "never the user himself");
  kernel.stop();
});

test("social: a conversation: he answers by what he thinks of the user; it counts a little; enough is enough", async () => {
  const state = career();
  const { kernel, inv } = boot(state);
  kernel.career.relate(3, 1, 30, "test: likes the user");
  let th = await inv("thread", { pid: 3 });
  assert.equal(th.ok, true);
  assert.equal(th.person.name, "juicy");
  assert.equal(th.presets[0].key, "duo", "playing together comes first");
  assert.ok(th.presets.some((p) => p.key === "congrats"), "his team won yesterday");
  assert.ok(th.presets.find((p) => p.key === "congrats").text.includes("G2"), "against whom");
  assert.ok(th.presets.some((p) => p.key === "thanks"), "he follows the user");
  assert.ok(th.presets.every((p) => p.label && p.hint && p.text), "every message explains itself");
  const before = kernel.career.score(3, 1);
  const r = await inv("send", { pid: 3, key: "congrats" });
  assert.equal(r.ok, true);
  assert.equal(r.mood, "warm");
  const msgs = r.thread.messages;
  assert.equal(msgs[msgs.length - 2].by, "me");
  assert.equal(msgs[msgs.length - 1].by, "them");
  assert.ok(T.ANSWER.congrats.warm.de.includes(msgs[msgs.length - 1].text), "a warm answer, in German");
  assert.ok(kernel.career.score(3, 1) > before, "it counts a little");
  assert.ok(!r.thread.presets.some((p) => p.key === "congrats"), "not twice");
  // a message he cannot take: refused
  assert.equal((await inv("send", { pid: 3, key: "trash" })).ok, false);
  // three a day, then no more
  await inv("send", { pid: 3, key: "smalltalk" });
  th = await inv("send", { pid: 3, key: "thanks" });
  assert.equal(th.thread.limit, true);
  assert.deepEqual(th.thread.presets, []);
  assert.equal((await inv("send", { pid: 3, key: "gg" })).error, "spam");
  kernel.stop();
});

test("social: 2s, scrims and 1v1s go through ranked and rivals, the answers come in the conversation", async () => {
  const state = career();
  const { kernel, rk, rv, inv } = boot(state);
  // he is too tired: the no comes with his reason
  let r = await inv("send", { pid: 3, key: "duo" });
  assert.deepEqual(rk.asked[0], { pid: 3, mode: 2 });
  assert.equal(r.no, "tired");
  assert.ok(T.ANSWER.duo.tired.de.includes(r.thread.messages[r.thread.messages.length - 1].text));
  // a team-mate says yes: the party is there
  r = await inv("send", { pid: 2, key: "duo" });
  assert.equal(r.party, true);
  assert.deepEqual(rk.party, [2]);
  assert.match(r.thread.messages[r.thread.messages.length - 1].text, /Hyderr ist in deiner Party \(2v2\)/);
  // a scrim with juicy's team
  r = await inv("send", { pid: 3, key: "scrim" });
  assert.equal(r.scrim, true);
  assert.match(r.thread.messages[r.thread.messages.length - 1].text, /Scrim abgemacht: Do 12\.02\., 3v3 Bo3/);
  // a 1v1: he answers the next day (rivals decides), here the answer arrives once it is scheduled
  r = await inv("send", { pid: 4, key: "challenge" });
  assert.equal(r.challenge, true);
  assert.equal(rv.open.length, 1);
  rv.open[0].status = "scheduled";
  rv.open[0].when = "2026-02-11";
  state.currentDate = "2026-02-11";
  kernel.events.emit("game:day-advanced", { state });
  const th = await inv("thread", { pid: 4 });
  assert.match(th.messages[th.messages.length - 1].text, /heute/, "his yes, with the day");
  kernel.stop();
});

test("social: Quick Chat invitation arrives once at full time and accepts from Chats", async () => {
  const state = career();
  const { kernel, rk, inv } = boot(state);
  try {
    rk.invites.push({ pid: 3, mode: 2, why: "quick", until: "2026-02-12", at: state.currentDate });
    kernel.events.emit("ranked:game", {});
    kernel.events.emit("ranked:game", {});
    assert.equal((await inv("view")).threads.find(x => x.pid === 3).unread, 1);
    assert.equal((await inv("answer", { kind: "party", pid: 3, yes: true })).yes, true);
    assert.deepEqual(rk.party, [3]);
  } finally {
    kernel.stop();
  }
});

test("social: invites and offers come as messages with the answer in them; the open list; answered there too", async () => {
  const state = career();
  const { kernel, rk, rv, inv, pushed } = boot(state);
  rk.invites.push({ pid: 3, mode: 2, why: "friend", until: "2026-02-12", at: "2026-02-10" });
  rk.scrimOffers.push({ id: 7, from: 3, name: "juicy", club: "Karmine Corp", clubTag: "KC", mode: 3, bestOf: 5, date: "2026-02-13", until: "2026-02-12" });
  rv.open.push({ id: 9, from: 4, to: 1, format: "1v1", status: "pending", text: "1v1 me" });
  state.currentDate = "2026-02-10";
  kernel.events.emit("game:day-advanced", { state });
  const v = await inv("view");
  assert.deepEqual(v.open.map((x) => x.kind), ["party", "scrim", "challenge"]);
  const t3 = v.threads.find((x) => x.pid === 3);
  assert.equal(t3.unread, 2, "his invite and his scrim offer");
  assert.equal(t3.open, true);
  let th = await inv("thread", { pid: 3 });
  const acts = th.messages.filter((m) => m.act);
  assert.deepEqual(acts.map((m) => [m.act.kind, m.act.state]), [["party", "open"], ["scrim", "open"]]);
  assert.match(acts[1].text, /Bo5/);
  assert.equal(pushed.filter((m) => m.name === "social:dm").length, 0, "ranked has its own card for invites");
  // yes in the message
  let r = await inv("answer", { kind: "party", pid: 3, yes: true });
  assert.equal(r.yes, true);
  assert.deepEqual(rk.party, [3]);
  r = await inv("answer", { kind: "scrim", id: 7, yes: false });
  assert.equal(r.yes, false);
  th = await inv("thread", { pid: 3 });
  assert.deepEqual(th.messages.filter((m) => m.act).map((m) => m.act.state), ["yes", "no"], "answered, shown as answered");
  // the challenge in the list
  r = await inv("answer", { kind: "challenge", id: 9, yes: true });
  assert.equal(r.ok, true);
  assert.equal(r.when, "morgen");
  const v2 = await inv("view");
  assert.deepEqual(v2.open.map((x) => x.kind), ["showmatch"], "now a showmatch on the calendar");
  // the same invite is never a second message
  kernel.events.emit("game:career-loaded", { state, type: "player" });
  assert.equal((await inv("thread", { pid: 3 })).messages.filter((m) => m.act).length, 2);
  kernel.stop();
});

test("social: players write on their own: a rival's jab after a loss, a welcome at a new team; read; a card for the window", async () => {
  const state = career();
  const { kernel, inv, pushed } = boot(state);
  kernel.career.relate(4, 1, -60, "test: hates the user");
  // find a day on which the loud rival writes (his chance is fixed per day)
  let wrote = null;
  for (let day = 10; day <= 28 && !wrote; day++) {
    state.currentDate = `2026-02-${day}`;
    state.fixtures.push({ id: 100 + day, homeId: 10, awayId: 30, date: `2026-02-${day - 1}`, played: true, homeWins: 0, awayWins: 3 });
    kernel.events.emit("game:day-advanced", { state });
    wrote = pushed.find((m) => m.name === "social:dm" && m.data.pid === 4);
  }
  assert.ok(wrote, "a rival rubs it in sooner or later");
  assert.equal(wrote.data.kind, "jab");
  assert.ok(T.WRITE.jab.de.includes(wrote.data.text), "in German, his words");
  // a transfer: the new team-mates say welcome
  state.players.push({ id: 6, name: "NewMate", teamId: 20, rating: 80, followers: 50000 });
  state.players.find((p) => p.id === 1).teamId = 20;
  state.userTeamId = 20;
  state.currentDate = "2026-03-01";
  kernel.events.emit("game:day-advanced", { state });
  const welcome = pushed.filter((m) => m.name === "social:dm" && m.data.kind === "welcome");
  assert.ok(welcome.length >= 1 && welcome.length <= 2, "one or two of them");
  assert.match(welcome[0].data.text, /Karmine Corp|selben Team/);
  const v = await inv("view");
  const t = v.threads.find((x) => x.pid === welcome[0].data.pid);
  assert.equal(t.unread, 1);
  // the user reads it; the answer to a welcome is a thank-you
  await inv("read", { pid: t.pid });
  const th = await inv("thread", { pid: t.pid });
  assert.equal(th.person.unread, 0);
  assert.equal(th.presets[0].key, "re.thanks");
  // the window's small view: unread, open answers
  const core = { plugins: {} };
  kernel.events.emit("game:snapshot", { state, snapshot: {}, core });
  assert.equal(core.plugins.social.on, true);
  assert.equal(typeof core.plugins.social.unread, "number");
  kernel.stop();
});

test("social: off in the settings: no panel data; no messages from players when they are off", async () => {
  const state = career();
  const { kernel, pushed } = boot(state);
  kernel.settings.set("social", "dms", false);
  kernel.career.relate(4, 1, -60, "test");
  for (let day = 10; day <= 20; day++) {
    state.currentDate = `2026-02-${day}`;
    state.fixtures.push({ id: 200 + day, homeId: 10, awayId: 30, date: `2026-02-${day - 1}`, played: true, homeWins: 0, awayWins: 3 });
    kernel.events.emit("game:day-advanced", { state });
  }
  assert.equal(pushed.filter((m) => m.name === "social:dm").length, 0);
  kernel.settings.set("social", "enabled", false);
  const core = { plugins: {} };
  kernel.events.emit("game:snapshot", { state, snapshot: {}, core });
  assert.equal(core.plugins.social.on, false);
  await assert.rejects(() => kernel.invoke("social", "view"), /social:career/);
  kernel.stop();
});

test("social: the game's chat list gets everyone else: own staff, creators, conversations, then friends without one", () => {
  const C = require("../core/plugins/social/contacts");
  const raw = JSON.parse(fs.readFileSync(path.join(PLUGIN_DIR, "plugin.json"), "utf8"));
  assert.deepEqual(raw.renderer, ["contacts.js", "ui.js"], "contacts.js loads before ui.js in the game window");
  const list = C.chatContacts({
    staff: [
      { role: "coach", name: "Kim Coach", unread: 2, last: "Train tomorrow" },
      { role: "mental", name: "Mia Mind" },
      { role: "physio" }, // no name: left out
      { role: "social", name: "Sam Socials" },
    ],
    creators: [{ cid: 7, name: "Lethamyr", unread: 1, last: "Deal: offer" }],
    threads: [
      { pid: 11, name: "Zen", unread: 1, preview: { by: "them", text: "gg" }, day: "Today", open: true },
      { pid: 12, name: "Rival Rob", preview: { by: "me", text: "rematch?" } },
      { pid: 13, name: "Stranger" },
      { pid: 11, name: "Zen again" }, // twice: once
    ],
    people: {
      party: [{ id: 20, name: "Party Pal", status: "In your party" }],
      friends: [{ id: 11, name: "Zen" }, { id: 21, name: "Fiona", status: "Free agent" }],
      team: [{ id: 22, name: "Mate" }],
      rivals: [{ id: 12, name: "Rival Rob" }],
      known: [{ id: 13, name: "Stranger" }],
    },
  });
  assert.deepEqual(
    list.map((c) => [c.kind, c.key, c.role]),
    [
      ["staff", "staff/coach", "personal_coach"],
      ["staff", "staff/mental", "mental_coach"],
      ["staff", "staff/social", "social_media"],
      ["creator", "creator/7", "creator"],
      ["player", "p/11", "friend"],
      ["player", "p/12", "rival"],
      ["player", "p/13", "player"],
      ["player", "p/20", "friend"],
      ["player", "p/21", "friend"],
    ]
  );
  assert.equal(list[0].unread, 2);
  assert.equal(list[0].staff, "coach", "opens the player-staff chat by its role");
  assert.equal(list[4].last, "gg");
  assert.equal(list[5].mine, true, "the user's own last message says so");
  assert.equal(list[8].status, "Free agent");
  assert.ok(!list.some((c) => c.pid === 22), "team-mates without a conversation are in Friends, not in the chat list");
  assert.deepEqual(C.chatContacts({}), []);
  assert.deepEqual(C.chatContacts(/** @type {any} */ (undefined)), []);
});

test("social: every role the chat list uses has a label in career-ui", () => {
  const C = require("../core/plugins/social/contacts");
  const { ROLES } = require("../core/plugins/career-ui/chat.js");
  for (const r of [...Object.values(C.STAFF_ROLE), ...Object.values(C.GROUP_ROLE), "creator"]) assert.ok(ROLES[r] && ROLES[r].de && ROLES[r].en, r);
  const ui = fs.readFileSync(path.join(PLUGIN_DIR, "ui.js"), "utf8");
  assert.match(ui, /#office-root \.cc-pane > \.pc-list/, "the rows go into the game's chat list");
  assert.match(ui, /data-role/, "the rows name their role for career-ui's label");
});

test("social: mark all as read: mail, every chat and the Y mentions; a mention leaves the waiting list but stays answerable", async () => {
  const state = career();
  state.inbox = [
    { id: 1, date: "2026-02-08", unread: true, title: "Salary" },
    { id: 2, date: "2026-02-09", unread: true, title: "Training" },
    { id: 3, date: "2026-02-01", unread: false, title: "Old" },
  ];
  state.careerChat = { agentUnread: 2, threads: { manager: { unread: 3, messages: [] } } };
  state.social.dms = [{ cid: 7, unread: true, msgs: [] }];
  state.social.followedBy = [{ key: "p3", seen: false }, { key: "p5" }];
  state.social.posts = [
    { id: 11, name: "crn", targetId: 1, mention: true, seen: false, text: "@ikwy passed me" },
    { id: 12, name: "fan", targetId: 1, tone: "callout", text: "@ikwy 1v1?" },
    { id: 13, name: "me", targetId: 1, mine: true, mention: true, text: "mine" },
    { id: 14, name: "other", targetId: 2, mention: true, text: "@Hyderr" },
    { id: 15, name: "done", targetId: 1, mention: true, answered: true, text: "answered" },
  ];
  const { kernel, inv, saves } = boot(state);
  const before = saves();

  const mail = await inv("readAll", { what: "mail" });
  assert.equal(mail.ok, true);
  assert.equal(mail.read.mail, 2);
  assert.ok(state.inbox.every((m) => !m.unread), "every mail read, none deleted");
  assert.equal(state.inbox.length, 3);
  assert.equal(state.careerChat.threads.manager.unread, 3, "only the inbox");

  const msg = await inv("readAll", { what: "messages" });
  assert.equal(msg.ok, true);
  assert.equal(state.careerChat.threads.manager.unread, 0, "the coach's chat");
  assert.equal(state.careerChat.agentUnread, 0, "the agent's chat");
  assert.equal(state.social.dms[0].unread, false, "the creators' DMs");
  assert.ok(msg.read.messages >= 6);

  const y = await inv("readAll", { what: "y" });
  assert.equal(y.ok, true);
  const post = (id) => state.social.posts.find((p) => p.id === id);
  assert.ok(post(11).seen && post(11).skipped, "a mention: read, no longer waiting");
  assert.ok(post(12).seen && post(12).skipped, "a callout too");
  assert.ok(!post(13).skipped && !post(14).skipped && !post(15).skipped, "own posts, others' mentions and answered ones stay as they are");
  assert.ok(!post(11).answered, "still answerable on Y");
  assert.ok(state.social.followedBy.every((f) => f.seen), "new followers seen");
  assert.ok(saves() > before, "saved");
  kernel.stop();
});
