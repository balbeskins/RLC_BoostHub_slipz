"use strict";

/**
 * Adds translated texts to a built-in language pack (core/plugins/lang-<code>/<code>.json).
 *
 *   node scripts/lang-merge.js <code> <folder with <code>-game-*.json and <code>-core-*.json>
 *
 * Each file maps English to the translation. A line is taken only when it keeps the English text's {placeholders},
 * HTML tags and line breaks; the others are listed and stay English. Lines already in the pack are replaced.
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const ph = (s) => (s.match(/\{[A-Za-z0-9_]+\}/g) || []).sort().join(",");
const tags = (s) => (s.match(/<\/?[a-z][^>]*>/gi) || []).length;
const lines = (s) => (s.match(/\n/g) || []).length;

/** is a translation usable for this English text */
function fits(en, tr) {
  return typeof tr === "string" && !!tr.trim() && ph(en) === ph(tr) && tags(en) === tags(tr) && lines(en) === lines(tr);
}

function merge(code, dir) {
  const file = path.join(ROOT, "core", "plugins", `lang-${code}`, `${code}.json`);
  const pack = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : { game: {}, core: {} };
  pack.game = pack.game || {};
  pack.core = pack.core || {};
  const refused = [];
  let added = 0;
  for (const f of fs.readdirSync(dir).sort()) {
    const m = new RegExp(`^${code}-(game|core)-\\d+\\.json$`).exec(f);
    if (!m) continue;
    const part = m[1];
    const map = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    for (const [en, tr] of Object.entries(map)) {
      if (!fits(en, tr)) {
        refused.push(`${f}: ${JSON.stringify(en).slice(0, 80)}`);
        continue;
      }
      pack[part][en] = tr;
      added++;
    }
  }
  const sorted = (o) => Object.fromEntries(Object.keys(o).sort().map((k) => [k, o[k]]));
  fs.writeFileSync(file, JSON.stringify({ game: sorted(pack.game), core: sorted(pack.core) }, null, 1) + "\n");
  return { file, added, game: Object.keys(pack.game).length, core: Object.keys(pack.core).length, refused };
}

if (require.main === module) {
  const [code, dir] = process.argv.slice(2);
  if (!code || !dir) {
    console.error("usage: node scripts/lang-merge.js <code> <folder>");
    process.exit(1);
  }
  const r = merge(code, dir);
  console.log(`${code}: ${r.added} lines taken; the pack has ${r.game} game and ${r.core} BoostHub texts (${r.file})`);
  if (r.refused.length) console.log(`${r.refused.length} left English (placeholders, tags or line breaks differ):\n  ${r.refused.slice(0, 30).join("\n  ")}`);
}

module.exports = { merge, fits };
