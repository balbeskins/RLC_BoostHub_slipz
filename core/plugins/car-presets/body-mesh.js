"use strict";

/**
 * The shape of a car, out of the player's own Rocket League files: what the decal editor turns on its stage, and where
 * on a decal's picture the bonnet, the doors and the roof are. Nothing of it is shipped or kept outside this PC.
 *
 * A body's package (Body_Grain_SF.upk) holds a ProductAsset_Body_TA, which names the car's mesh and which of its
 * materials the decal goes on. The mesh is Unreal's SkeletalMesh; its best version comes first. Two blocks of it are
 * wanted, found by what they are (every number in them has to agree), not by a place in the file:
 *
 *   corners   int32 cpu | byte size 4 | int32 size | int32 count | the numbers of the points, three a triangle
 *   points    int32 uv sets | full uvs 0/1 | packed 0/1 | 6 floats | int32 bytes a point | int32 count | the points:
 *             tangent 4, normal 4, bones 4, weights 4, position 3 floats, uvs (half floats, or floats)
 *
 * About half of the bodies are in packages only the game itself opens. There is no shape for those.
 */

const fs = require("fs");
const path = require("path");

const half = (h) => {
  const s = h & 0x8000 ? -1 : 1;
  const e = (h >> 10) & 31;
  const f = h & 1023;
  return e === 0 ? s * f * 2 ** -24 : e === 31 ? 0 : s * (1 + f / 1024) * 2 ** (e - 15);
};

/** Unreal's properties of an object: { name: value } for the few kinds asked for here */
function props(pkg, b, from) {
  const out = {};
  let o = from;
  const name = () => {
    const i = b.readInt32LE(o);
    o += 8;
    return pkg.names[i];
  };
  for (let guard = 0; guard < 200 && o + 8 <= b.length; guard++) {
    const key = name();
    if (key === undefined || key === "None") break;
    const kind = name();
    if (kind === undefined || o + 8 > b.length) break;
    const size = b.readInt32LE(o);
    o += 8;
    if (kind === "BoolProperty") {
      o += 1;
      continue;
    }
    if (kind === "StructProperty" || kind === "ByteProperty") o += 8;
    if (size < 0 || o + size > b.length) break;
    if (kind === "StructProperty" && /Axle$/.test(key)) out[key] = props(pkg, b.subarray(0, o + size), o).out;
    if (kind === "FloatProperty") out[key] = b.readFloatLE(o);
    if (kind === "IntProperty" || kind === "ObjectProperty") out[key] = b.readInt32LE(o);
    o += size;
  }
  return { out, end: o };
}

const WHEEL = /^([FB])([LR])_WheelTranslation_jnt$/;
/** where the wheels stand, from the mesh's bones: [{ at: [x, y, z], r, w }]; none when they cannot be read */
function wheels(pkg, b, from, front, back) {
  // the sphere around it (7 numbers), its materials, two offsets, then the bones, 52 bytes each
  const out = [];
  let o = from + 28;
  const materials = o + 4 <= b.length ? b.readInt32LE(o) : -1;
  if (materials < 0 || materials > 32) return out;
  o += 4 + materials * 4 + 24;
  const n = o + 4 <= b.length ? b.readInt32LE(o) : 0;
  if (n < 1 || n > 256 || o + 4 + n * 52 > b.length) return out;
  for (let k = 0; k < n; k++) {
    const at = o + 4 + k * 52;
    const m = WHEEL.exec(pkg.names[b.readInt32LE(at)] || "");
    if (!m) continue;
    const size = m[1] === "F" ? front : back;
    const pos = [b.readFloatLE(at + 28), b.readFloatLE(at + 36), b.readFloatLE(at + 32)];
    if (pos.every((v) => Math.abs(v) < 400)) out.push({ at: pos.map((v) => Math.round(v * 100) / 100), r: size.r, w: size.w });
  }
  return out;
}

function points(b, from) {
  for (let o = from; o + 44 < b.length; o++) {
    const sets = b.readUInt32LE(o);
    if (sets < 1 || sets > 4) continue;
    const full = b.readUInt32LE(o + 4);
    if (full > 1 || b.readUInt32LE(o + 8) > 1) continue;
    const step = b.readUInt32LE(o + 36);
    const count = b.readUInt32LE(o + 40);
    if (step !== 28 + sets * (full ? 8 : 4) || count < 100 || count > 400000 || o + 44 + step * count > b.length) continue;
    return { sets, full: !!full, step, count, at: o + 44 };
  }
  return null;
}
function corners(b) {
  for (let o = 0; o + 13 < b.length; o++) {
    const s = b[o + 4];
    if ((s !== 2 && s !== 4) || b.readUInt32LE(o) > 1 || b.readUInt32LE(o + 5) !== s) continue;
    const count = b.readUInt32LE(o + 9);
    if (count < 300 || count % 3 || o + 13 + count * s > b.length) continue;
    return { size: s, count, at: o + 13, head: o };
  }
  return null;
}
/** the parts of the mesh by material, which stand right before the corners: [{ material, from, tris }] */
function sections(b, c) {
  for (let n = 1; n <= 24; n++) {
    const at = c.head - n * 13 - 4;
    if (at < 0) return null;
    if (b.readUInt32LE(at) !== n) continue;
    const out = [];
    let sum = 0;
    for (let k = 0; k < n; k++) {
      const o = at + 4 + k * 13;
      const s = { material: b.readUInt16LE(o), from: b.readUInt32LE(o + 4), tris: b.readUInt32LE(o + 8) };
      if (s.from !== sum || s.material > 31) break;
      sum += s.tris * 3;
      out.push(s);
    }
    if (out.length === n && sum === c.count) return out;
  }
  return null;
}

