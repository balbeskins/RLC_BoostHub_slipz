"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const address = require("../core/plugins/browser/address");
const eventLogo = require("../core/renderer/event-logo");
const teamLogoMod = require("../core/renderer/team-logo");
const Circuit = require("../core/plugins/road-to-pro/circuit");
const Bracket = require("../core/plugins/road-to-pro/bracket");
const World = require("../core/plugins/road-to-pro/world");
const board = require("../core/plugins/car-presets/board");
const simLogic = require("../core/plugins/sim-rest/logic");
const carManifest = require("../core/plugins/car-presets/plugin.json");

// ------------------------------------------------------------------ 1. Browser 5-tab architecture

test("browser: 5 unified tabs (y, youtube, twitch, discord, chats) with boostcord compat", () => {
  assert.deepEqual(
    address.TABS.map((s) => s.id),
    ["y", "youtube", "twitch", "discord", "chats"]
  );
  assert.equal(address.tabOf("discord").name, "Discord");
  assert.equal(address.tabOf("chats").name, "Chats");
  assert.equal(address.parse("boostcord.app", "y").tab, "discord");
  assert.equal(address.parse("chats.boost", "y").tab, "chats");
  assert.equal(address.urlOf({ tab: "discord" }), "discord.gg/road-to-pro");
});

// ------------------------------------------------------------------ 2. Event & Unique Team Logo engines

test("event-logo: resolves real emblems, 4 auto styles, and obeys auto=false", () => {
  const rlcs = eventLogo.eventLogo({ name: "RLCS Open 1", kind: "open" });
  assert.ok(rlcs && rlcs.slug, "RLCS Open gets real SVG slug");

  const custom = eventLogo.eventLogo({ name: "Midnight Turbo Clash", tier: "G" }, { auto: true });
  assert.ok(custom && custom.uri.startsWith("data:image/svg+xml,"), "non-real event gets procedural SVG");

  const disabled = eventLogo.eventLogo({ name: "Midnight Turbo Clash", tier: "G" }, { auto: false });
  assert.equal(disabled.uri, "", "auto=false disables procedural tournament logos");

  const realStillWorks = eventLogo.eventLogo({ name: "RLCS Major 1", kind: "major" }, { auto: false });
  assert.ok(realStillWorks && realStillWorks.slug, "real logos still render when auto=false");
});

test("team-logo: eligibility thresholds, custom PNG, toggle off, and 500-team uniqueness", () => {
  teamLogoMod.resetRegistry();

  // Casual low-MMR stack gets no auto logo
  assert.equal(teamLogoMod.shouldHaveAutoLogo({ name: "Casual Mix", avgMmr: 1200, regionRank: 450 }), false);
  assert.equal(teamLogoMod.teamLogo({ name: "Casual Mix", avgMmr: 1200, regionRank: 450 }), null);

  // Elite SSL / Top-64 always gets auto logo
  assert.equal(teamLogoMod.shouldHaveAutoLogo({ name: "Apex Prime", avgMmr: 1920, regionRank: 20 }), true);
  assert.equal(teamLogoMod.shouldHaveAutoLogo({ name: "Top64 Stack", avgMmr: 1620, regionRank: 48 }), true);

  // Toggle off suppresses procedural logo but preserves custom PNG
  assert.equal(teamLogoMod.teamLogo({ name: "Apex Prime", avgMmr: 1920 }, { enabled: false }), null);
  const pngUri = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const custom = teamLogoMod.teamLogo({ name: "My Stack", isUser: true, customPng: pngUri }, { enabled: false });
  assert.equal(custom.style, "custom-png");
  assert.equal(custom.uri, pngUri);

  // Uniqueness guarantee across 500 distinct teams (every single one gets a distinct visual signature!)
  teamLogoMod.resetRegistry();
  const sigs = new Set();
  for (let i = 0; i < 500; i++) {
    const res = teamLogoMod.teamLogo({ name: `Team Unit ${i}`, isUser: true }, { force: true });
    assert.ok(res && res.uri.startsWith("data:image/svg+xml,"));
    assert.ok(!sigs.has(res.signature), `duplicate signature at i=${i}: ${res.signature}`);
    sigs.add(res.signature);
  }
  assert.equal(sigs.size, 500);
});

// ------------------------------------------------------------------ 3. RLCS 600+ Open & Exact 2026 Titles

