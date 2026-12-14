#!/usr/bin/env node
"use strict";

/**
 * Photo pack builder for "Player photos" (player-photos): real photos with a free licence from Liquipedia, for the
 * players of the hub's world that the game itself has no picture of.
 *
 * It runs once on the developer's machine; BoostHub ships what it writes. Nobody's install ever asks Liquipedia.
 *
 * USAGE (from the repository folder):
 *
 *   node scripts/player-photos.js --dry-run     only lists who is asked for (no network)
 *   node scripts/player-photos.js               builds core/plugins/player-photos/photos/ + photos.json + CREDITS.md
 *
 *   Options:
 *     --asar <file>       the hub's app.asar (default: the install's game copy, see install.json)
 *     --saves <dir>       careers whose players are asked for too (default: the install's data\saves)
 *     --out <dir>         the plugin folder (default core/plugins/player-photos)
 *     --cache <dir>       every response is kept here (default .liquipedia-cache): a second run asks nothing twice
 *     --offline           the cache only
 *     --refresh           ask again even when a response is cached
 *     --width <px>        the photos' width (default 320)
 *     --contact "<...>"   your own contact in the User-Agent, besides the project's page
 *
 * WHO: every player the hub's world knows: the 2026 and 2027 rosters, the free agents, the comebacks, the national
 * pools (all in the hub's app.asar), and the players of the careers in --saves. Players the game has a photo of
 * already (its renderer/players folder, the same name rule as the game) are left out.
 *
 * HOW: each player's Liquipedia page (the hub's own page name where it has one, else the handle), its infobox
 * picture, and the picture's file page. Only pictures with a free licence that allows sharing and changes are
 * taken (CC-BY, CC-BY-SA, CC0, public domain; liquipedia-pack.js parseLicence). Author, licence and source go into
 * photos.json and CREDITS.md, as CC-BY(-SA) asks. Liquipedia's API terms: liquipedia-pack.js (User-Agent with the
 * project's page, gzip, one request every 2 seconds, everything cached).
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const LP = require("./liquipedia-pack");
const { readArchive, readFile } = require("../installer/asar");

const ROOT = path.join(__dirname, "..");
const INSTALL = path.join(os.homedir(), "Documents", "RL Career Core");

/** the game's name key for photos (main.js playerPhotos): lower case, letters and digits only */
const keyOf = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");

function parseArgs(argv) {
  const o = {
    asar: path.join(INSTALL, "game", "resources", "app.asar.original"),
    saves: path.join(INSTALL, "data", "saves"),
    out: path.join(ROOT, "core", "plugins", "player-photos"),
    cache: path.join(ROOT, ".liquipedia-cache"),
    width: 320,
    contact: LP.HOMEPAGE,
    offline: false,
    refresh: false,
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error(`${a} needs a value`);
      return argv[++i];
    };
    if (a === "--asar") o.asar = path.resolve(next());
    else if (a === "--saves") o.saves = path.resolve(next());
    else if (a === "--out") o.out = path.resolve(next());
    else if (a === "--cache") o.cache = path.resolve(next());
    else if (a === "--width") o.width = Math.max(64, Math.min(1024, Number(next()) || 320));
    else if (a === "--contact") o.contact = next();
    else if (a === "--offline") o.offline = true;
    else if (a === "--refresh") o.refresh = true;
    else if (a === "--dry-run") o.dryRun = true;
    else throw new Error(`unknown option ${a}`);
  }
  if (!fs.existsSync(o.asar)) {
    const alt = path.join(os.homedir(), "AppData", "Local", "Programs", "RL Career Hub", "resources", "app.asar");
    if (fs.existsSync(alt)) o.asar = alt;
  }
  return o;
}

/**
 * Everybody of the hub's world: key -> { name, page?, image? } (the first source with a page or picture wins).
 * @param {{ json: (rel: string) => any, photoKeys: Set<string>, saves: any[] }} src
 */
function collectPlayers(src) {
  const out = new Map();
  const add = (name, page, image) => {
    const key = keyOf(name);
    if (!key || src.photoKeys.has(key)) return;
    const cur = out.get(key) || { name: String(name), page: null, image: null };
    cur.page = cur.page || page || null;
    cur.image = cur.image || image || null;
    out.set(key, cur);
  };
  for (const file of ["data/rlcs-2027.json", "data/rlcs.json"]) {
    const j = src.json(file);
    for (const r of (j && j.regions) || []) for (const t of r.teams || []) for (const p of t.players || []) add(p.name, p.page, p.image);
  }
  const eu = src.json("data/rlcs-eu.json");
  for (const t of (eu && eu.teams) || []) for (const p of t.players || []) add(p.name, p.page, p.image);
  for (const file of ["data/free-agents-2027.json", "data/free-agents.json", "data/comebacks.json", "data/national-pool.json"]) {
    const j = src.json(file);
    for (const p of (j && j.players) || []) add(p.handle || p.name, p.page, p.image);
  }
  for (const state of src.saves) for (const p of (state && state.players) || []) if (p && p.real && !p.isUser) add(p.name, null, null);
  return out;
}

