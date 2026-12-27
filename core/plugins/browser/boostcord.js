"use strict";

/**
 * Boostcord: every conversation of the career in one place, laid out like a chat app. On the left the groups (coach
 * and agent, staff, team-mates, rivals, creators, friends), next to them the people of the group, then the
 * conversation. What is said, by whom and what can be answered comes from the plugin social (RLC.social): the side
 * panel shows the same chats, nothing is kept twice.
 */

const L = (de, en) => ({ de, en });
const GROUPS = [
  { id: "all", icon: "inbox", title: L("Alle Nachrichten", "All messages") },
  { id: "invites", icon: "calendar", title: L("Einladungen", "Invites") },
  { id: "club", icon: "briefcase", title: L("Coach & Agent", "Coach & agent") },
  { id: "staff", icon: "users", title: L("Staff", "Staff") },
  { id: "team", icon: "car", title: L("Mitspieler", "Team-mates") },
  { id: "rivals", icon: "target", title: L("Rivalen", "Rivals") },
  { id: "creators", icon: "star", title: L("Creator", "Creators") },
  { id: "friends", icon: "user", title: L("Freunde", "Friends") },
];

/** the people of a group ("all": everybody): unread first, then the newest message, then whoever has not written yet */
function inGroup(rows, id) {
  const list = (rows || []).filter((r) => id === "all" || r.group === id);
  return list.slice().sort((a, b) => (b.unread ? 1 : 0) - (a.unread ? 1 : 0) || String(b.date || (b.last ? "0" : "")).localeCompare(String(a.date || (a.last ? "0" : ""))) || String(a.name).localeCompare(String(b.name)));
}

/**
 * @param {any} ctx @param {{ onGo: (page: string, params?: any) => void }} o
 */
