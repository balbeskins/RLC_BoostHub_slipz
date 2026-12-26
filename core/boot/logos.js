// @ts-check
"use strict";

/**
 * Club logos that are a cut-out of a wider picture. Some of the game's logo files hold the mark and the club's name
 * beside it (Team Falcons, Shopify Rebellion, Wildcard ...). The game knows which part is the mark (data/logo-crops.json)
 * and shows it by making the picture bigger than its box and moving it. That broke in three ways: a style sheet that
 * gives the picture a size squashed the whole file into the box, a page that takes only the picture's address showed the
 * name too, and beside a narrow mark a strip of the name stayed in the box.
 *
 * So the mark is cut out here once, and renderer/logos.js shows it wherever the window shows the file.
 */

const fs = require("fs");
const path = require("path");

/** the longer side of a cut-out: the biggest crest in the window is 190px, on a screen at 200% twice that */
const SIDE = 400;
/** less than this of the picture is the mark: something else is in it. The other entries only trim an empty edge. */
const PART = 0.9;

/**
 * @param {{ appDir: string, nativeImage: any, log: { warn: (...a: any[]) => void } }} opts
 * @returns {Record<string, string>} file name -> the mark as a data URL, "" for a logo that is fine as a whole
 */
function logoMarks({ appDir, nativeImage, log }) {
  /** @type {Record<string, string>} */
  const out = {};
  /** @type {Record<string, any>} */
  let crops;
  try {
    crops = JSON.parse(fs.readFileSync(path.join(appDir, "data", "logo-crops.json"), "utf8")).crops || {};
  } catch (e) {
    log.warn("the game's logo cut-outs could not be read:", /** @type {Error} */ (e).message);
    return out;
  }
  for (const [file, c] of Object.entries(crops)) {
    if (!c || ![c.x, c.y, c.w, c.h, c.iw, c.ih].every(Number.isFinite) || c.w <= 0 || c.h <= 0) continue;
    if (c.w >= c.iw * PART && c.h >= c.ih * PART) {
      out[file] = "";
      continue;
    }
    // (a logo that cannot be cut stays out of the list: the game shows it its own way)
    try {
      const img = nativeImage.createFromBuffer(fs.readFileSync(path.join(appDir, "renderer", "logos", file)));
      const size = img.getSize();
      if (size.width !== c.iw || size.height !== c.ih) continue;
      const mark = img.crop({ x: c.x, y: c.y, width: c.w, height: c.h });
      const small = Math.max(c.w, c.h) > SIDE ? mark.resize({ ...(c.w > c.h ? { width: SIDE } : { height: SIDE }), quality: "best" }) : mark;
      out[file] = small.toDataURL();
    } catch (e) {
      log.warn(`logo ${file} could not be cut out:`, /** @type {Error} */ (e).message);
    }
  }
  return out;
}

module.exports = { logoMarks };
