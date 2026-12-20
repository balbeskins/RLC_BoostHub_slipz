// @ts-check
"use strict";

/**
 * Friends & messages: the game's own chats (coach, agent, the creators' DMs on Y) read and answered in the panel.
 * Loaded in the main process (require) and in the game window before ui.js (ctx.socialGameChat); tested in
 * test/social.test.js.
 *
 * The game's data stays the only copy: these helpers read its messages as they are, write a new one in the shape
 * the game's own messages have, and lift the game's own answer buttons out of the HTML of its chat, so the panel
 * sends exactly what the game's chat would send. Nothing here knows more of the game than the field names the
 * game's data shows; whatever does not fit is left alone (the panel then offers the game's own chat).
 */

/** the field that says who wrote a message, the field with its text, the field with its day */
const SIDE_KEYS = ["from", "by", "who", "sender", "author"];
const TEXT_KEYS = ["text", "body", "msg", "message", "t"];
const DATE_KEYS = ["date", "day"];
/** values of the side field that mean the user */
const ME = ["me", "user", "you", "player", "self", "mine", "out"];
/** values of the side field that mean neither of the two (a note of the game) */
const NOTE = ["note", "system", "sys", "info"];

const isObj = (/** @type {any} */ x) => !!x && typeof x === "object" && !Array.isArray(x);
const firstKey = (/** @type {any} */ m, /** @type {string[]} */ keys) => (isObj(m) ? keys.find((k) => typeof m[k] === "string") || null : null);

/** who wrote a message of the game: "me", "them" or "note" @param {any} m */
function sideOf(m) {
  if (!isObj(m)) return "them";
  if (m.mine === true || m.fromMe === true || m.me === true) return "me";
  const k = firstKey(m, SIDE_KEYS);
  if (k) {
    const v = String(m[k]).toLowerCase();
    if (ME.includes(v)) return "me";
    if (NOTE.includes(v)) return "note";
  }
  return "them";
}

/** the text of a message of the game @param {any} m */
function textOf(m) {
  if (typeof m === "string") return m;
  const k = firstKey(m, TEXT_KEYS);
  return k ? String(m[k]) : "";
}

/** the day of a message ("YYYY-MM-DD") or null @param {any} m */
function dateOf(m) {
  const k = firstKey(m, DATE_KEYS);
  const d = k ? String(m[k]) : "";
  return /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : null;
}

/**
 * The messages of a chat of the game, as the panel shows them: { by, text, date, name }. Empty texts are left out.
 * @param {any} list
 */
function normalize(list) {
  /** @type {{ by: string, text: string, date: string|null, name: string|null }[]} */
  const out = [];
  for (const m of Array.isArray(list) ? list : []) {
    const text = textOf(m).trim();
    if (!text) continue;
    out.push({ by: sideOf(m), text, date: dateOf(m), name: isObj(m) && typeof m.name === "string" ? m.name : null });
  }
  return out;
}

/**
 * The game's chat with the coach ("manager": the game calls the club's coach that) or the agent, in either shape
 * the game has: its save (careerChat.threads.manager / .agent) or the window's snapshot (careerChat.manager with
 * its messages, careerChat.agent with agentMessages and agentUnread beside it).
 * @param {any} cc state.careerChat @param {"manager"|"agent"} who
 * @returns {{ thread: any, messages: any[], unread: number, name: string|null, pending: any, holder: any } | null}
 *   holder: the object whose unread counter belongs to this chat when it is not on the thread itself
 */
function careerThread(cc, who) {
  if (!isObj(cc)) return null;
  const th = isObj(cc.threads) && isObj(cc.threads[who]) ? cc.threads[who] : null;
  const flat = isObj(cc[who]) ? cc[who] : null;
  const msgs = th && Array.isArray(th.messages) ? th.messages : flat && Array.isArray(flat.messages) ? flat.messages : who === "agent" && Array.isArray(cc.agentMessages) ? cc.agentMessages : null;
  if (!th && !flat && !msgs) return null;
  const legacy = who === "agent" && cc.agentUnread != null;
  const unread = Number((th && th.unread) || (flat && flat.unread) || (legacy ? cc.agentUnread : 0)) || 0;
  const name = (flat && typeof flat.name === "string" && flat.name) || (th && typeof th.name === "string" && th.name) || null;
  return { thread: th || flat, messages: msgs || [], unread, name, pending: (th && th.pending) || (flat && flat.pending) || null, holder: legacy ? cc : null };
}

/**
 * Mark something of the game read: every unread counter on it goes to 0 (a flag to false). Returns how many were
 * unread. Only its own fields: the messages stay as they are.
 * @param {any} o @param {RegExp} [only] which keys count (default: every key with "unread" in its name)
 */
