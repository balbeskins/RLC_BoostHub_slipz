// @ts-check
"use strict";

/**
 * Career UI: a click on a chat or on a player in the transfer search opens at once.
 *
 * The game's own click handling makes the user wait where nothing has to be waited for:
 *
 * - A player's chat (manager career): the window asks the main process to mark it read, and that saves the whole
 *   career and builds the whole snapshot again. Only then the chat is drawn, also when nothing in it was unread.
 *   The messages are in the window all the time. Here the chat is drawn first; "read" follows behind it, and only
 *   when there was something unread. The inbox tab next to it waits the same way and is handled the same way.
 * - A player in the search results or on the scouting list: the game searches again and draws every card again
 *   (every player of the world, with his picture) to show one other player on the right. Here only the mark moves
 *   and the right side is drawn, with the game's own functions.
 *
 * Whatever does not look as expected (a name of the game that is gone, a chat that is not in the list, days being
 * simulated) is left to the game: `press` then says false and the click goes on as before.
 */

/** the names of the game each click needs; without them the game does it alone */
const CHAT_NAMES = ["isPlayerMode", "chatWith", "officeTab", "officeOpen", "windowJustOpened", "renderWindows", "render"];
const CARD_NAMES = ["playerById", "searchDetailHtml"];
/** a click this soon after dragging a player belongs to the drag (the game's own rule) */
const DRAG_MS = 250;

/**
 * @param {{
 *   game: { has: (name: string) => boolean, get: (name: string) => any, set: (name: string, value: any) => void },
 *   hub: () => any,
 *   warn: (...args: any[]) => void,
 *   now?: () => number,
 * }} o
 */