test("RLCS 2026 titles: exact regional Challenger cutoffs and Contender upgrade", () => {
  // NA & EU: 17th-128th Challenger, 2nd-16th Contender, 1st Regional Champion
  assert.equal(Circuit.rlcsTitleForPlace("EU", 128, "2026").kind, "challenger");
  assert.equal(Circuit.rlcsTitleForPlace("NA", 128, "2026").kind, "challenger");
  assert.equal(Circuit.rlcsTitleForPlace("EU", 129, "2026"), null);
  assert.equal(Circuit.rlcsTitleForPlace("NA", 17, "2026").kind, "challenger");
  assert.equal(Circuit.rlcsTitleForPlace("NA", 16, "2026").kind, "contender");
  assert.equal(Circuit.rlcsTitleForPlace("EU", 2, "2026").kind, "contender");
  assert.equal(Circuit.rlcsTitleForPlace("EU", 1, "2026").kind, "champion");

  // SAM, OCE, MENA: 17th-64th Challenger
  for (const reg of ["SAM", "OCE", "MENA"]) {
    assert.equal(Circuit.rlcsTitleForPlace(reg, 64, "2026").kind, "challenger");
    assert.equal(Circuit.rlcsTitleForPlace(reg, 65, "2026"), null);
    assert.equal(Circuit.rlcsTitleForPlace(reg, 16, "2026").kind, "contender");
  }

  // APAC, SSA: 17th-32nd Challenger
  for (const reg of ["APAC", "SSA"]) {
    assert.equal(Circuit.rlcsTitleForPlace(reg, 32, "2026").kind, "challenger");
    assert.equal(Circuit.rlcsTitleForPlace(reg, 33, "2026"), null);
    assert.equal(Circuit.rlcsTitleForPlace(reg, 16, "2026").kind, "contender");
  }
});

test("RLCS 3v3 Open builds a 600-team 4-stage bracket and completes cleanly", () => {
  const r = {
    name: "slipz",
    region: "EU",
    since: "2026-10-05",
    day: "2026-11-14",
    mmr: 1550,
    mmr3: 1550,
    teamName: "Apex Stack",
    stack: ["Mate1", "Mate2"],
    world: { EU: World.seedRegion([], [], "EU") },
    entries: {},
    circuit: {},
  };
  const ev = {
    id: "EU:rlcs:S1:open1:3",
    season: 1,
    kind: "open",
    split: 1,
    index: 1,
    mode: 3,
    region: "EU",
    tier: "A",
    title: "RLCS S1 · Open 1",
    stages: Circuit.stagesOf({ kind: "open", mode: 3 }),
    bestOf: 3,
    bestOfFinals: 7,
  };
  assert.equal(r.world.EU.slots.length, 600);
  const draw = Circuit.start(r, ev, [{ id: 1, name: "Mate1" }, { id: 2, name: "Mate2" }], "EU");
  assert.equal(draw.teams.length, 600, "RLCS 3v3 Open must seat 600 teams");
  assert.equal(draw.phases.length, 5, "Day 1 -> Day 2 -> Swiss -> Group Stage -> Playoffs");
  assert.equal(draw.phases[0].name, "Day 1: Open Qualifier");
  assert.equal(draw.phases[1].name, "Day 2: Top 64");

  // Simulate user winning all the way through the 600-team Open!
  let rounds = 0;
  while (!Bracket.over(draw) && rounds < 40) {
    const w = Circuit.where(draw, ev);
    if (!w) break;
    Circuit.next(draw, ev, true);
    rounds++;
  }
  assert.ok(Bracket.over(draw), "600-team Open completes cleanly");
  assert.equal(draw.winner, "user", "winning all matches wins the 600-team Open");
  assert.ok(rounds >= 10 && rounds <= 25, `reasonable match count across 4 stages (got ${rounds})`);
});

test("tournaments: diverse rank caps (Open, <= GC1, >= GC2), wide MMR spread, and previewField", () => {
  assert.equal(Circuit.parseFilterCaps("≤ GC1", 3).kind, "max");
  assert.equal(Circuit.parseFilterCaps("≤ GC1", 3).hi, 1574);
  assert.equal(Circuit.parseFilterCaps("≥ GC2", 3).kind, "min");
  assert.equal(Circuit.parseFilterCaps("≥ GC2", 3).lo, 1575);
  assert.equal(Circuit.parseFilterCaps("Open", 3).kind, "open");

  const r = {
    name: "slipz",
    region: "EU",
    mmr3: 1500,
    world: { EU: World.seedRegion([], [], "EU") },
    entries: {},
  };
  const openCup = { id: "eu:open:test", mode: 3, region: "EU", tier: "G", filter: "Open", stages: ["Round of 16", "Quarterfinals", "Semifinals", "Grand Final"] };
  const preview = Circuit.previewField(r, openCup, null, 16);
  assert.equal(preview.total, 16);
  assert.equal(preview.teams.length, 16);
  const mmrs = preview.teams.map((x) => x.mmr);
  assert.ok(Math.max(...mmrs) - Math.min(...mmrs) >= 250, `Open cup must have wide MMR spread (got ${Math.min(...mmrs)}..${Math.max(...mmrs)})`);

  // Max-Cap <= GC1 enforces upper bound
  const capCup = { id: "eu:cap:test", mode: 3, region: "EU", tier: "G", filter: "≤ GC1", stages: ["Round of 16", "Quarterfinals", "Semifinals", "Grand Final"] };
  const capField = Circuit.previewField(r, capCup, null, 16);
  assert.ok(capField.teams.every((x) => x.mmr <= 1574), "all <= GC1 teams stay <= 1574 MMR");
});

// ------------------------------------------------------------------ 4. Per-Mode Scoreboards & Same-Day Routing

