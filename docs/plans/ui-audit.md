# UI audit: every page of the player career

Looked at in a second, separate hub with a copy of the user's save (1920×1080, 16 Dec 2026), every section and tab,
against [DESIGN.md](../../DESIGN.md). "Ours" = a BoostHub plugin page we can redraw; "game" = a screen of RL Career
Hub itself that BoostHub only skins.

## The frame

| | Today | Problem | Target |
|---|---|---|---|
| Bar | 8 icons, Settings gone (done) | fine | keep |
| Tabs | 2–6 pills per section | Stats has 6 | at most 5, short nouns |
| Side panel △ | Friends, Messages, Invites, Y, Inbox | own staff missing (done: chat) | keep |

## Page by page

| Section · tab | Owner | Scrolls | What is wrong | Target |
|---|---|---|---|---|
| **Home** | ours (career-ui) | no | "Vorspulen" and "Bis zum nächsten Termin" twice (hero and Today card), "Saisonübersicht" as a button and a card, a row of 5 round icons and 5 shortcut cards that repeat the bar | hero with **one** gold "Vorspulen" and a quiet "Bis zum nächsten Termin"; the three cards (Today, Season, Table); one row "Als Nächstes" with what really waits (next match, training, unread mail), no copies of the bar |
| Karriere · **Zustand** | ours (wellbeing) | yes (team list below, log inside) | 3 chart cards + 3 cards + a team list = 7 blocks; the reasons log is a wall of chips | one screen: three numbers with a small trend in **one** card, "Warum mein Rating so ist" as rows, **Hilfe** as four rows; the reasons and the team go into a **Verlauf** dialog (like Ranked's History) |
| Karriere · Rivalen | ours | no | three tall columns, mostly empty text | the same three parts, empty states one line, columns only as tall as their content |
| Karriere · Ziele | game | no | fine | skin only |
| Karriere · Socials | ours (creator-hub) | no | dense but works; Y keeps its own look | keep (the user: Y may have its look) |
| Karriere · Agentur | game | inbox inside | the inbox repeats the △ Inbox | game screen; the △ panel stays the quick way |
| Vermögen · Übersicht | ours (lifestyle) | log inside | fine; the four shortcut tiles repeat the tabs | drop the tiles |
| Vermögen · Zuhause | ours | yes | a big empty "no home" card, then big picture cards | one row: your home (or none, one line) and the offers as compact cards in one row |
| Vermögen · Investitionen | ours | yes | 4 big chart cards (2×2) + 4 stat boxes | the four funds as compact cards in one row (small chart), the totals as one line |
| Vermögen · Wetten | ours | list inside | left half empty when no series is open | open series and your bets side by side; empty state one line |
| Vermögen · Luxus | ours | yes | three big picture cards per category, three categories under each other | one row per category, compact cards |
| Team · Kader | game | no | fine | skin only |
| Team · **Staff** | ours (player-staff) | no | 4 stat boxes, 4 small cards, a note line, a messages card (now the chat) | the four roles as four even cards (person or "free"), costs as one line under the head, the chat button instead of the messages |
| Garage · Auto | ours | no | fine (its own editor) | keep |
| Garage · Titel | ours | no | fine | keep |
| Wettbewerbe · Saison | game | no | fine | skin only |
| Wettbewerbe · Turniere | ours | no | fine | keep |
| Ranked · Spielen, Ranglisten | ours | table inside | the model | keep |
| Statistiken · **Meine Karriere** | ours (career-ui) | yes | the same ten numbers twice (season and career), then the titles | one table: stat · season · career, the titles beside it, one screen |
| Statistiken · Laufbahn | ours | no | fine | keep |
| Statistiken · Archiv | ours | list inside | fine | keep |
| Statistiken · Awards | ours | no | fine | keep |
| Statistiken · Rekorde | ours | lists inside | fine | keep |
| Statistiken · **Weltstatistik** | ours (region-stats) | **the whole page** (5700 px) | the table makes the page scroll | the table scrolls inside its card, like the leaderboards |

## Rules taken from it

1. **Nothing twice on a page**, and nothing that only repeats the bar.
2. **One screen**: lists scroll inside their card; the page itself does not.
3. **Logs and details go into a dialog** behind one secondary button (Verlauf / History), like Ranked.
4. **Empty states are one line**, not a big card.
5. Game screens keep their layout; BoostHub only skins them.

## Done (16 Dec 2026)

Home, Condition, Staff, My career, World stats, Wealth (overview, home, investments, luxury), Rivals: built and
checked in the second hub. The rest (Betting, the settings pages, the manager career, the game's own screens) followed
in the one-look pass of 17 Dec 2026: [ui-unify.md](ui-unify.md).

## Order of work

1. Home, Zustand, Staff, Meine Karriere, Weltstatistik (most used, most broken).
2. Vermögen (Zuhause, Investitionen, Luxus, Wetten, the tiles on Übersicht).
3. Rivalen.
4. Settings pages and the manager career in the next pass.
