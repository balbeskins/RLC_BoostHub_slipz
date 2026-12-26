"use strict";
// Logos that are a cut-out of a wider picture (Team Falcons: the bird with "Team Falcons" beside it) show their mark
// alone, in every box: cut out once in the main process, put in place of the file by one style sheet.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { logoMarks } = require("../core/boot/logos.js");
const { logoCss } = require("../core/renderer/logos.js");

/** a stand-in for Electron's nativeImage: a "picture" is a file with its size in it */
const image = (/** @type {number[]} */ size, /** @type {any[]} */ did = []) => ({
  getSize: () => ({ width: size[0], height: size[1] }),
  crop: (/** @type {any} */ r) => image([r.width, r.height], [...did, r]),
  resize: (/** @type {any} */ o) => image(size, [...did, o]),
  toDataURL: () => "data:" + JSON.stringify(did),
});
const nativeImage = { createFromBuffer: (/** @type {Buffer} */ b) => image(JSON.parse(b.toString())) };

function game(/** @type {any} */ crops, /** @type {Record<string, number[]>} */ files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rlc-logos-"));
  fs.mkdirSync(path.join(dir, "data"));
  fs.mkdirSync(path.join(dir, "renderer", "logos"), { recursive: true });
  if (crops) fs.writeFileSync(path.join(dir, "data", "logo-crops.json"), JSON.stringify({ crops }));
  for (const [f, size] of Object.entries(files)) fs.writeFileSync(path.join(dir, "renderer", "logos", f), JSON.stringify(size));
  return dir;
}
const run = (/** @type {string} */ appDir, /** @type {any[]} */ warned = []) => {
  try {
    return logoMarks({ appDir, nativeImage, log: { warn: (...a) => warned.push(a.join(" ")) } });
  } finally {
    fs.rmSync(appDir, { recursive: true, force: true });
  }
};
const FALCONS = { x: 0, y: 0, w: 827, h: 1000, iw: 2305, ih: 1000 };

test("logos: the mark is cut out of a picture with the name in it, a trimmed edge is left as it is", () => {
  const marks = run(game({ "TeamFalcons.png": FALCONS, "Small.png": { x: 10, y: 0, w: 100, h: 90, iw: 300, ih: 90 }, "Trim.png": { x: 1, y: 2, w: 587, h: 297, iw: 590, ih: 300 } }, { "TeamFalcons.png": [2305, 1000], "Small.png": [300, 90] }));
  assert.deepEqual(JSON.parse(marks["TeamFalcons.png"].slice(5)), [{ x: 0, y: 0, width: 827, height: 1000 }, { height: 400, quality: "best" }]);
  assert.deepEqual(JSON.parse(marks["Small.png"].slice(5)), [{ x: 10, y: 0, width: 100, height: 90 }], "a small one keeps its size");
  assert.equal(marks["Trim.png"], "", "the whole picture is fine (and is not even opened)");
});

test("logos: what does not fit is left to the game, and nothing here can stop the window", () => {
  const warned = [];
  const marks = run(game({ "Other.png": { ...FALCONS }, "Gone.png": FALCONS, "Odd.png": { x: 0 }, "Null.png": null }, { "Other.png": [500, 500] }), warned);
  assert.deepEqual(marks, {}, "another picture under the name, a missing file, entries that make no sense");
  assert.equal(warned.length, 1);
  assert.match(warned[0], /Gone\.png/);
  assert.deepEqual(run(game(null, {}), warned), {}, "a game without the table");
  assert.equal(logoCss({}), "");
  assert.equal(logoCss(undefined), "");
});

test("logos: the style sheet swaps the shown picture and undoes the size the game wrote for the whole file", () => {
  const css = logoCss({ "Team Falcons.png": "data:image/png;base64,AAAA", "Trim.png": "" });
  assert.ok(css.includes('img[src$="logos/Team%20Falcons.png"] { content: url("data:image/png;base64,AAAA"); }'), "addressed the way the game writes it");
  assert.ok(!css.includes('img[src$="logos/Trim.png"] { content'), "a logo that is fine keeps its picture");
  for (const f of ["Team%20Falcons.png", "Trim.png"]) assert.match(css, new RegExp(`:where\\(\\.crest\\.cropped\\) > img\\[src\\$="logos/${f}"\\] \\{[^}]*position: static !important[^}]*object-fit: contain !important`));
});

test("logos: a crest stays in its box (the name was covered, tall logos were cut off)", () => {
  const css = (/** @type {string} */ f) => fs.readFileSync(path.join(__dirname, "..", "core", "plugins", f), "utf8");
  for (const box of ["\\.sc-match-pitch \\.sc-mp-crest", "\\.sc-avatar \\.sc-av-crest"]) assert.match(css("squad-cards/cards.css"), new RegExp(`${box} \\.crest \\{ width: 100% !important; height: 100% !important;`));
  assert.match(css("career-ui/skin.css"), /#office-root \.cu-form-crest \{[^}]*grid-template: minmax\(0, 1fr\)/);
  assert.match(css("ingame/css/match.css"), /\.m-crest \.crest \{[^}]*grid-template: minmax\(0, 1fr\)/);
});
