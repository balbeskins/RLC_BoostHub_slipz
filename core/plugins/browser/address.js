"use strict";

/**
 * The browser's addresses and its way back. Pure (tested in test/browser.test.js): what stands in the address bar for
 * a page, what a typed address means, and the back/forward list every tab has of its own.
 */

/** the tabs in their order, with the hosts they answer to */
const TABS = [
  { id: "y", name: "Y", host: "y.boost", hosts: ["y.boost", "y.com", "y", "x.com", "twitter.com"] },
  { id: "youtube", name: "YouTube", host: "yt.boost", hosts: ["yt.boost", "youtube.com", "youtube", "yt", "youtu.be"] },
  { id: "twitch", name: "Twitch", host: "twitch.tv", hosts: ["twitch.tv", "twitch", "tw"] },
  { id: "discord", name: "Discord", host: "discord.gg", hosts: ["discord.gg", "discord.com", "discord", "boostcord.app", "boostcord"] },
  { id: "chats", name: "Chats", host: "chats.boost", hosts: ["chats.boost", "chats", "inbox"] },
];
const tabOf = (/** @type {string} */ id) => TABS.find((t) => t.id === id) || TABS[0];
const slug = (/** @type {any} */ x) =>
  String(x == null ? "" : x)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-|-$/g, "");

/** the address of a page: { tab, page, params } @param {any} at @param {{ handle?: string }} [me] */
function urlOf(at, me = {}) {
  const t = tabOf(at && at.tab);
  const p = (at && at.params) || {};
  const page = (at && at.page) || "";
  const handle = slug(me.handle).replace(/-/g, "") || "me";
  if (t.id === "y") return `${t.host}/${page || "home"}`;
  if (t.id === "youtube") {
    if (page === "video") return `${t.host}/watch?v=${p.id}`;
    if (page === "ranking") return `${t.host}/channels`;
    if (page === "upload" || page === "collab") return `${t.host}/${page}`;
    return `${t.host}/@${handle}`;
  }
  if (t.id === "twitch") return page === "stream" ? `${t.host}/live` : page === "golive" ? `${t.host}/golive` : page === "ranking" ? `${t.host}/directory` : `${t.host}/${handle}`;
  if (t.id === "discord") return page ? `${t.host}/${page}` : `${t.host}/road-to-pro`;
  return page === "dm" ? `${t.host}/channels/${p.group || "all"}/${slug(p.name) || p.key}` : `${t.host}/channels${page && page !== "all" ? "/" + page : ""}`;
}

/** what a typed address or words mean: { tab, page?, params?, find? }; null for nothing @param {string} text @param {string} here the tab that is open */
function parse(text, here) {
  const raw = String(text || "").trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "");
  if (!raw) return null;
  const cut = raw.search(/[/?\s]/);
  const host = (cut < 0 ? raw : raw.slice(0, cut)).toLowerCase();
  const tab = TABS.find((t) => t.hosts.includes(host));
  if (!tab) return { tab: here, find: raw };
  const rest = cut < 0 ? "" : raw.slice(cut + (raw[cut] === "/" ? 1 : 0)).trim();
  const path = rest.replace(/\/+$/, "");
  if (!path) return { tab: tab.id, page: "" };
  if (tab.id === "y") return { tab: "y", page: /^(home|notifications|profile)$/i.test(path) ? path.toLowerCase() : "", ...(/^(home|notifications|profile)$/i.test(path) ? null : { find: path }) };
  if (tab.id === "youtube") {
    const v = /^watch\?v=(\d+)$/i.exec(path);
    if (v) return { tab: tab.id, page: "video", params: { id: Number(v[1]) } };
    if (/^(upload|collab)$/i.test(path)) return { tab: tab.id, page: path.toLowerCase() };
    if (/^channels$/i.test(path)) return { tab: tab.id, page: "ranking" };
    return path.startsWith("@") ? { tab: tab.id, page: "" } : { tab: tab.id, find: path };
  }
  if (tab.id === "twitch") return { tab: tab.id, page: /^live$/i.test(path) ? "stream" : /^golive$/i.test(path) ? "golive" : /^directory$/i.test(path) ? "ranking" : "" };
  const m = /^channels(?:\/([^/]+))?(?:\/(.+))?$/i.exec(path);
  if (!m) return { tab: tab.id, find: path };
  return m[2] ? { tab: tab.id, page: m[1], find: m[2].replace(/-/g, " ") } : { tab: tab.id, page: (m[1] || "").toLowerCase() };
}

/** back and forward of one tab @param {any} first the page it begins on */
function trail(first) {
  let list = [first];
  let at = 0;
  const same = (/** @type {any} */ a, /** @type {any} */ b) => JSON.stringify([a.page || "", a.params || {}]) === JSON.stringify([b.page || "", b.params || {}]);
  return {
    now: () => list[at],
    /** a new page: what lay ahead is gone; the same page again is no step */
    go(/** @type {any} */ to) {
      if (same(list[at], to)) return false;
      list = [...list.slice(0, at + 1), to].slice(-40);
      at = list.length - 1;
      return true;
    },
    /** the page became another one by itself (a stream that ended): no step back to what is gone */
    put: (/** @type {any} */ to) => void (list[at] = to),
    canBack: () => at > 0,
    canForward: () => at < list.length - 1,
    back: () => (at > 0 ? list[--at] : null),
    forward: () => (at < list.length - 1 ? list[++at] : null),
  };
}

module.exports = { TABS, tabOf, urlOf, parse, trail, slug };

if (typeof ctx === "object" && ctx) ctx.browserAddress = module.exports; // for ui.js, in the window
