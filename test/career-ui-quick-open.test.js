// @ts-check
"use strict";
// A click on a chat with a player or on a player of the transfer search shows it at once (career-ui quick-open.js):
// drawn before the main process is asked, asked only when something is unread, and left to the game otherwise.
const test = require("node:test");
const assert = require("node:assert");
const { quickOpen } = require("../core/plugins/career-ui/quick-open.js");

const tick = () => new Promise((r) => setTimeout(r, 0));
const copy = (/** @type {any} */ x) => JSON.parse(JSON.stringify(x));

/** a stand-in for the game window: a manager career with three chats @param {any} [over] */
function rig(over) {
  const S = {
    saveId: "a",
    chatUnread: 3,
    chats: [
      { playerId: 1, unread: 0, messages: [] },
      { playerId: 2, unread: 2, messages: [{ from: "player", text: "Hi" }] },
      { playerId: 3, unread: 1, messages: [] },
    ],
    career: { inbox: [{ id: 1, unread: true }, { id: 2, unread: true, needs: true }] },
  };
  /** @type {string[]} */
  const log = [];
  /** @type {any} */
  const g = {
    S,
    isPlayerMode: () => false,
    chatWith: null,
    officeTab: "inbox",
    officeOpen: false,
    windowJustOpened: false,
    notifView: "chats",
    simTo: null,
    lastDragEnd: 0,
    renderWindows: () => log.push(`draw window ${g.officeTab}/${g.chatWith}`),
    render: () => log.push(`draw all ${g.officeTab}/${g.chatWith}`),
    stopAutoAdvance: () => log.push("stop"),
    msgNeedsYou: (/** @type {any} */ m) => !!m.needs,
    playerById: (/** @type {number} */ id) => (id < 100 ? { id } : null),
    searchDetailHtml: (/** @type {any} */ p) => `<b>${p.id}</b>`,
    scoutDetailExtraHtml: (/** @type {any} */ p) => `<i>${p.id}</i>`,
    searchPick: 1,
    scoutPick: 1,
    ...over,
  };
  /** @type {any[]} */
  const waiting = [];
  const ask = (/** @type {string} */ what) => (/** @type {any} */ id) => {
    log.push(`${what}${id == null ? "" : " " + id}`);
    return new Promise((ok, no) => waiting.push({ ok, no }));
  };
  /** @type {any[]} */
  const warned = [];
  const press = quickOpen({
    game: { has: (n) => g[n] !== undefined, get: (n) => g[n], set: (n, v) => (g[n] = v) },
    hub: () => ({ chatRead: ask("read"), inboxRead: ask("inbox read") }),
    warn: (...a) => warned.push(a),
    now: () => 10000,
  });
  return { g, log, waiting, warned, click: (/** @type {any} */ data, /** @type {any} */ more) => press({ dataset: data, ...more }) };
}

test("a chat with a player: drawn first, read after it; the answer draws nothing again", async () => {
  const r = rig();
  assert.strictEqual(r.click({ action: "chat-open", pid: "2" }), true);
  assert.deepStrictEqual(r.log, ["stop", "draw window chat/2", "read 2"]);
  assert.strictEqual(r.g.S.chats[1].unread, 0, "read on the screen already");
  assert.strictEqual(r.g.S.chatUnread, 1);
  const answer = { ...copy(r.g.S), fresh: true };
  r.waiting[0].ok(answer);
  await tick();
  assert.strictEqual(r.g.S, answer, "the game's data is taken over");
  assert.strictEqual(r.log.filter((x) => x.startsWith("draw")).length, 1, "no second drawing under the mouse");
});

test("nothing unread: the main process is left alone", () => {
  const r = rig();
  assert.strictEqual(r.click({ action: "chat-open", pid: "1" }), true);
  assert.deepStrictEqual(r.log, ["stop", "draw window chat/1"]);
  // and a chat that was read a moment ago is not asked for a second time
  r.click({ action: "chat-open", pid: "2" });
  r.click({ action: "chat-open", pid: "1" });
  r.click({ action: "chat-open", pid: "2" });
  assert.strictEqual(r.waiting.length, 1);
});

test("the answer shows something new: drawn again, but only while the chats are open", async () => {
  for (const [open, draws] of [[true, 2], [false, 1]]) {
    const r = rig({ officeOpen: true });
    r.click({ action: "chat-open", pid: "2" });
    r.g.officeOpen = open;
    const answer = copy(r.g.S);
    answer.chats[0].messages.push({ from: "player", text: "New" });
    r.waiting[0].ok(answer);
    await tick();
    assert.strictEqual(r.log.filter((x) => x.startsWith("draw")).length, draws);
    assert.strictEqual(r.g.S, answer);
  }
});