function createBoostcord(ctx, o) {
  const { h } = ctx.dom;
  const t = ctx.t;
  let rows = [];
  let at = { page: "all", params: /** @type {any} */ ({}) };
  let asked = 0;
  const rail = h("nav", { class: "bc-rail", "aria-label": "Boostcord" });
  const list = h("div", { class: "bc-list" });
  // (the conversation's own scroller is found by this class: social/ui.js keeps the latest message in view)
  const talk = h("div", { class: "bc-talk rlc-side-body" });
  const root = h("div", { class: "bc" }, rail, list, talk);
  const social = () => (typeof RLC !== "undefined" && RLC.social) || null;
  const unread = (id) => (id === "invites" ? (social() ? social().open() : 0) : rows.filter((r) => id === "all" || r.group === id).reduce((n, r) => n + (r.unread || 0), 0));
  const badge = (n) => (n ? h("em", { class: "bb-badge" }, n > 99 ? "99+" : String(n)) : null);

  // drawn anew only when something changed: a click that is held just then would be lost
  const drawn = { rail: "", list: "" };
  function drawRail() {
    const sig = JSON.stringify([at.page === "dm" ? at.params.group : at.page, GROUPS.map((g) => [rows.some((r) => r.group === g.id), unread(g.id)]), ctx.i18n ? ctx.i18n.language() : ""]);
    if (sig === drawn.rail) return;
    drawn.rail = sig;
    ctx.dom.keepFocus(rail, () =>
      rail.replaceChildren(
        h("div", { class: "bc-brand" }, h("span", { class: "bb-fav boostcord", "aria-hidden": "true" }), h("b", null, "Boostcord")),
        ...GROUPS.filter((g) => ["all", "invites"].includes(g.id) || rows.some((r) => r.group === g.id)).map((g) =>
          h("button", { class: ["bc-g", (at.page === "dm" ? at.params.group : at.page) === g.id && "on"], "data-focus-key": "bc/g/" + g.id, onclick: () => o.onGo(g.id === "all" ? "" : g.id) }, ctx.icon(g.icon, 20), h("span", null, t(g.title)), badge(unread(g.id)))
        )
      )
    );
  }
  function drawList() {
    const group = at.page === "dm" ? at.params.group : at.page;
    const shown = inGroup(rows, group);
    const sig = JSON.stringify([group, at.page, at.params.key, shown.map((r) => [r.key, r.name, r.role, r.last, r.sub, r.unread]), ctx.i18n ? ctx.i18n.language() : ""]);
    if (sig === drawn.list) return;
    drawn.list = sig;
    ctx.dom.keepFocus(list, () =>
      list.replaceChildren(
        ...(group === "invites"
          ? []
          : shown.length
            ? shown.map((r) =>
                h(
                  "button",
                  { class: ["bc-p", at.page === "dm" && at.params.key === r.key && "on", r.unread && "new"], "data-focus-key": "bc/p/" + r.key, "data-focus-default": at.page === "dm" && at.params.key === r.key ? "" : null, onclick: () => o.onGo("dm", { group, key: r.key, name: r.name }) },
                  r.face(),
                  h("span", { class: "bc-pt" }, h("b", null, r.name, r.role ? h("small", null, r.role) : null), h("span", null, r.last ? r.last : r.sub || "")),
                  badge(r.unread)
                )
              )
            : [h("p", { class: "bc-none" }, t(L("Noch niemand hier.", "Nobody here yet.")))])
      )
    );
    root.classList.toggle("wide", group === "invites");
  }
  /** the same interface the side panel gives a conversation (shell.js) */
  const api = {
    refresh: () => (drawTalk(), void load()),
    onBack: () => () => {},
    /** somebody was picked inside a page (the invites): their conversation */
    open() {
      const key = social() && social().at ? social().at() : null;
      const row = key && rows.find((r) => r.key === key);
      if (row && !(at.page === "dm" && at.params.key === key)) return o.onGo("dm", { group: row.group, key, name: row.name });
      drawTalk();
    },
    close: () => {},
    /** the chats are drawn here, not in the side panel */
    live: () => root.isConnected && !!root.closest(".on"),
    /** the conversation that was opened here, and what stands there when it cannot be read any more */
    opened: null,
    gone: () => talk.replaceChildren(h("p", { class: "bc-none" }, t(L("Dieses Gespräch gibt es nicht mehr.", "This conversation is gone.")))),
  };
  function drawTalk(again) {
    const s = social();
    if (!s) return talk.replaceChildren(h("p", { class: "bc-none" }, t(L("Die Nachrichten sind ausgeschaltet (Plugins: Freunde & Nachrichten).", "Messages are switched off (Plugins: Friends & messages)."))));
    if (at.page === "invites") return s.invites(talk, api);
    const row = at.page === "dm" ? rows.find((r) => r.key === at.params.key) : null;
    if (!row) return talk.replaceChildren(h("div", { class: "bc-hello" }, h("span", { class: "bb-fav boostcord big", "aria-hidden": "true" }), h("b", null, t(L("Wähl ein Gespräch", "Pick a conversation"))), h("p", null, t(L("Coach, Agent, Staff, Mitspieler, Rivalen und Creator schreiben dir alle hier.", "Coach, agent, staff, team-mates, rivals and creators all write to you here.")))));
    s.draw(talk, row, api, again === true);
  }
  async function load() {
    const s = social();
    if (!s) return;
    const n = ++asked;
    const got = await s.rows().catch((e) => (ctx.log.warn("the conversations could not be read:", e), null));
    if (n !== asked || !got) return;
    const first = !rows.length;
    const open = () => (at.page === "dm" ? rows.find((r) => r.key === at.params.key) : null);
    const lastOf = (r) => (r ? JSON.stringify([r.last, r.date]) : "");
    const had = open();
    const before = lastOf(had);
    rows = got;
    drawRail();
    drawList();
    if (first || (at.page === "dm" && !had)) drawTalk();
    else if (had && open() && lastOf(open()) !== before) drawTalk(true); // a new line in the open conversation
  }
  return {
    root,
    unread: () => unread("all") + unread("invites"),
    load,
    show(page, params) {
      at = { page: page || "all", params: params || {} };
      api.opened = null;
      drawRail();
      drawList();
      drawTalk();
      void load();
    },
    /** the conversation whose name fits best @param {string} words */
    find(words) {
      const w = String(words).toLowerCase();
      const r = rows.find((x) => x.name.toLowerCase() === w) || rows.find((x) => x.name.toLowerCase().includes(w));
      return r ? { page: "dm", params: { group: r.group, key: r.key, name: r.name } } : null;
    },
  };
}

module.exports = { createBoostcord, inGroup, GROUPS };

if (typeof ctx === "object" && ctx) ctx.browserBoostcord = module.exports; // for ui.js, in the window
