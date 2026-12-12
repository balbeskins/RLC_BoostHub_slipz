"use strict";

/**
 * Install, remove or look at BoostHub's BakkesMod plugin by hand (the hub does the same on its own while
 * Rocket League is closed, see core/plugins/car-presets/bm.js).
 *
 *   node scripts/bakkesmod-plugin.js state
 *   node scripts/bakkesmod-plugin.js install   [--bm <BakkesMod folder>] [--dll <RLCareerCore.dll>]
 *   node scripts/bakkesmod-plugin.js uninstall [--bm <BakkesMod folder>]
 *
 * The BakkesMod folder defaults to %APPDATA%\bakkesmod\bakkesmod; the DLL to the one scripts/build-bakkesmod.cmd
 * puts into core/plugins/car-presets/bakkesmod. Refuses while RocketLeague.exe runs.
 */

const path = require("path");
const { execFileSync } = require("child_process");
const bmInstall = require("../core/plugins/car-presets/bm-install");

function arg(name, def) {
  const i = process.argv.indexOf(name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

/** is Rocket League running (null: could not tell) */
function rlRunning() {
  try {
    const out = execFileSync("tasklist", ["/FI", "IMAGENAME eq RocketLeague.exe", "/NH", "/FO", "CSV"], { encoding: "utf8", windowsHide: true });
    return /"RocketLeague\.exe"/i.test(out);
  } catch (e) {
    return null;
  }
}

const what = process.argv[2] || "state";
const bmDir = arg("--bm", path.join(process.env.APPDATA || "", "bakkesmod", "bakkesmod"));
const dll = arg("--dll", path.join(__dirname, "..", "core", "plugins", "car-presets", "bakkesmod", bmInstall.DLL));

let r;
if (what === "install") r = bmInstall.install({ bmDir, dll, running: rlRunning() });
else if (what === "uninstall") r = bmInstall.uninstall({ bmDir, running: rlRunning() });
else if (what === "state") r = { ok: true, bmDir, dllFrom: dll, ...bmInstall.state({ bmDir, dll }), rocketLeague: rlRunning() };
else {
  console.error("use: state | install | uninstall");
  process.exit(2);
}
if (r.actions) for (const a of r.actions) console.log("- " + a);
if (r.why) console.log("not done: " + r.why);
if (what === "state") console.log(JSON.stringify(r, null, 2));
else if (r.ok && !r.changed) console.log("nothing to do");
process.exit(r.ok ? 0 : 1);
