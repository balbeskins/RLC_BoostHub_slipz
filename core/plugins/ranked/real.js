"use strict";

/**
 * Real players from a real leaderboard: the user copies a leaderboard (from a tracker site in his browser) and
 * pastes it into the Ranked page. Nothing is fetched: what was pasted is read here, line by line.
 *
 * What a copied leaderboard looks like differs by site and browser: one line per row with tabs ("1\tnass\tSteam\t
 * 1,808"), with spaces ("1 nass Steam 1808"), or one cell per line ("1" / "nass" / "1,836"). So the lines are
 * gathered until one of them holds a believable MMR; the name is the last piece of text in front of it that is
 * not a rank, a platform or a number.
 */

/** platforms and words of the table that are never a name */
const NOISE = /^(#|rank|player|players|name|mmr|rating|platform|games|matches|played|wins?|losses|steam|epic( games)?|epic games store|playstation|psn|ps4|ps5|xbox|xbox one|xbox series [xs]|xbl|switch|nintendo( switch)?|supersonic legend|ssl|grand champion( i{1,3})?|division|div\.? ?[iv]+|-|–|—|\|)$/i;
/** a number: 1808, 1,808, 1'808, 1.808, 1 808 (thin spaces too) */
const NUMBER = /(?<![\p{L}\p{N}_.,'’])(\d{1,2}(?:[,.'’   ]\d{3})|\d{3,4})(?![\p{L}\p{N}_%]|[.,]\d)/gu;
const MAX_NAME = 24;
const MAX_ROWS = 250;

const toNumber = (s) => Number(String(s).replace(/[^\d]/g, ""));

/** a name as it is shown: no control characters, no "|" (the save uses it), not too long */
function cleanName(s) {
  return String(s || "")
    .replace(/[\u0000-\u001f\u007f|]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME)
    .trim();
}

/** the key two spellings of one name share ("Vatira." and "vatira") */
function nameKey(s) {
  return String(s || "")
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/** the name in a piece of text in front of the MMR: its last part that is not noise */
function nameIn(before) {
  const parts = String(before)
    .split(/\t|\s{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    let p = parts[i];
    // "1 nass Steam": the rank in front and the platform behind go
    p = p.replace(/^#?\d{1,5}[.)]?\s+(?=\S)/, "");
    let words = p.split(" ");
    while (words.length > 1 && NOISE.test(words[words.length - 1])) words.pop();
    while (words.length > 1 && NOISE.test(words.slice(-2).join(" "))) words = words.slice(0, -2);
    p = words.join(" ").trim();
    if (!p || NOISE.test(p) || /^[#\d.,'’\s%]+$/.test(p)) continue;
    return cleanName(p);
  }
  return "";
}

/** one row of text -> { name, mmr } or null */
function readRow(text, lo, hi) {
  const nums = [];
  NUMBER.lastIndex = 0;
  let m;
  while ((m = NUMBER.exec(text))) nums.push({ at: m.index, end: m.index + m[0].length, value: toNumber(m[1]) });
  // the first believable MMR with a name in front of it (a number with nothing in front is the rank)
  for (const n of nums) {
    if (n.value < lo || n.value > hi) continue;
    const name = nameIn(text.slice(0, n.at));
    if (name) return { name, mmr: n.value };
  }
  // or the name behind it ("1808 nass")
  for (let i = 0; i < nums.length; i++) {
    const n = nums[i];
    if (n.value < lo || n.value > hi) continue;
    const next = nums[i + 1] ? nums[i + 1].at : text.length;
    const after = nameIn(text.slice(n.end, next));
    if (after) return { name: after, mmr: n.value };
  }
  return null;
}

/**
 * Read a pasted leaderboard. Returns [{ name, mmr }] (the highest MMR first, each name once, at most 250).
 * opts: { min, max } the believable MMR (default 600 .. 3600).
 */
function parseBoard(text, opts = {}) {
  const lo = Number(opts.min) || 600;
  const hi = Number(opts.max) || 3600;
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((s) => s.replace(/\s+$/, ""))
    .filter((s) => s.trim());
  const out = [];
  const seen = new Set();
  let buf = [];
  for (const line of lines) {
    buf.push(line.trim());
    const row = readRow(buf.join("\t"), lo, hi);
    if (row) {
      const k = nameKey(row.name);
      if (k && !seen.has(k)) {
        seen.add(k);
        out.push(row);
      }
      buf = [];
    } else if (buf.length > 5) buf.shift();
    if (out.length >= MAX_ROWS) break;
  }
  return out.sort((a, b) => b.mmr - a.mmr);
}

module.exports = { parseBoard, nameKey, cleanName, MAX_ROWS };
