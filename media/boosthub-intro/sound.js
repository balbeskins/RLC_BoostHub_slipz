"use strict";

/**
 * Score and sound design for the BoostHub film, fully synthesized here (no samples, no third-party music),
 * then muxed into the rendered video.
 *
 *   node media/boosthub-intro/sound.js      writes soundtrack.wav and adds it to boosthub-intro.mp4
 *
 * Music: A minor, 120 bpm. Atmosphere first, a pulse under the tagline, the full beat from the carousel on,
 * a breakdown for the SDK and one last hit on the logo. Sound design follows the cues in timeline.js, so
 * picture and sound move together. Deterministic: the same input always gives the same file.
 */

const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");
const TL = require("./timeline");

const SR = 48000;
const DUR = TL.DURATION;
const N = SR * DUR;
const TAU = Math.PI * 2;
const FFMPEG = process.env.FFMPEG || "ffmpeg";
const DIR = __dirname;
const BEAT = TL.BEAT;

// ------------------------------------------------------------------ buffers & helpers

const dry = [new Float32Array(N), new Float32Array(N)];
const pad = [new Float32Array(N), new Float32Array(N)]; // ducked by the kick
const rev = [new Float32Array(N), new Float32Array(N)]; // reverb send

let seed = 1337;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const noise = () => rnd() * 2 - 1;
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

/** place a generator; gen(t) returns a sample, or [left, right]; pan can be a number or a function of t */
function put(at, len, gen, { gain = 1, pan = 0, send = 0, bus = dry } = {}) {
  const s0 = Math.round(at * SR);
  const n = Math.round(len * SR);
  for (let k = 0; k < n; k++) {
    const i = s0 + k;
    if (i >= N) break;
    const t = k / SR;
    const v = gen(t);
    if (i < 0) continue;
    let l, r;
    if (Array.isArray(v)) { l = v[0] * gain; r = v[1] * gain; }
    else {
      const pn = typeof pan === "function" ? pan(t) : pan;
      l = v * gain * Math.cos(((pn + 1) * Math.PI) / 4);
      r = v * gain * Math.sin(((pn + 1) * Math.PI) / 4);
    }
    bus[0][i] += l; bus[1][i] += r;
    if (send) { rev[0][i] += l * send; rev[1][i] += r * send; }
  }
}

/** state-variable filter; mode "lp" | "bp" | "hp" */
function svf(mode) {
  let lp = 0, bp = 0;
  return (x, fc, damp = 0.7) => {
    const f = 2 * Math.sin((Math.PI * clamp(fc, 20, SR / 6)) / SR);
    const hp = x - lp - damp * bp;
    bp += f * hp;
    lp += f * bp;
    return mode === "lp" ? lp : mode === "bp" ? bp : hp;
  };
}

// ------------------------------------------------------------------ instruments

function kick(at, { gain = 0.8, deep = 1 } = {}) {
  let ph = 0;
  put(at, 0.55 * deep, (t) => {
    const f = 42 + 100 * Math.exp(-t * 34);
    ph += (TAU * f) / SR;
    const click = t < 0.003 ? noise() * (1 - t / 0.003) * 0.2 : 0;
    return Math.sin(ph) * Math.exp(-t * (6.5 / deep)) + click;
  }, { gain });
}

function hat(at, { gain = 0.08, pan = 0.25, open = false } = {}) {
  const hp = svf("hp");
  put(at, open ? 0.3 : 0.07, (t) => hp(noise(), 8000, 0.6) * Math.exp(-t * (open ? 16 : 75)), { gain, pan, send: 0.08 });
}

function clap(at, { gain = 0.12 } = {}) {
  const bp = svf("bp");
  put(at, 0.3, (t) => {
    const env = (t < 0.01 ? 1 : t < 0.02 ? 0.6 : t < 0.03 ? 0.8 : 1) * Math.exp(-t * 18);
    return bp(noise(), 1500, 0.9) * env;
  }, { gain, send: 0.35 });
}

function bass(at, midi, len = 0.45, gain = 0.28) {
  let ph = 0;
  const f = hz(midi);
  const lp = svf("lp");
  put(at, len, (t) => {
    ph += (TAU * f) / SR;
    const env = Math.min(1, t / 0.008) * Math.exp(-t * 3);
    const saw = ((ph / TAU) % 1) * 2 - 1;
    return (Math.sin(ph) * 0.8 + lp(saw, 320 + 900 * Math.exp(-t * 9), 0.9) * 0.35) * env;
  }, { gain });
}

