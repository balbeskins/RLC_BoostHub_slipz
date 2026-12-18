# Car designs, workshop maps, custom models and decals (research, 2026-12-18)

The owner asked for a car-design library from modifyapp.com, workshop training maps, and whether custom car models,
decals and other training maps can be added. Web research only; nothing was downloaded or run.

## modifyapp.com car designs

- Run by BakkesPlugins LLC (bakkesplugins.com redirects there). About 6,200 designs. An entry has a title, an author,
  a free-text description, a rating, usually one preview image on their CDN, and a **preset code** ("Paste this code
  into BakkesMod's car designer"), e.g. `hAZKC1wAHESqxGiAADgRAZ4PhAAAAQAAAAA=`.
- There is no public browse or search API. The documented API (`/api/agent/v1`) needs a personal key and serves the
  owner's own mods only.
- robots.txt blocks AI crawlers and `/api`, search and filter URLs. The Terms and the Acceptable Use Policy forbid
  scraping, crawling, mirroring and bulk downloads. Linking is allowed, but not in a frame and not implying
  endorsement. Uploaders keep the rights to their content.

**So:** no embedded gallery and no automatic fetching without written permission from BakkesPlugins LLC. What we can
ship:

- **Import by code:** paste a preset code into the Car Presets tab.
- **Browse on Modify:** a button that opens the site in the user's own browser.

## Workshop maps

- About 366 maps on modifyapp, each with a direct download and no license stated.
- The usual loader is Vync_'s Workshop Map Loader, which uses BakkesMod's `load_workshop "<folder>/<map>.upk"`. The
  older way overwrites `Labs_Underpass_P.upk`; avoid it.
- BakkesMod only runs without EAC since 2026-04 (offline, LAN, free play), which fits training.

**So:** a "Workshop maps" source in training. The user picks a folder of maps they downloaded themselves; we list
them and load them with `load_workshop` through our plugin. We bundle no map files. Optional: a curated list of
link-outs with our own short descriptions and no copied images. Still to check in-game: `load_workshop` on the current
build with `-noeac`.

## Custom car models

There is no maintained public way. AlphaConsole offers "custom cars" for Patreon supporters, client-side only. Other
routes are UPK asset swaps that break on patches. **Not something we ship.**

## Custom decals

AlphaConsole (a BakkesMod plugin) swaps textures client-side: one decal per car body, in
`bakkesmod/data/acplugin/DecalTextures`. **At most:** "works with AlphaConsole when installed", detected and never
bundled.

## Risk

The press reports BakkesMod as "sunsetting" (no further development). A future Rocket League patch may break it, and
everything above with it.
