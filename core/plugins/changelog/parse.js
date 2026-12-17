// @ts-check
"use strict";

/**
 * The update logs, read from BoostHub's own CHANGELOG.md and FEATURES.md (the same files the repository and the
 * release ZIP carry), into plain data for the window:
 *
 *   versions  every released version: { version, title, date, groups: [{ head, items: [{ text, sub: [text] }] }] }
 *   progress  what is built and not released yet ("In Progress" entries without "released in"): { title, status, items }
 *   planned   the plans: { head, items: [text] }
 *   features  the feature list: { head, career, items: [{ mark: "done"|"progress"|"planned", career, text }] }
 *
 * Texts keep their light markdown (**bold**, `code`, [link](url)); the window draws it safely.
 */

/** "- text" and "  - sub" lines under a heading into items */
function bullets(lines) {
  const items = [];
  for (const raw of lines) {
    const m = /^(\s*)- (.+)$/.exec(raw);
    if (!m) continue;
    if (m[1].length >= 2 && items.length) items[items.length - 1].sub.push(m[2].trim());
    else items.push({ text: m[2].trim(), sub: [] });
  }
  return items;
}

/** a "## " section's lines, by its heading */
function sections(text) {
  const out = [];
  let cur = null;
  for (const line of String(text || "").replace(/\r\n/g, "\n").split("\n")) {
    const h = /^## (.+)$/.exec(line);
    if (h) {
      cur = { head: h[1].trim(), lines: [] };
      out.push(cur);
    } else if (cur) cur.lines.push(line);
  }
  return out;
}

function changelog(text) {
  const versions = [];
  const progress = [];
  const planned = [];
  for (const s of sections(text)) {
    const v = /^\[([^\]]+)\]\s*[–-]\s*(.+?)\s*(?:\(([^)]*)\))?\s*$/.exec(s.head);
    if (v) {
      // groups: "### Fixed" headings split the items; lines before the first heading are the main group
      const groups = [];
      let g = { head: "", lines: [] };
      groups.push(g);
      for (const line of s.lines) {
        const h3 = /^### (.+)$/.exec(line);
        if (h3) {
          g = { head: h3[1].trim(), lines: [] };
          groups.push(g);
        } else g.lines.push(line);
      }
      const date = v[3] && /^\d{4}-\d{2}-\d{2}$/.test(v[3]) ? v[3] : null;
      versions.push({
        version: v[1].trim(),
        title: date || !v[3] ? v[2].trim() : `${v[2].trim()} (${v[3]})`,
        date,
        groups: groups.map((x) => ({ head: x.head, items: bullets(x.lines) })).filter((x) => x.items.length),
      });
      continue;
    }
    if (/In Progress/i.test(s.head)) {
      let e = null;
      for (const line of s.lines) {
        const t = /^\*\*(.+?)\*\*\s*(?:\*\((.+)\)\*)?\s*$/.exec(line);
        if (t) {
          e = { title: t[1].trim(), status: (t[2] || "").trim(), lines: [] };
          progress.push(e);
        } else if (e) e.lines.push(line);
      }
      continue;
    }
    if (/Planned/i.test(s.head)) {
      let e = null;
      for (const line of s.lines) {
        const t = /^\*\*(.+?)\*\*\s*$/.exec(line);
        if (t) {
          e = { head: t[1].trim(), lines: [] };
          planned.push(e);
        } else if (e) e.lines.push(line);
      }
    }
  }
  return {
    versions,
    // only what is not out yet (the older entries are in their versions; what still needs testing in Rocket League
    // is marked in the feature list)
    progress: progress
      .filter((e) => /not released/i.test(e.status))
      .map((e) => ({ title: e.title, status: e.status, items: bullets(e.lines) })),
    planned: planned.map((e) => ({ head: e.head, items: bullets(e.lines).map((i) => i.text) })).filter((e) => e.items.length),
  };
}

const MARKS = { "✅": "done", "🛠️": "progress", "🛠": "progress", "📋": "planned" };
const CAREERS = { "👤": "player", "🧠": "manager" };

function features(text) {
  const out = [];
  for (const s of sections(text)) {
    // "🧩 Platform & Installation", "❤️ Player Life 👤": the icon, the name, a career mark
    const m = /^(\S+)\s+(.+?)(?:\s+(👤|🧠))?$/.exec(s.head);
    if (!m) continue;
    const items = [];
    for (const it of bullets(s.lines)) {
      let txt = it.text;
      let mark = null;
      for (const [k, v] of Object.entries(MARKS)) {
        if (txt.startsWith(k)) {
          mark = v;
          txt = txt.slice(k.length).replace(/^️/, "").trim();
          break;
        }
      }
      if (!mark) continue;
      let career = m[3] ? CAREERS[m[3]] : "";
      for (const [k, v] of Object.entries(CAREERS)) {
        if (txt.startsWith(k)) {
          career = v;
          txt = txt.slice(k.length).trim();
        }
      }
      items.push({ mark, career, text: txt, sub: it.sub });
    }
    if (items.length) out.push({ icon: m[1], head: m[2].trim(), career: m[3] ? CAREERS[m[3]] : "", items });
  }
  return out;
}

/** the "Inspiration & Thanks" list of FEATURES.md: [{ text, sub }] */
function thanks(text) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  const at = lines.findIndex((l) => /^#{2,3} .*Inspiration/i.test(l));
  if (at < 0) return [];
  const end = lines.findIndex((l, i) => i > at && /^#{1,3} |^---/.test(l));
  return bullets(lines.slice(at + 1, end < 0 ? undefined : end));
}

module.exports = { changelog, features, thanks, bullets, sections };
