// @ts-check
"use strict";

/**
 * Puts a downloaded BoostHub update in place. Runs at the very start, before the kernel and the plugins are loaded,
 * so no file of the update is in use yet.
 *
 * The updater (self-update.js) leaves in <data>/rlc-core/updates/staged/:
 *   ready.json   { version, from, write: [{ path, sha256 }], remove: [path] }
 *   files/...    the new files, under their install paths
 * Here every staged file is checked again, the files it replaces go to updates/backup/ first, then the new ones are
 * written (each through a temporary file and a rename) and the old ones removed. If anything fails, everything
 * written so far is put back from the backup and the update is set aside (failed.json), so the game still starts
 * as it was and the next start does not try again. The outcome goes to updates/result.json for the window.
 *
 * Never on a developer install (install.json "mode": "dev", or core/ is a link to a repository).
 */

const fs = require("fs");
const path = require("path");
const pkg = require("./update-package");

/**
 * @param {{ installRoot: string, updatesDir: string, log?: (level: string, msg: string) => void, now?: () => Date }} o
 * @returns {{ applied: boolean, version?: string, from?: string, error?: string, skipped?: string }}
 */
function applyStaged(o) {
  const log = o.log || (() => {});
  const now = o.now || (() => new Date());
  const staged = path.join(o.updatesDir, "staged");
  const readyFile = path.join(staged, "ready.json");
  if (!fs.existsSync(readyFile)) return { applied: false };
  let ready;
  try {
    ready = JSON.parse(fs.readFileSync(readyFile, "utf8"));
  } catch (e) {
    setAside(staged, "the staged update's ready.json is broken");
    return { applied: false, error: "ready.json broken" };
  }
  const skip = devInstall(o.installRoot);
  if (skip) {
    log("warn", `update ${ready.version} not put in place: ${skip}`);
    fs.rmSync(staged, { recursive: true, force: true });
    return { applied: false, skipped: skip };
  }

  // downloaded for another version than the one installed now (e.g. a newer ZIP was installed by hand meanwhile)
  const current = installedVersion(o.installRoot);
  if (ready.from && current && ready.from !== current) {
    log("warn", `update ${ready.version} was downloaded for ${ready.from}, but ${current} is installed now: set aside`);
    fs.rmSync(staged, { recursive: true, force: true });
    return { applied: false, skipped: "made for another version" };
  }

  const backup = path.join(o.updatesDir, "backup");
  /** @type {{ path: string, existed: boolean }[]} */
  const done = [];
  try {
    // 1. everything there and unchanged since the download?
    const write = Array.isArray(ready.write) ? ready.write : [];
    const remove = Array.isArray(ready.remove) ? ready.remove : [];
    for (const f of write) {
      if (!pkg.safePath(f.path)) throw new Error(`path refused: ${f.path}`);
      const src = path.join(staged, "files", f.path);
      if (pkg.sha256(fs.readFileSync(src)) !== f.sha256) throw new Error(`staged file damaged: ${f.path}`);
    }
    for (const rel of remove) if (!pkg.safePath(rel)) throw new Error(`path refused: ${rel}`);

    // 2. backup of what is replaced or removed
    fs.rmSync(backup, { recursive: true, force: true });
    fs.mkdirSync(backup, { recursive: true });
    for (const rel of [...write.map((f) => f.path), ...remove]) {
      const dest = path.join(o.installRoot, rel);
      if (fs.existsSync(dest)) {
        fs.mkdirSync(path.dirname(path.join(backup, rel)), { recursive: true });
        fs.copyFileSync(dest, path.join(backup, rel));
      }
    }

    // 3. the new files, then the removals
    for (const f of write) {
      const dest = path.join(o.installRoot, f.path);
      const existed = fs.existsSync(dest);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      const tmp = `${dest}.bh-new`;
      fs.copyFileSync(path.join(staged, "files", f.path), tmp);
      flush(tmp);
      done.push({ path: f.path, existed });
      fs.renameSync(tmp, dest);
    }
    for (const rel of remove) {
      const dest = path.join(o.installRoot, rel);
      if (!fs.existsSync(dest)) continue;
      done.push({ path: rel, existed: true });
      fs.rmSync(dest, { force: true });
      removeEmptyDirs(path.dirname(dest), o.installRoot);
    }
  } catch (e) {
    const msg = String((e && /** @type {any} */ (e).message) || e);
    log("error", `update ${ready.version} could not be put in place, everything is put back: ${msg}`);
    for (const d of done.reverse()) {
      const dest = path.join(o.installRoot, d.path);
      try {
        fs.rmSync(`${dest}.bh-new`, { force: true });
        if (d.existed) {
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.copyFileSync(path.join(backup, d.path), dest);
        } else fs.rmSync(dest, { force: true });
      } catch (e2) {
        log("error", `could not put back ${d.path}: ${(e2 && /** @type {any} */ (e2).message) || e2}`);
      }
    }
    setAside(staged, msg);
    writeJson(path.join(o.updatesDir, "result.json"), { ok: false, version: ready.version, from: ready.from, error: msg, at: now().toISOString() });
    return { applied: false, version: ready.version, error: msg };
  }

  // the install's own record
  try {
    const infoFile = path.join(o.installRoot, "install.json");
    if (fs.existsSync(infoFile)) {
      const info = JSON.parse(fs.readFileSync(infoFile, "utf8"));
      info.coreVersion = ready.version;
      info.updatedAt = now().toISOString();
      writeJson(infoFile, info);
    }
  } catch (e) {
    /* only a record */
  }
  fs.rmSync(staged, { recursive: true, force: true });
  writeJson(path.join(o.updatesDir, "result.json"), {
    ok: true,
    version: ready.version,
    from: ready.from,
    files: (ready.write || []).length,
    removed: (ready.remove || []).length,
    parts: ready.parts || [],
    at: now().toISOString(),
  });
  log("info", `BoostHub updated from ${ready.from} to ${ready.version}: ${(ready.write || []).length} file(s) written, ${(ready.remove || []).length} removed`);
  return { applied: true, version: ready.version, from: ready.from };
}

