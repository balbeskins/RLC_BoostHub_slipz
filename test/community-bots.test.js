"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const CB = require("../core/plugins/bot-tuning/community");

test("community bots: each bot has what the plugin needs; ranks inside Gold to Diamond", () => {
  for (const b of CB.CATALOG) {
    assert.ok(b.id && b.name && b.by && b.repo && /^[0-9a-f]{40}$/.test(b.ref) && b.path && b.license && /^https:\/\//.test(b.link), b.id);
    assert.ok(b.kind === "v4" ? !!b.cfg : !!b.entry, b.id);
    assert.ok(b.ranks[0] >= 6 && b.ranks[1] <= 14 && b.ranks[0] <= b.ranks[1], b.id);
    assert.ok(Array.isArray(b.pip) && b.sizes.length >= 1);
  }
});

test("community bots: the pick fits rank and team size, only installed bots, the same for a player every time", () => {
  const all = CB.CATALOG.map((b) => b.id);
  assert.equal(CB.pickFor(3, 2, "p1", all), null); // Silver: none
  assert.equal(CB.pickFor(16, 2, "p1", all), null); // Champion: the game's own
  assert.equal(CB.pickFor(7, 1, "p1", all).id, "stick"); // Gold 1v1: Stick
  assert.equal(CB.pickFor(7, 3, "p1", all), null); // Stick plays no teamplay
  assert.equal(CB.pickFor(10, 3, "p1", ["stick"]), null); // Kamael not installed
  const a = CB.pickFor(13, 3, "player-42", all).id;
  for (let i = 0; i < 5; i++) assert.equal(CB.pickFor(13, 3, "player-42", all).id, a);
  const seen = new Set();
  for (let i = 0; i < 40; i++) seen.add(CB.pickFor(12, 2, `p${i}`, all).id);
  assert.deepEqual([...seen].sort(), ["kamael", "necto"]); // both Diamond bots get players
});

test("community bots: the bot.toml starts the bridge (v4) or the RLGym launcher with the player's name, cmd-safe", () => {
  const v4 = CB.tomlFor(CB.BY_ID.get("kamael"), { python: "C:\\Program Files\\RL Hub\\python\\python.exe", botDir: "C:\\cb\\kamael", bridge: "C:\\p q\\v4\\v4run.py", name: 'Zen "the kid"', agentId: "boosthub/community/kamael-t1s0" });
  assert.match(v4, /name = "Zen \\"the kid\\""/);
  // as the game's own bots: the Python's folder as root, the command starts unquoted (cmd keeps the quotes after it)
  assert.match(v4, /root_dir = "C:\/Program Files\/RL Hub\/python"/);
  const cmd = JSON.parse(v4.match(/run_command = (".*")/)[1]);
  assert.equal(cmd, '.\\python.exe "C:\\p q\\v4\\v4run.py" "C:\\cb\\kamael\\Kamael.cfg"');
  assert.match(v4, /agent_id = "boosthub\/community\/kamael-t1s0"/);
  const rl = CB.tomlFor(CB.BY_ID.get("necto"), { python: "C:\\py\\python.exe", botDir: "C:\\cb\\necto", bridge: "C:\\p\\v4\\rlgym_run.py", name: "Necto", agentId: "x" });
  assert.equal(JSON.parse(rl.match(/run_command = (".*")/)[1]), '.\\python.exe "C:\\p\\v4\\rlgym_run.py" "C:\\cb\\necto\\bot.py"');
  assert.match(rl, /CC BY-NC-SA/);
});

test("community bots: the installer takes the folder's files from GitHub, nothing outside it, all or nothing", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cb-"));
  const bot = CB.BY_ID.get("stick");
  const asked = [];
  const files = { "Agent.py": "print(1)", "behavior/run.py": "x = 2", "stick.cfg": "[Locations]" };
  const get = async (url, o) => {
    asked.push(url);
    if (url.includes("/contents/RLBotPack/MarvinBots?ref=")) return [{ name: "Stick", type: "dir", sha: "abc" }, { name: "Other", type: "dir", sha: "zzz" }];
    if (url.endsWith("/git/trees/abc?recursive=1"))
      return { truncated: false, tree: [...Object.keys(files).map((p) => ({ path: p, type: "blob" })), { path: "behavior", type: "tree" }, { path: "../evil.py", type: "blob" }] };
    const m = url.match(/MarvinBots\/Stick\/(.+)$/);
    assert.ok(m && !o.json, url);
    return Buffer.from(files[decodeURIComponent(m[1])] || "");
  };
  try {
    const r = await CB.fetchFolder(get, bot, path.join(dir, "stick"));
    assert.equal(r.files, 3);
    assert.equal(fs.readFileSync(path.join(dir, "stick", "behavior", "run.py"), "utf8"), "x = 2");
    assert.ok(fs.existsSync(path.join(dir, "stick", "boosthub-source.json")));
    assert.ok(!fs.existsSync(path.join(dir, "evil.py")) && !fs.existsSync(path.join(dir, "stick.part")));
    assert.ok(asked.every((u) => u.includes(bot.ref) || u.includes("/git/trees/")));
    // a failed download leaves the installed bot as it was
    const bad = async (url, o) => (url.includes("/contents/") || url.includes("/git/trees/") ? get(url, o) : Promise.reject(new Error("offline")));
    await assert.rejects(CB.fetchFolder(bad, bot, path.join(dir, "stick")), /offline/);
    assert.equal(fs.readFileSync(path.join(dir, "stick", "Agent.py"), "utf8"), "print(1)");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
