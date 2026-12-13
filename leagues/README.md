# Demo leagues

The leagues that come with NHL9X Studio, so there is something to open and edit right away: the League editor's
**Open ▾ → Demo leagues** lists them (server.js `/api/league/demos`).

Each folder is a roster set in the native port's format (NHL94Genesis-C-Port docs/ROSTERS.md): rosters.ini, teams.csv,
players.csv, goalies.csv, lines.csv, colours.csv, pcjerseys.csv, pictures.csv, skin.csv, art/. The rosters, stats and
ratings come from the NHL's own public data (api-web.nhle.com); open one, change it, and Save or Export it as your own.

| Folder | League |
| --- | --- |
| current | 2026-27 Current |
| opening27 | 2026-27 Opening Night |
| deadline | 2025-26 Trade Deadline |
| opening | 2025-26 Opening Night |

## Original logos (`art/logos/source/`)

Each league keeps every team's logo as it was published, so a new picture (a bigger crest, a face-off close-up, a centre
ice) starts from the real logo and not from a small picture already drawn on white (Abdul 2026-12-12):

| File | What |
| --- | --- |
| `art/logos/source/TEAM.svg` | the team's logo: nhl.com's light SVG for the league's season (`assets.nhle.com/logos/nhl/svg/TEAM_light.svg?season=…`), the national flag, the NHL shield for the World team |
| `art/logos/source/dark/TEAM.svg` | the same logo for a dark background (nhl.com's dark SVG): the score box crest |
| `art/logos/source/dark/TEAM_altN.svg` | an alternate jersey's crest from nhl.com: its own SVG (Calgary's secondary, Tampa Bay's third logo) or the team's dark logo when the jersey wears the primary |
| `art/logos/source/dark/TEAM_altN.png` | an alternate jersey's crest from SportsLogos.Net (full-size PNG; credit SportsLogos.Net when reused) |
| `art/logos/source/nhluniforms/TEAM_altN.png` | the nhluniforms.com jersey picture a crest was cut from, where no logo file of that jersey's colours was found |
| `art/logos/source/asg2027.png` | the 2027 All-Star Game logo (no vector found): the All-Star teams' centre ice |
| `art/logos/source/jersey/TEAM_<jersey>.png` | a jersey's own crest where it is not the team logo (a wordmark, a special alternate crest), 48 x 48 with transparency, cut from nhluniforms.com's jersey picture; `NYR_centennial.png` is the Rangers' centennial shield. Kept as sources; the score box keeps the team logo |
| `art/logos/source/sources.csv` | one row a file: where it came from (url), what it makes (kind), which pictures it makes, and the credit where one is due |

`python3 tools/league-logos.py make --check` makes every logo picture again from the originals and lists any that differ;
`make` writes them; `fetch` downloads every original again from its url. The 48 x 48 logos (`art/logos`, `rgba`, `dark`),
the centre ice crests (`crest`) and the flags come out pixel for pixel as shipped. `turned` (`--turned`) also reads the
arena's centre ice; a few were made from an older centre ice and differ. Needs `pip install cairosvg numpy pillow scipy`.

Every alternate jersey crest (`art/logos/dark/TEAM_altN.png`) has an original: nhl.com's SVG where there is one, else
the best SportsLogos.Net picture of that logo in the jersey's colours, else the nhluniforms.com jersey picture it was
cut from (no better original exists). A picture's flat background is cleared; where its note says `holes show the jersey`,
the same colour inside the logo (letters' counters) is cleared too, and `outline #RRGGBB` draws a 1 px edge in that colour
(the jersey round the logo, so a dark logo reads on the black score box). The League editor's Team tab shows the originals, and a
team logo given there as an SVG (Centre ice: Team logo…) is kept as the team's original.