/** soft chord pad: detuned sines with a few harmonics, slow attack and release */
function chord(at, len, notes, gain = 0.05) {
  for (const [v, midi] of notes.entries()) {
    for (const det of [-0.0018, 0, 0.0019]) {
      const f = hz(midi) * (1 + det);
      let ph = rnd() * TAU;
      put(at, len + 1.6, (t) => {
        ph += (TAU * f) / SR;
        const a = Math.min(1, t / 1.0);
        const r = t > len ? Math.exp(-(t - len) * 2.6) : 1;
        const trem = 1 + 0.05 * Math.sin(TAU * 0.25 * t + v);
        return (Math.sin(ph) + 0.26 * Math.sin(2 * ph) + 0.09 * Math.sin(3 * ph)) * a * r * trem;
      }, { gain, pan: (v - 1) * 0.4 + det * 140, send: 0.4, bus: pad });
    }
  }
}

/** short tonal pop */
function pop(at, midi, { gain = 0.12, pan = 0, decay = 22, send = 0.3 } = {}) {
  let ph = 0;
  const f0 = hz(midi);
  put(at, 0.4, (t) => {
    ph += (TAU * f0 * (1 + 0.05 * Math.exp(-t * 45))) / SR;
    return (Math.sin(ph) + 0.22 * Math.sin(2 * ph)) * Math.min(1, t / 0.002) * Math.exp(-t * decay);
  }, { gain, pan, send });
}

/** metallic bell (inharmonic partials) */
function bell(at, midi, { gain = 0.08, pan = 0, len = 2.6 } = {}) {
  const f0 = hz(midi);
  const parts = [[1, 1, 1.9], [2.76, 0.42, 3.2], [5.4, 0.2, 5.5], [8.93, 0.08, 8]];
  const ph = parts.map(() => 0);
  put(at, len, (t) => {
    let v = 0;
    parts.forEach(([r, a, d], j) => { ph[j] += (TAU * f0 * r) / SR; v += Math.sin(ph[j]) * a * Math.exp(-t * d); });
    return v * Math.min(1, t / 0.003);
  }, { gain, pan, send: 0.55 });
}

/** glassy shimmer: a cluster of high partials swelling in */
function shimmer(at, len, { gain = 0.04, notes = [81, 88, 93, 96] } = {}) {
  for (const [j, m] of notes.entries()) {
    let ph = rnd() * TAU;
    const f = hz(m);
    put(at + j * 0.05, len, (t) => {
      ph += (TAU * f * (1 + 0.002 * Math.sin(TAU * 5 * t))) / SR;
      const env = Math.sin(Math.PI * Math.min(1, t / len)) ** 2;
      return Math.sin(ph) * env;
    }, { gain, pan: (j - 1.5) * 0.4, send: 0.7 });
  }
}

/** filtered noise sweep; pan may travel */
function whoosh(at, len, { gain = 0.2, from = 300, to = 5000, pan = 0, damp = 0.55 } = {}) {
  const bp = svf("bp");
  put(at, len, (t) => {
    const p = t / len;
    return bp(noise(), from * Math.pow(to / from, p), damp) * Math.pow(Math.sin(Math.PI * p), 2);
  }, { gain, pan, send: 0.35 });
}

/** something flies past: rising then falling pitch and a pan from one side to the other */
function passBy(at, { gain = 0.16, dir = 1, len = 0.55 } = {}) {
  const bp = svf("bp");
  put(at - len / 2, len, (t) => {
    const p = t / len;
    const fc = 600 + 3800 * Math.exp(-Math.pow((p - 0.5) * 3.2, 2));
    return bp(noise(), fc, 0.45) * Math.exp(-Math.pow((p - 0.5) * 3.4, 2));
  }, { gain, pan: (t) => clamp(dir * ((t / len) * 2 - 1) * 0.9, -1, 1), send: 0.3 });
}

/** rising tension before a hit */
function riser(at, len, { gain = 0.14 } = {}) {
  const bp = svf("bp");
  let ph = 0;
  put(at, len, (t) => {
    const p = t / len;
    ph += (TAU * (160 * Math.pow(5, p))) / SR;
    return (bp(noise(), 350 * Math.pow(20, p), 0.5) * 0.9 + Math.sin(ph) * 0.2) * Math.pow(p, 2.4);
  }, { gain, send: 0.45 });
}

