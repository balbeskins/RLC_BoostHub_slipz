"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { Shell } = require("../core/renderer/shell");

// the navigation alone, on a stand-in for the window (select and selectSection need no DOM for game screens)
function fakeShell(tabs) {
  const s = Object.create(Shell.prototype);
  s.tabs = new Map(tabs.map((t) => [t.id, t]));
  s.lastTabOf = new Map();
  s.navSeq = 0;
  s.log = { warn() {}, error() {} };
  s.opened = [];
  s.closeMenu = () => {};
  s.closePage = () => {};
  s.showPage = () => {};
  s.update = () => {};
  s.tabsOf = (section) => [...s.tabs.values()].filter((t) => t.section === section).sort((a, b) => a.order - b.order);
  return s;
}

test("navigation: Team → Training is not what Team opens next time; every select counts", () => {
  const opened = [];
  const tab = (id, order, extra) => ({ id, section: "team", order, activate: () => opened.push(id), ...extra });
  const s = fakeShell([tab("hub.squad", 11), tab("career-ui.training", 12, { remember: false }), tab("player-staff.staff", 30, { render: () => {} }), { id: "hub.home", section: "home", order: 0, activate: () => opened.push("hub.home") }]);
  s.selectSection("team");
  assert.deepEqual(opened, ["hub.squad"]);
  s.select("career-ui.training");
  s.select("hub.home"); // E / Q away
  s.selectSection("team"); // and back over Team
  assert.equal(opened.at(-1), "hub.squad", "the squad, not the training again (Discord report: no way back to the team)");
  // a remembered tab still counts as before
  s.select("player-staff.staff");
  s.select("hub.home");
  s.selectSection("team");
  assert.equal(s.lastTabOf.get("team"), "player-staff.staff");
  assert.equal(s.navSeq, 7);
});
