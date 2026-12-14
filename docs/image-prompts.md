# Images for BoostHub: prompts for ChatGPT

Right now our interface has not a single image of its own. Rank shields, icons and cards are drawn, the big pictures on the home screen come from the hub. This list says where our own images help the most, and gives a ready-made prompt for each one.

## How to go about it

1. **Create everything in one single ChatGPT chat.** Send the style block below first. Then one prompt at a time. That keeps the look consistent. If an image drifts: "Same style as the previous images, but …".
2. **Format:** PNG. For emblems and objects always a **transparent background**. Sizes are given with each prompt (ChatGPT can do 1024×1024, 1536×1024 and 1024×1536).
3. **Save** under the given name in `core\assets\` in the repository folder (subfolders as given). I'll wire them in afterwards.
4. **Important:** no logos, no real brands (no Psyonix rank icons, no car makers, no watch brands), **no text in the image**. We set texts in the menu ourselves, in German and English.

## Style block (send first)

```
You will create a set of game UI images for a dark, premium esports career menu (car-soccer theme). Keep ONE consistent style across all images:
- Look: polished 3D render, soft studio lighting, subtle rim light, slight glossy materials, clean shapes, high detail but readable at small size.
- Palette: deep charcoal/near-black backgrounds (#0f1115 to #1a1d24), warm gold accent (#e8b54a), plus the colour of the subject. Never neon overload.
- Composition: subject centred, generous empty margin, no clutter.
- NO text, NO letters, NO numbers, NO logos, NO real brands, NO real people. Original designs only, not copies of any existing game's icons.
- Emblems and objects: transparent background PNG unless I say otherwise.
Reply "ok" and wait for my first image request.
```

---

## Priority 1: Ranks (Ranked)

Shown everywhere: ranked page, match found, result, leaderboards, profiles. Today a drawn shield. **9 images, each 1024×1024, transparent.** I draw the divisions (I, II, III) as small chevrons in the menu.

Shared sentence for all ranks (append to every prompt):
`Rank emblem for a competitive ladder, a heraldic shield-like badge with wings, centred, front view, transparent background, original design, no text, no numbers. Same shape language as the other rank emblems, rising in complexity and glow with each tier.`

| File (`assets/ranks/`) | Prompt (before the shared sentence) |
|---|---|
| `unranked.png` | `Unranked: plain dark gunmetal shield, no wings, matte, a faint question-mark-free empty centre, very calm.` |
| `bronze.png` | `Bronze tier: warm brushed bronze shield, small simple wings, one chevron engraving, soft warm light.` |
| `silver.png` | `Silver tier: polished silver shield, slightly larger wings, two chevron engravings, cool white highlights.` |
| `gold.png` | `Gold tier: rich polished gold shield, elegant wings, three chevrons, warm golden glow.` |
| `platinum.png` | `Platinum tier: icy pale-teal platinum shield with crystal edges, sleek wings, faint frost glow.` |
| `diamond.png` | `Diamond tier: deep blue faceted diamond crystal shield, sharp crystal wings, inner sparkle.` |
| `champion.png` | `Champion tier: royal purple enamel shield with silver trim, large ornate wings, small crown on top, soft purple glow.` |
| `grand-champion.png` | `Grand Champion tier: crimson red enamel shield with gold trim, majestic wings, crown with gem, red energy glow.` |
| `supersonic-legend.png` | `Highest legendary tier: white and gold radiant shield, huge luminous wings, floating halo crown, light rays and particles, iridescent shimmer. Must look like the ultimate rank.` |

## Priority 2: Ranked modes and result

| File (`assets/ranked/`) | Size | Prompt |
|---|---|---|
| `mode-1v1.png` | 1536×1024 | `Wide background for a "duel" game mode card: one sleek generic battle car facing a glowing ball in a dark stadium, dramatic spotlight from above, lots of dark empty space on the left for UI text. Not transparent.` |
| `mode-2v2.png` | 1536×1024 | `Same style: two generic battle cars side by side racing toward a glowing ball, blue light trails, dark stadium, empty dark space on the left.` |
| `mode-3v3.png` | 1536×1024 | `Same style: three generic battle cars in formation, orange and blue light trails, stadium lights in the haze, empty dark space on the left.` |
| `searching.png` | 1024×1024 | `Abstract radar/sonar pulse made of thin gold rings on near-black, a tiny car silhouette in the centre, calm and elegant, transparent background.` |
| `win-burst.png` | 1536×1024 | `Victory background: golden light burst and confetti particles from the centre on near-black, empty centre for a score. Not transparent.` |
| `loss-bg.png` | 1536×1024 | `Defeat background: muted dark blue-grey smoke and faint rain streaks, a single cold light from above, empty centre. Not transparent.` |
| `rank-up.png` | 1024×1024 | `Promotion effect: upward golden arrows and light streaks forming a burst, transparent background, meant to sit behind a rank emblem.` |
| `forfeit.png` | 1024×1024 | `A small white flag on a short pole, slightly waving, soft light, transparent background.` |

## Priority 3: Section banners (at the top of every page)

A calm, wide image behind the page title. **1536×1024, not transparent**, subject on the right, left side dark and empty for the title.

Append `Wide page header background, subject on the right third, the left two thirds fade into near-black for a title, subtle gold accents.` to every prompt.

| File (`assets/sections/`) | Page | Prompt |
|---|---|---|
| `career.png` | Career / Condition | `A gaming desk with a controller and headset under a warm lamp, a small plant, calm evening mood.` |
| `money.png` | Wealth | `Stacks of gold coins and a sleek dark wallet on a reflective surface, a soft upward chart line made of light.` |
| `ranked.png` | Ranked | `A tall stepped podium ladder of glowing tiers climbing into light, tiny car on the top step.` |
| `competitions.png` | Competitions | `A big generic silver trophy on a pedestal in an arena with blurred crowd lights.` |
| `team.png` | Team | `Three generic battle cars parked side by side in a dark garage with team-colour light strips.` |
| `stats.png` | Stats | `Floating holographic bar charts and a ball made of light lines, analytic mood.` |
| `rivals.png` | Rivals | `Two generic cars nose to nose, one blue lit one orange lit, sparks between them.` |
| `titles.png` | Titles | `A wall of small glowing nameplates and gold badges in a dark trophy room.` |
| `archive.png` | Archive | `Rows of shelves with glowing data folders and small trophies, a quiet museum feel.` |
| `awards.png` | Awards | `A red-carpet award stage with a single spotlight on a golden wheel-shaped trophy.` |
| `settings.png` | Settings | `Precise mechanical gears and a car wheel rim, dark metal, minimal.` |

## Priority 4: Awards (season awards)

For the awards ceremony and the archive. **1024×1024, transparent.** Append: `Award trophy object, centred, transparent background, original design, no text.`

| File (`assets/awards/`) | Award | Prompt |
|---|---|---|
| `wheel.png` | Wheel d'Or (best player of the season) | `A golden car wheel rim turned into a trophy on a black marble base, radiant, the most prestigious one.` |
| `superwheel.png` | Super Wheel d'Or (career) | `An even grander version: gold and diamond wheel trophy with laurel wreath, light rays, legendary.` |
| `squad.png` | Squad of the Year | `Three small golden car figures on one shared plinth.` |
| `rookie.png` | Rookie of the Year | `A silver rising star on a small plinth with a fresh green accent.` |
| `ascent.png` | Golden Ascent (breakthrough) | `A gold arrow shooting upward out of a block, motion trail.` |
| `regional.png` | Regional MVPs | `A gold medal with a stylised globe relief, ribbon in dark blue.` |
| `savior.png` | Golden Savior (best saver) | `A golden glove-like shield guarding a ball, protective pose.` |
| `playmaker.png` | Golden Playmaker | `Two golden arrows passing a ball between them in an arc.` |
| `striker.png` | Golden Striker (top scorer) | `A golden ball bursting through a net, impact sparks.` |

## Priority 5: Life and wealth

**1024×1024, transparent**, append: `Single object, three-quarter view, transparent background, no brand, no text.`

| File (`assets/lifestyle/`) | Prompt |
|---|---|
| `home-flat.png` | `A modern city apartment building cut-away showing one cosy flat with warm lights.` |
| `home-house.png` | `A modern suburban family house with a small garden, evening lights.` |
| `home-villa.png` | `A luxurious modern lakeside villa with a pool and glass walls, golden hour.` |
| `room-setup.png` | `A pro gaming setup: desk, three monitors, RGB kept subtle, comfy chair.` |
| `room-gym.png` | `A compact home gym corner: rack, dumbbells, mat.` |
| `room-sleep.png` | `A calm dark bedroom with a big bed and blackout curtains, soft moonlight.` |
| `room-studio.png` | `A streaming studio corner: camera, ring light, microphone arm, acoustic panels.` |
| `room-lounge.png` | `A lounge corner: sofa, big TV, low table with snacks.` |
| `car-compact.png` | `A small modern compact hatchback, generic design, glossy dark grey.` |
| `car-coupe.png` | `A sleek sports coupe, generic design, deep metallic blue.` |
| `car-hyper.png` | `An extreme hypercar, generic futuristic design, black with gold details.` |
| `watch-steel.png` | `A steel sports wristwatch, clean dial without any text or logo.` |
| `watch-gold.png` | `A gold dress wristwatch, dial without text or logo.` |
| `watch-haute.png` | `An ultra-luxury skeleton wristwatch with visible gears, platinum and diamonds, no text or logo.` |
| `trip-mountains.png` | `A small wooden cabin in snowy mountains at dusk, warm window light.` |
| `trip-beach.png` | `A tropical beach with a hammock between palms at sunset.` |
| `trip-world.png` | `A globe with a glowing flight path arc around it and a tiny plane.` |
| `donation.png` | `Two hands holding a glowing heart, warm gold light.` |
| `invest-savings.png` | `A sturdy vault door slightly open with soft light, safe feeling.` |
| `invest-index.png` | `A rising line chart made of small glowing world-map dots.` |
| `invest-startup.png` | `A small rocket launching from a laptop screen, playful but premium.` |
| `invest-estate.png` | `A small block of modern apartments with a key in front.` |
| `bets.png` | `Two stacked chips and a small ticket next to a ball, discreet, not casino-flashy.` |

## Priority 6: Condition and help

**1024×1024, transparent.** Append: `Soft, calm, friendly illustration object, transparent background, no text.`

| File (`assets/wellbeing/`) | Prompt |
|---|---|
| `help-rest.png` | `A pillow and a cup of tea with steam, cosy.` |
| `help-physio.png` | `A massage table with a folded towel and a foam roller.` |
| `help-psych.png` | `Two armchairs facing each other with a small plant between them, calm light.` |
| `help-holiday.png` | `A packed travel bag with sunglasses on top.` |
| `burnout.png` | `A phone battery icon made 3D, almost empty and glowing red, tired mood.` |

## Priority 7: Small things that help a lot

| File (`assets/misc/`) | Size | Prompt |
|---|---|---|
| `empty.png` | 1024×1024 transparent | `An empty dark garage bay with a single spotlight on an empty floor marking, calm, for "nothing here yet" screens.` |
| `player-silhouette.png` | 1024×1024 transparent | `A neutral esports player bust silhouette in dark grey with a headset, no face details, for missing photos.` |
| `fan-avatar.png` | 1024×1024 | `A simple round avatar: a generic fan with a scarf, flat-ish 3D, neutral face, dark background.` |
| `org-placeholder.png` | 1024×1024 transparent | `A blank premium team crest shield in dark metal with a gold rim, empty centre, for teams without a logo.` |
| `trophy-regional.png` | 1024×1024 transparent | `A medium silver cup trophy, generic design.` |
| `trophy-major.png` | 1024×1024 transparent | `A large gold and black trophy with car-wing shaped handles, generic design.` |
| `trophy-worlds.png` | 1024×1024 transparent | `The grandest gold trophy: tall, with a ball-shaped top and wings, on a black base, legendary.` |
| `trophy-worldcup.png` | 1024×1024 transparent | `A gold trophy with a globe on top held by stylised wings, international feel.` |

---

**In total:** 9 ranks, 8 ranked, 11 banners, 9 awards, 23 life/wealth, 5 condition, 8 small things = **73 images**. If you want to start small: priorities 1 and 2 (17 images) help the most, because they are on screen all the time in ranked.

---

## Player cards (squad-cards plugin, made)

Made with ChatGPT in one chat, one prompt at a time; in `core/plugins/squad-cards/img/` as WebP. The card frames were
cut out (the black around the card made transparent, the glow kept) and the five stat dividers painted out, because
the card shows two round gauges instead of five columns. No text in the pictures: name, numbers and the BHUB mark are
set by the menu.

| File | Size | Prompt |
|---|---|---|
| `card-pro.webp` | 1024×1536 → 480×720 | `Create a 1024x1536 portrait image: the empty base of a premium esports trading card, like an Ultimate Team player card, in a dark graphite and brushed-silver style. The card fills the whole image, edge to edge, with an octagonal silhouette (cut corners at the top and bottom, a small notch in the middle of the top edge). Thin beveled silver frame with a faint cool-white rim light. Inside: deep charcoal background with subtle diagonal carbon stripes and a soft vignette. Leave these areas empty and calm for text overlays: top-left corner, a large area at the top right, the upper middle 55% for a portrait, a horizontal band at 62% height for a name, a band at 75% for a row of five stats, and a thin strip near the bottom. Absolutely no text, no letters, no numbers, no logos, no people, no faces. Pure black outside the card shape. Sharp, clean, high detail, flat front view, no perspective, no reflection below.` |
| `card-elite.webp` | same | `Now make the ELITE version of exactly the same card: identical size (1024x1536), identical octagonal shape, frame thickness and empty layout zones. Change the material to polished gold: a gold faceted frame with crystal-like angular shards on the side edges, a warm gold glow along the frame, and a dark background with faint golden light rays and fine floating gold dust in the upper half. Keep the portrait zone and the text bands calm and dark enough for white text. No text, no letters, no numbers, no logos, no people, no faces. Pure black outside the card shape.` |
| `card-signature.webp` | same | `Now make the SIGNATURE version of the same card: identical size (1024x1536), shape, frame thickness and empty layout zones. Change the style to electric violet: a sharp neon-purple frame with a strong outer glow, a large translucent glass shard crossing the top-left area, and a deep purple-black background with soft smoke, faint stadium bokeh lights and small violet sparks. Keep the portrait zone and the text bands readable for white text. No text, no letters, no numbers, no logos, no people, no faces. Pure black outside the card shape.` |
| `silhouette.webp` (removed 2026-12-14: the cards draw an avatar in the club's colours now) | 1024×1024 → 512×512, transparent | `Create a 1024x1024 PNG with a transparent background: the head-and-shoulders silhouette of an anonymous young esports player, front-facing, wearing a plain hoodie and a gaming headset around the neck. Fully backlit, so the figure is a dark, almost black silhouette with no visible face and no features, only a crisp soft-white rim light along the hair, shoulders and headset. Centered, the shoulders reach the bottom edge, with a little empty space above the head. No text, no logos, no background, no shadow on the ground.` |
| `arena.webp` | 1536×1024 → 1280×853 | `Create a 1536x1024 landscape image: a top-down view of one half of a futuristic car-soccer arena floor, dark and minimal, for a UI background. A dark graphite surface with a very subtle hexagon pattern, thin glowing pale-grey field lines (a centre line at the top edge with a half circle, and a wide goal box at the bottom centre with a faint glowing goal), and a soft gold glow at the goal. Low contrast, so cards placed on top stay readable. No cars, no people, no text, no logos, no brand elements. Clean, even lighting, no perspective (straight top-down).` |

Real players get no AI portraits (they are real people): the user's own picture, the game's photo or a free-licensed one
from the player-photos pack, else a drawn avatar (initials in the club's colours).

---

## BoostHub Logo

For the project itself: app icon, GitHub preview and a small mark. **A separate chat** (not the style block above), so the logo doesn't look like a menu image. No text in the image: we place the name "BoostHub" next to it ourselves. No resemblance to Rocket League, Psyonix or Epic (no Rocket League ball, no Octane, no boost pads from the game).

| File (`core/assets/brand/`) | Size | Prompt |
|---|---|---|
| `boosthub-icon.png` | 1024×1024, transparent | `App icon, transparent background, centred, generous margin. A bold, simple emblem: a stylised boost flame / speed streak that sweeps forward and curls into a hexagonal hub ring, as if the flame powers the hub. Warm polished gold (#e8b54a) on a deep charcoal rounded-square plate (#0f1115 to #1a1d24), subtle rim light, slight gloss, clean vector-like shapes that stay readable at 32 px. Original design, no text, no letters, no numbers, no existing logos or game assets.` |
| `boosthub-banner.png` | generate at 1536×1024, then crop to **1280×640** (GitHub social preview) | `Wide banner, 2:1 composition with the important part in the middle 1280x640 area. Dark premium background, charcoal to near-black gradient (#0f1115 to #1a1d24), with soft gold (#e8b54a) speed streaks and a faint hexagon-grid hub pattern fading out to the edges. On the right third, the same gold boost-flame-into-hub-ring emblem, glowing gently. Left half calm and dark (a title is placed there later). No text, no letters, no logos, no cars, no real brands.` |
| `boosthub-mark.png` | generate at 1024×1024, scale down to **256×256** (favicon) | `Favicon-style mark, transparent background: only the emblem, flat and very simple, two shapes at most: a gold (#e8b54a) forward flame streak inside a hexagon ring, thick strokes, no gradients except a subtle highlight, no plate, readable at 16 px. No text, no letters.` |

Tip: do the icon first, then "Same emblem as before" for the banner and the mark, so all three show the same emblem.
