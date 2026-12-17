// @ts-check
"use strict";
// The chat list (career-ui chat.js) says who each contact is: a role label next to the name, taken from the
// game's row data (data-with in a player career, data-pid in a manager career) or a plugin's own data-role.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");

const dir = path.join(__dirname, "..", "core", "plugins", "career-ui");
const chat = require(path.join(dir, "chat.js"));
const css = fs.readFileSync(path.join(dir, "chat.css"), "utf8");
const { ROLES: STAFF } = require(path.join(__dirname, "..", "core", "plugins", "staff", "roles.js"));

test("chat roles: the game's two player-career contacts", () => {
  assert.strictEqual(chat.chatRole({ with: "manager" }), "coach");
  assert.strictEqual(chat.chatRole({ with: "agent" }), "agent");
});

test("chat roles: a manager career's rows are players", () => {
  assert.strictEqual(chat.chatRole({ pid: "42" }), "player");
  assert.strictEqual(chat.chatRole({ pid: "0" }), "player");
});

test("chat roles: a plugin's own row names its role, unknown roles get no label", () => {
  assert.strictEqual(chat.chatRole({ role: "social_media", with: "pr" }), "social_media");
  assert.strictEqual(chat.chatRole({ role: "teammate", pid: "7" }), "teammate");
  assert.strictEqual(chat.chatRole({ role: "nobody-knows", with: "agent" }), "agent");
  assert.strictEqual(chat.chatRole({ with: "somebody" }), null);
  assert.strictEqual(chat.chatRole({ pid: "" }), null);
  assert.strictEqual(chat.chatRole({}), null);
  assert.strictEqual(chat.chatRole(/** @type {any} */ (undefined)), null);
});

test("chat roles: every label in German and English, staff roles named as in the staff plugin", () => {
  for (const [key, label] of Object.entries(chat.ROLES)) {
    assert.ok(label.de && label.en, `${key} has both languages`);
  }
  for (const role of STAFF) {
    if (!chat.ROLES[role.key]) continue;
    assert.deepStrictEqual(chat.ROLES[role.key], role.name, `${role.key} matches the staff plugin`);
  }
});

test("chat roles: the label keeps its own colour in an open or unread row", () => {
  assert.match(css, /#office-root \.pc-row\.on \.cu-role/);
  assert.match(css, /\.cu-role\[data-role="coach"\]/);
});

test("chat roles: the people social adds to the list (own staff, friends, creators) have labels", () => {
  for (const k of ["personal_coach", "mental_coach", "physio", "analyst", "creator", "friend", "rival", "teammate", "player"]) assert.strictEqual(chat.chatRole({ role: k, pid: "1" }), k);
  // gold is the only accent: the coach's tag is gold, every other role the neutral tag (no blue agent, no green friend)
  assert.match(css, /\.cu-role\[data-role="coach"\]/);
  assert.doesNotMatch(css, /\.cu-role\[data-role="(agent|friend)"\]/);
});
