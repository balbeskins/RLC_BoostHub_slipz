# My Plugin

A BoostHub plugin with a section of its own. What it does, in one or two sentences.

## Install

1. Download this folder (or the release ZIP) and unpack it.
2. Put the folder `my-plugin` into `Documents\RL Career Core\plugins` (the folder must contain `plugin.json`).
3. Restart the game. Turn the plugin on and off on the **Plugins** page of the BoostHub menu (F10).

## What it adds

- A section **Mein Plugin / My plugin** in the top bar (with a career loaded):
  - **Overview** with the sub-tabs *Progress* and *Watched*,
  - **Teams**: every team, with a page per team (roster, notes, watch on/off).
- A card on the career home with the progress to your goal.
- Settings: *Card on the home* (global) and *Matches to the goal* (per career).

## Data

Its data is saved inside each career save (`state.rlcCore.plugins["my-plugin"]`); notes go into the career's shared
memory, where other plugins can see them. Turning the plugin off leaves the save loadable by the normal game.

## Licence

MIT (or the licence you choose). Built from the BoostHub SDK template (MIT).