/** the big hit: deep kick, sub tail, a noise crack, a reversed swell is the riser before it */
function impact(at, { gain = 0.8, size = 1 } = {}) {
  kick(at, { gain, deep: 2.4 * size });
  let ph = 0;
  put(at, 3 * size, (t) => { ph += (TAU * 38) / SR; return Math.sin(ph) * Math.exp(-t * (1.4 / size)) * Math.min(1, t / 0.012); }, { gain: gain * 0.5 });
  const lp = svf("lp");
  put(at, 1.4 * size, (t) => lp(noise(), 2800 * Math.exp(-t * 2.6), 0.8) * Math.exp(-t * 5.5), { gain: gain * 0.5, send: 0.7 });
}

function click(at, { gain = 0.05, pan = 0 } = {}) {
  const hp = svf("hp");
  const tone = 2200 + rnd() * 1400;
  let ph = 0;
  put(at, 0.03, (t) => { ph += (TAU * tone) / SR; return (hp(noise(), 3000, 0.7) * 0.7 + Math.sin(ph) * 0.3) * Math.exp(-t * 260); }, { gain, pan });
}

/** a soft low thump under kinetic words */
function thump(at, { gain = 0.18 } = {}) {
  let ph = 0;
  put(at, 0.35, (t) => { ph += (TAU * (70 + 60 * Math.exp(-t * 30))) / SR; return Math.sin(ph) * Math.exp(-t * 14); }, { gain });
}

/** a tone that glides up, for the rings */
function glide(at, from, to, len, { gain = 0.05, pan = 0 } = {}) {
  let ph = 0;
  put(at, len + 0.6, (t) => {
    const p = Math.min(1, t / len);
    ph += (TAU * hz(from + (to - from) * (1 - Math.pow(1 - p, 3)))) / SR;
    const env = Math.min(1, t / 0.05) * (t > len ? Math.exp(-(t - len) * 6) : 1);
    return (Math.sin(ph) + 0.3 * Math.sin(2 * ph)) * env;
  }, { gain, pan, send: 0.4 });
}

// ------------------------------------------------------------------ music

const PENTA = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84, 86, 88];
const AM = [57, 60, 64], F = [53, 57, 60], C = [55, 60, 64], G = [55, 59, 62];
const PROG = [F, C, G, AM];
const ROOT = new Map([[AM, 45], [F, 41], [C, 48], [G, 43]]);

// atmosphere
chord(0, 7.6, [45, 52, 57], 0.03);
{ const lp = svf("lp"); put(0, 8.2, (t) => lp(noise(), 700 + 300 * Math.sin(t * .7), 0.9) * Math.min(1, t / 2) * (t > 7.4 ? Math.exp(-(t - 7.4) * 3) : 1), { gain: 0.03, send: 0.3 }); }

// tagline: a pulse
chord(8.0, 3.6, AM, 0.045);
for (let t = 8; t < 11.5; t += BEAT) { bass(t, 45, 0.3, 0.16); if (t >= 10) hat(t + BEAT / 2, { gain: 0.05 }); }

// full beat from the carousel to the SDK
const beats = [];
for (let t = 12; t < 39.5 - 1e-9; t += BEAT) beats.push(t);
for (const [n, t] of beats.entries()) {
  kick(t, { gain: n % 4 === 0 ? 0.75 : 0.58 });
  hat(t + BEAT / 2, { gain: 0.075, pan: 0.3 });
  if (n % 2 === 1) clap(t, { gain: 0.09 });
  if (n % 8 === 7) hat(t + BEAT * 0.75, { gain: 0.045, pan: -0.3 });
  if (n % 4 === 2) hat(t, { gain: 0.05, pan: -0.2, open: true });
}
for (let bar = 0; 12 + bar * 4 < 40; bar++) {
  const at = 12 + bar * 4;
  const ch = PROG[bar % 4];
  chord(at, Math.min(4, 40 - at), ch);
  for (let b = 0; b < 8 && at + b * BEAT < 39.5; b++) bass(at + b * BEAT, ROOT.get(ch) + (b === 6 ? 12 : 0) + (b === 3 ? 7 : 0));
}
// breakdown and the end
chord(39.6, 3.3, AM, 0.04);
chord(43.0, 3.6, [45, 57, 60, 64, 71], 0.045);

// ------------------------------------------------------------------ sound design from the timeline

