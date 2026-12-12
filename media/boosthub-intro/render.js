"use strict";

/**
 * Renders index.html frame by frame with headless Chrome and ffmpeg.
 *
 *   node media/boosthub-intro/render.js                      the film: boosthub-intro.mp4 (30 fps, motion blur, grain)
 *   node media/boosthub-intro/render.js --fps 60 --sub 4     other frame rate / sub-frames per frame
 *   node media/boosthub-intro/render.js --stills 2,9.5,20    single frames as PNG plus a contact sheet (for checking)
 *
 * Motion blur: every output frame is the average of --sub sub-frames spread over a 180° shutter, like a film camera.
 * Then sound.js adds the soundtrack. Uses a lot of CPU for a few minutes: don't run it while playing.
 * Needs Node 22+ (global WebSocket). CHROME / FFMPEG env vars override the paths.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { pathToFileURL } = require("url");

const arg = (name, def) => { const i = process.argv.indexOf("--" + name); return i > 0 ? process.argv[i + 1] : def; };
const FPS = Number(arg("fps", 30));
const SUB = Math.max(1, Number(arg("sub", 10)));
const SHUTTER = Number(arg("shutter", 0.5)); // part of a frame the shutter is open
const OUT = path.resolve(arg("out", path.join(__dirname, "boosthub-intro.mp4")));
const STILLS = arg("stills", "");
const STILL_DIR = path.resolve(arg("stilldir", path.join(os.tmpdir(), "boosthub-stills")));
const PORT = 9341;
const CHROME = process.env.CHROME || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const FFMPEG = process.env.FFMPEG || "ffmpeg";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function openPage() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "boosthub-render-"));
  const chrome = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
    "--window-size=1920,1080", "--hide-scrollbars", "--force-device-scale-factor=1",
    "--allow-file-access-from-files", "--no-first-run", "--mute-audio", "--force-color-profile=srgb", "about:blank",
  ], { stdio: "ignore" });

  let target;
  for (let i = 0; i < 50 && !target; i++) {
    try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); }
    catch { await sleep(200); }
  }
  if (!target) throw new Error("Chrome did not start");

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } };
  const send = (method, params = {}) => new Promise((r, j) => {
    const n = ++id; wait.set(n, (d) => (d.error ? j(new Error(d.error.message)) : r(d.result)));
    ws.send(JSON.stringify({ id: n, method, params }));
  });
  const evaluate = async (expr) => {
    const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };

  await send("Emulation.setDeviceMetricsOverride", { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: pathToFileURL(path.join(__dirname, "index.html")).href + "?t=0" });
  for (let i = 0; i < 100 && !(await evaluate("!!window.__seek && document.readyState === 'complete'").catch(() => false)); i++) await sleep(100);
  await evaluate("document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))))");
  const close = () => { ws.close(); chrome.kill(); setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch {} }, 500); };
  const shot = async (t, format = "jpeg") => {
    await evaluate(`window.__seek(${t})`);
    const { data } = await send("Page.captureScreenshot", format === "png" ? { format: "png" } : { format: "jpeg", quality: 94 });
    return Buffer.from(data, "base64");
  };
  return { evaluate, shot, close };
}

async function stills(page) {
  fs.mkdirSync(STILL_DIR, { recursive: true });
  const times = STILLS.split(",").map(Number).filter((x) => !Number.isNaN(x));
  const files = [];
  for (const t of times) {
    const f = path.join(STILL_DIR, `still-${String(t).replace(".", "_")}.png`);
    fs.writeFileSync(f, await page.shot(t, "png"));
    files.push(f);
  }
  const cols = 2, rows = Math.ceil(files.length / cols);
  const sheet = path.join(STILL_DIR, "sheet.jpg");
  const inputs = files.flatMap((f) => ["-i", f]);
  const pads = files.length % cols ? ["-f", "lavfi", "-i", "color=black:s=1920x1080"] : [];
  const n = files.length + (pads.length ? 1 : 0);
  const layout = Array.from({ length: n }, (_, i) => `${(i % cols) * 1920}_${Math.floor(i / cols) * 1080}`).join("|");
  await run(FFMPEG, ["-y", "-loglevel", "error", ...inputs, ...pads, "-filter_complex", `xstack=inputs=${n}:layout=${layout},scale=1600:-1`, "-frames:v", "1", sheet]);
  console.log(`stills: ${STILL_DIR}\nsheet: ${sheet}`);
}

function run(cmd, args) { return new Promise((r, j) => { const p = spawn(cmd, args, { stdio: "inherit" }); p.on("close", (c) => (c ? j(new Error(`${cmd} exited ${c}`)) : r())); }); }

async function film(page) {
  const duration = await page.evaluate("window.__duration");
  const vf = [
    SUB > 1 ? `tmix=frames=${SUB}` : null,
    SUB > 1 ? `select='eq(mod(n\\,${SUB})\\,${SUB - 1})'` : null,
    `setpts=N/(${FPS}*TB)`,
    "noise=c0s=4:c0f=t+u",       // film grain, after the blur so it stays crisp
    "format=yuv420p",
  ].filter(Boolean).join(",");
  const ff = spawn(FFMPEG, ["-y", "-f", "image2pipe", "-framerate", String(FPS * SUB), "-c:v", "mjpeg", "-i", "-",
    "-vf", vf, "-r", String(FPS), "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-tune", "film", "-movflags", "+faststart", OUT],
  { stdio: ["pipe", "ignore", "inherit"] });

  const frames = Math.round(duration * FPS);
  const started = Date.now();
  for (let f = 0; f < frames; f++) {
    for (let k = 0; k < SUB; k++) {
      const off = SUB > 1 ? (k / (SUB - 1) - 0.5) * SHUTTER : 0;
      const t = Math.min(duration - 1e-3, Math.max(0, (f + off) / FPS));
      const buf = await page.shot(t);
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once("drain", r));
    }
    if (f % FPS === 0) {
      const done = f / frames, el = (Date.now() - started) / 1000;
      process.stdout.write(`\r${Math.round(done * 100)}%  ${done > 0 ? Math.round(el / done - el) + " s left" : ""}     `);
    }
  }
  ff.stdin.end();
  await new Promise((r) => ff.on("close", r));
  console.log(`\rdone: ${OUT}`);
}

(async () => {
  const page = await openPage();
  try { if (STILLS) await stills(page); else await film(page); }
  finally { page.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
