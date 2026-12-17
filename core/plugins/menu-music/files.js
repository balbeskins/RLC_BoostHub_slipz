// @ts-check
"use strict";

/**
 * Menu music: the player's own music files. BoostHub ships no music; the player puts files into
 * <RL Career Core>\music (sub-folders one level deep count too).
 */

const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const EXT = new Set([".mp3", ".ogg", ".oga", ".wav", ".m4a", ".aac", ".flac", ".opus", ".webm"]);
const MAX = 500;

/** a file's name for the player: no extension, underscores as spaces */
const titleOf = (file) => path.basename(file, path.extname(file)).replace(/_/g, " ").trim();

/** the music files in dir and its direct sub-folders, sorted by path: [{ title, url, file }] */
function list(dir) {
  const out = [];
  const walk = (d, depth) => {
    let names = [];
    try {
      names = fs.readdirSync(d, { withFileTypes: true });
    } catch (e) {
      return;
    }
    for (const n of names) {
      if (out.length >= MAX) return;
      const f = path.join(d, n.name);
      if (n.isDirectory()) {
        if (depth < 1) walk(f, depth + 1);
      } else if (EXT.has(path.extname(n.name).toLowerCase())) out.push(f);
    }
  };
  walk(dir, 0);
  out.sort((a, b) => a.localeCompare(b));
  return out.map((file) => ({ title: titleOf(file), url: pathToFileURL(file).href, file: path.relative(dir, file) }));
}

module.exports = { list, titleOf, EXT, MAX };
