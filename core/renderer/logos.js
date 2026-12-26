"use strict";

/**
 * Shows club logos that are a cut-out of a wider picture as their mark alone, wherever the window shows the file
 * (which ones, and why: boot/logos.js). Pages need not know about it: the picture's address stays the game's.
 */

/**
 * One style sheet for all of them.
 * @param {Record<string, string> | null | undefined} marks file name -> the mark as a data URL, "" for a logo that is fine as a whole
 */
function logoCss(marks) {
  const out = [];
  for (const [file, mark] of Object.entries(marks || {})) {
    const img = `img[src$="logos/${encodeURI(file).replace(/["\\]/g, "\\$&")}"]`;
    if (mark) out.push(`${img} { content: url("${mark}"); }`);
    // the game's own crest: the size and place it writes on the picture are for the whole file and no longer count.
    // :where keeps this weak, so a page that gives its crests a size of their own still does
    out.push(`:where(.crest.cropped) > ${img} { position: static !important; width: 100% !important; height: 100% !important; object-fit: contain !important; }`);
  }
  // (a crest laid out as a grid: its row must not grow with a tall mark, or the box cuts it off below)
  if (out.length) out.push(".crest.cropped { grid-template: minmax(0, 1fr) / minmax(0, 1fr); }");
  return out.join("\n");
}

module.exports = { logoCss };
