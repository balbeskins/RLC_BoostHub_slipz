"use strict";

/**
 * The game's world map in a season it was not drawn for (pure; main side and window). The game has one Asia-Pacific,
 * the RLCS of 2021/22 had two, North and South: nothing on the map belonged to either, so the whole of Asia was
 * missing there and could not be pressed. A region of the map is one path with every country's outline in it, so the
 * countries are told apart by where they lie.
 */

/** the middle of an outline as a place on the globe: { lon, lat } (the map is a Miller cylindrical, its middle is 0/0) */
function placeOf(outline, map) {
  const n = (String(outline).match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i + 1 < n.length; i += 2) {
    x0 = Math.min(x0, n[i]);
    x1 = Math.max(x1, n[i]);
    y0 = Math.min(y0, n[i + 1]);
    y1 = Math.max(y1, n[i + 1]);
  }
  const lon = ((x0 + x1) / 2 / map.width) * 360 - 180;
  const y = ((map.height / 2 - (y0 + y1) / 2) / map.width) * 2 * Math.PI;
  return { lon, lat: ((Math.atan(Math.exp(0.8 * y)) - Math.PI / 4) * 2.5 * 180) / Math.PI };
}

/** Japan, Korea, China with its islands, Mongolia and Central Asia; everybody south of them played in the South */
const north = ({ lon, lat }) => lat > 35 || (lon > 128 && lat > 30) || (lon > 119.5 && lat > 21 && lat < 27) || (lon > 108 && lon < 112 && lat > 18 && lat < 21);

/** { apacn, apacs } as paths, or null when this map has no Asia-Pacific to divide */
function divide(map) {
  const all = map && map.paths && map.paths.apac;
  if (typeof all !== "string" || !(map.width > 0) || !(map.height > 0)) return null;
  const parts = { apacn: "", apacs: "" };
  for (const outline of all.split(/(?=M)/)) if (outline.trim()) parts[north(placeOf(outline, map)) ? "apacn" : "apacs"] += outline;
  return parts.apacn && parts.apacs ? parts : null;
}

let last = { from: null, map: null };
/** the map for these regions: the same one, or a copy with the two halves when the career has them */
function mapFor(map, regions) {
  if (!map || !map.paths || !(regions || []).some((r) => r && /^apac[ns]$/.test(r.id) && !map.paths[r.id])) return map;
  if (last.from !== map) {
    const parts = divide(map);
    last = { from: map, map: parts ? { ...map, paths: { ...map.paths, ...parts } } : map };
  }
  return last.map;
}

module.exports = { mapFor, divide, placeOf };
if (typeof ctx === "object" && ctx) ctx.historicalMap = module.exports;