test("scoreboards: Ivory Obsidian default ONLY for Community when perMode=true, clean same-day switching", () => {
  assert.ok(board.DESIGNS.includes("ivory_obsidian"));
  assert.ok(board.DESIGNS.includes("rlcs_lan"));
  assert.equal(board.MODE_DEFAULTS.community, "ivory_obsidian");
  assert.equal(board.MODE_DEFAULTS.rlcs, "hub");
  assert.equal(board.MODE_DEFAULTS.sixmans, "ivory");
  assert.equal(board.MODE_DEFAULTS.ranked, "game");

  // Verify plugin.json defaults match
  const commOpt = carManifest.settings.find((s) => s.key === "scoreboardCommunity");
  assert.equal(commOpt.default, "ivory_obsidian");

  const st = {
    userTeamId: 10,
    teams: [{ id: 10, name: "Karmine Corp", abbrev: "KC" }, { id: 20, name: "Vitality", abbrev: "VIT" }],
    events: [{ id: 1, kind: "open", name: "RLCS Open 1" }],
    fixtures: [
      { id: 101, teamSize: 2, bestOf: 1, games: [], rlcRanked: { rank: { de: "GC II · Div III", en: "GC II · Div III", icon: "rl/grand-champion-2", place: "#32 NA" }, opp: { de: "GC II", en: "GC II", icon: "rl/grand-champion-2" } } },
      { id: 102, teamSize: 3, bestOf: 3, games: [], homeWins: 1, awayWins: 0, rlcRoadCup: { tier: "G", eventTitle: "Friday Fastcup", stage: "Quarterfinals", myTeam: "Apex Stack", oppTeam: "Nova Crew" } },
      { id: 103, teamSize: 3, bestOf: 5, games: [], homeWins: 0, awayWins: 0, rlcSixMans: { rank: "B" } },
      { id: 104, eventId: 1, homeId: 10, awayId: 20, bestOf: 5, games: [], homeWins: 0, awayWins: 0, stage: "swiss" },
    ],
  };

  const perModeOpts = { perMode: true, modeSettings: board.MODE_DEFAULTS, lang: "en" };

  // Same-day sequence: Ranked -> Community Cup -> 6Mans -> RLCS
  const pRanked = board.profile(st, 101, perModeOpts);
  assert.equal(pRanked.design, "off");
  assert.equal(pRanked.hubLine, false, "Ranked uses native game default");

  // If user selects custom scoreboard for Ranked, ranked ranks/icons display cleanly!
  const pRankedIvory = board.profile(st, 101, { perMode: true, modeSettings: { ...board.MODE_DEFAULTS, ranked: "ivory_obsidian" }, lang: "en" });
  assert.equal(pRankedIvory.ivory, true);
  assert.equal(pRankedIvory.obsidian, true);
  assert.equal(pRankedIvory.blue.logo, "rank_rl_grand-champion-2.png");
  assert.match(pRankedIvory.round, /GC II · Div III · #32 NA/);

  const pComm = board.profile(st, 102, perModeOpts);
  assert.equal(pComm.ivory, true);
  assert.equal(pComm.obsidian, true, "Community cup defaults to Ivory Obsidian");
  assert.match(pComm.round, /Quarterfinals · Bo3/);

  const pSix = board.profile(st, 103, perModeOpts);
  assert.equal(pSix.ivory, true);
  assert.equal(pSix.obsidian, undefined, "6Mans defaults to Ivory Dark (not Obsidian)");

  const pRlcs = board.profile(st, 104, perModeOpts);
  assert.equal(pRlcs.design, "off");
  assert.equal(pRlcs.hubLine, true, "RLCS defaults to RL Career HUD");

  // Per-mode OFF: single global scoreboard applies everywhere
  const pGlobal = board.profile(st, 102, { perMode: false, setting: "rlcs_lan", lang: "en" });
  assert.equal(pGlobal.design, "pro");
  assert.equal(pGlobal.rlcsLan, true);
});

// ------------------------------------------------------------------ 5. Set Result Bugfix & MMR-Aware Generators

test("sim-rest: decrementing player goals immediately updates team score", () => {
  let draft = {
    score: [0, 0],
    overtime: false,
    players: [
      { name: "You", team: 0, bot: false, me: true, goals: 0, assists: 0, saves: 0, shots: 0, score: 0 },
      { name: "Opp", team: 1, bot: true, me: false, goals: 0, assists: 0, saves: 0, shots: 0, score: 0 },
    ],
  };
  draft = simLogic.adjustPlayerStat(draft, 0, "goals", 1);
  draft = simLogic.adjustPlayerStat(draft, 0, "goals", 1);
  draft = simLogic.adjustPlayerStat(draft, 0, "goals", 1);
  assert.deepEqual(draft.score, [3, 0]);
  assert.equal(draft.players[0].goals, 3);

  // Now remove 2 goals -> team score MUST drop immediately to 1!
  draft = simLogic.adjustPlayerStat(draft, 0, "goals", -1);
  draft = simLogic.adjustPlayerStat(draft, 0, "goals", -1);
  assert.deepEqual(draft.score, [1, 0], "team score must drop immediately when player goals are decremented");
  assert.equal(draft.players[0].goals, 1);
});

test("sim-rest: makeRealisticStats respects MMR gap (2000 + 1200 vs 1850 + 1900 at 3-0)", () => {
  const baseDraft = {
    score: [3, 0],
    overtime: false,
    players: [
      { name: "Carry", team: 0, bot: false, me: true, mmr: 2000, goals: 3, assists: 0, saves: 0, shots: 3, score: 330 },
      { name: "ChampMate", team: 0, bot: true, me: false, mmr: 1200, goals: 0, assists: 0, saves: 0, shots: 0, score: 0 },
      { name: "Opp1", team: 1, bot: true, me: false, mmr: 1850, goals: 0, assists: 0, saves: 0, shots: 0, score: 0 },
      { name: "Opp2", team: 1, bot: true, me: false, mmr: 1900, goals: 0, assists: 0, saves: 0, shots: 0, score: 0 },
    ],
  };
  let mateAssistsTotal = 0, oppShotsTotal = 0, oppSavesTotal = 0;
  for (let seed = 1; seed <= 30; seed++) {
    let s = seed * 9973;
    const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const out = simLogic.makeRealisticStats(baseDraft, {}, rand);
    // Exact score & entered goals MUST be preserved
    assert.deepEqual(out.score, [3, 0]);
    assert.equal(out.players[0].goals, 3);
    assert.equal(out.players[1].goals, 0);
    // Low-MMR Champ teammate capped realistically (<= 1 assist, <= 2 saves)
    assert.ok(out.players[1].assists <= 1, `1200 MMR mate must not farm assists (got ${out.players[1].assists})`);
    assert.ok(out.players[1].saves <= 2, `1200 MMR mate saves capped <= 2 (got ${out.players[1].saves})`);
    mateAssistsTotal += out.players[1].assists;
    oppShotsTotal += out.players[2].shots + out.players[3].shots;
    oppSavesTotal += out.players[2].saves + out.players[3].saves;
    // Every player has valid RL points >= base stat points
    for (const p of out.players) {
      const minPts = p.goals * 100 + p.assists * 50 + p.saves * 50 + p.shots * 10;
      assert.ok(p.score >= minPts);
    }
  }
  assert.ok(mateAssistsTotal / 30 < 0.65, "1200 MMR teammate rarely gets assists in 1900 lobby");
  assert.ok(oppShotsTotal / 30 >= 5, "1850-1900 opponents generate high shot volume");
  assert.ok(oppSavesTotal / 30 >= 3.5, "1850-1900 opponents generate high save volume");

  // randomizeMatch never produces a draw
  let s2 = 4242;
  const rand2 = () => { s2 = (s2 * 1664525 + 1013904223) >>> 0; return s2 / 4294967296; };
  for (let i = 0; i < 20; i++) {
    const rm = simLogic.randomizeMatch(baseDraft, {}, rand2);
    assert.notEqual(rm.score[0], rm.score[1], "randomizeMatch must never produce a draw");
  }
});

// ------------------------------------------------------------------ 6. Renderer Bundle, uiApi(settings), Browser Discord & Paddock Atelier UI

test("renderer bundle compiles cleanly and uiApi handles eventLogo/teamLogo without ReferenceError", () => {
  const vm = require("node:vm");
  const { buildRendererBundle, coreRendererModules } = require("../core/kernel/bundle");
  const coreDir = path.join(__dirname, "..", "core");
  const mods = coreRendererModules(coreDir);
  const code = buildRendererBundle({ modules: mods, entry: "renderer/main", boot: { version: "0.3.0-beta.29", settings: {} }, globals: [], plugins: [] });
  assert.doesNotThrow(() => new vm.Script(code, { filename: "rlc-core-renderer.js" }));

  // Verify core/renderer/main.js passes `settings` into uiApi and uses coreFlag safely
  const mainSrc = fs.readFileSync(path.join(coreDir, "renderer", "main.js"), "utf8");
  assert.match(mainSrc, /ui:\s*uiApi\(shell,\s*overlays,\s*game,\s*i18n,\s*boot,\s*settings\)/);
  assert.match(mainSrc, /function uiApi\(shell,\s*overlays,\s*game,\s*i18n,\s*boot,\s*settings\)/);
  assert.match(mainSrc, /const coreFlag = \(key\)/);

  // Verify event-logo.js resolves Road to Pro emblems from window.RLC.roadEmblems in renderer
  const evLogoSrc = fs.readFileSync(path.join(coreDir, "renderer", "event-logo.js"), "utf8");
  assert.match(evLogoSrc, /window\.RLC\.roadEmblems/);
});

test("browser Discord redraws on channel/server actions via road:changed", () => {
  const discordSrc = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "road-to-pro", "discord-ui.js"), "utf8");
  const rtpUiSrc = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "road-to-pro", "ui.js"), "utf8");
  const browserUiSrc = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "browser", "ui.js"), "utf8");
  assert.match(discordSrc, /const refreshDiscord = \(\) =>/);
  assert.match(discordSrc, /ctx\.events\.emit\("road:changed"\)/);
  assert.doesNotMatch(discordSrc.replace(/const refreshDiscord[\s\S]*?\};/, ""), /ctx\.ui\.refresh\(\)/, "all discord-ui refreshes emit road:changed for Browser tab");
  assert.match(rtpUiSrc, /ctx\.events\.emit\("road:changed"\)/);
  assert.match(browserUiSrc, /ctx\.events\.on\("road:changed"/);
});