/**
 * The shape in a body's package: { skin, rest } each { position: Float32Array, normal: Int8Array, uv: Float32Array,
 * index: Uint32Array }, in centimetres, x forwards, y up, z to the right. null when there is none to read.
 * @param {any} reader the game's own package reader (boards/rlpkg.js) @param {string} file
 */
function read(reader, file) {
  const pkg = reader.read(file);
  const at = (i) => (i > 0 ? pkg.exports[i - 1] : i < 0 ? pkg.imports[-i - 1] : null);
  const kind = (e) => (at(e.classRef) || {}).name;
  const assets = pkg.exports.filter((e) => e.serialSize && kind(e) === "ProductAsset_Body_TA");
  const stem = path.basename(file).replace(/_SF\.upk$/i, "").toLowerCase();
  const asset = assets.find((e) => e.name.toLowerCase() === stem) || assets.find((e) => !/_dev/i.test(e.name)) || assets[0];
  if (!asset) return null;
  const p = props(pkg, reader.exportData(pkg, asset), 4).out;
  const mesh = p.Mesh > 0 ? pkg.exports[p.Mesh - 1] : null;
  if (!mesh || !mesh.serialSize) return null;
  const b = reader.exportData(pkg, mesh);
  const c = corners(b);
  const v = c && points(b, c.at + c.count * c.size);
  const parts = c && sections(b, c);
  if (!v || !parts) return null;
  const skinMaterial = p.SkinMaterialIndex || 0;
  const corner = (i) => (c.size === 4 ? b.readUInt32LE(c.at + i * 4) : b.readUInt16LE(c.at + i * 2));
  const uvOf = (n) => {
    const o = v.at + n * v.step + 28;
    return v.full ? [b.readFloatLE(o), b.readFloatLE(o + 4)] : [half(b.readUInt16LE(o)), half(b.readUInt16LE(o + 2))];
  };
  const build = (list) => {
    const total = list.reduce((a, s) => a + s.tris * 3, 0);
    const index = new Uint32Array(total);
    // a point, and by how many whole pictures it is moved: the game repeats a decal's picture, and some cars (Masamune)
    // have their places on the picture beside it
    const seen = new Map();
    const made = [];
    let k = 0;
    for (const s of list)
      for (let i = s.from; i < s.from + s.tris * 3; i += 3) {
        const three = [corner(i), corner(i + 1), corner(i + 2)];
        if (three.some((n) => n >= v.count)) return null;
        const uvs = three.map(uvOf);
        const [du, dv] = [0, 1].map((a) => Math.floor((uvs[0][a] + uvs[1][a] + uvs[2][a]) / 3) || 0);
        three.forEach((n, j) => {
          const key = n + "," + du + "," + dv;
          let to = seen.get(key);
          if (to === undefined) {
            seen.set(key, (to = made.length));
            made.push([n, uvs[j][0] - du, uvs[j][1] - dv]);
          }
          index[k++] = to;
        });
      }
    const position = new Float32Array(made.length * 3);
    const normal = new Int8Array(made.length * 3);
    const uv = new Float32Array(made.length * 2);
    for (const [to, [n, x, y]] of made.entries()) {
      const o = v.at + n * v.step;
      // Unreal: x forwards, y right, z up
      position.set([b.readFloatLE(o + 16), b.readFloatLE(o + 24), b.readFloatLE(o + 20)], to * 3);
      normal.set([b[o + 4] - 128, b[o + 6] - 128, b[o + 5] - 128].map((d) => Math.max(-127, d)), to * 3);
      uv.set([x, y], to * 2);
    }
    return { position, normal, uv, index };
  };
  const skin = build(parts.filter((s) => s.material === skinMaterial));
  const rest = build(parts.filter((s) => s.material !== skinMaterial));
  if (!skin || !skin.index.length) return null;
  const size = (axle, r) => ({ r: (axle && axle.WheelMeshRadius) || r, w: (axle && axle.WheelWidth) || 12 });
  return { skin, rest: rest && rest.index.length ? rest : null, wheels: wheels(pkg, b, props(pkg, b, 4).end, size(p.FrontAxle, 12.5), size(p.BackAxle, 15)) };
}

/** the package file of a body among Rocket League's files, from the name its picture package has ("Body_Grain_T") */
function fileOf(files, thumbPackage) {
  const stem = String(thumbPackage || "").replace(/\.upk$/i, "").replace(/_SF$/i, "").replace(/_T$/i, "");
  if (!/^\w+$/.test(stem)) return null;
  const want = (stem + "_SF.upk").toLowerCase();
  return files.find((f) => f.toLowerCase() === want) || null;
}

const pack = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");
/** for the window: the numbers as text */
const forWindow = (m) => {
  const part = (x) => x && { position: pack(x.position), normal: pack(x.normal), uv: pack(x.uv), index: pack(x.index) };
  return m && { skin: part(m.skin), rest: part(m.rest), wheels: m.wheels };
};

module.exports = { read, fileOf, forWindow, half, corners, points, sections, exists: (f) => fs.existsSync(f) };
