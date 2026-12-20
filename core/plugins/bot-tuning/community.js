// @ts-check
"use strict";

/**
 * Community bots: bots of the RLBot community that play like Gold to Diamond players, between Rocket League's own
 * bots (the lower ranks) and the game's Nexto / Ripple (the top). Downloaded on the user's PC when they switch a bot
 * on (nothing of theirs ships with BoostHub), each from its source at a fixed commit, and run on RLBot v5:
 *   v4     an RLBot v4 Python bot, through our bridge (v4/v4run.py) on the hub's Python
 *   rlgym  a v5 bot made with RLGym (Necto), on the hub's Python with the torch and rlgym_compat the game installed
 *
 * Each bot's credit, licence and source link are shown where it is switched on.
 *
 *   CATALOG                 the bots, with what they need and the ranks they stand for
 *   fetchFolder(get, bot, dest)  the bot's files from GitHub (2 API calls, then the raw files)
 *   pickFor(rankIndex, teamSize, pid, ready)   which bot plays a player of that strength (stable per player)
 *   tomlFor(bot, o)         the bot.toml RLBotServer starts it from
 */

const fs = require("fs");
const path = require("path");

/** RLBotPack (v4) at the commit we checked the bots against */
const PACK = { repo: "RLBot/RLBotPack", ref: "0033a98d4e060670f334f60f7f8dc5ee21ba93bb" };

/**
 * ranks: the rank indexes (presets.js RANKS: 6 Gold I ... 14 Diamond III) the bot stands for. An estimate from the
 * RLBot community's tiers and testers' reports, like everything about bot strength; the owner's list said "about
 * Gold to Diamond".
 */
const CATALOG = [
  {
    id: "stick",
    name: "Stick",
    by: "Marvin",
    kind: "v4",
    repo: PACK.repo,
    ref: PACK.ref,
    path: "RLBotPack/MarvinBots/Stick",
    cfg: "stick.cfg",
    ranks: [6, 9],
    sizes: [1], // no teamplay (RLBot FAQ): 1v1 only
    pip: [],
    license: "MIT",
    link: "https://github.com/RLMarvin/rlbots",
  },
  {
    id: "kamael",
    name: "Kamael",
    by: "Impossibum",
    kind: "v4",
    repo: PACK.repo,
    ref: PACK.ref,
    path: "RLBotPack/Kamael_family",
    cfg: "Kamael.cfg",
    ranks: [9, 13],
    sizes: [1, 2, 3],
    pip: ["numba==0.60.*", "scipy", "numpy<2.1"],
    license: "RLBotPack (MIT); the author's own repository names none",
    link: "https://github.com/RLBot/RLBotPack/tree/master/RLBotPack/Kamael_family",
  },
  {
    id: "necto",
    name: "Necto",
    by: "Rolv, Soren and contributors (v5 port: VirxEC)",
    kind: "rlgym",
    repo: "VirxEC/NectoFamily",
    ref: "b553851c43b6166fa849e0d67fcc83ec9451b935",
    path: "necto",
    entry: "bot.py",
    ranks: [12, 14],
    sizes: [1, 2, 3],
    pip: [],
    license: "CC BY-NC-SA 4.0",
    link: "https://github.com/Rolv-Arild/Necto",
  },
];
const BY_ID = new Map(CATALOG.map((b) => [b.id, b]));

/**
 * The bot's folder from GitHub into dest (replaced as a whole only once everything is there).
 * get(url, { json }) -> Promise<Buffer | any>: the HTTP GET (the plugin's; tests pass their own).
 * @returns {Promise<{ files: number, bytes: number }>}
 */
