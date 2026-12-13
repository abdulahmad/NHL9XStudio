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
| `art/logos/source/dark/TEAM_altN.svg` | an alternate jersey's crest where nhl.com publishes it (Calgary's secondary, Tampa Bay's third logo) |
| `art/logos/source/asg2027.png` | the 2027 All-Star Game logo (no vector found): the All-Star teams' centre ice |
| `art/logos/source/jersey/TEAM_<jersey>.png` | a jersey's own crest where it is not the team logo (a wordmark, a special alternate crest), 48 x 48 with transparency, cut from nhluniforms.com's jersey picture; `NYR_centennial.png` is the Rangers' centennial shield. Kept as sources; the score box keeps the team logo |
| `art/logos/source/sources.csv` | one row a file: where it came from (url), what it makes (kind), and a `gap` row for each picture with no original |

`python3 tools/league-logos.py make --check` makes every logo picture again from the originals and lists any that differ;
`make` writes them; `fetch` downloads every original again from its url. The 48 x 48 logos (`art/logos`, `rgba`, `dark`),
the centre ice crests (`crest`) and the flags come out pixel for pixel as shipped. `turned` (`--turned`) also reads the
arena's centre ice; a few were made from an older centre ice and differ. Needs `pip install cairosvg numpy pillow scipy`.

Not found as an original: most alternate jerseys' crests (`art/logos/dark/TEAM_altN.png`), which were cut from
nhluniforms.com's jersey pictures; sources.csv lists each one. The League editor's Team tab shows the originals, and a
team logo given there as an SVG (Centre ice: Team logo…) is kept as the team's original.
