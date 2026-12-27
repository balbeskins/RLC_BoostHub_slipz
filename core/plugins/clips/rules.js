"use strict";

/**
 * Clips (issue 108): what becomes a clip, how good it is, what a montage takes, how it is recorded on which PC, and what
 * is deleted when the folder is full. Pure functions.
 */

const L = (de, en) => ({ de, en });
const num = (x) => (Number.isFinite(Number(x)) ? Number(x) : 0);

/** seconds before and after a moment (a goal's celebration belongs to it) */
const WINDOW = { goal: [8, 4], save: [5, 3], demo: [4, 3] };
/** two moments this close belong into one clip */
const JOIN_S = 3;
const NAMES = { goal: L("Tor", "Goal"), save: L("Parade", "Save"), demo: L("Zerstörung", "Demolition") };

/** the kind of a match event for a clip, or null */
const kindOf = (type) => (type === "goal" ? "goal" : type === "save" || type === "epic-save" ? "save" : type === "demo" ? "demo" : null);

/**
 * Does this event become a clip? which: "mine" (the user's own plays), "team" (his team's), "all" (goals against too).
 * @returns {{ kind: string, before: number, after: number, q: number } | null}
 */
function wanted(ev, which, isMine) {
  const kind = kindOf(ev && ev.type);
  if (!kind) return null;
  if (which === "mine" ? !(ev.my && isMine(ev.player, ev.you)) : which === "team" ? !ev.my : false) return null;
  // ordinary saves and demolitions only of one's own: there are many of them
  if (ev.type !== "goal" && ev.type !== "epic-save" && !(ev.my && isMine(ev.player, ev.you))) return null;
  const [before, after] = WINDOW[kind];
  const late = ev.type === "goal" && (ev.ot || (ev.left != null && num(ev.left) <= 30));
  const q = ev.type === "goal" ? (ev.ot ? 1 : late ? 0.85 : 0.6) : ev.type === "epic-save" ? 0.75 : kind === "save" ? 0.45 : 0.4;
  return { kind, before, after, q: ev.my ? q : q * 0.7 };
}

/**
 * The clips a list of marks makes: overlapping and near ones become one. marks: [{ at, before, after, kind, q, ... }]
 * by time (ms). -> [{ from, to, marks }]
 */
function join(marks, gap = JOIN_S * 1000) {
  const out = [];
  for (const m of marks.slice().sort((a, b) => a.at - b.at)) {
    const from = m.at - m.before * 1000;
    const to = m.at + m.after * 1000;
    const last = out[out.length - 1];
    if (last && from <= last.to + gap) {
      last.to = Math.max(last.to, to);
      last.from = Math.min(last.from, from);
      last.marks.push(m);
    } else out.push({ from, to, marks: [m] });
  }
  return out;
}

/** the recorded pieces that hold [from, to]: [{ i, in, out }] in seconds of each piece. segments: [{ from, to }] (ms) */
function cut(segments, from, to) {
  const out = [];
  let at = from;
  segments.forEach((s, i) => {
    // two pieces overlap a little where one takes over from the other: the later one starts where the first ends
    const a = Math.max(at, s.from);
    const b = Math.min(to, s.to);
    if (b - a < 100) return;
    out.push({ i, in: Math.round(a - s.from) / 1000, out: Math.round(b - s.from) / 1000 });
    at = b;
  });
  return out;
}

// ------------------------------------------------------------------ quality

const QUALITY = {
  low: { w: 1280, h: 720, fps: 30, mbit: 5 },
  mid: { w: 1920, h: 1080, fps: 30, mbit: 9 },
  high: { w: 1920, h: 1080, fps: 60, mbit: 14 },
};
/** "auto" by the PC: recording takes a part of the graphics card and the processor away from the game */
function qualityFor(setting, pc) {
  if (QUALITY[setting]) return { id: setting, ...QUALITY[setting] };
  const threads = num(pc && pc.threads);
  const gb = num(pc && pc.memGB);
  const id = threads >= 12 && gb >= 15 ? "high" : threads >= 8 && gb >= 11 ? "mid" : "low";
  return { id, ...QUALITY[id] };
}

