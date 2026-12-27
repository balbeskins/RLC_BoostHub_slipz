"use strict";

/** The last `max` answers of something that costs time; the one not asked for the longest goes first. */
class Lru {
  constructor(max = 400) {
    this.max = max;
    /** @type {Map<any, any>} */
    this.map = new Map();
  }
  /** @param {any} key @param {() => any} make */
  get(key, make) {
    if (this.map.has(key)) {
      const v = this.map.get(key);
      this.map.delete(key);
      this.map.set(key, v);
      return v;
    }
    const v = make();
    this.map.set(key, v);
    if (this.map.size > this.max) this.map.delete(this.map.keys().next().value);
    return v;
  }
  clear() {
    this.map.clear();
  }
}

/**
 * How wide a text is in a font, in em. The same titles and names are measured again with every drawing of a page; the
 * canvas is asked once. clear() when the real font has come in: until then the browser measures a stand-in.
 * @param {string} font a CSS font of 100px @param {number} [max]
 */
function createMeasure(font, max = 400) {
  const seen = new Lru(max);
  /** @type {any} */
  let c = null;
  return {
    em(/** @type {string} */ text) {
      return seen.get(text, () => {
        if (!c) c = document.createElement("canvas").getContext("2d");
        c.font = font;
        return c.measureText(text).width / 100;
      });
    },
    clear: () => seen.clear(),
  };
}

module.exports = { Lru, createMeasure };
