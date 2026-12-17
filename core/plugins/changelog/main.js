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

  /** the parts BoostHub uses that are not its own (THIRD_PARTY_NOTICES.md has the licences) */
  const PARTS = [
    { name: "RL Career Hub", by: "STA & Elekid", text: "The game BoostHub builds on. BoostHub ships none of its code." },
    { name: "BakkesMod", by: "BakkesMod team", text: "Loads BoostHub's plugin in Rocket League: scoreboard, car editor, titles, quick chat." },
    { name: "RLBot", by: "RLBot community", text: "Brings the bots into Rocket League matches." },
    { name: "Liquipedia", by: "Liquipedia contributors", text: "Real players, teams and nations (CC-BY-SA 3.0)." },
    { name: "OpenRLApi", by: "OpenRLApi contributors", text: "The list of Rocket League titles (MIT)." },
    { name: "Light Bots", by: "r1nnit", text: "Ideas and code for the light bot levels (MIT)." },
    { name: "Dear ImGui", by: "Omar Cornut", text: "The menus of the plugin in Rocket League (MIT)." },
    { name: "Rocket League rank emblems", by: "Psyonix / Epic Games", text: "The real rank emblems, used as fan content." },
  ];
  /** the crew by role (crew.json: who built BoostHub, RL Career Hub, the add-ons, the testers) */
  function crew() {
    try {
      const c = JSON.parse(fs.readFileSync(path.join(ctx.dir, "..", "crew", "crew.json"), "utf8"));
      return Object.entries(c.roles || {}).map(([key, r]) => ({ key, tag: r.tag, de: r.de, en: r.en, color: r.color, people: (c.people || []).filter((p) => p.role === key).map((p) => p.name) })).filter((r) => r.people.length);
    } catch (e) {
      ctx.log.warn(`credits: the crew list could not be read: ${e.message}`);
      return [];
    }
  }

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
    const feat = text(files.features);
    const data = { ok: !!files.changelog, current: ctx.core.version, ...c, features: P.features(feat), credits: { crew: crew(), thanks: P.thanks(feat), parts: PARTS } };
    cache = { stamp, data };
    ctx.log.info(`update logs: ${c.versions.length} versions, ${data.features.length} feature areas`);
    return data;
  }

  ctx.actions.register("view", () => read(), { duringMatch: true });
  return {};
};
