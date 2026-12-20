// @ts-check
"use strict";

/**
 * Friends & messages: who belongs in the game's chat list (office → Chats) besides coach and agent. Loaded in
 * the game window before ui.js (it finds this module as ctx.socialContacts) and tested in test/social.test.js.
 */
/** the own staff's role (plugin player-staff) → the role key of the chat list (career-ui chat.js ROLES) */
const STAFF_ROLE = { coach: "personal_coach", mental: "mental_coach", physio: "physio", analyst: "analyst", social: "social_media" };
/** a person's group → the role key of the chat list */
const GROUP_ROLE = { party: "friend", friends: "friend", team: "teammate", rivals: "rival", known: "player" };

/**
 * Everyone the game's own chat list (office → Chats) leaves out, in the order they are listed there: the own
 * staff and the creators first, then every player conversation (newest first), then the party and the friends
 * without one. Nothing new: the staff come from player-staff, the creators from the game's Y, the players from
 * this plugin's conversations and groups (ctx.career relations, ranked). Coach and agent are the game's rows.
 * @param {{ staff?: any[], creators?: any[], threads?: any[], people?: Record<string, any[]> }} src
 */
function chatContacts(src) {
  const s = src || {};
  const groupOf = new Map();
  for (const g of ["party", "friends", "team", "rivals", "known"]) for (const p of (s.people && s.people[g]) || []) if (p && p.id != null && !groupOf.has(Number(p.id))) groupOf.set(Number(p.id), g);
  /** @type {any[]} */
  const out = [];
  for (const p of s.staff || []) {
    if (!p || !p.role || !p.name) continue;
    out.push({ kind: "staff", key: "staff/" + p.role, staff: String(p.role), role: STAFF_ROLE[p.role] || null, name: String(p.name), unread: Number(p.unread) || 0, last: p.last || null });
  }
  for (const c of s.creators || []) {
    if (!c || c.cid == null) continue;
    out.push({ kind: "creator", key: "creator/" + c.cid, cid: c.cid, role: "creator", name: String(c.name || "Creator"), unread: Number(c.unread) || 0, last: c.last || null });
  }
  const seen = new Set();
  for (const th of s.threads || []) {
    if (!th || th.pid == null || seen.has(Number(th.pid))) continue;
    seen.add(Number(th.pid));
    const g = groupOf.get(Number(th.pid));
    const prev = th.preview && th.preview.text ? th.preview : null;
    out.push({ kind: "player", key: "p/" + th.pid, pid: Number(th.pid), role: GROUP_ROLE[g || "known"], name: String(th.name || "?"), unread: Number(th.unread) || 0, last: prev ? prev.text : null, mine: !!(prev && prev.by === "me"), day: th.day || "", open: !!th.open });
  }
  for (const g of ["party", "friends"]) {
    for (const p of (s.people && s.people[g]) || []) {
      if (!p || p.id == null || seen.has(Number(p.id))) continue;
      seen.add(Number(p.id));
      out.push({ kind: "player", key: "p/" + p.id, pid: Number(p.id), role: "friend", name: String(p.name || "?"), unread: Number(p.unread) || 0, last: null, status: p.status || null, day: "" });
    }
  }
  return out;
}

/**
 * The Messages tab of the panel: every conversation in one list, newest first. Players carry their sort key
 * (thread.last: "YYYY-MM-DD:seq"); staff, coach, agent and creators carry the day of their last message when the
 * game gives one. A conversation without a day goes to the top while it has something unread (it is new) and to
 * the bottom when it is read. On the same moment: unread first.
 * @param {{ staff?: any[], threads?: any[], today?: string }} src
 * @returns {any[]} rows { kind: "staff"|"player", when, unread, row }
 */
function messageList(src) {
  const s = src || {};
  const today = String(s.today || "");
  /** @type {any[]} */
  const out = [];
  for (const r of s.staff || []) {
    if (!r) continue;
    const unread = Number(r.unread) || 0;
    const when = r.date ? String(r.date) : unread ? today + ":~" : "";
    out.push({ kind: "staff", when, unread, row: r });
  }
  for (const th of s.threads || []) {
    if (!th || th.pid == null) continue;
    out.push({ kind: "player", when: String(th.last || ""), unread: Number(th.unread) || 0, row: th });
  }
  return out
    .map((x, i) => ({ x, i }))
    // plain comparison, not localeCompare: "~" (unread, no day) must sort after the digits of a sequence number
    .sort((a, b) => (a.x.when < b.x.when ? 1 : a.x.when > b.x.when ? -1 : 0) || b.x.unread - a.x.unread || a.i - b.i)
    .map((y) => y.x);
}

/**
 * What the Messages tab draws, top to bottom: every conversation (messageList, newest first), then the extra row
 * (e.g. "Your own staff": nobody hired yet), and only after all rows one small line: "loading" while the player
 * conversations are not there yet, else "hint" when there is no conversation with a player. Nothing splits the
 * list.
 * @param {{ staff?: any[], threads?: any[], today?: string, extra?: any, loading?: boolean }} src
 * @returns {any[]} blocks { kind: "staff"|"player"|"hint"|"loading", row? }
 */
function messageBlocks(src) {
  const s = src || {};
  const out = messageList(s);
  if (s.extra) out.push({ kind: "staff", when: "", unread: 0, row: s.extra });
  if (s.loading) out.push({ kind: "loading" });
  else if (!(s.threads || []).some((th) => th && th.pid != null)) out.push({ kind: "hint" });
  return out;
}

module.exports = { STAFF_ROLE, GROUP_ROLE, chatContacts, messageList, messageBlocks };
// in the game window the files of a plugin share its ctx (there is no require there): ui.js finds this module there
// @ts-ignore
if (typeof ctx === "object" && ctx) ctx.socialContacts = module.exports;
