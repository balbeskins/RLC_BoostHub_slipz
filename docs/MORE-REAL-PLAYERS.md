# More real players

Real Rocket League players BoostHub adds to the world, as of **2026-12-15**. Every one of them is on
[Liquipedia](https://liquipedia.net/rocketleague/) (CC-BY-SA 3.0) with a nation, and none of them is in RL Career Hub's own
data (2026 and 2027 rosters, its free agents, comebacks, national pool) or already in BoostHub (nations plugin, creators).

## Where they go

- **World plus pack `rl-more-players`** (`core/plugins/world-plus/packs/rl-more-players.json`): 935 players. They join a
  **new career** as free agents when the plugin World plus is on (mode "Correct and expand", "Free agents from the packs").
  Retired and inactive players come only with the switch **RL pros (inactive/legends)**, content creators only with
  **Content creators**. World plus takes the best `maxFreeAgents` (400 by default) of all its packs' free agents.
- **Nations plugin** (`core/plugins/nations/nations.json`): 27 players of nations with fewer than four players
  in the game join **every career** (the plugin is on by default), so these nations can field a national team. The
  game puts a nation into its World Cup ranking from 3 players and plays with squads of 4 (it makes up the fourth).

## How the data was made

- Source: Liquipedia's API (`action=query` only), the categories "<nation> Players" and each player's infobox:
  handle (`id`), real name, `country` (the first one; the game has one nation per player), `birth_date`, `status`,
  roles, team history and achievements. Nation names are the game's flag names; the region is the game's own region of
  that nation (its residency table).
- Left out: deceased and banned players, people who never played (coaches, casters, managers only), nations the game
  has no flag for (Guernsey), handles longer than 24 characters, and a second page with the same handle (the one with
  more evidence stays). A player who is a coach or caster now and played before counts as retired.
- Matching against the game: the handle and the Liquipedia page name, case, accents and punctuation ignored
  ("Atow." in the game is Liquipedia's "Atow"). Nicknames are not matched, so namesakes stay apart.
- **Ratings are estimates**, by the world-plus formula (`lib/rating.js`) from a level: tier 1 for RLCS world champions
  (also as substitute), tier 2 for players of one of the game's teams or with 10 or more RLCS mentions on their page,
  tier 3 with 3 or more RLCS mentions or three teams, else tier 4; then status (inactive -5, retired -8) and age. World
  titles give no extra bonus, so a 2016 champion comes back near the game's own comeback level (Turbopolsa 75).
- Categories: **Legends** are retired or inactive players with a world title or a first team in 2019 or earlier;
  **Former players** retired or inactive later; **Upcoming** active players born 2005 or later; **Active** every other
  active player (challenger and semi-pro level: the game already has every rostered RLCS player).
- **Few talents are missing**: the game's 2027 free agents already hold nearly every young active player on Liquipedia
  (every teamless one, and since 2026-12-03 everybody at a club outside its 112), so only 2 were new.
- Birth dates only where Liquipedia has one (256 without: age unknown, the game uses 21; in the nations plugin 22).

## Not covered

- **Freestylers and ranked-only players**: Liquipedia lists competitive players only, and there is no other source with
  a checked nation for them. None added; the well-known ones (Kronovi, Pulse Fire, Wayprotein, Ytzi13, Lethamyr, ...)
  are in BoostHub's creator list already.
- **Creator list** (`core/data/creators.json`): unchanged. It needs a follower count and a 2v2 level per creator, and
  neither could be checked. The two players Liquipedia lists as content creators (Azfura, AbsorbentKarma) are in the
  pack with status "creator".
- **Nations still under 3 players** (no further active or inactive player on Liquipedia): Northern Ireland (1), Lithuania (2), Yemen (2), Maldives (2), Namibia (1), Kenya (1), Belarus (1), Greece (1), Bulgaria (1), Tunisia (1), Bahrain (2), Fiji (1), Bosnia and Herzegovina (1), Venezuela (2), Ghana (1), Uruguay (2), Peru (1), Afghanistan (2), Romania (1), Luxembourg (1), Sudan (1), Guernsey (1), Ukraine (1), Qatar (2), Oman (2), Paraguay (1), United Arab Emirates (2), Albania (1), Kazakhstan (1), Slovenia (1), Brunei (1), Serbia (1), Slovakia (1).

## Nations plugin: new national players

| Nation | Region | In the game before | Added |
|---|---|---|---|
| Afghanistan | APAC | 1 | Chrono (inactive, 69) |
| Algeria | MENA | 3 | De4dth (active, 56) |
| Bangladesh | APAC | 1 | kabbo (active, 58), Walrus (inactive, 53) |
| Brunei | APAC | 0 | Easel (inactive, 61) |
| Croatia | EU | 2 | swizz (active, 66) |
| Egypt | MENA | 2 | Nine (active, 65), Negative (active, 57) |
| Jordan | MENA | 2 | Bustanji (active, 58) |
| Kazakhstan | APAC | 0 | Yeezy (inactive, 59) |
| Russia | EU | 3 | lek0ms (active, 66), Pett (active, 66), Sozya (active, 66), Klu (active, 64), P1oNeRR (inactive, 61) |
| Serbia | EU | 0 | xeGi. (inactive, 61) |
| Slovakia | EU | 0 | dave (inactive, 61) |
| Slovenia | EU | 0 | Niklas (inactive, 61) |
| South Korea | APAC | 3 | J1. (active, 58, age unknown) |
| United Arab Emirates | MENA | 1 | Alameri (inactive, 61, age unknown) |
| United Kingdom | EU | 1 | Jota (active, 66), Lia (active, 58) |
| Uruguay | SAM | 1 | Navarro (active, 74) |
| Wales | EU | 3 | Tadpole (active, 72), DJ. (active, 66), Jakeypoo (inactive, 61, age unknown), Pulsar (inactive, 53, age unknown) |

## Legends (retired or inactive, early RLCS years) (445)

| Handle | Nation | Region | Born | Status | Rating | Source |
|---|---|---|---|---|---|---|
| Gambit | United States | NA | ? | inactive | 79 | [Liquipedia](https://liquipedia.net/rocketleague/Gambit) · Season 1 World Champion (Sub) |
| MaRc_By_8. | Spain | EU | 2001-03-27 | inactive | 79 | [Liquipedia](https://liquipedia.net/rocketleague/MaRc_By_8) · 2021-22 World Champion (Sub) |
| Deevo | England | EU | 2000-07-12 | inactive | 78 | [Liquipedia](https://liquipedia.net/rocketleague/Deevo) · Season 3 World Champion |
| Reepex | Switzerland | EU | 1997-04-09 | inactive | 77 | [Liquipedia](https://liquipedia.net/rocketleague/Reepex) · Season 5 World Champion (Sub) |
| Dogu | Netherlands | EU | 2000-08-08 | retired | 75 | [Liquipedia](https://liquipedia.net/rocketleague/Dogu) · Season 4 World Champion (Sub) |
| gReazymeister | Norway | EU | 1996-04-05 | inactive | 75 | [Liquipedia](https://liquipedia.net/rocketleague/GReazymeister) · Season 2 World Champion |
| torment | United States | NA | 2000-06-06 | retired | 75 | [Liquipedia](https://liquipedia.net/rocketleague/Torment) · Season 6 World Champion |
| Maestro | Denmark | EU | 1997-06-04 | retired | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Maestro) · Season 3 World Champion (Sub) |
| Neqzo | France | EU | 1998-08-31 | retired | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Neqzo) · Season 7 World Champion (Sub) |
| Jazer | Finland | EU | 1995-08-18 | retired | 72 | [Liquipedia](https://liquipedia.net/rocketleague/Jazer) · Season 2 World Champion (Sub) |
| Markydooda | Scotland | EU | 1996-02-10 | retired | 72 | [Liquipedia](https://liquipedia.net/rocketleague/Markydooda) · Season 2 World Champion |
| Moses | United States | NA | 1996-02-10 | retired | 72 | [Liquipedia](https://liquipedia.net/rocketleague/Moses) · Season 8 World Champion (Sub) |
| alluvis | Austria | EU | 2001-07-07 | inactive | 69 | [Liquipedia](https://liquipedia.net/rocketleague/Alluvis) |
| ams | Saudi Arabia | MENA | 2001-07-01 | inactive | 69 | [Liquipedia](https://liquipedia.net/rocketleague/Ams) |
| Lim | Australia | OCE | ? | inactive | 69 | [Liquipedia](https://liquipedia.net/rocketleague/Lim) |
| math | Brazil | SAM | 2002-10-05 | inactive | 69 | [Liquipedia](https://liquipedia.net/rocketleague/Math) |
| mist | United States | NA | 2003-08-22 | inactive | 69 | [Liquipedia](https://liquipedia.net/rocketleague/Mist) |
| oKhaliD | Saudi Arabia | MENA | 2002-12-19 | inactive | 69 | [Liquipedia](https://liquipedia.net/rocketleague/OKhaliD) |
| Smw | Saudi Arabia | MENA | 2004-08-31 | inactive | 69 | [Liquipedia](https://liquipedia.net/rocketleague/Smw) |
| CJM | New Zealand | OCE | 2000-08-14 | inactive | 68 | [Liquipedia](https://liquipedia.net/rocketleague/CJM) |
| impressive | Saudi Arabia | MENA | 1999-09-30 | inactive | 68 | [Liquipedia](https://liquipedia.net/rocketleague/Impressive) |
| Kryptos | Germany | EU | 2000-05-27 | inactive | 68 | [Liquipedia](https://liquipedia.net/rocketleague/Kryptos) |
| Yukiss | France | EU | 2000-07-26 | inactive | 68 | [Liquipedia](https://liquipedia.net/rocketleague/Yukiss) |
| Ahmad | Saudi Arabia | MENA | 2002-11-18 | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Ahmad) |
| Chicago | United States | NA | 2001-06-12 | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Chicago) |
| Deathxplotion | Chile | SAM | 2001-08-31 | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Deathxplotion) |
| DmentZa | Spain | EU | 2001-10-19 | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/DmentZa) |
| Halcyon | United States | NA | ? | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Halcyon) |
| Lemonpuppy | United States | NA | 2001-03-16 | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Lemonpuppy) |
| tango | Australia | OCE | 2004-05-05 | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Tango) |
| Espumita | Spain | EU | 1999-09-12 | retired | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Espumita) |
| Julz | Australia | OCE | 2000-02-03 | retired | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Julz) |
| Kamii | New Zealand | OCE | 2000-09-21 | retired | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Kamii) |
| Siki | Australia | OCE | 1999-09-17 | retired | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Siki) |
| Express | Australia | OCE | 1998-08-22 | retired | 64 | [Liquipedia](https://liquipedia.net/rocketleague/Express) |
| Jacob | United States | NA | 1997-01-01 | retired | 64 | [Liquipedia](https://liquipedia.net/rocketleague/Jacob) |
| X3MW | Hungary | EU | 1998-07-25 | retired | 64 | [Liquipedia](https://liquipedia.net/rocketleague/X3MW) |
| Yemen | England | EU | 1998-01-09 | retired | 64 | [Liquipedia](https://liquipedia.net/rocketleague/Yemen) |
| Cole | England | EU | 1993-08-06 | retired | 62 | [Liquipedia](https://liquipedia.net/rocketleague/Cole) |
| Continuum | Switzerland | EU | 1996-11-26 | retired | 62 | [Liquipedia](https://liquipedia.net/rocketleague/Continuum) |
| Dadooh | France | EU | 1995-06-28 | retired | 62 | [Liquipedia](https://liquipedia.net/rocketleague/Dadooh) |
| Espeon | United States | NA | 1996-06-28 | retired | 62 | [Liquipedia](https://liquipedia.net/rocketleague/Espeon) |
| Gibbs | United States | NA | 1987-04-20 | retired | 62 | [Liquipedia](https://liquipedia.net/rocketleague/Gibbs) |
| Shogun | England | EU | 1995-11-16 | retired | 62 | [Liquipedia](https://liquipedia.net/rocketleague/Shogun) |
| .limbo | Germany | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Limbo) |
| Al Dente | Denmark | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Al_Dente) |
| alerl | Italy | EU | 2002-05-17 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/AleRL) |
| Ali. | Saudi Arabia | MENA | 2002-11-17 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Ali) |
| aoe_emp | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Aoe_emp) |
| Ayell | France | EU | 2003-09-03 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Ayell) |
| ayjacks | United States | NA | 2001-05-13 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Ayjacks) |
| Beatnik | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Beatnik) |
| Bell | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Bell) |
| Blip | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Blip) |
| Blur | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Blur) |
| Blurry | England | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Blurry) |
| Brabes | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Brabes) |
| Brownie | Saudi Arabia | MENA | 2001-10-06 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Brownie) |
| Bruno | Portugal | EU | 2003-02-10 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Bruno) |
| Calstar | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Calstar) |
| Carloskista | Spain | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Carloskista) |
| Cheerio | Sweden | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Cheerio) |
| Chris | Australia | OCE | 2002-07-18 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Chris) |
| Civex | Belgium | EU | 2002-08-03 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Civex) |
| ckss. | Italy | EU | 2002-01-15 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Ckss) |
| Cloud | England | EU | 2002-04-04 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Cloud) |
| CrisiZ | England | EU | 2003-03-10 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/CrisiZ) |
| Cyrix | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Cyrix) |
| Dahma | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Dahma) |
| Data | Sweden | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Data) |
| Daze | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Daze) |
| Demo | United States | NA | 2001-01-19 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Demo) |
| desi | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Desi) |
| Dexter | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Dexter) |
| Dicky | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Dicky) |
| Donnie | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Donnie) |
| dyln | Ireland | EU | 2001-09-26 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Dyln) |
| Falacer | South Africa | SSA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Falacer) |
| Finex | Germany | EU | 2001-12-31 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Finex) |
| Finnerdt | Netherlands | EU | 2001-10-12 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Finnerdt) |
| Fl0w | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Fl0w) |
| Flown Ciesta | Norway | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Flown_Ciesta) |
| Flwles | Netherlands | EU | 2003-03-15 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Flwles) |
| Frenzyy | Australia | OCE | 2002-07-16 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Frenzyy) |
| Fusure | Ireland | EU | 2002-03-05 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Fusure) |
| GaTox | Chile | SAM | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/GaTox) |
| GMSexay | Austria | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/GMSexay) |
| Golde | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Golde) |
| hec | United States | NA | 2004-01-12 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Hec) |
| HecticCrunt | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/HecticCrunt) |
| Helio | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Helio) |
| Huskih | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Huskih) |
| ImpacT | Belgium | EU | 2001-01-25 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/ImpacT) |
| Infinite | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Infinite) |
| Jackson | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Jackson) |
| jruss | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Jruss) |
| Kai99jr | Canada | NA | 2001-12-11 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Kai99jr) |
| Kaotik | France | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Kaotik) |
| Kenny Salmon | New Zealand | OCE | 2002-02-05 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Kenny_Salmon) |
| Kerwin | Hong Kong | APAC | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Kerwin) |
| Kevin07 | Australia | OCE | 2001-01-10 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Kevin07) |
| King Wizard | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/King_Wizard) |
| Krazack | England | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Krazack) |
| Lancelot | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Lancelot) |
| LEGEND. | Saudi Arabia | MENA | 2002-06-08 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/LEGEND) |
| LiFox | Germany | EU | 2003-11-07 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/LiFox) |
| Lindow | Italy | EU | 2001-11-01 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Lindow) |
| Macca | New Zealand | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Macca) |
| mala | United States | NA | 2002-02-28 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Mala) |
| Mazzo | Italy | EU | 2001-02-26 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Mazzo) |
| Melody | United States | NA | 2004-06-25 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Melody) |
| meqza | England | EU | 2002-01-14 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Meqza) |
| mikey12 | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Mikey12) |
| MummiSnow | Denmark | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/MummiSnow) |
| myotis | Germany | EU | 2003-08-11 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Myotis) |
| Nef | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Nef) |
| Nomad | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Nomad) |
| Obe | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Obe) |
| OLPiX | Japan | APAC | 2001-12-18 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/OLPiX) |
| OnlyFruit | Italy | EU | 2002-03-02 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/OnlyFruit) |
| pants | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Pants) |
| Pepiope | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Pepiope) |
| peseta | Japan | APAC | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Peseta) |
| Phoenix | England | EU | 2002-06-20 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Phoenix) |
| Plitz | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Plitz) |
| pupi | Spain | EU | 2002-12-10 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Pupi) |
| radoko. | Canada | NA | 2003-05-08 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Radoko) |
| Sabed | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Sabed) |
| Sammy | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Sammy) |
| Seeks | Belgium | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Seeks) |
| Sempa | Argentina | SAM | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Sempa) |
| Shamzi | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Shamzi) |
| shinon | Saudi Arabia | MENA | 2002-09-01 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Shinon) |
| Shotts | Scotland | EU | 2002-01-09 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Shotts) |
| SirVile | Germany | EU | 2001-01-15 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/SirVile) |
| Smiths | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Smiths) |
| Soulflarz | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Soulflarz) |
| Spirit | Canada | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Spirit) |
| Sword | Brazil | SAM | 2002-05-14 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Sword) |
| synk | Australia | OCE | 2002-02-28 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Synk) |
| Teo | Germany | EU | 2002-12-13 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Teo) |
| Texo | Switzerland | EU | 2003-10-31 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Texo) |
| TheMagnet39 | Australia | OCE | 2002-08-19 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/TheMagnet39) |
| Timii | Australia | OCE | 2005-02-08 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Timii) |
| TiWakeZ | Saudi Arabia | MENA | 2003-04-13 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/TiWakeZ) |
| Trellski | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Trellski) |
| Trex | Norway | EU | 2004-12-27 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Trex) |
| tyro | United States | NA | 2001-05-30 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Tyro_(American_Player)) |
| Unknow | France | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Unknow) |
| Viiexn | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Viiexn) |
| Waffle | Denmark | EU | 2001-03-15 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Waffle) |
| WEAGLE | Japan | APAC | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/WEAGLE) |
| Whiss | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Whiss) |
| YuiX | Germany | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/YuiX) |
| ZPS | Mexico | NA | 2004-03-22 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/ZPS) |
| zsi. | Germany | EU | 2003-10-04 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Zsi) |
| Zukoe | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Zukoe) |
| Andruzo | Sweden | EU | 2000-12-05 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Andruzo) |
| Arab | Poland | EU | 1999-08-28 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Arab) |
| Astroh | United States | NA | 2000-09-12 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Astroh) |
| blu3y | New Zealand | OCE | 2000-03-12 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Blu3y) |
| ByMateos | Spain | EU | 1999-03-10 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/ByMateos) |
| cavemanben | Australia | OCE | 2000-05-05 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Cavemanben) |
| CristianMV. | Spain | EU | 2000-02-29 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/CristianMV) |
| eli | Australia | OCE | 1999-06-15 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Eli) |
| EmsJ | Finland | EU | 2000-05-07 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/EmsJ) |
| ErdemPie_ | Turkey | EU | 2000-06-18 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/ErdemPie) |
| fire | United States | NA | 1999-07-28 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Fire) |
| Flakes | Netherlands | EU | 2000-04-12 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Flakes) |
| immo | Austria | EU | 2000-04-13 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Immo) |
| JWismont | United States | NA | 1998-12-22 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/JWismont) |
| Kraw | France | EU | 2000-04-27 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Kraw) |
| Lumi | Singapore | APAC | 1999-02-09 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Lumi) |
| Magu | England | EU | 1998-12-24 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Magu) |
| Mijo. | United States | NA | 1999-01-26 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Mijo) |
| Mognus | Finland | EU | 1999-12-07 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Mognus) |
| MoneyTalk | Italy | EU | 1999-05-06 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/MoneyTalk) |
| niix | Sweden | EU | 1999-12-25 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Niix) |
| petrick | Poland | EU | 1999-12-09 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Petrick) |
| Ralph014 | Canada | NA | 2000-03-26 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Ralph014) |
| Sack | Portugal | EU | 2000-04-30 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Sack) |
| sadstich | Spain | EU | 1999-07-09 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Sadstich) |
| SAKSEN | Denmark | EU | 2000-09-23 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/SAKSEN) |
| Savvy | United States | NA | 1999-01-23 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Savvy) |
| Scarth | New Zealand | OCE | 1999-12-20 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Scarth) |
| Skyy | Portugal | EU | 2000-12-08 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Skyy) |
| swoopin | France | EU | 1999-07-02 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/SwoOpin) |
| Tempus Fugit | Austria | EU | 1999-08-03 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Tempus_Fugit) |
| Tenhow | Japan | APAC | 2000-09-20 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Tenhow) |
| Travys | France | EU | 2000-05-08 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Travys) |
| Wolfsonthemoon | Spain | EU | 2000-06-14 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Wolfsonthemoon) |
| Alex161 | Germany | EU | 1998-10-09 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Alex161) |
| Ben-Nzth | Belgium | EU | 1998-07-06 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Ben-Nzth) |
| BePeak | Denmark | EU | 1998-03-06 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/BePeak) |
| BoyScHool Q | England | EU | 1998-06-11 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/BoyScHool_Q) |
| chromyum | Italy | EU | 1998-02-04 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Chromyum) |
| ellusive | Australia | OCE | 1998-07-19 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Ellusive) |
| ErAle001 | Spain | EU | 1998-06-18 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/ErAle001) |
| Frag | Germany | EU | 1998-01-15 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Frag) |
| Friis | Denmark | EU | 1997-01-24 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Friis) |
| GCR710 | Spain | EU | 1997-07-10 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/GCR710) |
| HotWheelsSid | Canada | NA | 1998-09-25 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/HotWheelsSid) |
| Kanra | Japan | APAC | 1997-12-16 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Kanra) |
| Lausiie | Australia | OCE | 1998-07-23 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Lausiie) |
| Lethalforlife | Australia | OCE | 1998-07-07 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Lethalforlife) |
| Montyconnor | New Zealand | OCE | 1997-08-16 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Montyconnor) |
| Negsy | Hungary | EU | 1998-07-21 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Negsy) |
| Pwndx | Denmark | EU | 1998-03-03 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Pwndx) |
| Sage | Australia | OCE | 1997-07-25 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Sage) |
| shawneeboy | United States | NA | 1997-03-29 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Shawneeboy) |
| stocki | Switzerland | EU | 1997-05-07 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Stocki) |
| ToetheGreat | Canada | NA | 1998-04-03 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/ToetheGreat) |
| Zee9 | England | EU | 1997-02-10 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Zee9) |
| Zest | Australia | OCE | 1998-02-19 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Zest) |
| Abeogand | Denmark | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Abeogand) |
| Acrox88 | Philippines | APAC | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Acrox88) |
| Air | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Air) |
| alpe | Brazil | SAM | 2003-01-11 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Alpe) |
| Amoney_tv | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Amoney_tv) |
| AmongStar | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/AmongStar) |
| Andom | Finland | EU | 2001-10-26 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Andom) |
| Angel | United States | NA | 2002-07-08 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Angel) |
| boom | Spain | EU | 2001-07-13 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/B00M) |
| Buroskii | Malaysia | APAC | 2003-02-18 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Buroskii) |
| Camzyh | Netherlands | EU | 2002-07-17 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Camzyh) |
| ceeva | Australia | OCE | 2002-12-31 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Ceeva) |
| Chausette45 | France | EU | 2001-03-16 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Chausette45) |
| Chrisx888 | Australia | OCE | 2003-08-17 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Chrisx888) |
| Chuky | Spain | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Chuky) |
| Claven | United States | NA | 2001-10-14 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Claven) |
| Corrosive | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Corrosive) |
| Courtney | United States | NA | 2001-07-25 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Courtney) |
| Covari | Germany | EU | 2003-02-11 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Covari) |
| Curto | Australia | OCE | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Curto) |
| DanzhizzLe | Netherlands | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/DanzhizzLe) |
| dbanq | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Dbanq) |
| DeitySpartan | Australia | OCE | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/DeitySpartan) |
| Discreet | United States | NA | 2003-03-26 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Discreet) |
| Dooble | Canada | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Dooble) |
| Dynamo | Australia | OCE | 2002-02-19 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Dynamo) |
| Elyy. | Netherlands | EU | 2002-03-03 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Elyy) |
| Fakyy | Belgium | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Fakyy) |
| Garenn | United States | NA | 2002-08-19 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Garenn) |
| Gerry Goorlap | Netherlands | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Gerry_Goorlap) |
| HanseN | Denmark | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/HanseN) |
| Hato | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Hato) |
| HAZA | New Zealand | OCE | 2003-11-05 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/HAZA) |
| HeavY | Germany | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/HeavY) |
| hell0 | France | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Hell0) |
| hoodied | Croatia | EU | 2004-02-16 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Hoodied) |
| Insolences | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Insolences) |
| jauum | Brazil | SAM | 2002-07-04 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Jauum) |
| Jayless | Switzerland | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Jayless) |
| Jayyyrah | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Jayyyrah) |
| Jet | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Jet) |
| Joro | United States | NA | 2001-03-22 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Joro) |
| Juan | Brazil | SAM | 2001-11-23 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Juan) |
| JuanluESP | Spain | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/JuanluESP) |
| Juxta | Hong Kong | APAC | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Juxta) |
| Kia | Australia | OCE | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Kia) |
| Killarnaud | France | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Killarnaud) |
| Kyle Masc | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Kyle_Masc) |
| LasKa | Spain | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/LasKa) |
| Loconate | Canada | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Loconate) |
| Lukorice | Australia | OCE | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Lukorice) |
| M@ | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/M@) |
| Maillo | Spain | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Maillo) |
| Martintheboss | Netherlands | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Martintheboss) |
| MisTaKe | Israel | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/MisTaKe) |
| Noisy | Brazil | SAM | 2001-09-11 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Noisy) |
| OSM | Iceland | EU | 2003-09-19 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/OSM) |
| OSP | England | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/OSP) |
| PauliePaulNL | Netherlands | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/PauliePaulNL) |
| Pepper | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Pepper) |
| primethunder | United States | NA | 2001-08-28 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Primethunder) |
| Pugsay | England | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Pugsay) |
| Pyre | Canada | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Pyre) |
| Raze | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Raze) |
| Scruff | United States | NA | 2001-02-27 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Scruff) |
| Sec | Spain | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Sec) |
| Shikuni | Poland | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Shikuni) |
| Sikii | Germany | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Sikii) |
| Slushi | United States | NA | 2001-12-25 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Slushi) |
| smtx | Netherlands | EU | 2002-03-04 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Smtx) |
| SnarfSnarf | Australia | OCE | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/SnarfSnarf) |
| Squirrel | Indonesia | APAC | 2001-02-23 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Squirrel) |
| Stoney | Australia | OCE | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Stoney) |
| Swazer | Spain | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Swazer) |
| timi | Canada | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Timi) |
| Tuster | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Tuster) |
| TxMpeR | Netherlands | EU | 2004-08-29 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/TxMpeR) |
| Ty | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Ty) |
| Vafele | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Vafele) |
| Wildscion | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Wildscion) |
| xkoeckiiej | Netherlands | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Xkoeckiiej) |
| Yami | Brazil | SAM | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Yami) |
| yanD | Brazil | SAM | 2003-02-28 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/YanD) |
| Zapphire | Slovenia | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Zapphire) |
| Zensuz | Sweden | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Zensuz) |
| Addzey | New Zealand | OCE | 1995-03-06 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Addzey) |
| Bob Skywalker | Sweden | EU | 1995-01-18 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Bob_Skywalker) |
| Borito B | Netherlands | EU | 1999-03-17 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Borito_B) |
| Bram. | Belgium | EU | 2000-10-30 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Bram) |
| Cara. | Switzerland | EU | 1993-11-08 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Cara) |
| ClayX | Spain | EU | 2000-09-30 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/ClayX) |
| Cruzza | Australia | OCE | 2000-04-06 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Cruzza) |
| dani_ana | Spain | EU | 1999-09-28 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Dani_ana) |
| Doomsee | England | EU | 1994-10-20 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Doomsee) |
| Drippay | Australia | OCE | 2000-03-09 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Drippay) |
| Faykow. | Belgium | EU | 2000-02-16 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Faykow) |
| Godsmilla | Germany | EU | 2000-02-16 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Godsmilla) |
| GroovyGrape | Australia | OCE | 1999-10-03 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/GroovyGrape) |
| ItsPureLogic | Ireland | EU | 1996-08-10 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/ItsPureLogic) |
| Klassux | United States | NA | 1999-04-02 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Klassux) |
| Kontrol | Spain | EU | 2000-07-31 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Kontrol) |
| KyRo | Australia | OCE | 2000-05-18 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/KyRo) |
| Laz | United States | NA | 1996-11-17 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Laz) |
| LethalKale | Finland | EU | 1992-12-08 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/LethalKale) |
| Luis | Australia | OCE | 1993-05-16 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Luis) |
| Lunation | England | EU | 1996-08-01 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Lunation) |
| M1k3Rules | Ireland | EU | 1995-02-23 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/M1k3Rules) |
| matt | United States | NA | 2000-03-06 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Matt) |
| Mr.Low | South Africa | SSA | 1999-11-12 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Mr.Low) |
| Mx22 | Italy | EU | 1991-05-28 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Mx22) |
| Mye_bipod_4shor | England | EU | 1992-10-12 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Mye_bipod_4shor) |
| Nielskoek | Netherlands | EU | 1996-12-07 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Nielskoek) |
| Poncho | Mexico | NA | 2000-01-01 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Poncho) |
| Prem | United States | NA | 2000-03-12 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Prem) |
| Radioo | Sweden | EU | 1999-05-05 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Radioo) |
| Rizual | France | EU | 2000-11-06 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Rizual) |
| RxzoR | Netherlands | EU | 1996-09-20 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/RxzoR) |
| Sebadam | England | EU | 2000-01-28 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Sebadam) |
| Seigi | Australia | OCE | 1994-09-22 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Seigi) |
| shadey | Australia | OCE | 1999-06-22 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Shadey) |
| Shakahron | England | EU | 1995-01-03 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Shakahron) |
| Shock | United States | NA | 1999-12-17 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Shock) |
| Silhouette | Canada | NA | 1995-05-31 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Silhouette) |
| tenon | Japan | APAC | 1994-11-22 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Tenon) |
| Terra | Netherlands | EU | 1999-05-27 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Terra) |
| Thimoinho | Switzerland | EU | 1996-09-21 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Thimoinho) |
| tizz | Italy | EU | 2000-09-06 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Tizz) |
| vel | Germany | EU | 1999-02-24 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Vel) |
| Yujn | South Africa | SSA | 1994-02-15 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Yujn) |
| Akira90 | Japan | APAC | 1997-03-13 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Akira90) |
| Didris | Norway | EU | 1998-05-10 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Didris) |
| Distan | England | EU | 1998-09-07 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Distan) |
| Gontho | Netherlands | EU | 1997-10-25 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Gontho) |
| Metsanauris | Finland | EU | 1998-12-12 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Metsanauris) |
| Noizee | Australia | OCE | 1998-10-08 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Noizee) |
| Rafro98 | Scotland | EU | 1998-09-09 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Rafro98) |
| Riv | Australia | OCE | 1998-04-08 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Riv) |
| Skyline | Switzerland | EU | 1997-11-13 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Skyline) |
| Slurpee | Australia | OCE | 1998-02-08 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Slurpee) |
| tehda | England | EU | 1998-06-05 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Tehda) |
| Versite | Czech Republic | EU | 1998-07-29 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Versite) |
| Bække | Denmark | EU | 1995-10-15 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/B%C3%A6kke) |
| Clairity | Portugal | EU | 1995-06-12 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Clairity) |
| de Boer | Spain | EU | 1995-12-16 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/De_Boer) |
| ELMP | Germany | EU | 1995-11-18 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/ELMP) |
| EpicToastie | Scotland | EU | 1994-11-29 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/EpicToastie) |
| EyeIgnite | England | EU | 1996-04-23 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/EyeIgnite) |
| FaNaTiz | France | EU | 1995-01-13 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/FaNaTiz) |
| Flarke | Sweden | EU | 1995-09-22 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Flarke) |
| Gschwind | United States | NA | 1987-11-06 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Gschwind) |
| Itsulen | Spain | EU | 1992-05-27 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Itsulen) |
| KhaelaN | Spain | EU | 1994-11-08 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/KhaelaN) |
| Killerno7 | Italy | EU | 1995-07-05 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Killerno7) |
| Low5ive | United States | NA | 1992-10-03 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Low5ive) |
| Oneill | Scotland | EU | 1994-06-29 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Oneill) |
| Paschy90 | Germany | EU | 1995-07-05 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Paschy90) |
| Reganam | Norway | EU | 1994-06-26 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Reganam) |
| Rye | England | EU | 1996-11-29 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Rye) |
| Tampouri | Netherlands | EU | 1996-04-02 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Tampouri) |
| Trinity | Germany | EU | 1993-03-27 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Trinity) |
| Vogan | Netherlands | EU | 1995-10-14 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Vogan) |
| Wonder | United States | NA | 1996-08-02 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Wonder) |
| Zanejackey | United States | NA | 1995-04-25 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Zanejackey) |
| Zoor | Spain | EU | 1993-08-27 | retired | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Zoor) |
| Adzer | Ireland | EU | 2002-07-05 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Adzer) |
| alaindodger | United States | NA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Alaindodger) |
| AlecStorm8 | United States | NA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/AlecStorm8) |
| Blimp | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Blimp) |
| Church | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Church) |
| ClassicOldMate | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/ClassicOldMate) |
| Critzay | Canada | NA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Critzay) |
| Ensy | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Ensy) |
| Eren | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Eren) |
| fsool | Saudi Arabia | MENA | 2001-01-17 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Fsool) |
| gorocksgo | Canada | NA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Gorocksgo) |
| Joey | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Joey) |
| KAR0TTENP0WER | Germany | EU | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/KAR0TTENP0WER) |
| Killerican | United States | NA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Killerican) |
| Mach | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Mach) |
| Nickymac18 | Canada | NA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Nickymac18) |
| Penor | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Penor) |
| Pleb | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Pleb) |
| Red | United States | NA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Red) |
| Shawthing | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Shawthing) |
| Sketch | England | EU | 2002-05-01 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Sketch) |
| Tmon | United States | NA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Tmon) |
| Una | Poland | EU | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Una) |
| Worst | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Worst) |
| Cro | England | EU | 2000-05-24 | inactive | 52 | [Liquipedia](https://liquipedia.net/rocketleague/Cro) |
| Devon | Czech Republic | EU | 1999-08-11 | inactive | 52 | [Liquipedia](https://liquipedia.net/rocketleague/Devon) |
| Dot | Germany | EU | 2000-02-01 | inactive | 52 | [Liquipedia](https://liquipedia.net/rocketleague/Dot) |
| Esper | England | EU | 1999-09-28 | inactive | 52 | [Liquipedia](https://liquipedia.net/rocketleague/Esper) |
| TheCar | United States | NA | 1999-06-08 | inactive | 52 | [Liquipedia](https://liquipedia.net/rocketleague/TheCar) |
| 43 | United States | NA | 1998-02-24 | inactive | 51 | [Liquipedia](https://liquipedia.net/rocketleague/43) |
| ChArGiNgDiNgLe | Germany | EU | 1997-01-22 | inactive | 51 | [Liquipedia](https://liquipedia.net/rocketleague/ChArGiNgDiNgLe) |
| D3sired | Germany | EU | 1998-07-01 | inactive | 51 | [Liquipedia](https://liquipedia.net/rocketleague/D3sired) |
| Demoqz | Ireland | EU | 1998-05-01 | inactive | 51 | [Liquipedia](https://liquipedia.net/rocketleague/Demoqz) |
| Makuhebi | France | EU | 1997-12-29 | inactive | 51 | [Liquipedia](https://liquipedia.net/rocketleague/Makuhebi) |
| PlantingCargo85 | United States | NA | 1998-03-11 | inactive | 51 | [Liquipedia](https://liquipedia.net/rocketleague/PlantingCargo85) |
| Akenro | Canada | NA | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Akenro) |
| Andii | Norway | EU | 2001-06-11 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Andii) |
| Baithoven | Germany | EU | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Baithoven) |
| buzz | United States | NA | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Buzz) |
| Cooper | France | EU | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Cooper) |
| CS3 | United States | NA | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/CS3) |
| DaBeastXD | Australia | OCE | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/DaBeastXD) |
| Facha510 | Argentina | SAM | 2003-08-20 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Facha510) |
| florus | England | EU | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Florus) |
| gray | United States | NA | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Gray) |
| Juuksey | Scotland | EU | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Juuksey) |
| masterio | England | EU | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Masterio) |
| meepS | Scotland | EU | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/MeepS) |
| MrOmeGa23 | Spain | EU | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/MrOmeGa23) |
| nerd | Australia | OCE | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Nerd) |
| Orbi7 | Argentina | SAM | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Orbi7) |
| Piksel | Denmark | EU | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Piksel) |
| Reggles | Australia | OCE | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Reggles) |
| Sadie | United States | NA | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Sadie) |
| Sinatra | United States | NA | 2001-12-02 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Sinatra) |
| Soar. | England | EU | 2002-10-31 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Soar.) |
| sQuillis | United States | NA | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/SQuillis) |
| Tagmata | England | EU | 2001-02-08 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Tagmata) |
| xkorez | Australia | OCE | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Xkorez) |
| Banjo | Norway | EU | 1985-03-15 | inactive | 49 | [Liquipedia](https://liquipedia.net/rocketleague/Banjo) |
| Dezu | United States | NA | 2000-09-15 | retired | 49 | [Liquipedia](https://liquipedia.net/rocketleague/Dezu) |
| FenoSiicK | Argentina | SAM | 1999-12-11 | retired | 49 | [Liquipedia](https://liquipedia.net/rocketleague/FenoSiicK) |
| Mccluvin | England | EU | 1995-07-10 | inactive | 49 | [Liquipedia](https://liquipedia.net/rocketleague/Mccluvin) |
| Phocas | Norway | EU | 1995-08-02 | inactive | 49 | [Liquipedia](https://liquipedia.net/rocketleague/Phocas) |
| Painz | Australia | OCE | 1997-03-06 | retired | 48 | [Liquipedia](https://liquipedia.net/rocketleague/Painz) |
| Fyshokid | Denmark | EU | 1994-01-21 | retired | 46 | [Liquipedia](https://liquipedia.net/rocketleague/Fyshokid) |
| Seniaz | Australia | OCE | 1991-07-11 | retired | 46 | [Liquipedia](https://liquipedia.net/rocketleague/Seniaz) |

## Former players (retired or inactive since 2020) (225)

| Handle | Nation | Region | Born | Status | Rating | Source |
|---|---|---|---|---|---|---|
| KingRichard 2004 | South Africa | SSA | 2004-01-03 | inactive | 69 | [Liquipedia](https://liquipedia.net/rocketleague/KingRichard_2004) |
| BKQSS | Saudi Arabia | MENA | ? | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/BKQSS) |
| Broc | United States | NA | 2003-01-10 | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Broc) |
| ren | United States | NA | 2005-08-10 | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Ren) |
| Sweeper | Australia | OCE | 2003-10-30 | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Sweeper) |
| triton. | England | EU | 2005-03-29 | retired | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Triton) |
| AdreN | Singapore | APAC | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/AdreN) |
| Ashllxyy | England | EU | 2006-02-06 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Ashllxyy) |
| Benniiz | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Benniiz) |
| boy974s | Réunion | SSA | 2001-11-25 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Boy974s) |
| Brisky | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Brisky) |
| Butters | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Butters) |
| cal | England | EU | 2002-06-09 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Cal) |
| Cheeky | Germany | EU | 2002-08-19 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Cheeky) |
| Cluney | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Cluney) |
| CP | New Zealand | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/CP) |
| Cre | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Cre) |
| Curt | Canada | NA | 2001-07-18 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Curt) |
| Dacks | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Dacks) |
| Dequavis | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Dequavis) |
| Dootsi | Australia | OCE | 2002-02-16 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Dootsi) |
| Duke William | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Duke_William) |
| eaze | England | EU | 2003-11-09 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Eaze) |
| Envoy | England | EU | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Envoy) |
| Fahad | Saudi Arabia | MENA | 2005-06-04 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Fahad) |
| Fant | New Zealand | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Fant) |
| Firas | Saudi Arabia | MENA | 2003-05-09 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Firas) |
| Gyzow | Netherlands | EU | 2001-06-25 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Gyzow) |
| Hazor | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Hazor) |
| Husky. | Germany | EU | 2001-10-28 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Husky) |
| Icy | Finland | EU | 2005-05-16 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Icy) |
| Jack | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Jack) |
| Jkow | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Jkow) |
| JRodz | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/JRodz) |
| JTW | South Africa | SSA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/JTW) |
| kadenyy | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Kadenyy) |
| Kef | United States | NA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Kef) |
| Kluey | Netherlands | EU | 2003-01-24 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Kluey) |
| Korski | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Korski) |
| Lahire18 | Japan | APAC | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Lahire18) |
| M3L0DY | Thailand | APAC | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/M3L0DY) |
| Mario. | Spain | EU | 2003-02-19 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Mario) |
| Naoinko | Japan | APAC | 2005-11-16 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Naoinko) |
| Pablobar | Norway | EU | 2005-12-30 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Pablobar) |
| potechi | Japan | APAC | 2003-10-17 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Potechi) |
| rey | Japan | APAC | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Rey) |
| Rqxsia | Japan | APAC | 2004-02-12 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Rqxsia) |
| Ryzow | Japan | APAC | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Ryzow) |
| saucy | United States | NA | 2003-08-06 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Saucy) |
| SiAT | Saudi Arabia | MENA | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/SiAT) |
| Skux | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Skux) |
| Slush! | France | EU | 2004-04-06 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Slush!) |
| Sniperdufus | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Sniperdufus) |
| SoundsGuud | Italy | EU | 2002-09-14 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/SoundsGuud) |
| Suto | New Zealand | OCE | 2003-07-11 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Suto) |
| taingerz | Australia | OCE | 2001-02-18 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Taingerz) |
| Teejway | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Teejway) |
| tetu | Japan | APAC | 2001-09-18 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Tetu) |
| TRG | Germany | EU | 2004-05-18 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/TRG) |
| uneasy | Italy | EU | 2006-09-22 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Uneasy) |
| Widow | Australia | OCE | ? | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Widow) |
| womped | England | EU | 2002-09-27 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Womped) |
| Zéleo | France | EU | 2002-02-21 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Zeleo) |
| zol. | Ireland | EU | 2002-11-16 | inactive | 61 | [Liquipedia](https://liquipedia.net/rocketleague/Zol_(Irish_Player)) |
| Alem | Japan | APAC | 2000-03-10 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Alem) |
| Fluqz | Australia | OCE | 1999-03-03 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Fluqz) |
| Labyrinth | Finland | EU | 2000-04-03 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/Labyrinth) |
| lecraM! | Netherlands | EU | 2000-11-14 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/LecraM!) |
| RainBxy | Australia | OCE | 2000-02-24 | inactive | 60 | [Liquipedia](https://liquipedia.net/rocketleague/RainBxy) |
| Haru | Japan | APAC | 1998-08-21 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Haru) |
| iRivelA | Switzerland | EU | 1998-08-31 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/IRivelA) |
| Lenrid | France | EU | 1998-01-20 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Lenrid) |
| pimay. | Netherlands | EU | 1998-01-20 | inactive | 59 | [Liquipedia](https://liquipedia.net/rocketleague/Pimay) |
| Arinko | Japan | APAC | 2005-01-25 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Arinko) |
| aygius | United States | NA | 2001-11-25 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Aygius) |
| aZapatos | Mexico | NA | 2006-06-22 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/AZapatos) |
| Azara | Germany | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Azara) |
| Beeyu | United States | NA | 2005-02-24 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Beeyu) |
| Bread | South Africa | SSA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Bread_(South_African_Player)) |
| Brinka | Netherlands | EU | 2002-03-14 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Brinka) |
| Broken | Canada | NA | 2003-09-25 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Broken) |
| Bullet | Belgium | EU | 2005-09-04 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Bullet) |
| Canom | Brazil | SAM | 2005-12-03 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Canom) |
| cybcybcybcyb | Belgium | EU | 2002-05-15 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Cybcybcybcyb) |
| darklight | United States | NA | 2006-03-04 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Darklight) |
| dreaz | United States | NA | 2006-03-09 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Dreaz) |
| Dying | Spain | EU | 2006-04-20 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Dying) |
| esk. | Netherlands | EU | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Esk) |
| FERGM. | Spain | EU | 2004-12-03 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/FERGM) |
| Flux | Australia | OCE | 2002-10-11 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Flux_(Australian_Player)) |
| Foxy | Wales | EU | 2003-11-20 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Foxy) |
| Friizy | India | APAC | 2005-09-23 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Friizy) |
| Gekk | Netherlands | EU | 2003-02-17 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Gekk) |
| Godlayy | Canada | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Godlayy) |
| Gomb | England | EU | 2005-04-30 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Gomb) |
| hesi | United States | NA | 2002-12-24 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Hesi) |
| hibbs | England | EU | 2003-07-01 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Hibbs) |
| Jushu | United Arab Emirates | MENA | 2004-07-13 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Jushu) |
| kamal | Canada | NA | 2002-05-07 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Kamal) |
| Kirikou! | Portugal | EU | 2004-02-14 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Kirikou) |
| Kuma | Australia | OCE | 2003-05-15 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Kuma) |
| Kunoku | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Kunoku) |
| LED | Sweden | EU | 2001-05-23 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/LED) |
| Localbananah | Netherlands | EU | 2002-11-12 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Localbananah) |
| nexuhty | United States | NA | 2003-03-28 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Nexuhty) |
| peaky. | Belgium | EU | 2003-03-30 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Peaky) |
| PwrShot | Germany | EU | 2003-09-11 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/PwrShot) |
| Redi | Brazil | SAM | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Redi) |
| Reeyko | France | EU | 2003-03-11 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Reeyko) |
| Reina | Netherlands | EU | 2003-06-07 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Reina) |
| Rez | Saudi Arabia | MENA | 2005-05-11 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Rez) |
| San | Colombia | SAM | 2003-04-11 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/San) |
| Shaka | United States | NA | 2004-06-22 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Shaka) |
| Slumpii | England | EU | 2001-04-20 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Slumpii) |
| Sonic | Australia | OCE | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Sonic) |
| takara. | England | EU | 2002-03-14 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Takara) |
| Thugga | Sweden | EU | 2001-12-16 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Thugga) |
| Titanium | United States | NA | ? | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Titanium) |
| totothdt | Germany | EU | 2002-02-13 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Totothdt) |
| ZeNeDaR | Hungary | EU | 2001-11-04 | retired | 58 | [Liquipedia](https://liquipedia.net/rocketleague/ZeNeDaR) |
| Meta | Germany | EU | 2000-02-07 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Meta) |
| pryyme | France | EU | 2000-04-10 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Pryyme) |
| Seebrify | Sweden | EU | 1996-05-05 | inactive | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Seebrify) |
| sunonrun2010 | India | APAC | 2000-04-09 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Sunonrun2010) |
| SYRIIX | Réunion | SSA | 2000-11-09 | retired | 57 | [Liquipedia](https://liquipedia.net/rocketleague/SYRIIX) |
| Onko | Netherlands | EU | 1997-09-17 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Onko) |
| sigms | United States | NA | 1998-09-11 | retired | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Sigms) |
| Domi | Croatia | EU | 2010-08-23 | retired | 55 | [Liquipedia](https://liquipedia.net/rocketleague/Domi) |
| an_average_stem | New Zealand | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/An_average_stem) |
| AntiVenomm | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/AntiVenomm) |
| Apostyy | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Apostyy) |
| assault | Japan | APAC | 2001-06-15 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Assault) |
| Aza | Australia | OCE | 2003-04-08 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Aza) |
| Azora | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Azora) |
| BC | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/BC) |
| big. | England | EU | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Big) |
| boomer | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Boomer) |
| Commutator | Singapore | APAC | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Commutator) |
| ConfusioN | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/ConfusioN) |
| Cruzey | Netherlands | EU | 2003-03-21 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Cruzey) |
| Devs | United States | NA | 2005-03-25 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Devs) |
| Dibble | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Dibble) |
| Dimo | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Dimo) |
| Diz | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Diz) |
| DK | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/DK) |
| EclatMaccers | England | EU | 2002-04-07 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/EclatMaccers) |
| edurph | Finland | EU | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Edurph) |
| Esperia | United States | NA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Esperia) |
| ESS | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/ESS) |
| Force | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Force) |
| Fsan | Japan | APAC | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Fsan) |
| Gravyy | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Gravyy) |
| Hungry | United States | NA | 2004-12-06 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Hungry) |
| Icekingbob | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Icekingbob) |
| Janmebows | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Janmebows) |
| Jato | Brazil | SAM | 2001-08-30 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Jato) |
| Johann | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Johann) |
| jojocats | United States | NA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Jojocats) |
| Joshoc | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Joshoc) |
| JW | South Africa | SSA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/JW) |
| Kiruso | United States | NA | 2003-06-19 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Kiruso) |
| klxn | United States | NA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Klxn) |
| Kozen | France | EU | 2002-02-25 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Kozen) |
| li0n_za | South Africa | SSA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Li0n_za) |
| maakaan | Japan | APAC | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Maakaan) |
| Mabu | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Mabu) |
| Mattiic | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Mattiic) |
| Mature | Brazil | SAM | 2005-05-05 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Mature) |
| mill | Canada | NA | 2003-09-13 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Mill) |
| Mistryl | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Mistryl) |
| Mtpromises | South Africa | SSA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Mtpromises) |
| Neel | Australia | OCE | 2002-02-06 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Neel) |
| NK | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/NK) |
| Octal | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Octal) |
| Plip | Canada | NA | 2002-08-19 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Plip) |
| Plots | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Plots) |
| pnda. | Réunion | SSA | 2004-12-30 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Pnda) |
| PwnFlakes | South Africa | SSA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/PwnFlakes) |
| Queen Scotts II | England | EU | 2001-06-18 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Queen_Scotts_II) |
| Ryan bby | Scotland | EU | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Ryan_bby) |
| Silver | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Silver) |
| Skorpio | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Skorpio) |
| SlenderMoss | Netherlands | EU | 2003-12-07 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/SlenderMoss) |
| Star | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Star) |
| Synical | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Synical) |
| Tiempo | Australia | OCE | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Tiempo) |
| Twty | Saudi Arabia | MENA | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Twty) |
| Utsuho_Rin | Japan | APAC | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/Utsuho_Rin) |
| WORRY | Saudi Arabia | MENA | 2003-08-12 | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/WORRY) |
| yoyopanZ | Japan | APAC | ? | inactive | 53 | [Liquipedia](https://liquipedia.net/rocketleague/YoyopanZ) |
| Blueze | United States | NA | 1999-10-31 | inactive | 52 | [Liquipedia](https://liquipedia.net/rocketleague/Blueze) |
| Duis | United States | NA | 1999-09-14 | inactive | 52 | [Liquipedia](https://liquipedia.net/rocketleague/Duis) |
| Hakeem | England | EU | 1999-12-25 | inactive | 52 | [Liquipedia](https://liquipedia.net/rocketleague/Hakeem) |
| JBrad | Australia | OCE | 1999-05-21 | inactive | 52 | [Liquipedia](https://liquipedia.net/rocketleague/JBrad) |
| Retra | Japan | APAC | 2000-07-27 | inactive | 52 | [Liquipedia](https://liquipedia.net/rocketleague/Retra) |
| Stolly | Netherlands | EU | 2000-11-15 | inactive | 52 | [Liquipedia](https://liquipedia.net/rocketleague/Stolly) |
| Aimz | Australia | OCE | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Aimz) |
| Astra | Canada | NA | 2002-10-20 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Astra) |
| Baked Potato | Australia | OCE | 2001-03-07 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Baked_Potato) |
| chez | United States | NA | 2002-05-29 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Chez) |
| Ertunc | England | EU | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Ertunc) |
| Fitz | United States | NA | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Fitz) |
| GingerNinjaDT9 | England | EU | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/GingerNinjaDT9) |
| Glocka | United States | NA | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Glocka) |
| instinqt | United States | NA | 2001-08-27 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Instinqt) |
| K1d5 | United States | NA | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/K1d5) |
| Kearnsy | Australia | OCE | 2002-03-05 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Kearnsy) |
| Krass | Argentina | SAM | 2004-03-28 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Krass) |
| Lemsky | Canada | NA | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Lemsky) |
| Migs | United States | NA | 2003-09-23 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Migs) |
| riddles | England | EU | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Riddles_(English_Player)) |
| ryful | Australia | OCE | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Ryful) |
| Samich | England | EU | 2002-12-17 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Samich) |
| Spooks | Netherlands | EU | 2001-08-22 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Spooks) |
| Sr.Foreverplays | Brazil | SAM | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Sr.Foreverplays) |
| Styles | Australia | OCE | 2001-06-21 | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Styles) |
| Yim | Australia | OCE | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Yim) |
| Zector | United States | NA | ? | retired | 50 | [Liquipedia](https://liquipedia.net/rocketleague/Zector) |
| Dodge | Australia | OCE | 1996-06-12 | inactive | 49 | [Liquipedia](https://liquipedia.net/rocketleague/Dodge) |
| ma2ris | Japan | APAC | 1993-09-09 | inactive | 49 | [Liquipedia](https://liquipedia.net/rocketleague/Ma2ris) |
| mikan | Japan | APAC | 2000-12-04 | retired | 49 | [Liquipedia](https://liquipedia.net/rocketleague/Mikan) |
| shuka | Japan | APAC | 1996-08-27 | inactive | 49 | [Liquipedia](https://liquipedia.net/rocketleague/Shuka) |
| Smushball | Iceland | EU | 1999-01-06 | retired | 49 | [Liquipedia](https://liquipedia.net/rocketleague/Smushball) |
| EthanPlusPlus | United States | NA | 1998-07-07 | retired | 48 | [Liquipedia](https://liquipedia.net/rocketleague/EthanPlusPlus) |
| RamS | England | EU | 1996-09-29 | retired | 46 | [Liquipedia](https://liquipedia.net/rocketleague/RamS) |

## Upcoming (active, born 2005 or later) (2)

| Handle | Nation | Region | Born | Status | Rating | Source |
|---|---|---|---|---|---|---|
| Aarxn | Netherlands | EU | 2007-05-09 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Aarxn) |
| sponsobobas | South Africa | SSA | 2006-11-15 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Sponsobobas) |

## Active players not in the game (261)

| Handle | Nation | Region | Born | Status | Rating | Source |
|---|---|---|---|---|---|---|
| Alpha54 | France | EU | 2003-06-27 | active | 84 | [Liquipedia](https://liquipedia.net/rocketleague/Alpha54) · 2022-23 World Champion |
| 0ver Zer0 | United States | NA | 1996-09-02 | active | 80 | [Liquipedia](https://liquipedia.net/rocketleague/0ver_Zer0) · Season 1 World Champion |
| Asphyx | India | APAC | 2003-06-20 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Asphyx) |
| caiotg1 | Brazil | SAM | 2001-05-20 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/CAiOTG1) |
| Claw-Z | Singapore | APAC | 2003-07-15 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Claw-Z) |
| D3Funct | South Africa | SSA | 2002-08-06 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/D3Funct) |
| Hargun | India | APAC | 2003-02-20 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Hargun) |
| JarelNaden | Singapore | APAC | 2002-07-13 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/JarelNaden) |
| Jordan | Canada | NA | 2002-07-29 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Jordan) |
| Leoro | Spain | EU | 2002-06-26 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Leoro) |
| Mazo | Mexico | NA | 2003-04-09 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Mazo) |
| Mile | United States | NA | 2001-11-21 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Mile) |
| Msh | Saudi Arabia | MENA | 2002-10-27 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Msh) |
| Nuke | South Africa | SSA | 2003-07-03 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Nuke) |
| Silas | Spain | EU | 2001-05-07 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Silas) |
| Trent | United States | NA | 2003-01-04 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Trent) |
| virtuoso | Ireland | EU | 2003-08-21 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/Virtuoso) |
| VKSailen | Spain | EU | 2003-06-07 | active | 74 | [Liquipedia](https://liquipedia.net/rocketleague/VKSailen) |
| eNtiTy | South Africa | SSA | 2000-08-21 | active | 73 | [Liquipedia](https://liquipedia.net/rocketleague/ENtiTy) |
| FlamE | England | EU | 1999-09-27 | active | 73 | [Liquipedia](https://liquipedia.net/rocketleague/FlamE) |
| Gonk | Chile | SAM | 2000-07-26 | active | 73 | [Liquipedia](https://liquipedia.net/rocketleague/Gonk) |
| Noxes | Puerto Rico | NA | 2000-05-08 | active | 73 | [Liquipedia](https://liquipedia.net/rocketleague/Noxes) |
| YoPeGo | South Africa | SSA | 1999-05-27 | active | 73 | [Liquipedia](https://liquipedia.net/rocketleague/YoPeGo) |
| Yukeo | Austria | EU | 2000-01-26 | active | 73 | [Liquipedia](https://liquipedia.net/rocketleague/Yukeo) |
| ~Danii | Netherlands | EU | 2003-02-28 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Danii) |
| acqua | France | EU | 2003-08-21 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Acqua) |
| arafar | Portugal | EU | 2002-10-23 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Arafar) |
| Ayamii | Germany | EU | 2001-11-19 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Ayamii) |
| ayLucky | Mexico | NA | 2002-04-29 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/AyLucky) |
| Azorias | Saudi Arabia | MENA | 2001-05-27 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Azorias) |
| Azza | Poland | EU | 2002-09-23 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Azza) |
| Bertoh | United States | NA | 2002-09-13 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Bertoh) |
| BJayB | England | EU | 2003-05-22 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/BJayB) |
| bmendes | Brazil | SAM | 2002-02-19 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Bmendes) |
| Bonz | United States | NA | 2001-05-11 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Bonz) |
| Brandon | United States | NA | 2003-02-11 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Brandon) |
| Brazy | United States | NA | 2002-05-24 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Brazy) |
| Brendan | United States | NA | 2003-04-08 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Brendan) |
| breyyn | France | EU | 2003-08-13 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Breyyn) |
| Buddy | United States | NA | 2002-05-26 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Buddy) |
| Bumpin | United States | NA | 2001-01-19 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Bumpin) |
| Cauli | United States | NA | 2001-08-02 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Cauli) |
| Chopper | Argentina | SAM | 2003-07-28 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Chopper) |
| Classic' | Switzerland | EU | 2001-05-03 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Classic) |
| clean. | Scotland | EU | 2001-12-02 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Clean) |
| daffy | United States | NA | 2002-03-12 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Daffy) |
| Darou | Mexico | NA | 2002-05-23 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Darou) |
| DeluxeWiz | India | APAC | 2003-07-31 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/DeluxeWiz) |
| Dino | United States | NA | 2003-01-29 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Dino) |
| Dripinho | United States | NA | 2003-05-14 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Dripinho) |
| Eckhard | Germany | EU | 2001-05-17 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Eckhard) |
| Eclispe | France | EU | 2002-04-13 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Eclispe) |
| eizo | Saudi Arabia | MENA | 2001-10-13 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Eizo) |
| electro | Brazil | SAM | 2002-03-25 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Electro) |
| ElOmarMaton | United States | NA | 2002-09-15 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/ElOmarMaton) |
| Enforcer | United States | NA | 2002-06-24 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Enforcer) |
| Enlid | Norway | EU | 2001-10-14 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Enlid) |
| Fefe | United States | NA | 2002-08-15 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Fefe) |
| Flexxy. | Germany | EU | 2002-01-04 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Flexxy) |
| Fortymula7 | Singapore | APAC | 2003-06-10 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Fortymula7) |
| Freveo | Germany | EU | 2002-11-05 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Freveo) |
| fusion | Canada | NA | 2002-05-15 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Fusion) |
| Fusion77 | Portugal | EU | 2003-06-19 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Fusion77) |
| Gon | Indonesia | APAC | 2001-04-16 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Gon) |
| grills | Canada | NA | 2002-09-19 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Grills) |
| hockE | United States | NA | 2003-07-03 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/HockE) |
| Homie | Australia | OCE | 2002-08-02 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Homie) |
| Inferno | Norway | EU | 2003-08-05 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Inferno) |
| iryzer | France | EU | 2002-03-30 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Iryzer) |
| Jbot | United States | NA | 2001-08-01 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Jbot) |
| Jerome in da bath | South Africa | SSA | 2002-05-27 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Jerome_in_da_bath) |
| JG | Brazil | SAM | 2003-06-24 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/JG) |
| JPow | United States | NA | 2002-05-17 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/JPow) |
| jujuju | Switzerland | EU | 2002-09-16 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Jujuju) |
| JusTZoly | Hungary | EU | 2001-04-10 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/JusTZoly) |
| kayex | United States | NA | 2002-03-18 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Kayex) |
| kekkoz | Italy | EU | 2001-10-20 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Kekkoz) |
| Killero | Spain | EU | 2002-09-13 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Killero) |
| kirii | United States | NA | 2002-07-30 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Kirii) |
| Knauff | France | EU | 2003-07-07 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Knauff) |
| Le Duck | Australia | OCE | 2001-04-20 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Le_Duck) |
| Lerky | Australia | OCE | 2003-07-15 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Lerky) |
| LGGS. | Saudi Arabia | MENA | 2001-09-15 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/LGGS) |
| Lubby | Canada | NA | 2001-03-30 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Lubby) |
| Luxxor | Spain | EU | 2001-07-16 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/LuXxoR) |
| Madssssss. | Denmark | EU | 2003-01-30 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Madssssss) |
| Magiiiks | Spain | EU | 2002-12-04 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Magiiiks) |
| Magma | France | EU | 2003-08-26 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Magma) |
| Mercy | England | EU | 2001-11-02 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Mercy) |
| Michi | Brazil | SAM | 2002-11-14 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Michi) |
| Mingo | Spain | EU | 2002-07-03 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Mingo) |
| Mittaen | Netherlands | EU | 2001-08-19 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Mittaen) |
| Nasser | Saudi Arabia | MENA | 2003-03-17 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Nasser) |
| NathanDPlays | Australia | OCE | 2002-03-01 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/NathanDPlays) |
| niseron | Poland | EU | 2002-10-02 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Niseron) |
| NytroDryft | United States | NA | 2002-05-03 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/NytroDryft) |
| Ozmo | Mexico | NA | 2002-10-08 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Ozmo) |
| Pedrinho | Brazil | SAM | 2003-04-28 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Pedrinho) |
| Pirates | United States | NA | 2002-05-18 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Pirates) |
| rahmyn | Canada | NA | 2001-01-12 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Rahmyn) |
| Razorbeast | Brazil | SAM | 2003-06-10 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Razorbeast) |
| rizle | England | EU | 2002-04-09 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Rizle) |
| rizon | England | EU | 2002-08-15 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Rizon) |
| S1kies | Saudi Arabia | MENA | 2002-06-19 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/S1kieS) |
| Sajmoon | Sweden | EU | 2002-02-03 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Sajmoon) |
| Santana | Mexico | NA | 2002-09-27 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Santana) |
| Sh1n | Sweden | EU | 2001-12-12 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Sh1n) |
| skiboy183 | United States | NA | 2003-08-18 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Skiboy183) |
| SKR | India | APAC | 2001-08-06 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/SKR) |
| SleWeyy | France | EU | 2003-01-02 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Sleweyy) |
| Smoog | United States | NA | 2003-07-26 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Smoog) |
| SnoaF | Canada | NA | 2001-07-14 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/SnoaF) |
| Sonicxito | Spain | EU | 2003-04-09 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Sonicxito) |
| spoods | Canada | NA | 2001-04-30 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Spoods) |
| Spyder | United States | NA | 2003-02-25 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Spyder) |
| Sqy | Saudi Arabia | MENA | 2003-09-02 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Sqy) |
| Sting | England | EU | 2002-06-24 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Sting) |
| Stokelyy | United States | NA | 2002-11-14 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Stokelyy) |
| Sway | United States | NA | 2001-09-14 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Sway) |
| Swift | England | EU | 2003-06-12 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Swift) |
| SyCho | Indonesia | APAC | 2002-03-13 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Sycho) |
| Syfohn | South Africa | SSA | 2002-12-04 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Syfohn) |
| Taroco | Canada | NA | 2003-02-22 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Taroco) |
| temma | Japan | APAC | 2001-10-01 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Temma) |
| Titoh | Canada | NA | 2001-03-01 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Titoh) |
| Tobee | Australia | OCE | 2003-06-07 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Tobee) |
| tone | United States | NA | 2001-05-11 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Tone) |
| Turinturo | United States | NA | 2003-04-08 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Turinturo) |
| ulrik | France | EU | 2001-11-21 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Ulrik) |
| Venso63 | Germany | EU | 2003-07-15 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Venso63) |
| Vivid | United States | NA | 2001-06-26 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Vivid) |
| VorTex | Saudi Arabia | MENA | 2002-02-17 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/VorTex) |
| xanykami | France | EU | 2001-04-04 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/Xanykami) |
| xDangerousPlayer | Saudi Arabia | MENA | 2002-09-11 | active | 66 | [Liquipedia](https://liquipedia.net/rocketleague/XDangerousPlayer) |
| antzu | United States | NA | 2000-01-18 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Antzu) |
| Arcko | Switzerland | EU | 2000-11-15 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Arcko) |
| Avenger | Canada | NA | 1999-10-06 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Avenger) |
| Awdaz | Brazil | SAM | 1999-12-03 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Awdaz) |
| Bilbo | Belgium | EU | 1999-07-19 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Bilbo) |
| Calzafy | Scotland | EU | 2000-09-26 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Calzafy) |
| Cyrexal | Australia | OCE | 2000-02-17 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Cyrexal) |
| DisLike | Argentina | SAM | 2000-09-18 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/DisLike) |
| extendo | Finland | EU | 2000-11-07 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Extendo) |
| furane | United States | NA | 1999-06-04 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Furane) |
| Groke | Australia | OCE | 2000-06-30 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Groke) |
| Kaiju | United States | NA | 2000-07-09 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Kaiju) |
| Morse | Australia | OCE | 1999-11-15 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Morse) |
| niko2 | Japan | APAC | 2000-02-09 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Niko2) |
| PadS | Germany | EU | 2000-03-03 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/PadS) |
| Panzer | Australia | OCE | 2000-11-08 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Panzer) |
| pulga | Argentina | SAM | 2000-03-03 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Pulga) |
| sami | Finland | EU | 2000-08-12 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Sami) |
| Sion | Argentina | SAM | 1999-03-07 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Sion) |
| Spoodah | United States | NA | 1999-09-20 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Spoodah) |
| Spratt | New Zealand | OCE | 1999-12-13 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Spratt) |
| Stvn | Scotland | EU | 1999-07-20 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Stvn) |
| Szaro | Argentina | SAM | 2000-09-04 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Szaro) |
| Tahz | Netherlands | EU | 1999-08-03 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Tahz) |
| Talliebird | United States | NA | 1999-02-10 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Talliebird) |
| TrickShot | Germany | EU | 2000-11-02 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/TrickShot) |
| Twotakeoff | Brazil | SAM | 2000-07-03 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Twotakeoff) |
| Wais | Argentina | SAM | 2000-07-27 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Wais) |
| XI | United States | NA | 2000-11-02 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/XI) |
| Zaphare | Switzerland | EU | 2000-04-07 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Zaphare) |
| Zez0nix | Saudi Arabia | MENA | 1999-07-01 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/Zez0nix) |
| ZiNX | Singapore | APAC | 1998-12-29 | active | 65 | [Liquipedia](https://liquipedia.net/rocketleague/ZiNX) |
| angie | United States | NA | 1998-01-20 | active | 64 | [Liquipedia](https://liquipedia.net/rocketleague/Angie) |
| AuntJemima | Puerto Rico | NA | 1997-01-21 | active | 64 | [Liquipedia](https://liquipedia.net/rocketleague/AuntJemima) |
| Daisu | Australia | OCE | 1998-04-25 | active | 64 | [Liquipedia](https://liquipedia.net/rocketleague/Daisu) |
| Gib | Canada | NA | 1998-04-18 | active | 64 | [Liquipedia](https://liquipedia.net/rocketleague/Gib) |
| k2 | United States | NA | 1998-09-22 | active | 64 | [Liquipedia](https://liquipedia.net/rocketleague/K2) |
| Meaty | Sweden | EU | 1998-04-09 | active | 64 | [Liquipedia](https://liquipedia.net/rocketleague/Meaty) |
| Nexus | Germany | EU | 1997-10-01 | active | 64 | [Liquipedia](https://liquipedia.net/rocketleague/Nexus) |
| RnZ | Germany | EU | 1998-03-23 | active | 64 | [Liquipedia](https://liquipedia.net/rocketleague/RnZ) |
| Sniper | Norway | EU | 1997-09-30 | active | 64 | [Liquipedia](https://liquipedia.net/rocketleague/Sniper_(Norwegian_Player)) |
| TestGravity | United States | NA | 1998-09-02 | active | 64 | [Liquipedia](https://liquipedia.net/rocketleague/TestGravity) |
| Zamas | Poland | EU | 1998-10-28 | active | 64 | [Liquipedia](https://liquipedia.net/rocketleague/Zamas) |
| Amore | Japan | APAC | 1995-11-12 | active | 62 | [Liquipedia](https://liquipedia.net/rocketleague/Amore) |
| Auriginal | South Africa | SSA | 1995-06-02 | active | 62 | [Liquipedia](https://liquipedia.net/rocketleague/Auriginal) |
| EclaiL | Japan | APAC | 1996-09-25 | active | 62 | [Liquipedia](https://liquipedia.net/rocketleague/EclaiL) |
| FabiDerKrosse | Austria | EU | 1996-03-10 | active | 62 | [Liquipedia](https://liquipedia.net/rocketleague/FabiDerKrosse) |
| Nick | Japan | APAC | 1995-01-23 | active | 62 | [Liquipedia](https://liquipedia.net/rocketleague/Nick_(Japanese_Player)) |
| Rivalo Nero | Sweden | EU | 1996-05-25 | active | 62 | [Liquipedia](https://liquipedia.net/rocketleague/Rivalo_Nero) |
| Snowy | Australia | OCE | 1995-06-13 | active | 62 | [Liquipedia](https://liquipedia.net/rocketleague/Snowy) |
| ( april ) | England | EU | 2002-12-18 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/(_april_)) |
| 1zen | United States | NA | 2003-06-12 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/1zen) |
| Alka | Saudi Arabia | MENA | 2002-04-21 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Alka) |
| Alter | United States | NA | 2003-06-11 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Alter) |
| Bee | United States | NA | 2002-07-25 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Bee) |
| Blue | Malaysia | APAC | 2002-02-10 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Blue) |
| Chik'n | United States | NA | 2003-07-22 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Chik'n) |
| Cloudy. | Germany | EU | 2003-07-22 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Cloudy) |
| Cobbo | Australia | OCE | 2001-06-01 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Cobbo) |
| creepy | Saudi Arabia | MENA | ? | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Creepy) |
| Crimson | England | EU | 2001-06-29 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Crimson) |
| draacxh | Italy | EU | 2002-10-28 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Draacxh) |
| dreevo | Brazil | SAM | 2001-12-05 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Dreevo) |
| elkun | Canada | NA | 2002-11-17 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Elkun) |
| FireRaptor | United States | NA | 2001-07-28 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/FireRaptor) |
| flamo | Belgium | EU | 2003-05-08 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Flamo) |
| GabrielCRF | Brazil | SAM | 2003-08-29 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/GabrielCRF) |
| Gino | United States | NA | 2001-03-20 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Gino) |
| grape | South Africa | SSA | 2002-01-14 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Grape) |
| iRicky01 | United States | NA | 2001-10-11 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/IRicky01) |
| izzikan | Singapore | APAC | 2003-05-02 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Izzikan) |
| JSW | England | EU | 2003-07-16 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/JSW) |
| Jyenr | Netherlands | EU | 2003-07-02 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Jyenr) |
| K.z | Japan | APAC | 2003-03-06 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/K.z) |
| kalle | Finland | EU | 2001-03-23 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Kalle) |
| kuzy | United States | NA | 2003-03-15 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Kuzy) |
| Luciuhh | United States | NA | 2002-07-12 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Luciuhh) |
| Lyons | United States | NA | 2002-11-08 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Lyons) |
| Mizu | Canada | NA | 2001-04-03 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Mizu) |
| Morgz174 | France | EU | 2003-06-01 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Morgz174) |
| nudging | United States | NA | 2002-02-28 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Nudging) |
| PaLeRider | United States | NA | 2002-07-20 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/PaLeRider) |
| Pedrinn | Brazil | SAM | 2003-08-28 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Pedrinn) |
| Perma | United States | NA | 2001-01-15 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Perma) |
| Ryker | United States | NA | 2002-01-18 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Ryker) |
| Sean | United States | NA | 2002-03-15 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Sean) |
| Septer | South Africa | SSA | 2002-07-01 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Septer) |
| Sha | United States | NA | 2001-01-25 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Sha) |
| Shannon | Poland | EU | 2003-07-25 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Shannon) |
| Shotzyy | South Africa | SSA | 2002-04-24 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Shotzyy) |
| Skream | Spain | EU | 2003-08-18 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Skream) |
| Skynti | Brazil | SAM | 2003-03-17 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Skynti) |
| Subzan | England | EU | 2003-01-09 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Subzan) |
| taysech | United States | NA | 2002-06-11 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Taysech) |
| Tricky | United States | NA | 2001-02-23 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Tricky) |
| tuv | United States | NA | 2002-09-20 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Tuv) |
| Ubertec | Réunion | SSA | 2002-06-10 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Ubertec) |
| Zanetti | Brazil | SAM | 2001-12-21 | active | 58 | [Liquipedia](https://liquipedia.net/rocketleague/Zanetti) |
| Buddha | United States | NA | 1999-10-22 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Buddha) |
| Deluxe | United States | NA | 1999-09-21 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Deluxe) |
| Dreameh | Australia | OCE | 2000-06-26 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Dreameh) |
| Envious | Germany | EU | 2000-04-18 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Envious) |
| Lacroix | Canada | NA | 1999-11-16 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Lacroix) |
| leland | United States | NA | 1999-06-30 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Leland) |
| LT | Philippines | APAC | 2000-05-19 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/LT) |
| maggie | United States | NA | 2000-01-14 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Maggie) |
| Maseter | United States | NA | 2000-09-27 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Maseter) |
| Moxify | Norway | EU | 1999-05-05 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Moxify) |
| Nacho | United States | NA | 1999-09-20 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Nacho) |
| rahz | United States | NA | 2000-10-15 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Rahz) |
| Shiro | United States | NA | 2000-06-23 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Shiro) |
| Skye | United States | NA | 2000-10-06 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Skye) |
| Slepy | United States | NA | 1999-11-02 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Slepy) |
| SparkyCFW | United States | NA | 1999-06-05 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/SparkyCFW) |
| therm | United States | NA | 2000-02-07 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Therm) |
| Tyme | United States | NA | 1999-07-30 | active | 57 | [Liquipedia](https://liquipedia.net/rocketleague/Tyme) |
| Akwack | India | APAC | 1998-07-22 | active | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Akwack) |
| Drewski | United States | NA | 1998-10-26 | active | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Drewski) |
| JordyUnKnown | England | EU | 1997-09-19 | active | 56 | [Liquipedia](https://liquipedia.net/rocketleague/JordyUnKnown) |
| Mrkikkan | Norway | EU | 1997-10-25 | active | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Mrkikkan) |
| Nava | United States | NA | 1998-06-30 | active | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Nava) |
| Rex | United States | NA | 1998-03-23 | active | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Rex) |
| TimmyJS | South Africa | SSA | 1997-10-11 | active | 56 | [Liquipedia](https://liquipedia.net/rocketleague/TimmyJS) |
| Wildcherry | United States | NA | 1998-09-23 | active | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Wildcherry) |
| zgocBrayt | Turkey | EU | 1997-05-19 | active | 56 | [Liquipedia](https://liquipedia.net/rocketleague/ZgocBrayt) |
| Gil.2 | France | EU | 1992-12-26 | active | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Gil.2) |
| nokoko | Japan | APAC | 1996-05-01 | active | 54 | [Liquipedia](https://liquipedia.net/rocketleague/Nokoko) |

## Content creators (2)

| Handle | Nation | Region | Born | Status | Rating | Source |
|---|---|---|---|---|---|---|
| Azfura | United States | NA | 2001-10-09 | creator | 56 | [Liquipedia](https://liquipedia.net/rocketleague/Azfura) |
| AbsorbentKarma | Mexico | NA | 2000-07-26 | creator | 55 | [Liquipedia](https://liquipedia.net/rocketleague/AbsorbentKarma) |