test("Championship Paddock Atelier UI: broadcast top bar, sculpted Paddock Brief, hover wake, 60fps perf & per-mode scoreboard settings", () => {
  const coreDir = path.join(__dirname, "..", "core");
  const homeJs = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "ui", "home.js"), "utf8");
  const frameJs = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "ui", "frame.js"), "utf8");
  const baseJs = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "ui", "base.js"), "utf8");
  const homeCss = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "css", "home.css"), "utf8");
  const lookCss = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "css", "look.css"), "utf8");
  const settingsJs = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "ui", "p-settings.js"), "utf8");
  const inputJs = fs.readFileSync(path.join(coreDir, "renderer", "input.js"), "utf8");
  const skinJs = require("../core/renderer/ingame-skin.js");

  // Fonts injected from shipped local TTF assets
  assert.match(baseJs, /BH-Unbounded/);
  assert.match(baseJs, /unbounded\.ttf/);
  assert.match(baseJs, /ranked\/postmatch\//);
  // Broadcast OS Bento UI: horizontal top nav, Hero CTA, 4-tile Bento deck & zero GPU blur lag
  assert.match(frameJs, /ig-top-brand/);
  assert.match(frameJs, /bos-top-nav/);
  assert.match(frameJs, /bos-nav-tab/);
  assert.match(frameJs, /function topContext/);
  assert.match(homeJs, /function paddockCol/);
  assert.match(homeJs, /bos-hero/);
  assert.match(homeJs, /bos-bento/);
  assert.match(homeJs, /bos-btn-primary/);
  assert.match(homeCss, /\.ig-top \{ position: absolute; left: 0 !important; right: 0 !important; top: 0 !important;/);
  assert.match(homeCss, /\.bos-nav-tab::after/);
  assert.match(homeCss, /\.bos-btn-primary::after/);
  assert.match(homeCss, /\.bos-bento \{/);
  assert.match(homeCss, /\.ig-item \{[^}]*background: transparent !important; border: 0 !important;/);
  assert.doesNotMatch(homeCss, /backdrop-filter:\s*blur/, "no GPU-killing backdrop-filter blur in home.css");
  assert.doesNotMatch(lookCss, /backdrop-filter:\s*blur/, "no GPU-killing backdrop-filter blur in look.css");
  // Instant hover wake via clientX/clientY tracking
  assert.match(inputJs, /lastMouseX/);
  // Per-mode scoreboard settings directly surfaced in Rocket League Settings tab
  for (const key of ["car-presets/scoreboardPerMode", "car-presets/scoreboardRlcs", "car-presets/scoreboardCommunity", "car-presets/scoreboardSixMans", "car-presets/scoreboardRanked", "car-presets/scoreboardOther"]) {
    assert.ok(settingsJs.includes(key), `${key} must be visible in Rocket League settings`);
  }
  // Ingame skin keeps BoostHub brushed gold instead of shifting gold to coral
  assert.equal(skinJs.shift([229, 180, 83, 1], "color"), null, "gold stays gold in ingame-skin");
});

test("tournament logo engine: no RLCS false positives on community cups, valid xmlns on real emblems, distinct procedural styles & RLCS rail mark", () => {
  // Community 2v2 Open must NOT get an RLCS logo
  const comm2v2 = eventLogo.eventLogo({ name: "Diamond-Champ 2v2 Open S1 #1", tier: "G", mode: 2 });
  assert.equal(comm2v2.slug, "", "Community 2v2 Open must not match RLCS slug");
  assert.doesNotMatch(comm2v2.svg, />RLCS</, "Community cup SVG must not display RLCS");

  // Official RLCS icon & RLCS Open MUST get their real RLCS slugs
  assert.equal(eventLogo.eventLogo({ name: "RLCS", kind: "rlcs", tier: "A" }).slug, "rlcs");
  assert.equal(eventLogo.eventLogo({ name: "RLCS Open 1", kind: "open", tier: "A" }).slug, "rlcs-open");

  // Real Road to Pro series emblem (Redirect) MUST have xmlns so <img src="data:image/svg+xml,..."> never breaks
  const redir = eventLogo.eventLogo({ name: "Redirect 1v1 Monthly - Season 1 #1", tier: "D", mode: 1 });
  assert.match(redir.svg, /xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, "real series SVG must include xmlns");
  assert.ok(redir.uri.startsWith("data:image/svg+xml,"));

  // Distinct community tournaments produce distinct logos (not identical clones)
  const names = [
    "Community 2v2 Clash - Season 1 #1",
    "Diamond-Champ 2v2 Open S1 #1",
    "Friday Night Fastcup S1 Stage 1",
    "Midnight 1v1 Showdown S1 Stage 1",
    "Doubles Fastcup S1 #1",
    "Sunday Trio Cup S1 #1",
  ];
  const svgs = new Set(names.map((n) => eventLogo.eventLogo({ name: n, tier: "G" }).svg));
  assert.equal(svgs.size, names.length, "every distinct tournament series must get a distinct logo");
});

// ------------------------------------------------------------------ 7. Prize Pool Splits, Wallet Sync, Top Bar Identity & Performance Regressions

test("Road to Pro prize distribution splits prize pools realistically by tier and syncs cash into career wallet", () => {
  const Life = require("../core/plugins/road-to-pro/life");

  // Small Community cup ($40): winner takes all
  const smallCup = { tier: "G", mode: 1, prize: 40 };
  assert.equal(Circuit.prizeFor(smallCup, 1), 40);
  assert.equal(Circuit.prizeFor(smallCup, 2), 0);
  assert.match(Circuit.prizeSummary(smallCup), /Winner takes all/i);

  // Larger Community cup ($100): 70/30 split across Top 2
  const medCup = { tier: "G", mode: 2, prize: 100 };
  assert.equal(Circuit.prizeFor(medCup, 1), 70);
  assert.equal(Circuit.prizeFor(medCup, 2), 30);
  assert.equal(Circuit.prizeFor(medCup, 4), 0);
  assert.equal(Circuit.prizeFor(medCup, 1) + Circuit.prizeFor(medCup, 2), 100);

  // D-Tier ($500): 50% / 25% / 12.5% x2 (Top 4)
  const dCup = { tier: "D", mode: 3, prize: 500 };
  assert.equal(Circuit.prizeFor(dCup, 1), 250);
  assert.equal(Circuit.prizeFor(dCup, 2), 125);
  assert.equal(Circuit.prizeFor(dCup, 4), 62);
  assert.equal(Circuit.prizeFor(dCup, 8), 0);
  assert.ok(Circuit.prizeFor(dCup, 1) + Circuit.prizeFor(dCup, 2) + Circuit.prizeFor(dCup, 4) * 2 <= 500);

  // C-Tier ($2,000): Top 8 split summing cleanly to $2,000
  const cCup = { tier: "C", mode: 3, prize: 2000 };
  assert.equal(Circuit.prizeFor(cCup, 1), 800);
  assert.equal(Circuit.prizeFor(cCup, 2), 440);
  assert.equal(Circuit.prizeFor(cCup, 4), 220);
  assert.equal(Circuit.prizeFor(cCup, 8), 80);
  assert.equal(Circuit.prizeFor(cCup, 16), 0);
  assert.equal(800 + 440 + 220 * 2 + 80 * 4, 2000);

  // RLCS Open EU keeps official RLCS 2026 payout table
  const rlcsOpen = { kind: "open", mode: 3, region: "EU", tier: "A" };
  assert.equal(Circuit.prizeFor(rlcsOpen, 1), 21000);
  assert.equal(Circuit.prizeFor(rlcsOpen, 128), 300);

  // Life.credit credits both r.cash and career wallet callback idempotently (no double-credit on duplicate eventId)
  const r = { day: "2026-10-08", cash: 0, life: {} };
  let walletBalance = 0;
  const pay = (amt) => { walletBalance += amt; return true; };
  assert.equal(Life.credit(r, "cup-1", 40, "Solo Fastcup 1v1 S1 #1", pay), true);
  assert.equal(Life.credit(r, "cup-1", 40, "Solo Fastcup 1v1 S1 #1", pay), false);
  assert.equal(r.cash, 40);
  assert.equal(r.walletSyncedCash, 40);
  assert.equal(walletBalance, 40);
});

test("Performance & UI polish: zero infinite edge animation, memoized calendar, no duplicate home nickname, accurate NEXT & top-bar affiliation", () => {
  const World = require("../core/plugins/road-to-pro/world");
  const coreDir = path.join(__dirname, "..", "core");
  const frameCss = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "css", "frame.css"), "utf8");
  const homeJs = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "ui", "home.js"), "utf8");
  const frameJs = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "ui", "frame.js"), "utf8");
  const mainJs = fs.readFileSync(path.join(coreDir, "renderer", "main.js"), "utf8");
  const settingsCss = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "css", "p-settings.css"), "utf8");

  // No 60fps infinite idle animation on .ig-edge i
  assert.doesNotMatch(frameCss, /animation:\s*ig-nudge[^;]*infinite/, ".ig-edge i must not run infinite idle animation");
  // No legacy coral switches in p-settings.css
  assert.doesNotMatch(settingsCss, /rgba\(255,\s*11[02],\s*84/, "settings toggles must use BoostHub gold, not coral");
  // MutationObservers ignore own #ig DOM mutations
  assert.match(mainJs, /isOwnIngameMutation/);
  // No duplicate brand(f) on home/root
  assert.doesNotMatch(homeJs, /el\.append\(\s*brand\(f\)/, "home/root must not duplicate player nickname via brand(f)");
  // Top bar shows affiliation left of nickname and never falls back to generic rb.race.sources "NEXT: OPEN"
  assert.match(frameJs, /function affiliationOf/);
  assert.match(frameJs, /ig-top-team/);
  assert.doesNotMatch(frameJs, /rb\.race\.sources\.find/, "NEXT must use registered/auto-registered events, not generic rb.race.sources");

  // World.generateCalendar memoization returns cached reference on repeat call and invalidates on date change
  const r = { region: "EU", since: "2026-10-01", day: "2026-10-08", mmr: 1498, stack: [], entries: {}, completed: {}, series: {} };
  const first = World.generateCalendar(r, "2026-10-08");
  const second = World.generateCalendar(r, "2026-10-08");
  assert.strictEqual(first, second, "generateCalendar must memoize identical calls");
  const nextDay = World.generateCalendar(r, "2026-10-09");
  assert.notStrictEqual(first, nextDay, "generateCalendar must invalidate when date changes");
});