/** the hub's pictures and data, read from its app.asar */
function hubSource(asarFile, savesDir) {
  const ar = readArchive(asarFile);
  const players = ar.header.files.renderer.files.players.files;
  const photoKeys = new Set(
    Object.keys(players)
      .filter((f) => /\.(jpe?g|png|webp|avif)$/i.test(f))
      .map((f) => keyOf(f.replace(/\.[^.]+$/, ""))),
  );
  const json = (rel) => {
    try {
      return JSON.parse(readFile(ar, rel).toString("utf8"));
    } catch (e) {
      return null;
    }
  };
  const saves = [];
  try {
    for (const f of fs.readdirSync(savesDir)) {
      if (!/\.json$/i.test(f)) continue;
      try {
        const j = JSON.parse(fs.readFileSync(path.join(savesDir, f), "utf8"));
        if (j && j.state) saves.push(j.state);
      } catch (e) {
        /* a save that does not read is skipped */
      }
    }
  } catch (e) {
    /* no saves folder */
  }
  return { json, photoKeys, saves, hubPhotos: photoKeys.size };
}

/** CREDITS.md: one line per photo, as CC-BY(-SA) asks (author, licence, source) */
function creditsMd(entries) {
  const lines = [
    "# Player photos: credits",
    "",
    "The photos in `photos/` come from Liquipedia (https://liquipedia.net/rocketleague/) and its shared commons wiki.",
    "Each one is used under the free licence its file page names, made smaller (a thumbnail). Built with",
    "`scripts/player-photos.js`.",
    "",
    "| Player | Photo | Author | Licence | Source |",
    "|---|---|---|---|---|",
  ];
  const cell = (s) => String(s == null ? "" : s).replace(/\|/g, "/").replace(/[\r\n]+/g, " ").trim() || "unknown";
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) lines.push(`| ${cell(e.name)} | ${cell(e.file)} | ${cell(e.author)} | ${cell(e.licence)} | ${cell(e.source)} |`);
  lines.push("");
  return lines.join("\n");
}

async function run(o) {
  const log = (s) => process.stdout.write(s + "\n");
  const src = hubSource(o.asar, o.saves);
  const wanted = collectPlayers(src);
  log(`hub: ${src.hubPhotos} photos of its own; ${wanted.size} players of its world without one (${src.saves.length} careers read)`);
  if (o.dryRun) {
    log([...wanted.values()].map((p) => p.name).join(", "));
    return;
  }
  const client = new LP.Client({ contact: o.contact, cacheDir: o.cache, refresh: o.refresh, offline: o.offline, log });

  // 1. the player pages (redirects followed), their infobox pictures
  const list = [...wanted.entries()];
  const titles = list.map(([, p]) => (p.page || p.name).replace(/ /g, "_"));
  log(`asking for ${titles.length} player pages`);
  const texts = await LP.pagesText(client, LP.API, titles, log);
  const imageOf = new Map();
  let noPage = 0;
  let noPicture = 0;
  for (const [key, p] of list) {
    const text = texts.get((p.page || p.name).replace(/ /g, "_")) || texts.get(p.page || p.name);
    const page = text ? LP.parsePlayerPage(text, p.page || p.name) : null;
    if (!page) noPage++;
    const image = (page && page.image) || p.image;
    if (image) imageOf.set(key, image.replace(/^(file|image):/i, "").trim());
    else if (page) noPicture++;
  }
  log(`pages: ${list.length - noPage} found, ${noPage} without a player page; ${imageOf.size} with a picture, ${noPicture} without`);

  // 2. the pictures with a free licence
  const done = await LP.pictures(client, [...imageOf.values()], o.out, log, { width: o.width, prefix: "photos" });

  // 3. photos.json + CREDITS.md (pictures that are no longer used are removed)
  const players = {};
  const credits = [];
  const used = new Set();
  for (const [key, image] of imageOf) {
    const d = done[image];
    if (!d) continue;
    players[key] = { file: d.file, licence: d.licence, author: d.author || null, source: d.source };
    credits.push({ name: wanted.get(key).name, ...players[key] });
    used.add(d.file);
  }
  const dir = path.join(o.out, "photos");
  for (const f of fs.existsSync(dir) ? fs.readdirSync(dir) : []) if (!used.has(`photos/${f}`)) fs.unlinkSync(path.join(dir, f));
  const pack = {
    built: new Date().toISOString().slice(0, 10),
    source: "Liquipedia (liquipedia.net/rocketleague), pictures with a free licence only; see CREDITS.md",
    width: o.width,
    players,
  };
  fs.writeFileSync(path.join(o.out, "photos.json"), JSON.stringify(pack, null, 1) + "\n");
  fs.writeFileSync(path.join(o.out, "CREDITS.md"), creditsMd(credits));
  log(`done: ${Object.keys(players).length} photos for ${wanted.size} players (${client.asked} requests, ${client.fromCache} from the cache)`);
}

if (require.main === module) {
  let o;
  try {
    o = parseArgs(process.argv.slice(2));
  } catch (e) {
    process.stderr.write(e.message + "\n");
    process.exit(2);
  }
  run(o).catch((e) => {
    process.stderr.write(`stopped: ${e.message}\n(what was fetched is in the cache; run the same command again to go on)\n`);
    process.exit(1);
  });
}

module.exports = { keyOf, collectPlayers, creditsMd, parseArgs };