function markRead(o, only) {
  let n = 0;
  if (!isObj(o)) return 0;
  const re = only || /unread/i;
  for (const k of Object.keys(o)) {
    if (!re.test(k)) continue;
    if (typeof o[k] === "number" && o[k] > 0) {
      n += o[k];
      o[k] = 0;
    } else if (o[k] === true) {
      n++;
      o[k] = false;
    }
  }
  return n;
}

/**
 * A new message in the shape of the chat's own messages: the same side field (with the value the game uses for that
 * side), the same text field, the day when the game's messages carry one, the name when the other side's do.
 * null when the chat has no message to learn the shape from (then nothing is written).
 * @param {any[]} msgs @param {"me"|"them"} by @param {string} text @param {string} date @param {string} [name]
 */
function mirror(msgs, by, text, date, name) {
  const list = (Array.isArray(msgs) ? msgs : []).filter(isObj);
  if (!list.length) return null;
  const same = list.filter((m) => sideOf(m) === by);
  const sample = same[same.length - 1] || list[list.length - 1];
  /** @type {Record<string, any>} */
  const out = {};
  const sk = firstKey(sample, SIDE_KEYS);
  if (sk) {
    if (sideOf(sample) === by) out[sk] = sample[sk];
    else {
      // the value the game uses for this side: from another message of that side, else the plain one
      const other = list.find((m) => sideOf(m) === by && typeof m[sk] === "string");
      if (other) out[sk] = other[sk];
      else if (by === "me") out[sk] = "me";
      else return null; // the other side's word is unknown: better nothing than a message the game cannot place
    }
  }
  for (const b of ["mine", "fromMe", "me"]) if (typeof sample[b] === "boolean") out[b] = by === "me";
  if (!sk && !Object.keys(out).length) return null;
  out[firstKey(sample, TEXT_KEYS) || "text"] = text;
  const dk = firstKey(sample, DATE_KEYS);
  if (dk) out[dk] = date;
  if (by === "them" && name && typeof sample.name === "string") out.name = name;
  return out;
}

// ------------------------------------------------------------------ the game's answer buttons

const ENT = /** @type {Record<string, string>} */ ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " });
const decode = (/** @type {string} */ s) =>
  String(s).replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => (e[0] === "#" ? String.fromCodePoint(e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] != null ? ENT[e.toLowerCase()] : m));
const plain = (/** @type {string} */ s) => decode(String(s).replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();

/** @param {string} s the inside of an opening tag */
function attrsOf(s) {
  /** @type {Record<string, string>} */
  const out = {};
  const re = /([^\s=/"'>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let m;
  while ((m = re.exec(s))) out[m[1].toLowerCase()] = decode(m[2] ?? m[3] ?? m[4] ?? "");
  return out;
}
/** the text of the first element with this class inside some HTML, or null */
function partText(/** @type {string} */ inner, /** @type {string} */ cls) {
  const m = new RegExp(`<(\\w+)[^>]*class\\s*=\\s*["'][^"']*\\b${cls}\\b[^"']*["'][^>]*>([\\s\\S]*?)</\\1>`, "i").exec(inner);
  return m ? plain(m[2]) : null;
}

/**
 * The answers the game's chat offers, from the HTML the game draws for it: its `.pc-opt` buttons (what the user
 * can say) and the buttons of a question he waits for (data-ask). Each keeps every attribute the game's own click
 * handling reads (data-action, data-msg, data-ask ...), so pressing a copy of it does what the game's button does.
 * @param {string} html
 * @returns {{ label: string, hint: string, attrs: Record<string, string>, disabled: boolean }[]}
 */
function optionsFromHtml(html) {
  const out = [];
  if (typeof html !== "string" || !html) return out;
  const re = /<button\b([^>]*)>([\s\S]*?)<\/button>/gi;
  let m;
  while ((m = re.exec(html))) {
    const a = attrsOf(m[1]);
    const cls = ` ${a.class || ""} `;
    const answer = / pc-opt /.test(cls) || a["data-ask"] != null || a["data-msg"] != null;
    if (!answer || (!a["data-action"] && !Object.keys(a).some((k) => k.startsWith("data-") && k !== "data-focus-key" && k !== "data-cat"))) continue;
    const label = partText(m[2], "pc-opt-label") || plain(m[2]);
    if (!label) continue;
    /** @type {Record<string, string>} */
    const attrs = {};
    for (const [k, v] of Object.entries(a)) if (k !== "style" && k !== "disabled" && k !== "type" && k !== "data-focus-key" && k !== "id") attrs[k] = v;
    out.push({ label, hint: partText(m[2], "pc-opt-detail") || "", attrs, disabled: a.disabled != null });
  }
  return out;
}

module.exports = { sideOf, textOf, dateOf, normalize, careerThread, markRead, mirror, optionsFromHtml, attrsOf };
// in the game window the files of a plugin share its ctx (there is no require there): ui.js finds this module there
// @ts-ignore
if (typeof ctx === "object" && ctx) ctx.socialGameChat = module.exports;