function quickOpen(o) {
  const { game } = o;
  const now = o.now || Date.now;
  const has = (/** @type {string[]} */ names) => names.every((n) => game.has(n));
  const value = (/** @type {string} */ name) => (game.has(name) ? game.get(name) : undefined);

  /** what the game does before every click of its own: its automatic days stop */
  function stopDays() {
    const stop = value("stopAutoAdvance");
    if (typeof stop === "function") stop();
  }

  /**
   * Tell the main process what was read and take its snapshot. The window is drawn again only when the answer shows
   * something else than what is on the screen already: a second drawing would take a button away under the mouse.
   * @param {string} tab the office tab it belongs to
   * @param {() => any} ask @param {(S: any) => any} shown what of the snapshot the tab shows @param {() => void} undo
   */
  function report(tab, ask, shown, undo) {
    const S = game.get("S");
    const before = JSON.stringify(shown(S));
    const failed = (/** @type {any} */ e) => {
      undo(); // the next click asks again
      o.warn("marking as read failed:", (e && e.message) || e);
    };
    let answer;
    try {
      answer = ask();
    } catch (e) {
      return failed(e);
    }
    Promise.resolve(answer)
      .then((r) => {
        const at = game.get("S");
        // another career (or none) is open by now: its data is not ours to replace
        if (!r || !r.career || !at || !at.career || at.saveId !== r.saveId) return;
        game.set("S", r);
        if (game.get("officeOpen") && game.get("officeTab") === tab && JSON.stringify(shown(r)) !== before) game.get("renderWindows")();
      })
      .catch(failed);
  }

  /** @param {any} S @param {any} chat one of S.chats */
  function chatRead(S, chat) {
    const n = Number(chat.unread) || 0;
    if (!n) return;
    const hub = o.hub();
    const all = Number(S.chatUnread) || 0;
    chat.unread = 0;
    S.chatUnread = Math.max(0, all - n);
    return () =>
      report(
        "chat",
        () => hub.chatRead(chat.playerId),
        (s) => [s.chats, s.chatUnread],
        () => {
          chat.unread = n;
          S.chatUnread = (Number(S.chatUnread) || 0) + n;
        }
      );
  }

  /**
   * The chats with your players: a row, a chat on the home screen, the tab "Chats", the home screen's card.
   * @param {string} action @param {Record<string, string|undefined>} data
   */
  function openChat(action, data) {
    if (!has(CHAT_NAMES)) return false;
    const S = game.get("S");
    const hub = o.hub();
    if (game.get("isPlayerMode")() || !Array.isArray(S.chats) || !S.chats.length || !hub || typeof hub.chatRead !== "function") return false;
    const byId = (/** @type {number} */ id) => S.chats.find((/** @type {any} */ c) => c && c.playerId === id);
    const chat = data.pid != null ? byId(parseInt(data.pid, 10)) : byId(game.get("chatWith")) || S.chats[0];
    if (!chat) return false;
    stopDays();
    game.set("chatWith", chat.playerId);
    game.set("officeTab", "chat");
    const inside = action === "chat-open" || action === "office-tab";
    if (!inside) {
      game.set("officeOpen", true);
      game.set("windowJustOpened", true);
    }
    const after = chatRead(S, chat);
    game.get(inside ? "renderWindows" : "render")();
    if (after) after();
    return true;
  }

  /** the tab "Inbox" of the same window: the mails are read when they show, but for those that wait for an answer */
  function openInbox() {
    if (!has(CHAT_NAMES)) return false;
    const S = game.get("S");
    const hub = o.hub();
    const needs = value("msgNeedsYou");
    if (!Array.isArray(S.career.inbox) || !hub || typeof hub.inboxRead !== "function" || typeof needs !== "function") return false;
    const unread = S.career.inbox.filter((/** @type {any} */ m) => m && m.unread);
    if (!unread.length) return false; // nothing to wait for: the game draws it at once itself
    const read = unread.filter((/** @type {any} */ m) => !needs(m, S.career));
    stopDays();
    game.set("officeTab", "inbox");
    for (const m of read) m.unread = false;
    game.get("renderWindows")();
    report("inbox", () => hub.inboxRead(), (s) => s.career.inbox, () => {
      for (const m of read) m.unread = true;
    });
    return true;
  }

  /**
   * A card of the search results or of the scouting list: move the mark, draw the right side.
   * @param {any} card @param {"searchPick"|"scoutPick"} name
   */
  function openCard(card, name) {
    if (!has([...CARD_NAMES, name])) return false;
    const extra = name === "scoutPick" ? value("scoutDetailExtraHtml") : () => "";
    const screen = card.closest(".search-screen");
    const side = screen && screen.querySelector(".tb-dark > .tb-scroll");
    const player = game.get("playerById")(parseInt(card.dataset.pid, 10));
    if (!side || !player || typeof extra !== "function") return false;
    stopDays();
    const html = game.get("searchDetailHtml")(player) + extra(player);
    game.set(name, player.id);
    for (const c of screen.querySelectorAll(".sr-card.on")) c.classList.remove("on");
    card.classList.add("on");
    side.innerHTML = html;
    const direction = value("applyTextDirection");
    if (typeof direction === "function") direction(side);
    return true;
  }

  /**
   * Something of the game with a data-action was clicked. True: it is done; false: the game does it.
   * @param {any} el
   */
  return function press(el) {
    const data = (el && el.dataset) || {};
    const action = data.action;
    if (!/^(chat-open|chat-jump|notif-open|office-tab|search-pick|scout-pick)$/.test(action || "") || el.disabled) return false;
    const S = game.get("S");
    if (!S || !S.career || value("simTo")) return false;
    if (data.pid && now() - (Number(value("lastDragEnd")) || 0) < DRAG_MS) return false;
    if (action === "search-pick") return openCard(el, "searchPick");
    if (action === "scout-pick") return openCard(el, "scoutPick");
    if (action === "office-tab") return data.otab === "chat" ? openChat(action, {}) : data.otab === "inbox" ? openInbox() : false;
    if (action === "notif-open") return value("notifView") === "chats" ? openChat(action, {}) : false;
    return data.pid ? openChat(action, data) : false;
  };
}

/** @param {any} ctx */
module.exports = function activate(ctx) {
  const press = quickOpen({
    game: ctx.game,
    hub: () => /** @type {any} */ (window).hub,
    warn: (/** @type {any[]} */ ...args) => ctx.log.warn(...args),
  });
  // before the game's own listener on the document; a controller and Enter click the same elements
  document.addEventListener(
    "click",
    (e) => {
      const target = /** @type {any} */ (e.target);
      const el = target && target.closest ? target.closest("[data-action]") : null;
      if (!el) return;
      let done = false;
      try {
        done = press(el);
      } catch (err) {
        ctx.log.warn(`${el.dataset.action}: left to the game:`, (err && /** @type {any} */ (err).message) || err);
      }
      if (done) e.stopPropagation();
    },
    true
  );
};

module.exports.quickOpen = quickOpen;
