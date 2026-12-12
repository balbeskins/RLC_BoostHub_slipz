"use strict";

/**
 * Car presets: makes the item pictures for the editor inside Rocket League, in a worker thread so the game's
 * window never waits (a picture is a decrypt, an unzip and a scale: a few ms each, thousands of them).
 *
 * workerData: { cookedDir, key (Buffer), outDir, size }
 * in:  { jobs: ["Wheel_Crypt_T_SF", ...], first: bool }   first: put them before what is waiting
 *      { stop: true }
 * out: { pkg, result: "made" | "kept" | "none" | "error", error? }, { idle: true } when nothing waits
 */

const { parentPort, workerData } = require("worker_threads");
const path = require("path");
const thumbs = require("./thumbs");

const { cookedDir, outDir } = workerData;
const key = Buffer.from(workerData.key);
const size = workerData.size || 128;
const queue = [];
const queued = new Set();
let running = false;
let stopped = false;

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function run() {
  if (running) return;
  running = true;
  while (queue.length && !stopped) {
    const pkg = queue.shift();
    queued.delete(pkg);
    let msg;
    try {
      const result = thumbs.writePictureFile(cookedDir, key, pkg, path.join(outDir, pkg + ".png"), size);
      msg = { pkg, result };
    } catch (e) {
      msg = { pkg, result: "error", error: (e && e.message) || String(e) };
    }
    parentPort.postMessage(msg);
    // a breath between pictures: the machine also runs Rocket League
    await pause(msg.result === "kept" ? 0 : 6);
  }
  running = false;
  if (!stopped) parentPort.postMessage({ idle: true });
}

parentPort.on("message", (m) => {
  if (!m) return;
  if (m.stop) {
    stopped = true;
    process.exit(0);
  }
  const jobs = (Array.isArray(m.jobs) ? m.jobs : []).filter((p) => typeof p === "string" && /^[A-Za-z0-9_\-]+$/.test(p));
  if (m.first) {
    for (const p of jobs.reverse()) {
      if (queued.has(p)) queue.splice(queue.indexOf(p), 1);
      queue.unshift(p);
      queued.add(p);
    }
  } else
    for (const p of jobs)
      if (!queued.has(p)) {
        queue.push(p);
        queued.add(p);
      }
  run();
});
