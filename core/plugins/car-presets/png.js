"use strict";

/**
 * PNG files of car decals, looked at from outside: the size, whether every byte is what it says it is, and a word of
 * ours in them (which car the picture is made for), so a decal can be handed on as one plain picture.
 *
 * A picture goes from here to Rocket League's own reader, and some come from a friend's PC: nothing gets there that is
 * not a plain 8-bit picture of the right size with every row in it.
 */

const zlib = require("zlib");

const SIGN = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** the word of ours: a tEXt part with this name */
const KEY = "BoostHub decal";
const MAX_BYTES = 24 * 1024 * 1024;

/** the parts of a file: [{ type, data }] (throws when it is none, or broken) */
function parts(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 57 || buf.length > MAX_BYTES || !buf.subarray(0, 8).equals(SIGN)) throw new Error("not a PNG picture");
  const out = [];
  let at = 8;
  while (at + 12 <= buf.length) {
    const len = buf.readUInt32BE(at);
    if (len > buf.length - at - 12) throw new Error("the picture is cut off");
    const type = buf.toString("latin1", at + 4, at + 8);
    if (zlib.crc32(buf.subarray(at + 4, at + 8 + len)) !== buf.readUInt32BE(at + 8 + len)) throw new Error("the picture is damaged");
    out.push({ type, data: buf.subarray(at + 8, at + 8 + len) });
    at += 12 + len;
    if (type === "IEND") return out;
  }
  throw new Error("the picture is cut off");
}

/** the size in the file's head, nothing else looked at */
function size(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 33 || !buf.subarray(0, 8).equals(SIGN) || buf.toString("latin1", 12, 16) !== "IHDR") return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

/**
 * Is this a picture Rocket League can take? Only 8-bit RGB or RGBA, not interlaced, `side` x `side`, every row there.
 * Returns { w, h, alpha }; throws with the reason.
 */
function check(buf, side) {
  const list = parts(buf);
  const head = list[0];
  if (head.type !== "IHDR" || head.data.length !== 13) throw new Error("not a PNG picture");
  const w = head.data.readUInt32BE(0);
  const h = head.data.readUInt32BE(4);
  const [depth, kind, , , interlace] = head.data.subarray(8);
  if (w !== side || h !== side) throw new Error(`the picture is ${w} x ${h}, not ${side} x ${side}`);
  if (depth !== 8 || (kind !== 2 && kind !== 6) || interlace) throw new Error("not a plain 8-bit picture");
  const rows = h * (1 + w * (kind === 6 ? 4 : 3));
  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(list.filter((p) => p.type === "IDAT").map((p) => p.data)), { maxOutputLength: rows + 1 });
  } catch (e) {
    throw new Error("the picture is damaged");
  }
  if (raw.length !== rows) throw new Error("the picture is not complete");
  for (let y = 0, step = rows / h; y < h; y++) if (raw[y * step] > 4) throw new Error("the picture is damaged");
  return { w, h, alpha: kind === 6 };
}

/**
 * The picture as Rocket League's textures take it: 4 bytes a pixel, blue green red, how solid. Under see-through
 * places the colour is that of the nearest painted place in the row, so no dark line shows around what is painted.
 */
function pixels(buf, side) {
  const { alpha } = check(buf, side);
  const n = alpha ? 4 : 3;
  const raw = zlib.inflateSync(Buffer.concat(parts(buf).filter((p) => p.type === "IDAT").map((p) => p.data)));
  const step = side * n;
  const out = Buffer.alloc(side * side * 4);
  let above = Buffer.alloc(step);
  for (let y = 0; y < side; y++) {
    const kind = raw[y * (step + 1)];
    const row = raw.subarray(y * (step + 1) + 1, (y + 1) * (step + 1));
    if (kind === 1) for (let i = n; i < step; i++) row[i] += row[i - n];
    else if (kind === 2) for (let i = 0; i < step; i++) row[i] += above[i];
    else if (kind === 3) for (let i = 0; i < step; i++) row[i] += ((i >= n ? row[i - n] : 0) + above[i]) >> 1;
    else if (kind === 4)
      for (let i = 0; i < step; i++) {
        const a = i >= n ? row[i - n] : 0;
        const b = above[i];
        const c = i >= n ? above[i - n] : 0;
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        row[i] += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
    above = row;
    let o = y * side * 4;
    for (let i = 0; i < step; i += n, o += 4) {
      out[o] = row[i + 2];
      out[o + 1] = row[i + 1];
      out[o + 2] = row[i];
      out[o + 3] = alpha ? row[i + 3] : 255;
    }
  }
  if (alpha)
    for (let y = 0; y < side; y++) {
      const from = y * side * 4;
      for (const [start, dir] of [[0, 4], [(side - 1) * 4, -4]]) {
        let last = -1;
        for (let x = 0, o = from + start; x < side; x++, o += dir) {
          if (out[o + 3]) last = o;
          else if (last >= 0 && Math.abs(o - last) <= 64) out[o] = out[last], out[o + 1] = out[last + 1], out[o + 2] = out[last + 2];
        }
      }
    }
  return out;
}

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(zlib.crc32(body), body.length + 4);
  return out;
};

/** the picture with what it is written into it ({ name, body }); everything but the picture itself is left out */
function withNote(buf, note) {
  const keep = parts(buf).filter((p) => ["IHDR", "PLTE", "tRNS", "IDAT"].includes(p.type));
  const out = [SIGN];
  for (const p of keep) {
    out.push(chunk(p.type, p.data));
    // Latin-1 only in there: anything else as \u….
    if (p.type === "IHDR" && note) out.push(chunk("tEXt", Buffer.from(`${KEY}\0${JSON.stringify(note).replace(/[^\x20-\x7e]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"))}`, "latin1")));
  }
  out.push(chunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(out);
}

/** what withNote wrote, or null */
function note(buf) {
  try {
    for (const p of parts(buf)) {
      if (p.type !== "tEXt" || p.data.length > 2000) continue;
      const s = p.data.toString("latin1");
      if (!s.startsWith(KEY + "\0")) continue;
      const v = JSON.parse(s.slice(KEY.length + 1));
      return v && typeof v === "object" ? v : null;
    }
  } catch (e) {
    /* no picture, or nothing of ours in it */
  }
  return null;
}

/** pixels ({ w, h, data: RGBA }) as a PNG; for tests and small pictures */
function encode(w, h, data) {
  const raw = Buffer.alloc(h * (1 + w * 4));
  for (let y = 0; y < h; y++) Buffer.from(data.buffer, data.byteOffset + y * w * 4, w * 4).copy(raw, y * (1 + w * 4) + 1);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([SIGN, chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

module.exports = { check, size, pixels, withNote, note, encode, KEY };