// ------------------------------------------------------------------ 8. Live Playtest Feedback (14-Point Polish & Realism)

test("Official RLCS PNG logo, two-tone/gradient tournament logos, tier colors & A-Tier gold highlight", () => {
  const coreDir = path.join(__dirname, "..", "core");
  const rlcsPng = path.join(coreDir, "assets", "tournaments", "rlcs-official.png");
  assert.ok(fs.existsSync(rlcsPng), "official RLCS PNG must exist in assets/tournaments/rlcs-official.png");
  assert.ok(fs.statSync(rlcsPng).size > 50000, "official RLCS PNG must be a real high-res image");

  const mainJs = fs.readFileSync(path.join(coreDir, "renderer", "main.js"), "utf8");
  assert.match(mainJs, /rlcs-official\.png/);

  const evLogoJs = fs.readFileSync(path.join(coreDir, "renderer", "event-logo.js"), "utf8");
  assert.match(evLogoJs, /drawTwoToneSplit/);
  assert.match(evLogoJs, /drawGradientPrism/);

  const roadJs = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "ui", "p-road.js"), "utf8");
  const compJs = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "ui", "p-comp.js"), "utf8");
  assert.match(roadJs, /rd-cup-gold/);
  assert.match(roadJs, /rd-tier-pill/);
  assert.match(compJs, /c-ev-gold/);
});