/** the sizes and picture rates a montage can have; "auto": what the clips and the PC give */
const SIZES = { 720: [1280, 720], 1080: [1920, 1080], 1440: [2560, 1440], 2160: [3840, 2160] };
const RATES = [30, 60];
function montageQuality(o, pc) {
  const auto = qualityFor("auto", pc);
  const size = SIZES[o && o.size] ? Number(o.size) : auto.h;
  const fps = RATES.includes(Number(o && o.fps)) ? Number(o.fps) : auto.fps;
  const [w, h] = SIZES[size];
  // more picture, more data: about 0.1 bit per pixel and picture, between 6 and 60 Mbit
  const mbit = Math.round(Math.min(60, Math.max(6, (w * h * fps * 0.1) / 1e6)));
  return { size, w, h, fps, mbit };
}

// ------------------------------------------------------------------ montages

const MONTAGE = { min: 2, max: 12, titleS: 2.6, endS: 2.2, slow: 0.4, slowFrom: 0.7, slowTo: 0.5, fade: 0.35 };
/** the clips a montage picks by itself: the best, not only goals, in the order they happened */
function pickBest(clips, n = 6) {
  const count = {};
  const scored = clips.map((c) => ({ c, s: num(c.q) + (c.star ? 0.5 : 0) + Math.min(0.2, 0.1 * ((c.kinds || []).length - 1)) })).sort((a, b) => b.s - a.s || b.c.at - a.c.at);
  const out = [];
  while (out.length < Math.min(n, scored.length)) {
    // each further one of the same kind counts a little less: a montage of eight goals is dull
    let best = null;
    for (const x of scored) {
      if (out.includes(x.c)) continue;
      const v = x.s - 0.12 * (count[x.c.kind] || 0);
      if (!best || v > best.v) best = { v, c: x.c };
    }
    out.push(best.c);
    count[best.c.kind] = (count[best.c.kind] || 0) + 1;
  }
  return out.sort((a, b) => a.at - b.at);
}
/** how long a clip takes in a montage (seconds): the slow motion around its moment makes it longer. slow: is it on */
function lengthOf(clip, slow) {
  const dur = num(clip.dur);
  if (!slow) return dur;
  const from = Math.max(0, num(clip.peak) - MONTAGE.slowFrom);
  const to = Math.min(dur, num(clip.peak) + MONTAGE.slowTo);
  return dur + Math.max(0, to - from) * (1 / MONTAGE.slow - 1);
}
const montageLength = (clips, slow) => Math.round(MONTAGE.titleS + MONTAGE.endS + clips.reduce((a, c) => a + lengthOf(c, slow), 0));

// ------------------------------------------------------------------ the folder

/**
 * What goes when the clips take more than `max` bytes: the oldest that nobody marked, in no montage list. The newest three
 * always stay.
 */
function tooMany(clips, max) {
  let sum = clips.reduce((a, c) => a + num(c.bytes), 0);
  const out = [];
  const order = clips.slice().sort((a, b) => a.at - b.at);
  for (const c of order.slice(0, Math.max(0, order.length - 3))) {
    if (sum <= max) break;
    if (c.star) continue;
    out.push(c.id);
    sum -= num(c.bytes);
  }
  return out;
}

/** a file name out of a title: letters, digits, spaces and dashes, never empty, never one Windows keeps for itself */
function fileName(title) {
  const s = String(title || "").normalize("NFC").replace(/[^\p{L}\p{N} _-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60).trim();
  return !s || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s) ? "Montage" : s;
}

const isId = (x) => typeof x === "string" && /^[a-z0-9]{6,32}$/.test(x);

module.exports = { WINDOW, JOIN_S, NAMES, kindOf, wanted, join, cut, QUALITY, qualityFor, SIZES, RATES, montageQuality, MONTAGE, pickBest, lengthOf, montageLength, tooMany, fileName, isId, L };
