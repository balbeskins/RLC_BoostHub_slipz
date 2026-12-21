"use strict";

// BoostHub Brain, the hub's side (core/plugins/bot-tuning/brain.js): tiers, profiles per player, the bot.toml.
// The bot's own logic is tested in Python (core/plugins/bot-tuning/brain/test_*.py).

const test = require("node:test");
const assert = require("node:assert/strict");
const BR = require("../core/plugins/bot-tuning/brain");
const P = require("../core/plugins/bot-tuning/presets");

test("brain: one tier per rank, Bronze I to SSL, sharper as the rank goes up; Diamond II as proposed", () => {
  assert.equal(BR.TIERS.length, P.RANKS.length);
  BR.TIERS.forEach((row, i) => {
    assert.equal(row.rank, i);
    const r = P.RANKS[i];
    // "Diamond_2" for diamond-2, "Grand_Champion_1" for gc-1, "Supersonic_Legend" for ssl
    assert.equal(row.tier.toLowerCase(), `${r.name.en.replace(/ /g, "_").replace(/_(I{1,3})$/, (_, n) => `_${n.length}`)}`.toLowerCase());
  });
  for (let i = 1; i < BR.TIERS.length; i++) {
    const a = BR.TIERS[i - 1];
    const b = BR.TIERS[i];
    assert.ok(b.temperature <= a.temperature && b.reaction_delay_ms <= a.reaction_delay_ms && b.aim_noise_radians <= a.aim_noise_radians, b.tier);
  }
  const d2 = BR.tierOf(13);
  assert.deepEqual([d2.tier, d2.temperature, d2.reaction_delay_ms, d2.aim_noise_radians], ["Diamond_2", 0.45, 140, 0.06]);
  assert.equal(BR.tierOf(-5).tier, "Bronze_1");
  assert.equal(BR.tierOf(99).tier, "Supersonic_Legend");
});

test("brain: a player's profile is the same every match (seeded by his id), and players differ", () => {
  const a1 = BR.profileFor({ id: 4711, name: "Zen", rankIndex: 13 });
  const a2 = BR.profileFor({ id: 4711, name: "Zen", rankIndex: 13 });
  assert.deepEqual(a1, a2);
  assert.equal(a1.difficulty_tier, "Diamond_2");
  assert.equal(a1.temperature, 0.45);
  assert.equal(a1.reaction_delay_ms, 140);
  assert.equal(a1.aim_noise_radians, 0.06);
  for (const k of BR.TRAITS) assert.ok(a1.traits[k] >= 0 && a1.traits[k] <= 2, k);
  // many players: several styles, different traits
  const many = Array.from({ length: 60 }, (_, i) => BR.profileFor({ id: 1000 + i, rankIndex: 13 }));
  assert.ok(new Set(many.map((p) => p.style)).size >= 4, "a spread of styles");
  assert.ok(new Set(many.map((p) => JSON.stringify(p.traits))).size > 50, "no clones");
  // the same player at another rank keeps his style and traits (only the tier's numbers change)
  const low = BR.profileFor({ id: 4711, rankIndex: 2 });
  assert.equal(low.style, a1.style);
  assert.deepEqual(low.traits, a1.traits);
  assert.ok(low.reaction_delay_ms > a1.reaction_delay_ms);
});

test("brain: the style follows the game's playstyle when there is one", () => {
  assert.equal(BR.styleOf(1, { main: "bruiser" }), "aggressive");
  assert.equal(BR.styleOf(1, { main: "anticipate" }), "positional");
  assert.equal(BR.styleOf(1, { main: "tiki_taka" }), "playmaker");
  assert.equal(BR.styleOf(1, "technical"), "mechanical");
  const pick = BR.styleOf(1, { main: "unknown" });
  assert.ok(Object.keys(BR.STYLES).includes(pick));
  const p = BR.profileFor({ id: 9, rankIndex: 15, playstyle: { main: "bruiser" } });
  assert.equal(p.style, "aggressive");
  assert.ok(p.traits.aggression > 1.3, "an aggressive player challenges more");
  assert.ok(p.traits.defensive_discipline < 1.0);
});

test("brain: the settings scale the tier's numbers; styles off means all balanced", () => {
  const base = BR.profileFor({ id: 3, rankIndex: 8 });
  const s = BR.profileFor({ id: 3, rankIndex: 8, scale: { temperature: 0.5, reaction: 2, aim: 0 }, styles: false, decideHz: 15, yieldMargin: 0.45 });
  assert.equal(s.temperature, Math.round(base.temperature * 0.5 * 1000) / 1000);
  assert.equal(s.reaction_delay_ms, base.reaction_delay_ms * 2);
  assert.equal(s.aim_noise_radians, 0);
  assert.equal(s.style, "balanced");
  assert.ok(Object.values(s.traits).every((v) => v === 1));
  assert.equal(s.decide_hz, 15);
  assert.equal(s.yield_margin, 0.45);
  assert.equal(BR.decideHzFor("off"), 20);
  assert.equal(BR.decideHzFor("lightest"), 12);
});

test("brain: the bot.toml starts brain/bot.py with the profile on the hub's Python, cmd-safe", () => {
  const toml = BR.tomlFor({ python: "C:\\Program Files\\RL Hub\\python\\python.exe", profile: "C:\\Users\\x y\\brain\\t1s0.profile.json", name: 'Zen "the kid"', agentId: "boosthub/brain/t1s0", loadout: "C:\\kits\\t1s0.toml" });
  assert.match(toml, /root_dir = "C:\/Program Files\/RL Hub\/python"/);
  const cmd = JSON.parse(/run_command = (".*")/.exec(toml)[1]);
  assert.ok(cmd.startsWith(".\\python.exe \""), "unquoted exe first, as cmd needs it");
  assert.match(cmd, /brain[\\/]bot\.py" "C:\\Users\\x y\\brain\\t1s0\.profile\.json"$/);
  assert.match(toml, /name = "Zen \\"the kid\\""/);
  assert.match(toml, /agent_id = "boosthub\/brain\/t1s0"/);
  assert.match(toml, /loadout_file = "C:\/kits\/t1s0.toml"/);
  assert.match(toml, /Mr Figg \[DUCK\]/);
});

test("brain: a preset can pick BoostHub Brain; anything else unknown falls back to auto", () => {
  assert.equal(P.clean({ bot: "brain" }).bot, "brain");
  assert.equal(P.clean({ bot: "skynet" }).bot, "auto");
  assert.equal(P.decode(P.encode({ ...P.blank(), name: "B", bot: "brain" })).bot, "brain");
  const plan = P.planOf({ ...P.blank(), bot: "brain" }, { mate: true });
  assert.equal(plan.bot, "brain");
  assert.equal(plan.teamOnly, false);
});