/** Why this install must not update itself (a developer install), or null. @param {string} installRoot */
function devInstall(installRoot) {
  try {
    const info = JSON.parse(fs.readFileSync(path.join(installRoot, "install.json"), "utf8"));
    if (info && info.mode === "dev") return "developer install (install.json mode dev)";
  } catch (e) {
    // no install.json: an install whose installer stopped before its last step still has its folders (core, game,
    // installer) as copies: that is an installed BoostHub and may update. Anything else (a repository) is not.
    const real = (dir) => {
      try {
        const st = fs.lstatSync(path.join(installRoot, dir));
        return st.isDirectory() && !st.isSymbolicLink();
      } catch (e2) {
        return false;
      }
    };
    if (!(real("core") && real("game") && real("installer")) || fs.existsSync(path.join(installRoot, ".git"))) return "no install.json: not an installed BoostHub";
  }
  try {
    if (fs.lstatSync(path.join(installRoot, "core")).isSymbolicLink()) return "developer install (core is a link)";
  } catch (e) {
    return "no core folder";
  }
  return null;
}

/** core/package.json's version, or null @param {string} installRoot */
function installedVersion(installRoot) {
  try {
    return JSON.parse(fs.readFileSync(path.join(installRoot, "core", "package.json"), "utf8")).version || null;
  } catch (e) {
    return null;
  }
}

/** @param {string} staged @param {string} why */
function setAside(staged, why) {
  try {
    const ready = path.join(staged, "ready.json");
    if (fs.existsSync(ready)) fs.renameSync(ready, path.join(staged, "failed.json"));
    fs.writeFileSync(path.join(staged, "failed-why.txt"), why);
  } catch (e) {
    /* nothing more to do */
  }
}

/** @param {string} dir @param {string} stop */
function removeEmptyDirs(dir, stop) {
  let d = dir;
  while (d.length > stop.length && d.startsWith(stop)) {
    try {
      if (fs.readdirSync(d).length) return;
      fs.rmdirSync(d);
    } catch (e) {
      return;
    }
    d = path.dirname(d);
  }
}

/** @param {string} file @param {any} data */
function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.bh-new`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  flush(tmp);
  fs.renameSync(tmp, file);
}

/**
 * The file's bytes on the disk before it takes the place of the old one. Without it Windows may keep them in its
 * cache for a while: a PC that went off then left core\package.json and install.json full of zero bytes (the hub
 * then started without BoostHub, the repair stopped on "is not valid JSON"). @param {string} file
 */
function flush(file) {
  let fd = null;
  try {
    fd = fs.openSync(file, "r+");
    fs.fsyncSync(fd);
  } catch (e) {
    /* not every file system can: the write itself went through */
  } finally {
    if (fd != null) fs.closeSync(fd);
  }
}

module.exports = { applyStaged, devInstall };