async function fetchFolder(get, bot, dest) {
  const api = `https://api.github.com/repos/${bot.repo}`;
  const parent = path.posix.dirname(bot.path);
  const name = path.posix.basename(bot.path);
  // the folder's tree: its sha from the parent's listing, then the tree with every file under it
  const listing = await get(`${api}/contents/${parent === "." ? "" : encodeURI(parent)}?ref=${bot.ref}`, { json: true });
  const entry = Array.isArray(listing) ? listing.find((e) => e && e.name === name && e.type === "dir") : null;
  if (!entry) throw new Error(`${bot.path} not found in ${bot.repo}`);
  const tree = await get(`${api}/git/trees/${entry.sha}?recursive=1`, { json: true });
  if (!tree || !Array.isArray(tree.tree)) throw new Error("no file list");
  if (tree.truncated) throw new Error("file list cut short");
  const blobs = tree.tree.filter((t) => t && t.type === "blob" && typeof t.path === "string" && !t.path.split("/").some((p) => p === ".." || p === ""));
  const tmp = `${dest}.part`;
  fs.rmSync(tmp, { recursive: true, force: true });
  let bytes = 0;
  for (const b of blobs) {
    const url = `https://raw.githubusercontent.com/${bot.repo}/${bot.ref}/${encodeURI(bot.path)}/${b.path.split("/").map(encodeURIComponent).join("/")}`;
    const buf = await get(url, { json: false });
    const file = path.join(tmp, ...b.path.split("/"));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, buf);
    bytes += buf.length;
  }
  fs.writeFileSync(path.join(tmp, "boosthub-source.json"), JSON.stringify({ repo: bot.repo, ref: bot.ref, path: bot.path, files: blobs.length, at: new Date().toISOString() }, null, 1));
  fs.rmSync(dest, { recursive: true, force: true });
  fs.renameSync(tmp, dest);
  return { files: blobs.length, bytes };
}

/** a number from a player's id, the same every match (so a player keeps their bot) */
function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/**
 * The community bot for a player of this strength in a match of this size: one of the ready bots whose ranks
 * hold the rank, picked by the player's id (stable). null: none (the game's own bot stays).
 * @param {number} rankIndex @param {number} teamSize @param {any} pid @param {string[]} ready
 */
function pickFor(rankIndex, teamSize, pid, ready) {
  const fits = CATALOG.filter((b) => ready.includes(b.id) && rankIndex >= b.ranks[0] && rankIndex <= b.ranks[1] && b.sizes.includes(Number(teamSize) || 2));
  if (!fits.length) return null;
  return fits[hash(pid) % fits.length];
}

const q = (s) => JSON.stringify(String(s).replace(/\\/g, "/"));

/**
 * The bot.toml RLBotServer starts the bot from (our relay wraps its run_command like every bot's).
 * @param {any} bot @param {{ python: string, botDir: string, bridge: string, name: string, agentId: string, loadout?: string, deps?: string }} o
 */
function tomlFor(bot, o) {
  // RLBotServer runs run_command through cmd: a command that starts with a quoted path and holds more quotes loses
  // its first and last quote there ("RL Career Hub" split at the spaces; the first live test, 18 Dec). So, as the
  // game's own bots: root_dir is the Python's folder and the command starts with .\python.exe, unquoted; the
  // scripts and the bot's file follow in quotes. The bot runs from its own folder (v4run / rlgym_run go there).
  // a Windows path for cmd on Windows (path.win32, like exe and root_dir below), whatever system builds it
  const script = path.win32.join(o.botDir, bot.kind === "v4" ? bot.cfg : bot.entry);
  const exe = path.win32.basename(o.python);
  const cmd = `.\\${exe} "${o.bridge}" "${script}"`;
  const lines = [
    "#:schema https://rlbot.org/schemas/agent.json",
    "# GENERATED by BoostHub (bot-tuning, community bots): rewritten every match.",
    "[settings]",
    `name = ${q(o.name)}`,
    o.loadout ? `loadout_file = ${q(o.loadout)}` : null,
    `root_dir = ${q(path.win32.dirname(o.python))}`,
    `run_command = ${JSON.stringify(cmd)}`,
    `agent_id = ${q(o.agentId)}`,
    "hivemind = false",
    "",
    "[details]",
    `description = ${q(`${bot.name} by ${bot.by}, an RLBot community bot (${bot.license}).`)}`,
    `source_link = ${q(bot.link)}`,
    `language = ${q(bot.kind === "v4" ? "python" : "rlgym")}`,
    "",
  ];
  return lines.filter((l) => l !== null).join("\n");
}

module.exports = { CATALOG, BY_ID, PACK, fetchFolder, pickFor, tomlFor, hash };