for (const [at, kind, k] of TL.CUES) {
  switch (kind) {
    case "drone": break;
    case "spark": shimmer(at, 1.4, { gain: 0.03, notes: [88, 93, 100] }); bell(at + 0.05, 93, { gain: 0.03 }); break;
    case "streak": {
      // the trail comes from deep left, passes close on the right, then curls in
      whoosh(at, 1.5, { gain: 0.3, from: 180, to: 6000, pan: 0.2 });
      passBy(at + 1.15, { gain: 0.22, dir: -1, len: 0.9 });
      whoosh(at + 1.6, 0.9, { gain: 0.12, from: 4000, to: 900, pan: -0.2 });
      break;
    }
    case "riser": riser(at, (k || 0.6) * 1.0 + 0.2, { gain: 0.1 + (k || 0.5) * 0.06 }); break;
    case "impact": impact(at, { gain: 0.55 + (k || 0.5) * 0.4, size: 0.6 + (k || 0.5) * 0.5 }); if ((k || 0) >= 0.7) bell(at + 0.02, 81, { gain: 0.06 }); break;
    case "letters": for (let i = 0; i < 8; i++) pop(at + i * 0.055, PENTA[5 + i], { gain: 0.045, pan: (i - 3.5) * 0.12, decay: 34 }); break;
    case "sheen": shimmer(at, 1.0, { gain: 0.025 }); break;
    case "fly": whoosh(at - 0.08, 0.75, { gain: 0.22, from: 250, to: 7000, damp: 0.5 }); thump(at + 0.3, { gain: 0.12 }); break;
    case "word": thump(at, { gain: 0.1 }); pop(at, 69, { gain: 0.025, decay: 30 }); break;
    case "cards": for (let i = 0; i < 8; i++) pop(at + i * 0.06, PENTA[3 + (i % 6)], { gain: 0.05, pan: -0.6 + i * 0.17, decay: 26 }); break;
    case "tunnel": for (let i = 0; i < 7; i++) { const a = i * 2.3 + 0.6; passBy(18.5 + i * BEAT, { gain: 0.15, dir: Math.cos(a) > 0 ? 1 : -1, len: 0.45 }); pop(18.5 + i * BEAT, PENTA[2 + i], { gain: 0.06, pan: Math.cos(a) * 0.6 }); } break;
    case "rings": [0, 1, 2].forEach((i) => glide(at + i * 0.22, 57 + i * 3, 69 + i * 3, 1.4, { gain: 0.035, pan: 0.4 })); bell(at + 1.7, 84, { gain: 0.04, pan: 0.4 }); break;
    case "posts": for (let i = 0; i < 7; i++) { pop(at + i * 0.22, 76, { gain: 0.05, pan: 0.4, decay: 30 }); pop(at + i * 0.22 + 0.06, 81, { gain: 0.045, pan: 0.4, decay: 30 }); } break;
    case "bells": [72, 76, 79, 84].forEach((m, i) => bell(at + i * 0.18, m, { gain: 0.06, pan: [-0.6, 0.6, -0.8, 0.8][i] })); break;
    case "globe": shimmer(at, 2.4, { gain: 0.03, notes: [69, 76, 81, 88] }); break;
    case "arcs": for (let i = 0; i < 8; i++) glide(at + i * 0.12, 76, 88, 0.35, { gain: 0.018, pan: 0.5 }); break;
    case "typing": for (let t = at; t < at + 1.5; t += 0.045 + rnd() * 0.05) click(t, { gain: 0.055, pan: 0.35 }); break;
    case "tab": pop(at, 81, { gain: 0.09, pan: 0.3 }); pop(at + 0.07, 88, { gain: 0.06, pan: 0.3 }); break;
    case "link": bell(at, 88, { gain: 0.04 }); break;
    default: break;
  }
}

// ------------------------------------------------------------------ mix

