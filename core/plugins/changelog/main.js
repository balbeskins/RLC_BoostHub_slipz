// @ts-check
"use strict";

/**
 * Update logs: BoostHub's CHANGELOG.md and FEATURES.md for the window (the button in the main menu).
 *
 * Where they are: a release puts both into core\ (scripts/make-release.js, so the updater brings them along); in the
 * repository and a dev install they sit next to core\. Read again when a file changed, never written.
 */

const fs = require("fs");
const path = require("path");
const P = require("./parse");

module.exports = function activate(ctx) {
  const core = path.resolve(ctx.dir, "..", "..");
  const find = (name) => [path.join(core, name), path.join(core, "..", name)].find((f) => fs.existsSync(f)) || null;

  let cache = null;
  function read() {
    const files = { changelog: find("CHANGELOG.md"), features: find("FEATURES.md") };
    const stamp = Object.values(files)
      .map((f) => (f ? `${f}:${fs.statSync(f).mtimeMs}` : "-"))
      .join("|");
    if (cache && cache.stamp === stamp) return cache.data;
    const text = (f) => {
      try {
        return f ? fs.readFileSync(f, "utf8") : "";
      } catch (e) {
        ctx.log.warn(`could not read ${f}: ${e.message}`);
        return "";
      }
    };
    const c = P.changelog(text(files.changelog));
    const data = { ok: !!files.changelog, current: ctx.core.version, ...c, features: P.features(text(files.features)) };
    cache = { stamp, data };
    ctx.log.info(`update logs: ${c.versions.length} versions, ${data.features.length} feature areas`);
    return data;
  }

  ctx.actions.register("view", () => read(), { duringMatch: true });
  return {};
};
