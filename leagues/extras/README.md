# 1992-93 and 1993-94 league extras

NHL 94's own leagues (the cartridge's and the Sega CD's rosters, 1992-93; the 1993-94 opening night and trade deadline
rosters) are made from **your own NHL 94 ROM** when you open them (League editor: Open ▾ → 1992-93 and 1993-94), so no
rosters, ratings or cartridge art are kept here. What a cartridge does not hold is kept here and laid over the league as it
opens, so these leagues have what the modern demo leagues have:

| In each season's folder | What |
| --- | --- |
| `pcjerseys.csv` | every team's home and away PC-style jersey (the 1994-95 PC jerseys, home in white, with Abdul's colour fixes) |
| `art/logos/source/` | nhl.com's logo of each team that season (light and dark SVG) + `sources.csv` |
| `art/logos/rgba`, `dark`, `crest` | the full-colour logos made from them (on white, on black, the 48 x 32 crest) |
| `art/logos/source/jersey/` | 1993-94: a jersey's own crest where it is not the logo (the face-off close-up) |
| `art/ice/rgba`, `text`, `line`, `big` | the season's real centre ice (logo and ring, the arena's lettering, the red line) |
| `art/ice/realistic`, `full` | the same for a real cartridge (`tools/ice-full.js`) |
| `art/photos/full`, `full48`, `colour`, `cart` | colour photos: the cartridge's faces in colour and the 1993-94 newcomers' faces, from [EA-NHL-Tools NHL94-colored-faces](https://github.com/abdulahmad/EA-NHL-Tools/tree/main/NHL94-colored-faces) (credit: abdulahmad) |
| `pictures/<set>.csv` | that set's `pictures.csv`: players the cartridge shows with a blank card get their colour face |
| `extras.ini` | the sets it is for and the name each league opens with |

The cartridge's own logos, banners, grey photos and centre ice crest stay the ROM's. Dallas in 1992-93 shows the Minnesota
North Stars' logo and centre ice (that season's); Anaheim and Florida take 1993-94's. Edmonton's centre ice is taller than the
others and has no ready-made cartridge version: make it in the Centre ice tab.

Made by `python3 tools/league-extras.py` (its header lists the inputs: the leagues the native port's maker writes from the
ROM, NHL 95 PC's disc, the jersey fixes, the centre ice layers and the colour faces).
