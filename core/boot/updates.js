// @ts-check
"use strict";

const path = require("path");
const cp = require("child_process");

/**
 * Notices when RL Career Hub itself was updated (the core runs on a copy of the game, which then is
 * older) and lets the player update the copy from the game: the installer runs with the updated
 * game's own runtime, waits for this game to close, re-copies, patches and starts the game again.
 */
function setupGameUpdates({ kernel, installRoot, logger }) {
  let fs;
  try {
    fs = require("original-fs");
  } catch (e) {
    fs = require("fs");
  }
  const log = logger;
  const info = readJson(fs, path.join(installRoot, "install.json"));
  const hubDir = info.hubDir;

  const check = () => {
    if (!hubDir) return null;
    try {
      const asar = require(path.join(installRoot, "installer", "asar.js"));
      const archive = asar.readArchive(path.join(hubDir, "resources", "app.asar"));
      const version = JSON.parse(asar.readFile(archive, "package.json").toString("utf8")).version;
      return version && version !== kernel.gameVersion ? version : null;
    } catch (e) {
      log.warn("could not check the installed RL Career Hub version:", /** @type {Error} */ (e).message);
      return null;
    }
  };

  kernel.registerAction("core", "update.check", () => ({ current: kernel.gameVersion, available: check() }));
  kernel.registerAction("core", "update.run", () => {
    if (!check()) throw new Error("no update");
    const installer = path.join(installRoot, "installer", "install.js");
    const args = [installer, "--root", installRoot, "--hub", hubDir, "--no-shortcuts", "--wait-pid", String(process.pid), "--relaunch"];
    if (info.mode === "dev") args.push("--dev");
    const child = cp.spawn(path.join(hubDir, "RL Career Hub.exe"), args, {
      detached: true,
      stdio: "ignore",
      env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
      windowsHide: false,
    });
    child.unref();
    log.info("game update started, closing the game");
    setTimeout(() => require("electron").app.quit(), 300);
    return true;
  });

  const available = check();
  if (available) log.info(`RL Career Hub ${available} is installed, this copy is ${kernel.gameVersion}: update offered in the core menu`);
}

/** @param {any} fs @param {string} file */
function readJson(fs, file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (e) {
    return {};
  }
}

module.exports = { setupGameUpdates };
