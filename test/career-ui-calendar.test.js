"use strict";

// The home calendar (career-ui/calendar.js): events as named bars across their days, lanes, the Club League's match
// days, free weeks, the user's matches, the transfer window as a line (not a sign per day), a legend, the next event.
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../core/plugins/career-ui/calendar");

const TXT = { dows: ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"], legend: { "rlcs-top": "RLCS LAN", rlcs: "RLCS online", intl: "International", region: "Cups", own: "Yours", free: "Free week", window: "Transfer window", match: "Your match" }, free: "Free for your tournament", next: (n) => ({ lead: "Next: ", tail: ` in ${n.inDays}` }) };
const march = (extra) =>
  Object.assign(
    {
      year: 2026,
      month: 2,
      today: "2026-03-02",
      events: [
        { id: "g4", kind: "open", name: "Open 4", startDate: "2026-03-28", endDate: "2026-03-30" },
        { id: "c1", tier: "region", name: "Spring Clash 2026", short: "Spring Clash", startDate: "2026-03-05", endDate: "2026-03-09" },
        { id: "c2", tier: "intl", name: "Summer Invitational 2026", startDate: "2026-03-06", endDate: "2026-03-07" },
        { id: "c3", tier: "region", name: "Solo Showdown 2026", startDate: "2026-03-06", endDate: "2026-03-06" },
      ],
      free: [{ startDate: "2026-03-16", endDate: "2026-03-22" }],
      matches: { "2026-03-28": { opp: [{ name: "Karmine Corp", html: '<div class="crest"></div>' }], played: false } },
      windows: { "2026-03-02": "Transfer window", "2026-03-03": "Transfer window" },
      notes: {},
    },
    extra || {}
  );

test("calendar: weeks from Monday, the month's days, today and the past", () => {
  const m = K.monthModel(march());
  assert.equal(m.weeks.length, 6); // 1 March 2026 is a Sunday
  assert.equal(m.weeks[0].days[6].iso, "2026-03-01");
  assert.ok(m.weeks[0].days.slice(0, 6).every((d) => d.out));
  const today = m.weeks[1].days[0];
  assert.equal(today.iso, "2026-03-02");
  assert.ok(today.today && !today.past);
  assert.ok(m.weeks[0].days[6].past);
});

test("calendar: an event is one bar across its days with its name, cut at the week's end", () => {
  const m = K.monthModel(march());
  const w2 = m.weeks[1].bars.find((b) => b.id === "c1");
  assert.deepEqual([w2.col, w2.span, w2.label, w2.contR, w2.contL], [4, 4, "Spring Clash", true, false]);
  const w3 = m.weeks[2].bars.find((b) => b.id === "c1");
  assert.deepEqual([w3.col, w3.span, w3.contL], [1, 1, true]);
  const open = m.weeks[4].bars.find((b) => b.id === "g4");
  assert.equal(open.tier, "rlcs");
  assert.equal(open.label, "Open 4");
});

test("calendar: two lanes, a third event at once is counted (+1), never drawn over another", () => {
  const m = K.monthModel(march());
  const bars = m.weeks[1].bars;
  for (const a of bars) for (const b of bars) if (a !== b && a.lane === b.lane) assert.ok(a.col + a.span - 1 < b.col || b.col + b.span - 1 < a.col, "no overlap in a lane");
  assert.ok(bars.every((b) => b.lane <= K.LANES));
  assert.equal(m.weeks[1].more[4], 1, "Friday 6 March has three events");
  const html = K.html(m, TXT);
  assert.match(html, /\+1/);
});

test("calendar: the Club League is drawn on its match days only, a free week as a dashed bar", () => {
  const m = K.monthModel(march({ events: [{ id: "l", tier: "rlcs", name: "RLCS Club League 2027", short: "Club League", startDate: "2026-03-04", endDate: "2026-03-25", matchDays: ["2026-03-04", "2026-03-11", "2026-03-18"] }] }));
  const league = m.weeks.flatMap((w) => w.bars.filter((b) => b.id === "l"));
  assert.equal(league.length, 3);
  assert.ok(league.every((b) => b.span === 1 && b.col === 3 && b.label === "Club League"));
  const free = m.weeks[3].bars.find((b) => b.tier === "free");
  assert.deepEqual([free.col, free.span, free.label], [1, 7, ""]);
  assert.match(K.html(m, TXT), /t-free[^>]*><span>Free for your tournament/);
});

test("calendar: tiers like the scene (RLCS LANs gold, Opens soft, others' events outlined, cups neutral)", () => {
  assert.equal(K.tierOf({ kind: "major", name: "Boston Major" }), "rlcs-top");
  assert.equal(K.tierOf({ kind: "worlds" }), "rlcs-top");
  assert.equal(K.tierOf({ kind: "open", name: "Open 2" }), "rlcs");
  assert.equal(K.tierOf({ kind: "duel", name: "RLCS 1v1 Open" }), "rlcs");
  assert.equal(K.tierOf({ kind: "duel", name: "RLCS 2v2 World Championship" }), "rlcs-top");
  assert.equal(K.tierOf({ kind: "worldcup", name: "World Cup 2026" }), "intl");
  assert.equal(K.tierOf({ kind: "duel", owner: "ewc", name: "Esports World Cup" }), "intl");
  assert.equal(K.tierOf({ tier: "rlcs", name: "RLCS Kick-Off London", short: "Kick-Off" }), "rlcs-top");
  assert.equal(K.tierOf({ tier: "rlcs", name: "RLCS Club Finale 2027", short: "Club Finale" }), "rlcs-top");
  assert.equal(K.tierOf({ tier: "rlcs", name: "RLCS Club Open 2027", short: "Club Open" }), "rlcs");
  assert.equal(K.tierOf({ tier: "region", name: "Winter Cup 2026" }), "region");
  assert.equal(K.tierOf({ tier: "own", name: "My Cup" }), "own");
  // a short bar drops the year and the "RLCS" in front
  assert.equal(K.labelOf({ name: "RLCS Kick-Off London", short: "Kick-Off" }, 1), "Kick-Off");
  assert.equal(K.labelOf({ name: "RLCS Kick-Off London", short: "Kick-Off" }, 5), "RLCS Kick-Off London");
  assert.equal(K.labelOf({ name: "Winter Cup 2026" }, 2), "Winter Cup");
});

test("calendar: the markup has a legend of what is on the month, the next event for the head, no sign on every day", () => {
  const m = K.monthModel(march());
  const html = K.html(m, TXT);
  for (const k of ["RLCS online", "International", "Cups", "Free week", "Transfer window", "Your match"]) assert.ok(html.includes(k), k);
  assert.ok(!html.includes("Yours"), "no key for what the month does not have");
  assert.ok(!html.includes("RLCS LAN"));
  assert.ok(!html.includes("⇆") && !html.includes("&#8646;"));
  assert.equal((html.match(/rlc-cal-day[^"]*\bwin\b/g) || []).length, 2);
  assert.match(K.nextHtml(m, TXT), /Next: <b>Spring Clash<\/b> in 3/);
  assert.match(html, /rlc-cal-vs" title="Karmine Corp"/);
  assert.ok(!/<img src=x/i.test(K.html(K.monthModel(march({ events: [{ id: "x", tier: "region", name: '<img src=x onerror="1">', startDate: "2026-03-10", endDate: "2026-03-10" }] })), TXT)), "names are escaped");
});

test("calendar: the next event is the running one, today's, or the first ahead", () => {
  const ev = (id, s, e, extra) => Object.assign({ id, name: id, tier: "region", startDate: s, endDate: e }, extra || {});
  assert.equal(K.nextEvent({ today: "2026-03-06", events: [ev("A", "2026-03-05", "2026-03-09"), ev("B", "2026-03-10", "2026-03-10")] }).name, "A");
  const n = K.nextEvent({ today: "2026-03-06", events: [ev("A", "2026-03-05", "2026-03-09")] });
  assert.ok(n.running && !n.startsToday && n.inDays === 0);
  assert.ok(K.nextEvent({ today: "2026-03-10", events: [ev("B", "2026-03-10", "2026-03-10")] }).startsToday);
  // a league: its next match day
  const l = K.nextEvent({ today: "2026-03-05", events: [ev("L", "2026-03-04", "2026-03-25", { matchDays: ["2026-03-04", "2026-03-11"] })] });
  assert.equal(l.at, "2026-03-11");
  assert.equal(l.inDays, 6);
  assert.equal(K.nextEvent({ today: "2026-04-01", events: [ev("A", "2026-03-05", "2026-03-09")] }), null);
});
