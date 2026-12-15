# One career for every feature: `ctx.career`

BoostHub's features are not islands. A rival you beat shows up on the Y feed, a burnout lowers your match
rating, a donation makes fans like you more, an award is remembered by the career history. That works because
every feature reads and writes the same few things through `ctx.career`, instead of each keeping its own copy.

**Before you add your own counter, list or "mood" value, check whether the career already has it.** If it does,
use it; if your feature changes it, change it here, so every other feature sees it.

| You want | Use |
| --- | --- |
| pay or earn money | `ctx.career.money(amount, note)` |
| tell the player something | `ctx.career.mail(...)`, `news(...)`, `post(...)`, or a window notification |
| a player's fitness, mental health, load | `ctx.career.condition(p)` / `nudge(p, change, why)` |
| training XP from a feature of your own (player career) | `ctx.career.train(xp, why)`: through every training modifier, then the game's `grantXp` |
| what someone thinks of someone | `ctx.career.relation(a, b)` / `relate(a, b, delta, why)` |
| remember something for later stories | `ctx.career.remember(...)` / `memory(...)` |
| make players stronger or weaker | `ctx.career.modify("rating", ...)` |
| a content creator of the scene | `ctx.career.creators.get(...)` / `pick(...)` |
| soften or sharpen morale changes, training | `ctx.career.modify("morale" \| "training", ...)` |

Everything here writes into the career save (`state.rlcCore.world`) or through the game's own functions, and
every modifier is removed when your plugin stops.

## People and teams

```js
ctx.career.player()            // the user (in a player career: you; as manager usually null)
ctx.career.player(state, 42)   // anyone by id
ctx.career.team()              // the user's team
ctx.career.team(state, 7)
ctx.career.squad()             // the user's players (in a player career the club's roster, you included)
ctx.career.isPlayer()          // a player career?
```

The first argument is always the career (`state`); leave it out (or pass `undefined`) for the loaded one.

## Writing into the career the game's way

```js
ctx.career.mail({ title: "Offer from Team X", body: "...", type: "news", link: "..." });
ctx.career.news({ headline: "Upset in the final", body: "...", category: "club", teamId, playerId });
ctx.career.post({ name: "Fan", handle: "@fan", text: "What a save!", kind: "fan", authorId });
ctx.career.money(-5000, "my-plugin: new car");   // false when the user cannot pay
ctx.career.morale(player, -3);                    // ego and every morale modifier count
const rnd = ctx.career.rand("my-plugin:" + state.currentDate);   // the same key gives the same numbers
if (rnd() < 0.2) { /* ... */ }                    // rnd(): 0..1
```

Mail types follow the career (a player career hides manager mail types). Money goes to the wallet in a player
career and to the club budget and ledger as a manager. These are plain texts in the save: write them in the
game's language (`ctx.game.language()`), German with "ss".

## Condition: body, mind, load

One record per player, 0–100 each: `fitness` (body), `mind` (mental health), `fatigue` (load of the last weeks).

```js
const c = ctx.career.peekCondition(player);            // read only
ctx.career.nudge(player, { fatigue: +8, mind: -2 }, "my-plugin: double training");
```

Every change is clamped the same way and announced as `career:condition`. The wellbeing plugin turns these
values into burnout, help and rating effects; your plugin only has to nudge them.

## Relations: what someone thinks of someone

Directed, -100 (enemy) to 100 (close friend), with the last reasons. Ids: player ids, `coach:<teamId>`,
`club:<teamId>`, `fans`, `sponsor:<brand-slug>`, `creator:<id>` (an id of the creator roster, below), `staff:<id>`.

```js
ctx.career.relate("fans", user.id, +3, "my-plugin: charity stream");
ctx.career.score(rival.id, user.id);                // read only, 0 when unknown
ctx.career.relations({ to: user.id });               // everyone with an opinion of the user, strongest first
```

Rivals, the Y feed, duo partners and club offers read these. Small steps add up; one bad day should not end a
friendship.

## Creators: one roster of the scene

The Rocket League creators and variety streamers live in one data file, `core/data/creators.json`, so the same people
show up everywhere: in ranked, on Y, as tournament hosts. Read them through `ctx.career.creators`; never keep your own
list.

```js
const roster = ctx.career.creators;
roster.get("lethamyr");          // also "creator:lethamyr", "@lethamyr", the game's follow key "k5", or { gameId: 5 }
roster.list({ focus: "variety", maxTier: 12 });   // biggest first; filters: focus, style, platform, region, minTier, maxTier, isNew, opponent, posts, skip
const c = roster.pick(ctx.career.rand("my-plugin:" + state.currentDate), { posts: true, weight: (c) => (c.focus === "rl" ? 2 : 1) });
ctx.career.relate(c.key, user.id, +2, "my-plugin: showmatch");     // c.key is "creator:<id>"
```

Each creator: `id`, `key`, `name`, `handle`, `platform` (twitch / youtube / tiktok), `followers`, `focus` (rl / variety),
`style` (hype, chill, analyst, coach, comedy, freestyle, caster, newcomer), `tier` (their 2v2 level, 0 = Bronze I ...
21 = Supersonic Legend, the ranked plugin's ladder), `rank` (the same as "gc2" ...), `region`, `gameId` (the same
creator in the game's own list, or null), `isNew`, `opponent`, `posts`. The entries are read only.

To have a creator post about the user, ask Y: `ctx.services.get("y-posts").post({ creator: id, vars: { sit, ... } })`
(see y-social's `creators.js` for the situations). Only friendly gaming banter: never words about anything outside
Rocket League.

## Memory: one timeline for every feature

```js
ctx.career.remember({ type: "my-plugin.final", text: "Lost the final 3-4", players: [user.id], teams: [a, b], data: { score: [3, 4] } });
ctx.career.memory({ type: "awards.won", player: user.id, limit: 5 });
```

Newest first, at most 600 entries per career. Name your types `<plugin-id>.<what>`. Read other plugins' types to
refer back to what happened ("since your award last season ..."). Event: `career:remember`.

## Modifiers: effects that stack

Several plugins change the same things; the core adds their parts up in one place, so effects stack the same way
everywhere and stop when a plugin is turned off.

```js
// rating points added to a player's match rating (team strength and the match simulation use it)
ctx.career.modify("rating", (player, state) => (ctx.career.peekCondition(player).fatigue > 70 ? -2 : 0), "my-plugin: tired");

// change a morale change: return the new delta
ctx.career.modify("morale", (player, delta) => (delta < 0 ? delta * 0.8 : delta), "my-plugin: mental coach");

// change a training gain (manager sessions: rating; player drills: XP)
ctx.career.modify("training", (player, gain) => gain * 1.1, "my-plugin: new gym");

ctx.career.explainRating(player);   // [{ owner, label, delta }]: why is this rating what it is?
```

Keep modifiers small and fast (they run for every player in every match) and give them a label players can read:
the Plugins page lists them under *What it changes in the game*.
