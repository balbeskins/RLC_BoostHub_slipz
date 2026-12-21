# Contributing to BoostHub

Thanks for helping! Bugs and ideas go to [GitHub Issues](https://github.com/imikwy/RLC_BoostHub/issues)
(English or German). For code, open a pull request; for anything bigger, open an issue first so we can agree on
the shape before you build it.

## Set up

You need RL Career Hub installed, Node.js 20 or newer for the tests, and Windows.

```
npm test                 # all unit tests (node --test test/*.test.js)
npm run install:dev      # install BoostHub with core\ linked to this repository
```

In dev mode, changes to `core\` apply after a game restart, without installing again. Some tests read a real
save or the installed game copy when they are on your machine and are skipped otherwise.

Other parts:

- **Bots relay (Python):** `<RL Career Hub>\resources\python\python.exe -m unittest discover -s core/plugins/bot-tuning/relay -p "test_*.py"`
- **BoostHub Brain (Python):** `<RL Career Hub>\resources\python\python.exe -m unittest discover -s core/plugins/bot-tuning/brain -p "test_*.py"`
  (see [core/plugins/bot-tuning/brain/README.md](core/plugins/bot-tuning/brain/README.md))
- **BakkesMod plugin (C++):** `scripts\build-bakkesmod.cmd` (Visual Studio 2022 C++ and BakkesMod's SDK; see
  [bakkesmod/README.md](bakkesmod/README.md)). It builds, runs the self test and copies `RLCareerCore.dll` into
  `core/plugins/car-presets/bakkesmod/`.
- **Menu preview in a browser:** `node scripts/ui-preview.js` (no game needed).

## Layout

| Folder | What is in it |
| --- | --- |
| `core/boot/` | start inside the game (main process, preload, window link, updates) |
| `core/kernel/` | the platform: plugins, settings, storage, events, hooks, career (no game knowledge) |
| `core/game/adapter.js` | the only part that knows the game's internals |
| `core/renderer/` | the menu inside the game window (shell, pages, i18n, translations, theme) |
| `core/plugins/<id>/` | built-in plugins: `plugin.json`, `main.js` (main process), `ui.js` (window), `README.md` |
| `core/assets/` | our own pictures (prompts in `docs/image-prompts.md`) |
| `installer/` | the installer and the two-line patch of the game copy |
| `bakkesmod/` | source of the BakkesMod plugin (build output in `bakkesmod/build/` is not committed) |
| `scripts/` | tools: plugin scaffold and check, release ZIP, Liquipedia pack builder, BakkesMod install/build, UI preview |
| `test/` | unit tests, `*.test.js` |
| `sdk/` | the plugin SDK (MIT): docs, typings, templates, examples, test helpers |
| `docs/` | [ARCHITECTURE.md](docs/ARCHITECTURE.md), [RELEASING.md](docs/RELEASING.md) |

A new feature is a plugin: see the [plugin SDK](sdk/README.md) (`node scripts/new-plugin.js <id>` makes one,
`node scripts/check-plugin.js <folder>` checks it). Built-in plugins use the same API and the same rules.
Features share one career through `ctx.career`: read and write there, so the other systems see what yours does.

## Rules

- **No RL Career Hub code in this repository.** Not copied, not decoded, not "just one function". BoostHub reaches
  the game at run time through `core/game/adapter.js` and hooks. Tests that need the game read the installed copy
  on your machine and skip when it is not there.
- **No copyrighted pictures.** Only our own pictures or pictures with a free licence (CC0, CC-BY, CC-BY-SA, public
  domain), credited. No Rocket League item pictures, logos or screenshots from Psyonix/Epic, no pictures from
  RL Career Hub. Item pictures are read from the player's own Rocket League at run time. The one exception, decided
  by the maintainer: Rocket League's rank emblems in `core/assets/ranks/rl/` (credited in THIRD_PARTY_NOTICES).
- **Ideas from other add-ons are welcome, their code is not** (unless its licence allows it and it is credited).
  Credit the idea in FEATURES.md.
- **Keep technical names.** Plugin ids, setting keys, save keys (`rlcCore`), IPC channels (`rlccore:*`), CSS
  classes (`rlc-*`), `window.RLC`, the install folder `Documents\RL Career Core`, `RLCareerCore.dll` and its
  `rlcareercore` folder and messages stay as they are: existing installs and saves depend on them.
  The name people read is **BoostHub**.
- **Texts in German and English**, `{ de: "...", en: "..." }`. German is written with "ss", never "ß".
  Keep the tone short and plain.
- **Settings for behaviour**, not constants: if players could disagree, make it a setting with a good default.
- **Tests** for logic (`test/<plugin>.test.js`); `npm test` must pass before a pull request.
- Update [FEATURES.md](FEATURES.md) and [CHANGELOG.md](CHANGELOG.md) when players notice the change.

## Community packs

World packs (data for the world-plus plugin) are submitted as an issue with the
[pack submission](https://github.com/imikwy/RLC_BoostHub/issues/new?template=pack_submission.yml) form, not as a
pull request. Format: [core/plugins/world-plus/README.md](core/plugins/world-plus/README.md).

## Licence

BoostHub is source-available under the [BoostHub License](LICENSE), not open source: you may read the code, use
the app, and build and share your own plugins, but not redistribute BoostHub or reuse its code elsewhere.
The [`sdk/`](sdk) folder is MIT.

By opening a pull request you confirm that the contribution is your own work (or that you may contribute it) and
you license it to the project under the terms in [LICENSE](LICENSE) (section 3), so it can be
shipped as part of BoostHub. Third-party code or pictures need a compatible licence and an entry in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
