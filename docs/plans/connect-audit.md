# Connect audit: features that live in one place but belong in more

The rule is "systems as one": a feature reaches every place it belongs through `ctx.career` and the shared services,
and nothing exists twice. This audit (2026-12-16, after v0.2.0-beta.40) went through `core/plugins/*` and the
kernel's shared career looking for splits: people who are hired somewhere else than the rest of the staff, money that
never shows in the finances, events that never reach the career memory, and the same thing in two places.

Status: **built** = on this branch with tests; **open** = a follow-up, not built here.

## Built

### 1. The social media manager was a second staff system (player career)

- **What:** in a player career the social media manager was hired, paid (monthly, own fee table) and let go in
  Career → Socials (creator-hub `pr.own`), while the rest of the user's staff (coach, mental coach, physio, analyst)
  lives in Team → Staff (player-staff). He had no opinion of the user, no chat, no career memory, a different wage
  rhythm and his own name list. A manager career already had him in the club staff (staff role `social_media`).
- **Where:** `creator-hub/main.js` (prHire, prFire, monthly fee in prDaily), `creator-hub/pr.js` (FEE, SIGN,
  candidates), `creator-hub/ui.js` (candidate cards), `player-staff/ui.js` (a footnote pointing to the Social Hub).
- **Fix:** player-staff has a fifth role `social` (tiers I–III, `EFFECT.social.reach` = the same reach as pr.js and
  the staff role). He is hired, paid weekly with the others, has an opinion of the user, talks in the staff chat
  (no "work with a team-mate"), goes into the career memory and comes back on the candidate list after leaving.
  creator-hub only does his work: it reads him through the service `player-staff` (`member("social")`,
  `effect("social", "reach")`, so the strength setting and his mood count) and keeps the "what he posts" switches.
  The Socials page shows who he is and links to Team → Staff (`player-staff:open`); the staff page shows his last
  posts and links back (`creator-hub:open`). A manager hired in the Social Hub before keeps his name, tier and start
  and moves to the staff once (`player-staff.adopt`); his old monthly fee is gone, the staff wage takes over.

### 2. A player's money outside lifestyle never showed in the finances

- **What:** the game keeps no history of a player's wallet, and `ctx.career.money` only changed the balance. Wealth →
  Overview → Transactions listed lifestyle's own book only. Staff wages and signing fees, YouTube and Twitch payouts,
  wellbeing bookings and tournament money were paid but invisible.
- **Where:** `core/kernel/career.js` (money), `lifestyle/main.js` + `ui.js` (the transactions list).
- **Fix:** the kernel keeps one wallet book for player careers (`world.wallet`, newest first, 200 entries; each entry
  has the plugin that moved it) and plugins read it with `ctx.career.walletBook({ by, not, since, limit })`.
  Lifestyle's transactions are now the whole wallet: its own book plus every other plugin's entries, with the common
  notes in the user's language. The SDK types and the test harness know `walletBook`.

### 3. Manager staff hires never reached the career memory

- **What:** the player's own staff writes `player-staff.hired` / `.fired` / `.quit` into the career memory; the club
  staff (manager) wrote nothing, so later stories and replies could not refer to a hire or a departure.
- **Where:** `staff/main.js` (hire, fire).
- **Fix:** `staff.hired` (with `promoted` for a tier upgrade) and `staff.fired`, with the club in `teams`.

## Open (follow-ups)

| # | What | Where | The fix |
|---|------|-------|---------|
| 4 | The △ panel's own-staff list names four roles; the social media manager shows without a role name there | `social/ui.js` (`OWN_ROLE`, the "own-hire" row) | Add `social` to `OWN_ROLE` and the row text. Asked the session working on the inbox Chats list to do it, so the list has one owner. |
| 5 | Lifestyle's "coming up" (weekly balance) does not count the staff wages due that week | `lifestyle/main.js` (`next.week`) | Ask `player-staff` for the wages due in the next 7 days (a small service call) and add them to the projection. |
| 6 | Club staff (manager) have no opinion of the user and no chat; the player's own staff has both | `staff/main.js`, `social` | Relation `staff:<id>` → user like player-staff, and the club staff as chats in the panel (after the Chats list work lands). |
| 7 | Manager-side plugins write nothing into the career memory: youth academy promotions, club business deals, club offers | `youth-academy`, `club-business`, `club-offers` | `ctx.career.remember` on the events a later story would mention (a youth player promoted, a sponsor signed, an offer taken). |
| 8 | The career memory is written by many plugins but only a few read it; nothing shows the timeline | kernel `memory`, `career-history` | A "this season" list in career-history from the memory (hires, transfers, titles, feuds), so it is one story instead of per-plugin lists. |
| 9 | A new staff member (player) or a big hire (manager) never reaches news or Y | `player-staff`, `staff`, `y-social` | Only where the real scene does it: a club announcing a new coach on Y (manager). Not for a player's private physio. |

## How the pieces connect now (player career)

```
Team → Staff (player-staff) ──member/effect/adopt──> creator-hub (posts, reach) ──> Y, YouTube, Twitch
        │ wages, fees                                     │ payouts
        └───────────── ctx.career.money ─────────────────┘
                              │
                     kernel wallet book ──walletBook──> Wealth → Overview → Transactions (lifestyle)
```