test("the answer of a career that is closed by now changes nothing", async () => {
  const r = rig();
  r.click({ action: "chat-open", pid: "2" });
  const answer = copy(r.g.S);
  const other = { ...copy(r.g.S), saveId: "b" };
  r.g.S = other;
  r.waiting[0].ok(answer);
  await tick();
  assert.strictEqual(r.g.S, other);
  const menu = rig();
  menu.click({ action: "chat-open", pid: "2" });
  menu.g.S = { career: null };
  menu.waiting[0].ok(answer);
  await tick();
  assert.deepStrictEqual(menu.g.S, { career: null });
});

test("marking as read failed: it counts as unread again, the next click asks again", async () => {
  const r = rig();
  r.click({ action: "chat-open", pid: "2" });
  r.waiting[0].no(new Error("no"));
  await tick();
  assert.strictEqual(r.g.S.chats[1].unread, 2);
  assert.strictEqual(r.g.S.chatUnread, 3);
  assert.strictEqual(r.warned.length, 1);
  r.click({ action: "chat-open", pid: "2" });
  assert.strictEqual(r.waiting.length, 2);
});

test("from the home screen: the window opens on that chat", () => {
  const r = rig();
  assert.strictEqual(r.click({ action: "chat-jump", pid: "3" }), true);
  assert.deepStrictEqual([r.g.officeOpen, r.g.windowJustOpened, r.g.officeTab, r.g.chatWith], [true, true, "chat", 3]);
  assert.deepStrictEqual(r.log, ["stop", "draw all chat/3", "read 3"]);
  const all = rig({ chatWith: 77 });
  assert.strictEqual(all.click({ action: "notif-open" }), true);
  assert.strictEqual(all.g.chatWith, 1, "the chat of somebody who left the list: the first one");
  assert.strictEqual(rig({ notifView: "inbox" }).click({ action: "notif-open" }), false);
});

test("the tabs of the window: chats and inbox; mails that wait for an answer stay unread", () => {
  const r = rig({ officeOpen: true });
  assert.strictEqual(r.click({ action: "office-tab", otab: "chat" }), true);
  assert.deepStrictEqual(r.log, ["stop", "draw window chat/1"]);
  r.log.length = 0;
  assert.strictEqual(r.click({ action: "office-tab", otab: "inbox" }), true);
  assert.deepStrictEqual(r.log, ["stop", "draw window inbox/1", "inbox read"]);
  assert.deepStrictEqual(r.g.S.career.inbox.map((/** @type {any} */ m) => m.unread), [false, true]);
  r.g.S.career.inbox = [];
  assert.strictEqual(r.click({ action: "office-tab", otab: "inbox" }), false, "nothing to read: the game is as quick");
});

test("left to the game: a player career, days being simulated, the end of a drag, anything unknown", () => {
  const left = (/** @type {any} */ over, /** @type {any} */ data, /** @type {any} */ more) => {
    const r = rig(over);
    assert.strictEqual(r.click(data || { action: "chat-open", pid: "2" }, more), false);
    assert.deepStrictEqual(r.log, []);
    assert.strictEqual(r.g.S && r.g.S.chatUnread, r.g.S && 3);
  };
  left({ isPlayerMode: () => true });
  left({ simTo: { day: "2026-02-01" } });
  left({ lastDragEnd: 9900 });
  left({ S: null });
  left({ renderWindows: undefined });
  left({}, { action: "chat-open", pid: "99" });
  left({}, { action: "chat-open" });
  left({}, { action: "chat-reply", pid: "2" });
  left({}, {});
  left({}, { action: "chat-open", pid: "2" }, { disabled: true });
});

/** a card of a list, with its screen around it @param {string} action @param {number} pid */
function card(action, pid) {
  const cls = () => {
    const set = new Set();
    return { add: (/** @type {string} */ c) => set.add(c), remove: (/** @type {string} */ c) => set.delete(c), has: (/** @type {string} */ c) => set.has(c) };
  };
  const side = { innerHTML: "before" };
  const was = { classList: cls() };
  was.classList.add("on");
  const el = { dataset: { action, pid: String(pid) }, classList: cls(), closest: () => ({ querySelector: () => side, querySelectorAll: () => [was] }) };
  return { el, side, was };
}

test("a player of the search or the scouting list: the mark moves, the side is drawn, the list stays", () => {
  const r = rig();
  const a = card("search-pick", 5);
  assert.strictEqual(r.click(a.el.dataset, a.el), true);
  assert.strictEqual(a.side.innerHTML, "<b>5</b>");
  assert.strictEqual(r.g.searchPick, 5);
  assert.ok(a.el.classList.has("on") && !a.was.classList.has("on"));
  const b = card("scout-pick", 6);
  assert.strictEqual(r.click(b.el.dataset, b.el), true);
  assert.strictEqual(b.side.innerHTML, "<b>6</b><i>6</i>");
  assert.strictEqual(r.g.scoutPick, 6);
  assert.deepStrictEqual(r.log, ["stop", "stop"], "no drawing of the whole list");
  const gone = card("search-pick", 100);
  assert.strictEqual(r.click(gone.el.dataset, gone.el), false);
  assert.strictEqual(gone.side.innerHTML, "before");
});