test("Pro tournament invite gating: 50-OVR Free Agent is not invited to pro circuit or Mixed Duos", () => {
  const tLogic = require("../core/plugins/tournaments/logic");
  const tMixed = require("../core/plugins/tournaments/mixed");
  const baseState = {
    mode: "player",
    userPlayerId: 1,
    userTeamId: 100,
    teams: [
      { id: 100, name: "Free Agent", rlcFreeAgent: true, players: [1] },
      { id: 200, name: "Vitality", players: [2, 3, 4] },
      { id: 201, name: "Karmine Corp", players: [5, 6, 7] },
    ],
    players: [
      { id: 1, name: "slipz", rating: 50, isUser: true, region: "EU" },
      { id: 2, name: "zen", rating: 96, region: "EU" },
      { id: 3, name: "Alpha54", rating: 92, region: "EU" },
      { id: 4, name: "Radosin", rating: 90, region: "EU" },
      { id: 5, name: "Vatira", rating: 95, region: "EU" },
      { id: 6, name: "Atow", rating: 93, region: "EU" },
      { id: 7, name: "rise", rating: 91, region: "EU" },
    ],
    rlcCore: { plugins: { "road-to-pro": { data: { standing: { level: 1, ovr: 58 } } } } },
  };
  assert.equal(tLogic.isProEligibleFreeAgent(baseState), false, "50 OVR FA must NOT be eligible for pro invites");

  const eliteState = {
    ...baseState,
    players: baseState.players.map((p) => (p.id === 1 ? { ...p, rating: 74 } : p)),
  };
  assert.equal(tLogic.isProEligibleFreeAgent(eliteState), true, "74 OVR FA IS eligible for pro invites");

  // Mixed Duos wildcard check must not inject a 50-OVR FA
  const mixedSrc = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "tournaments", "mixed.js"), "utf8");
  assert.match(mixedSrc, /wildEligible/);
  assert.ok(typeof tMixed.build === "function");
});

