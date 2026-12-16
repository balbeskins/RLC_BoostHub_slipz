# Menu overhaul (player career first)

Goal: a menu a new player understands at once. Every thing has **one** place, the place is where you would look for
it, and the parts that belong together link to each other. The look follows [DESIGN.md](../../DESIGN.md).

## What players said

- Car presets and titles are hard to find.
- The menu has too much: a Settings section next to the avatar menu that also opens the settings.
- Staff, the inbox and the △ Social panel feel like three separate systems.
- Fired staff vanish for good (bug).

## The menu today (player career)

| Section | Tabs |
|---|---|
| Home | Home |
| Career | My career (history), Objectives, Condition, Staff, Rivals, Socials, Agency, Car presets (9th of 9) |
| Wealth | Overview, Home, Investments, Betting, Luxury |
| Team | Squad, Titles |
| Competitions | Season, Tournaments |
| Ranked | Play, Leaderboards |
| Stats | My career (overview), Archive, Awards, Records, World stats |
| Settings | Settings, Plugins, System, Editor, Bot presets … |
| avatar menu | Settings, Saved games, Save and main menu, Delete career, Quit |
| △ side panel | Friends, Messages, Invites, Y notifications, Inbox |

Problems:

1. **Car presets** are the last of nine pills under Career; **Titles** sit under Team, where nobody looks for them.
2. **"My career" twice**: once under Career (the history), once under Stats (the overview).
3. **Career is overloaded** (9 pills); **Team** holds only the squad and, oddly, the titles.
4. **Settings twice**: a section in the bar and the first entry of the avatar menu.
5. **Staff is split by career type**: the manager's staff is under Team, the player's own staff under Career.
6. **The △ panel does not know your own staff**: Messages lists the club coach and the agent, not the people you pay.

## The new menu

Like Rocket League itself: what you **look like** lives in the **Garage** (in RL the Garage holds the cars and the
player identity with the title); **people** live where the team is; **history** lives in the stats.

| Section | Tabs |
|---|---|
| Home | Home |
| Career | Objectives, Condition, Rivals, Socials, Agency |
| **Team** | Squad, **Staff** (the player's own staff; the manager's staff is already here) |
| **Garage** (new, car icon) | **Car** (the car presets), **Title** (and the game's Locker when it has one) |
| Wealth | unchanged |
| Competitions | unchanged |
| Ranked | unchanged (the model page) |
| Stats | My career (overview), **Career path** (the history, moved from Career), Archive, Awards, Records, World stats |
| avatar menu | **Settings** (the only way in; the section leaves the bar), Saved games, Save and main menu, Delete career, Quit |
| △ side panel | Messages lists **your own staff** too, a click opens their page |

Rules behind it:

- **One place per thing.** No tab with the same name twice. No section with a single odd tab.
- **Sections are nouns the player already knows** from Rocket League: Garage, Team, Ranked, Stats.
- **Linked, not duplicated.** The △ panel is the quick way to people and mail; it opens the real page (Staff,
  the game's office), it does not copy it.
- **Settings are a place you visit rarely**: behind the avatar, like on a console. Their tabs (Settings, Plugins,
  System, Editor, Bot presets) stay as they are once you are in.

## Staff bug

Who leaves (let go, unpaid, unhappy) is **not gone**: they stay on the candidates list of their role, greyed, with
the day they can be hired again (let go: 7 days, left on their own: 21 days). After that they can be hired like any
candidate, at their old tier and wage. What they think of you stays (the shared relations), so letting someone go
and taking them back has a price. New candidates every 28 days never repeat a name that is on that list.

## Steps

1. Staff bug (player-staff 0.2.0): former staff with a waiting time, tests.
2. Core shell: a section can stay out of the bar (`nav: false`); Settings uses it. L1/R1 skip it. The avatar menu
   opens it.
3. Career UI: the Garage section; the game's Locker goes there.
4. Car presets → Garage "Car"; Titles → Garage "Title"; player Staff → Team; Career path → Stats.
5. △ Messages: your own staff at the top of "Staff & partners", a click opens the Staff page.
6. Tests, check-plugin, a look in the UI preview, changelog and FEATURES.

Not in this step: the manager career (its menu gets the same pass next), redrawing each page to DESIGN.md.
