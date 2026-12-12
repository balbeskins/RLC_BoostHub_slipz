#!/usr/bin/env node
// @ts-check
"use strict";

/**
 * Makes a new plugin folder from an SDK template:
 *
 *   node scripts/new-plugin.js <id> [--template basic|section] [--name "My Plugin"] [--author you] [--out <folder>]
 *
 *   --template  basic (default): one tab in an existing section; section: a section of its own with two tabs,
 *               sub-tabs, sub-pages and a home card
 *   --out       where the plugin folder is made (default: the current folder). Use
 *               "%USERPROFILE%\Documents\RL Career Core\plugins" to make it right where the game finds it.
 *
 * The id is the folder name and the prefix of every id and text key the template uses. Never change it once
 * people use the plugin: their saves keep its data under that id.
 */

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const TEMPLATES = { basic: "basic-plugin", section: "section-plugin" };
const ID = /^[a-z0-9][a-z0-9.-]{1,63}$/;

/**
 * @param {{ id: string, template?: string, name?: string, author?: string, out?: string }} opts
 * @returns {string} the new folder
 */
function newPlugin(opts) {
  const id = String(opts.id || "");
  if (!ID.test(id)) throw new Error(`"${id}" is not a valid id: 2-64 characters, a-z, 0-9, "." or "-", starting with a letter or digit`);
  const tpl = /** @type {Record<string, string>} */ (TEMPLATES)[opts.template || "basic"];
  if (!tpl) throw new Error(`unknown template "${opts.template}" (basic or section)`);
  const from = path.join(ROOT, "sdk", "templates", tpl);
  const to = path.resolve(opts.out || process.cwd(), id);
  if (fs.existsSync(to)) throw new Error(`${to} already exists`);
  const name = opts.name || id.split(/[.-]/).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  const author = opts.author || "your-name";

  const fill = (/** @type {string} */ text) =>
    text
      .replace(/my-plugin/g, id)
      .replace(/My Plugin/g, name)
      .replace(/your-name/g, author)
      // the typings sit next to the plugin's files in the new folder
      .replace(/\.\.\/\.\.\/types\/boosthub/g, "./types/boosthub");

  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(from)) {
    const src = path.join(from, f);
    if (!fs.statSync(src).isFile()) continue;
    fs.writeFileSync(path.join(to, f), fill(fs.readFileSync(src, "utf8")));
  }
  fs.mkdirSync(path.join(to, "types"), { recursive: true });
  fs.copyFileSync(path.join(ROOT, "sdk", "types", "boosthub.d.ts"), path.join(to, "types", "boosthub.d.ts"));
  // editors pick up // @ts-check and the typings with this
  fs.writeFileSync(path.join(to, "jsconfig.json"), JSON.stringify({ compilerOptions: { checkJs: true, target: "ES2022", module: "commonjs" }, exclude: ["node_modules"] }, null, 2) + "\n");
  return to;
}

/** @param {string[]} argv */
function parseArgs(argv) {
  /** @type {Record<string, string>} */
  const out = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) out[a.slice(2)] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
    else rest.push(a);
  }
  return { ...out, id: rest[0] };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.id || args.help) {
    console.log('usage: node scripts/new-plugin.js <id> [--template basic|section] [--name "My Plugin"] [--author you] [--out <folder>]');
    process.exit(args.id ? 0 : 2);
  }
  try {
    const dir = newPlugin({ id: args.id, template: args.template, name: args.name, author: args.author, out: args.out });
    console.log(`Made ${dir}`);
    console.log("Next:");
    console.log("  1. Edit plugin.json (description, features, author, licence) and the code.");
    console.log(`  2. Check it:   node scripts/check-plugin.js "${dir}"`);
    console.log('  3. Try it:     put the folder into "Documents\\RL Career Core\\plugins" and restart the game.');
    console.log("  Docs: sdk/README.md");
  } catch (e) {
    console.error(`Could not make the plugin: ${/** @type {Error} */ (e).message}`);
    process.exit(1);
  }
}

if (require.main === module) main();

module.exports = { newPlugin, TEMPLATES };
