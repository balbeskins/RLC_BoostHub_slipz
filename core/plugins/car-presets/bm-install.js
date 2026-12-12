"use strict";

/**
 * Car presets: puts BoostHub's own BakkesMod plugin (RLCareerCore.dll) into BakkesMod, and takes it out.
 *
 *   install:   plugins\RLCareerCore.dll (copied when missing or different) + "plugin load rlcareercore" in
 *              cfg\plugins.cfg (added once). BakkesMod loads it at the next start of Rocket League.
 *   uninstall: the DLL and exactly that line go again, and the plugin's pictures (data\rlcareercore\thumbs).
 *
 * Only while Rocket League is closed (BakkesMod holds the DLL and rewrites its cfg while it runs): the caller
 * says so with `running`. Idempotent: running it again changes nothing. Every step is reported, for the log.
 * No game access here: tested against a folder of its own.
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DLL = "RLCareerCore.dll";
const NAME = "rlcareercore";
const LINE = "plugin load " + NAME;
const LINE_RE = /^\s*plugin\s+load\s+rlcareercore\s*$/i;

const sha1 = (file) => crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex");
const exists = (p) => {
  try {
    fs.statSync(p);
    return true;
  } catch (e) {
    return false;
  }
};

function files(bmDir) {
  return {
    plugins: path.join(bmDir, "plugins"),
    dll: path.join(bmDir, "plugins", DLL),
    cfg: path.join(bmDir, "cfg", "plugins.cfg"),
    data: path.join(bmDir, "data", NAME),
    thumbs: path.join(bmDir, "data", NAME, "thumbs"),
  };
}

/** what is there now: { bm, dll, line, same } (same: the installed DLL is the one we ship) */
function state({ bmDir, dll }) {
  if (!bmDir || !exists(path.join(bmDir, "plugins"))) return { bm: false, dll: false, line: false, same: false };
  const f = files(bmDir);
  const has = exists(f.dll);
  let line = false;
  try {
    line = fs.readFileSync(f.cfg, "utf8").split(/\r?\n/).some((l) => LINE_RE.test(l));
  } catch (e) {
    line = false;
  }
  let same = false;
  try {
    same = has && !!dll && exists(dll) && sha1(dll) === sha1(f.dll);
  } catch (e) {
    same = false;
  }
  return { bm: true, dll: has, line, same };
}

/**
 * @param {{ bmDir: string, dll: string, running: boolean|null }} o
 *   running: is Rocket League running (null: unknown, treated as running)
 * @returns {{ ok: boolean, changed: boolean, actions: string[], why?: string }}
 */
function install({ bmDir, dll, running }) {
  if (running !== false) return { ok: false, changed: false, actions: [], why: running === null ? "it is not known whether Rocket League runs" : "Rocket League runs" };
  if (!bmDir || !exists(path.join(bmDir, "plugins"))) return { ok: false, changed: false, actions: [], why: "BakkesMod was not found" };
  if (!dll || !exists(dll)) return { ok: false, changed: false, actions: [], why: "the plugin file is missing (" + DLL + ")" };
  const f = files(bmDir);
  const actions = [];
  const st = state({ bmDir, dll });
  if (!st.same) {
    const tmp = f.dll + ".new";
    fs.copyFileSync(dll, tmp);
    fs.renameSync(tmp, f.dll);
    actions.push((st.dll ? "updated " : "copied ") + f.dll);
  }
  if (!st.line) {
    let text = "";
    try {
      text = fs.readFileSync(f.cfg, "utf8");
    } catch (e) {
      text = "";
    }
    const eol = /\r\n/.test(text) ? "\r\n" : "\n";
    const sep = text && !/\r?\n$/.test(text) ? eol : "";
    fs.mkdirSync(path.dirname(f.cfg), { recursive: true });
    fs.writeFileSync(f.cfg, text + sep + LINE + eol, "utf8");
    actions.push(`added "${LINE}" to ${f.cfg}`);
  }
  return { ok: true, changed: actions.length > 0, actions };
}

/** @param {{ bmDir: string, running: boolean|null }} o */
function uninstall({ bmDir, running }) {
  if (running !== false) return { ok: false, changed: false, actions: [], why: running === null ? "it is not known whether Rocket League runs" : "Rocket League runs" };
  if (!bmDir || !exists(path.join(bmDir, "plugins"))) return { ok: true, changed: false, actions: [] };
  const f = files(bmDir);
  const actions = [];
  try {
    const text = fs.readFileSync(f.cfg, "utf8");
    const lines = text.split(/(\r?\n)/);
    // keep every line but ours (with its line break)
    let out = "";
    let removed = 0;
    for (let i = 0; i < lines.length; i += 2) {
      const l = lines[i];
      const br = lines[i + 1] || "";
      if (LINE_RE.test(l)) removed++;
      else out += l + br;
    }
    if (removed) {
      fs.writeFileSync(f.cfg, out, "utf8");
      actions.push(`removed "${LINE}" from ${f.cfg}`);
    }
  } catch (e) {
    /* no plugins.cfg: nothing of ours in it */
  }
  if (exists(f.dll)) {
    fs.rmSync(f.dll, { force: true });
    actions.push("deleted " + f.dll);
  }
  if (exists(f.thumbs)) {
    fs.rmSync(f.thumbs, { recursive: true, force: true });
    actions.push("deleted the pictures in " + f.thumbs);
  }
  return { ok: true, changed: actions.length > 0, actions };
}

module.exports = { DLL, NAME, LINE, files, state, install, uninstall };
