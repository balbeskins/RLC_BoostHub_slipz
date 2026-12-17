"use strict";

/**
 * Update logs (core/plugins/changelog): BoostHub's own CHANGELOG.md and FEATURES.md read into versions, work in
 * progress, plans and the feature list; the release puts both into core\ so the updater brings them.
 */

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const P = require("../core/plugins/changelog/parse");
const { validateManifest } = require("../core/kernel/manifest");

const ROOT = path.join(__dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");

test("update logs: the real changelog, newest version first, the installed one among them", () => {
  const c = P.changelog(read("CHANGELOG.md"));
  const version = JSON.parse(read("core/package.json")).version;
  assert.ok(c.versions.length >= 40);
  assert.ok(c.versions.some((v) => v.version === version), "the version of this build has its section");
  assert.match(c.versions[0].version, /^\d+\.\d+\.\d+/);
  for (const v of c.versions) {
    assert.ok(v.title, v.version);
    assert.ok(v.groups.length && v.groups.every((g) => g.items.length), `${v.version} has its items`);
  }
  assert.ok(c.versions.filter((v) => v.date).every((v) => /^\d{4}-\d{2}-\d{2}$/.test(v.date)));
  assert.ok(c.planned.length && c.planned.every((g) => g.head && g.items.length));
  assert.ok(c.progress.every((e) => /not released/i.test(e.status)), "only what is not out yet");
});

test("update logs: groups, sub-points and what is in the works", () => {
  const text = [
    "## 🛠️ In Progress",
    "",
    "**New thing** *(built, not released; tests pass)*",
    "- **Part one**: does it.",
    "",
    "**Old thing** *(released in v0.2.0-beta.1)*",
    "- gone from here",
    "",
    "## 📋 Planned",
    "**Ranked**",
    "- **More.** Later.",
    "",
    "## [0.2.0-beta.2] – Something (2026-12-17)",
    "Installs with automatic updates on get it.",
    "- **A** first",
    "  - a detail",
    "### Fixed",
    "- B",
    "---",
    "## [0.1.0] – Base system (not released yet)",
    "### New",
    "- C",
  ].join("\n");
  const c = P.changelog(text);
  assert.deepEqual(c.progress, [{ title: "New thing", status: "built, not released; tests pass", items: [{ text: "**Part one**: does it.", sub: [] }] }]);
  assert.deepEqual(c.planned, [{ head: "Ranked", items: ["**More.** Later."] }]);
  assert.equal(c.versions[0].version, "0.2.0-beta.2");
  assert.equal(c.versions[0].date, "2026-12-17");
  assert.deepEqual(c.versions[0].groups, [
    { head: "", items: [{ text: "**A** first", sub: ["a detail"] }] },
    { head: "Fixed", items: [{ text: "B", sub: [] }] },
  ]);
  assert.equal(c.versions[1].title, "Base system (not released yet)");
  assert.equal(c.versions[1].date, null);
});

test("update logs: the feature list with its marks, by area", () => {
  const f = P.features(read("FEATURES.md"));
  assert.ok(f.length >= 10);
  const all = f.flatMap((a) => a.items);
  for (const mark of ["done", "progress", "planned"]) assert.ok(all.some((i) => i.mark === mark), mark);
  assert.ok(all.every((i) => !/^(✅|🛠|📋)/.test(i.text)), "the mark is taken off the text");
  const life = f.find((a) => /Player Life/.test(a.head));
  assert.equal(life.career, "player");
  assert.ok(f.every((a) => a.icon && a.head));
});

test("update logs: credits, the thanks of FEATURES.md and every tester of the crew list", () => {
  const thanks = P.thanks(read("FEATURES.md"));
  assert.ok(thanks.length >= 5);
  assert.ok(thanks.some((x) => /Liam/.test(x.text)));
  assert.ok(thanks.every((x) => !/^#/.test(x.text)));
  // the window's crew: every tester in crew.json under the tester role
  const crew = JSON.parse(read("core/plugins/crew/crew.json"));
  const testers = crew.people.filter((p) => p.role === "vanguard").map((p) => p.name);
  for (const n of ["CN", "mafe", "mintrivis"]) assert.ok(testers.includes(n), n);
  assert.match(read("core/plugins/changelog/main.js"), /crew", "crew\.json"/);
  assert.match(read("core/plugins/changelog/ui.js"), /\["credits", L\("Credits"/);
});

test("update logs: the plugin, and the release puts both files into core", () => {
  const raw = JSON.parse(read("core/plugins/changelog/plugin.json"));
  assert.deepEqual(validateManifest(raw).errors, []);
  const ui = read("core/plugins/changelog/ui.js");
  assert.match(ui, /hub:langButtonHtml/, "next to Setup & community bots, in front of the flag");
  assert.doesNotMatch(ui, /innerHTML/, "the texts go in as text");
  for (const f of ["plugin.json", "ui.js", "main.js", "parse.js"]) assert.doesNotMatch(read(`core/plugins/changelog/${f}`), /ß/, f);
  assert.match(read("scripts/make-release.js"), /\["CHANGELOG\.md", "FEATURES\.md"\]\) out\.push/);
});