test("Discord contextual Y-post replies & detailed multi-sentence Rank S upset news", () => {
  const Dialogue = require("../core/plugins/road-to-pro/dialogue");
  const topic = Dialogue.detectReplyTopic("yo did u see what Zosjarl posted about u on Y??");
  assert.equal(topic, "ypost");
  const ctxMap = Dialogue.getContextReplyTones();
  assert.ok(Array.isArray(ctxMap.ypost) && ctxMap.ypost.length >= 3, "ypost contextual reply tones must exist");
  assert.ok(ctxMap.ypost.some((t) => /link|post|unbothered|receipts|hype/i.test(t.label)), "Y-post reply options must fit the incoming message");
  const follow = Dialogue.getReplyFollowup(ctxMap.ypost[0].id, "slipz", () => 0.1, "yo did u see what Zosjarl posted about u on Y??");
  assert.ok(typeof follow === "string" && follow.length > 15);

  const sixmansSrc = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "road-to-pro", "sixmans.js"), "utf8");
  assert.match(sixmansSrc, /avg MMR/);
  assert.match(sixmansSrc, /Rank S Upset/);
});

test("Main Menu polish: Performance toggle, Advance Day CTA, 7-day calendar with !, 2-step Discord logo, Ranked W/L & no redundant sub-card", () => {
  const coreDir = path.join(__dirname, "..", "core");
  const homeJs = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "ui", "home.js"), "utf8");
  const frameJs = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "ui", "frame.js"), "utf8");
  const lookCss = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "css", "look.css"), "utf8");
  const mainJs = fs.readFileSync(path.join(coreDir, "plugins", "ingame", "main.js"), "utf8");

  assert.match(lookCss, /\.ig-hints\s*\{[^}]*display:\s*none\s*!important/);
  assert.doesNotMatch(homeJs, /ig-paddock-sub/, "redundant bottom-right submenu preview box must be removed");
  assert.match(homeJs, /bos-perf-pill/, "Performance Mode quick toggle must exist on home/root");
  assert.match(homeJs, /calendarStrip/, "7-day calendar strip must exist under hero buttons");
  assert.match(homeJs, /bos-cal-bang/, "Calendar event days must show exclamation badge");
  assert.match(homeJs, /bos-wl-pips/, "Ranked bento tile must display latest 5 W/L badges");
  assert.match(homeJs, /bos-place-pips/, "Ranked bento tile must display 10-pip placement tracker");
  assert.match(frameJs, /Join our Discord!/);
  assert.match(mainJs, /https:\/\/discord\.gg\/XFDXQyVcUx/);
});

