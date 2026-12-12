# My Plugin

A BoostHub plugin. What it does, in one or two sentences.

## Install

1. Download this folder (or the release ZIP) and unpack it.
2. Put the folder `my-plugin` into `Documents\RL Career Core\plugins` (the folder must contain `plugin.json`).
3. Restart the game. Turn the plugin on and off on the **Plugins** page of the BoostHub menu (F10).

## What it adds

- **Karriere → Mein Plugin**: the matches you played in this career.
- Setting **Meldung nach jedem Match** on the settings page of the BoostHub menu, under the plugin's name.

## Data

Its counter is saved inside each career save (`state.rlcCore.plugins["my-plugin"]`). Turning the plugin off leaves
the save loadable by the normal game.

## Licence

MIT (or the licence you choose). Built from the BoostHub SDK template (MIT).
