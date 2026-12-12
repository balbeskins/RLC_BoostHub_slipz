# BoostHub

**More career for [RL Career Hub](https://github.com/Elekid123/RLCareerHub-releases): a plugin platform with a new menu,
controller support and a growing set of features that all share one career.**

> BoostHub is an unofficial, fan-made add-on for RL Career Hub (by STA & Elekid). It is not affiliated with,
> endorsed or sponsored by Psyonix or Epic Games.

> German UI is fully supported in the app.

## What it adds

Every feature is a plugin you can turn on and off on its own, and all of them read and write **one career**:
what one system changes, the others see. The full list is in [FEATURES.md](FEATURES.md).

- **A new career menu** in dark graphite and gold, with mouse, keyboard and full controller support.
- **Ranked** (1v1, 2v2, 3v3) with MMR, ranks and a living ladder, played in Rocket League against bots.
- **Steadier bots** in Rocket League, tuned to your rank and your team's chemistry.
- **Car presets** with an editor, also inside Rocket League through BoostHub's own BakkesMod plugin.
- **Career depth**: records and history, awards, titles, rivals, tournaments, the Y social feed, player life
  and wellbeing, staff, youth academy, club business.
- **World packs**: real orgs and players from community data packs (see [Community packs](#community-packs)).
- **Your own plugins and language packs** on the same API the built-in ones use.

The normal game stays untouched: BoostHub runs on its own copy of RL Career Hub.

## Screenshots

_Coming soon._

<!-- Put pictures in docs/screenshots/ and list them here, e.g. ![Home](docs/screenshots/home.png) -->

## Install

1. Install [RL Career Hub](https://github.com/Elekid123/RLCareerHub-releases) as usual.
2. Download BoostHub: the `RLC-BoostHub-v….zip` of the newest [release](https://github.com/imikwy/RLC_BoostHub/releases),
   or this repository (green **Code** button → **Download ZIP**). **Unpack** it (right-click → *Extract All…*).
3. Double-click **`Install.bat`** in the unpacked folder. That is all: it asks nothing.

The installer finds RL Career Hub by itself (also in other folders and on other drives), waits if RL Career Hub
is still open until you close it, copies the game, takes over your newest saves, turns every built-in plugin on,
sets up the BakkesMod plugin when BakkesMod is installed and Rocket League is closed (otherwise BoostHub does that
by itself later; BakkesMod is not required), creates the desktop shortcut **RLC BoostHub** and starts the game.
The window closes by itself after a short countdown; it stays open only when something went wrong, with a
message that says what to do. Messages are in German on a German Windows, in English otherwise.

Afterwards, start the game with the desktop shortcut **RLC BoostHub**. In the game, `F10` (or `Start` on a
controller) opens the BoostHub menu. The unpacked download folder is no longer needed.

- **Windows warns about the downloaded file** ("Windows protected your PC" or "Open File – Security Warning"):
  click *More info* → *Run anyway* (or *Run*). To avoid it, right-click the ZIP → *Properties* → tick *Unblock* →
  *OK* before unpacking.
- **Started `Install.bat` inside the ZIP window?** It says so: unpack the ZIP first, then start it from the folder.
- **RL Career Hub in an unusual place** that is not found: `Install.bat --hub "D:\Folder\RL Career Hub"`.
- A hub changed by another mod (e.g. RLC Hub Addon Manager) is fine when that mod kept an untouched backup;
  otherwise the installer asks you to reinstall RL Career Hub.
- No Node.js or anything else is needed: the installer uses the runtime that comes with RL Career Hub.
- Options for `Install.bat`: `--no-start` (do not start the game), `--no-shortcuts`, `--root <folder>`,
  `--import <folder>|none`, `--reimport`, `--dev` (developers: link the core to this repository).

What the installer does:

| Folder (in `Documents\RL Career Core`) | What is in it |
| --- | --- |
| `game\` | a copy of RL Career Hub with two added lines that start BoostHub |
| `core\` | BoostHub itself |
| `plugins\` | **your plugins**: one folder per plugin |
| `data\` | saves and settings of this copy (taken over once from your newest saves) |
| `logs\core.log` | what BoostHub did, for bug reports |

The folder keeps its earlier name `RL Career Core`, so existing installs and saves carry on unchanged.
Run `Install.bat` again at any time (or `Repair or update RLC BoostHub.bat` in that folder): it repairs the
install and keeps your saves, settings and plugin choices.
When RL Career Hub gets an update, the BoostHub menu offers to update its copy with one click.

BoostHub updates itself (from v0.2.0-beta.2): with **Automatic updates** on (you choose in the setup, and any
time under Settings → Updates) it downloads only the parts of a new version that changed and puts them in at the
next start. Bottom left shows what is going on. Saves and settings stay.

## Install a plugin

Put the plugin's folder into `Documents\RL Career Core\plugins` and restart the game.
Turn plugins on and off on the **Plugins** page of the BoostHub menu.

## Community packs

World packs bring real orgs, players, logos and photos into a new career. They are plain JSON files plus
pictures, so anyone can make one: format, categories, ratings and where packs go are described in
[core/plugins/world-plus/README.md](core/plugins/world-plus/README.md).

Want your pack shipped with BoostHub? Open a
[pack submission](https://github.com/imikwy/RLC_BoostHub/issues/new?template=pack_submission.yml).
Every picture needs a free licence (CC0, CC-BY, CC-BY-SA, public domain) with author and source.

## Bugs and ideas

Please use [GitHub Issues](https://github.com/imikwy/RLC_BoostHub/issues):
[report a bug](https://github.com/imikwy/RLC_BoostHub/issues/new?template=bug_report.yml) (attach
`Documents\RL Career Core\logs\core.log`) or
[suggest a feature](https://github.com/imikwy/RLC_BoostHub/issues/new?template=feature_request.yml).
English or German, both are fine.

## Build a plugin

Add your own sections, tabs, home cards and game logic with the **[plugin SDK](sdk/README.md)**: docs, typings,
templates and test helpers. `node scripts/new-plugin.js my-plugin --template section` makes a working plugin to
start from; `node scripts/check-plugin.js my-plugin` checks it before you share it. Plugins you build are yours.
How BoostHub works inside: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).

## Develop

```
npm test                 # unit tests (Node 20+)
npm run install:dev      # install with core\ linked to this repository
```

In dev mode, changes to `core\` apply after a game restart, without installing again.

## Credits

- **RL Career Hub** by **STA & Elekid**: the game BoostHub builds on. BoostHub ships none of its code; the
  installer copies your own installed game.
- Many feature ideas come from the community's add-ons and suggestions; they are built new here. The full list of
  thanks is at the end of [FEATURES.md](FEATURES.md).
- World pack data from Liquipedia is CC-BY-SA 3.0 and credited in each pack.

## Licence

BoostHub is **source-available**, not open source: [BoostHub License](LICENSE). You may use it, read the code,
report bugs, send pull requests, and build and share your own plugins. You may not redistribute BoostHub, publish
changed versions, present it as your own or copy its code into other projects without written permission.
The plugin SDK in [`sdk/`](sdk) is MIT. Third-party parts: [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Disclaimer

BoostHub is an unofficial fan project. It is not affiliated with, endorsed, sponsored or approved by Psyonix,
Epic Games or the makers of RL Career Hub. Rocket League is a trademark of Psyonix LLC; all other names and
trademarks belong to their owners. Use at your own risk; back up your saves.