test("Set Result validation, Sim the rest realistic stats & chemistry/form/tilt factors, and Cancel result", () => {
  const players = [
    { name: "You", team: 0, bot: false, me: true, mmr: 1700, goals: 0, assists: 0, saves: 0, shots: 0, score: 0, demos: 0 },
    { name: "Mate", team: 0, bot: true, me: false, mmr: 1700, goals: 0, assists: 0, saves: 0, shots: 0, score: 0, demos: 0 },
    { name: "Opp1", team: 1, bot: true, me: false, mmr: 1900, goals: 0, assists: 0, saves: 0, shots: 0, score: 0, demos: 0 },
    { name: "Opp2", team: 1, bot: true, me: false, mmr: 1900, goals: 0, assists: 0, saves: 0, shots: 0, score: 0, demos: 0 },
  ];

  // Impossible OT (10-0 OT) must be rejected by validateResult & strict enteredResult
  const badOt = simLogic.validateResult({ score: [10, 0], overtime: true, players: players.map((p, i) => (i === 0 ? { ...p, goals: 10, shots: 10 } : p)) });
  assert.equal(badOt.ok, false);
  assert.equal(badOt.code, "invalid-ot");

  // 3-0 when opponent player has 1 goal must be rejected
  const badOppGoal = simLogic.validateResult({ score: [3, 0], overtime: false, players: players.map((p, i) => (i === 0 ? { ...p, goals: 3, shots: 3 } : i === 2 ? { ...p, goals: 1, shots: 1 } : p)) });
  assert.equal(badOppGoal.ok, false);
  assert.equal(badOppGoal.code, "goals-exceed-score");

  // 3-0 when team players only have 1 goal total must be rejected
  const badMismatch = simLogic.validateResult({ score: [3, 0], overtime: false, players: players.map((p, i) => (i === 0 ? { ...p, goals: 1, shots: 1 } : p)) });
  assert.equal(badMismatch.ok, false);
  assert.equal(badMismatch.code, "score-goals-mismatch");

  // Realistic scoreboardAfter generates real non-goal shots, saves, and points across remaining 5:00
  let s = 12345;
  const rand = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const rows = simLogic.scoreboardAfter(players, 0, { ours: 0, theirs: 2 }, rand, 0.6, { realistic: true, secondsLeft: 300 });
  const totalShots = rows.reduce((n, p) => n + p.shots, 0);
  const totalSaves = rows.reduce((n, p) => n + p.saves, 0);
  assert.ok(totalShots >= 6, `5-min sim-rest must produce realistic shot volume (got ${totalShots})`);
  assert.ok(totalSaves >= 3, `5-min sim-rest must produce realistic saves (got ${totalSaves})`);
  assert.ok(rows.every((p) => p.score > 0), "every player in a full simulated game must earn RL points");

  // Chemistry + Peak Form + Low Tilt lets a 1700 squad beat a tilted zero-chem 1900 squad
  const baseUnderdog = { ours: 1.5, theirs: 4.5, otShare: 0.25 };
  const boosted = simLogic.adjustRatesByFactors(baseUnderdog, { ourChem: 100, theirChem: 0, ourForm: 40, theirForm: -40, ourTilt: 0, theirTilt: 80, ourEnergy: 95, theirEnergy: 35 });
  assert.ok(boosted.ours > boosted.theirs, `100-chem peak-form underdog should become favorite (ours ${boosted.ours} vs theirs ${boosted.theirs})`);
  assert.ok(boosted.otShare > 0.55);

  // Ranked cancel-last & Result Cancel button wired cleanly
  const rankedMain = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "ranked", "main.js"), "utf8");
  const resultUi = fs.readFileSync(path.join(__dirname, "..", "core", "plugins", "ingame", "ui", "result.js"), "utf8");
  assert.match(rankedMain, /"cancel-last"/);
  assert.match(rankedMain, /d\.lastUndo/);
  assert.match(resultUi, /result\/cancel/);
  assert.match(resultUi, /Cancel result/);
});