/** small Schroeder reverb on the send bus */
function reverb(input, offset) {
  const out = new Float32Array(N);
  const combs = [1557, 1617, 1491, 1422, 1277].map((d) => ({ d: d + offset, buf: new Float32Array(d + offset), i: 0, lp: 0 }));
  const aps = [225, 556, 441].map((d) => ({ d: d + offset, buf: new Float32Array(d + offset), i: 0 }));
  for (let n = 0; n < N; n++) {
    const x = input[n] * 0.22;
    let s = 0;
    for (const c of combs) {
      const y = c.buf[c.i];
      c.lp = y * 0.7 + c.lp * 0.3;
      c.buf[c.i] = x + c.lp * 0.86;
      c.i = (c.i + 1) % c.d;
      s += y;
    }
    for (const a of aps) {
      const y = a.buf[a.i];
      const v = s + y * 0.5;
      a.buf[a.i] = v;
      a.i = (a.i + 1) % a.d;
      s = y - v * 0.5;
    }
    out[n] = s;
  }
  return out;
}
const wet = [reverb(rev[0], 0), reverb(rev[1], 23)];

// sidechain: the pad breathes with the kick
const duck = new Float32Array(N).fill(1);
for (const t of beats) {
  const s0 = Math.round(t * SR);
  for (let k = 0; k < SR * 0.4 && s0 + k < N; k++) duck[s0 + k] = Math.min(duck[s0 + k], 1 - 0.5 * Math.exp(-(k / SR) * 9));
}

const mix = [new Float32Array(N), new Float32Array(N)];
let peak = 0;
for (let c = 0; c < 2; c++) {
  for (let n = 0; n < N; n++) {
    const t = n / SR;
    const fade = Math.min(1, t / 0.02) * Math.min(1, (DUR - t) / 1.2);
    const v = Math.tanh((dry[c][n] + pad[c][n] * duck[n] + wet[c][n] * 0.85) * 1.15) * fade;
    mix[c][n] = v;
    peak = Math.max(peak, Math.abs(v));
  }
}

// ------------------------------------------------------------------ write & mux

const wav = Buffer.alloc(44 + N * 4);
wav.write("RIFF", 0); wav.writeUInt32LE(36 + N * 4, 4); wav.write("WAVE", 8);
wav.write("fmt ", 12); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
wav.writeUInt32LE(SR, 24); wav.writeUInt32LE(SR * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34);
wav.write("data", 36); wav.writeUInt32LE(N * 4, 40);
const norm = 0.89 / (peak || 1);
for (let n = 0; n < N; n++) {
  wav.writeInt16LE(Math.round(clamp(mix[0][n] * norm, -1, 1) * 32767), 44 + n * 4);
  wav.writeInt16LE(Math.round(clamp(mix[1][n] * norm, -1, 1) * 32767), 46 + n * 4);
}
const wavFile = path.join(DIR, "soundtrack.wav");
fs.writeFileSync(wavFile, wav);
console.log(`soundtrack.wav written (peak ${peak.toFixed(2)} before normalising)`);

const video = path.join(DIR, "boosthub-intro.mp4");
if (fs.existsSync(video) && !process.argv.includes("--wav-only")) {
  const tmp = path.join(DIR, "boosthub-intro.tmp.mp4");
  execFileSync(FFMPEG, ["-y", "-loglevel", "error", "-i", video, "-i", wavFile, "-map", "0:v", "-map", "1:a",
    "-c:v", "copy", "-af", "loudnorm=I=-15:TP=-1.5:LRA=11", "-ar", "48000", "-c:a", "aac", "-b:a", "256k", "-shortest", tmp]);
  fs.renameSync(tmp, video);
  console.log("sound added to boosthub-intro.mp4");

  // a small copy for Discord (10 MB upload limit): grain off (it costs the most bits), two passes at a fixed size
  const share = path.join(DIR, "boosthub-intro-discord.mp4");
  const kbps = Math.floor(((9.3 * 8 * 1024) / DUR) - 128);
  const common = ["-y", "-loglevel", "error", "-i", video, "-vf", "hqdn3d=3:2:5:4", "-c:v", "libx264", "-preset", "slow", "-tune", "film", "-b:v", kbps + "k", "-pix_fmt", "yuv420p"];
  const nul = process.platform === "win32" ? "NUL" : "/dev/null";
  execFileSync(FFMPEG, [...common, "-pass", "1", "-passlogfile", path.join(DIR, "x264pass"), "-an", "-f", "mp4", nul]);
  execFileSync(FFMPEG, [...common, "-pass", "2", "-passlogfile", path.join(DIR, "x264pass"), "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", share]);
  for (const f of fs.readdirSync(DIR)) if (f.startsWith("x264pass")) fs.rmSync(path.join(DIR, f), { force: true });
  console.log(`Discord copy: boosthub-intro-discord.mp4 (${(fs.statSync(share).size / 1048576).toFixed(1)} MB)`);
}
