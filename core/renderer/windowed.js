"use strict";

/**
 * A long list that only holds the rows in sight (and a few on both sides, so the selection always has a neighbour to
 * go to). Every row has a known height; the list is as high as all of them, so the scroll bar and the place in the list
 * are the real ones. Rows that leave the window leave the page, those that come are made then.
 *
 *   const w = windowed({ heights: items.map(() => 74), make: (i) => row(items[i]), keep: () => [selected] });
 *   scroller.append(w.el); w.bind(scroller);
 */

/** where every row begins, and the whole height last @param {number[]} heights */
function offsets(heights) {
  const out = new Array(heights.length + 1);
  let y = 0;
  for (let i = 0; i < heights.length; i++) {
    out[i] = y;
    y += heights[i];
  }
  out[heights.length] = y;
  return out;
}

/** the last row that begins at or above y @param {number[]} tops @param {number} y */
function rowAt(tops, y) {
  let lo = 0;
  let hi = Math.max(0, tops.length - 2);
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (tops[mid] <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** the rows [from, to) for a place in the list @param {number[]} tops @param {number} top @param {number} high @param {number} over */
function rangeOf(tops, top, high, over) {
  const n = tops.length - 1;
  if (n <= 0) return [0, 0];
  const y = Math.max(0, Math.min(top, tops[n]));
  return [Math.max(0, rowAt(tops, y) - over), Math.min(n, rowAt(tops, y + Math.max(0, high)) + 1 + over)];
}

/**
 * @param {{ heights: number[], make: (i: number) => HTMLElement, keep?: () => number[], over?: number, high?: number, className?: string }} o
 *   keep: rows that stay whatever is in sight (the selected one); high: the height of the window until it is known
 */
function windowed(o) {
  const tops = offsets(o.heights);
  const over = o.over || 8;
  /** @type {Map<number, HTMLElement>} */
  const nodes = new Map();
  const el = document.createElement("div");
  el.className = o.className || "";
  el.style.position = "relative";
  el.style.height = tops[tops.length - 1] + "px";
  /** @type {HTMLElement | null} */
  let scroller = null;
  let queued = false;

  function sync() {
    const high = scroller && scroller.isConnected ? scroller.clientHeight : 0;
    const [from, to] = rangeOf(tops, scroller ? scroller.scrollTop : 0, high || o.high || 760, over);
    const want = new Set(o.keep ? o.keep().filter((i) => i >= 0 && i < o.heights.length) : []);
    for (let i = from; i < to; i++) want.add(i);
    const here = /** @type {any} */ (el.getRootNode()).activeElement;
    for (const [i, node] of nodes) {
      if (want.has(i) || (here && node.contains(here))) continue; // (a row somebody writes in or stands on stays)
      node.remove();
      nodes.delete(i);
    }
    for (const i of [...want].sort((a, b) => a - b)) {
      if (nodes.has(i)) continue;
      const node = o.make(i);
      Object.assign(node.style, { position: "absolute", left: "0", right: "0", top: tops[i] + "px" });
      nodes.set(i, node);
      // in the order of the list: the selection and a reader go by it
      let after = null;
      for (const x of /** @type {any} */ (el.children)) if (Number(x.__row) > i) { after = x; break; }
      /** @type {any} */ (node).__row = i;
      el.insertBefore(node, after);
    }
  }
  const onScroll = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      if (el.isConnected) sync();
    });
  };
  sync();
  return {
    el,
    nodes,
    sync,
    top: (/** @type {number} */ i) => tops[i],
    bind(/** @type {HTMLElement} */ at) {
      scroller = at;
      at.addEventListener("scroll", onScroll, { passive: true });
      return this;
    },
  };
}

module.exports = { windowed, rangeOf, offsets, rowAt };
