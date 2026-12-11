# Centre ice converter: rework of 2026-12-11 (for review)

This is the state of Studio's automatic centre ice converter (`lib/genesis-centre-ice-auto.js`) after the 2026-12-11 rework, written for a direct review against the handoff's last sets (`../review/*_best.png`, see `../HANDOFF.md`). Everything here is the **real cartridge (ROM)** look: Genesis colours, a 128 x 96 frame around the centre circle, 113 tiles at most.

Studio versions: 1.100.0 to 1.102.0 (PRs #329 to #333). Packer: NHL94Genesis-C-Port #532 (`romleague --ice full`).

## 1. What went wrong in 1.98 / 1.99

Abdul's review: the output looked rough next to the handoff's best builds. Logos came out "mutilated", and anti-aliased edges went **white over blue ice** (ANA Honda Center, FLA Amerant Bank Arena, SJS SAP Center, VGK).

![Before: 1.99 all teams](img/before-1.99-all-teams.png)

The causes:

| Problem | Cause in 1.99 | Now |
|---|---|---|
| White halos over blue ice | Anti-aliased edge pixels were blended over the ice and then picked from the whole palette, so white often won | `fringe()`: an edge pixel may only be the solid colour, the ice, or a palette colour lying on the Lab segment between them (within 6 dE). Edges fade only into the actual ice. A test fails on 1.99 (12 halo pixels on ANA) and passes now. |
| Logo shading lost / mangled | Logo was nearest colour; jersey slots 6, 7 and 14 (skin, stick tans) were excluded, so FLA had no tan | Ordered dither (M4): a 4 x 4 Bayer offset of ±10 per channel before the pick, so only colours near a boundary dither. Team slots 1-14 (slot 15, the shared steel blue, washed blues out: PHI ring, SJS). |
| Too small, little detail | Logo ring mapped to the game's circle (86 x 68) from the 116 x 94 picture | Ring mapped to **96 x 76**, the handoff's `axis_scales(96, 76)`, from the league's big 164 x 130 picture (`art/ice/big`). Steps down in 3% steps (to 79%) only to fit the tile budget. |
| Faint letters | Floyd-Steinberg on the text | Letters solid from 50% coverage, the rest of the edge fades into the ice |
| Near-blacks turned blue | The hue check could pick a much lighter colour of the same hue | The hue check keeps lightness (ΔL ≤ 22) |
| Stock circle showed inside the bigger ring on the cartridge | A changed cell that is all ice was written as index 0, which the packer skips | Index 16 (rink line colour 0): one shared blank tile (port #532) |
| Blank band across logos | The big pictures have the arena's red line cut out (8 rows plus partial rows); the gap fill only took fully opaque edges | The gap's anti-aliased rows count as gap; blended from the solid rows beyond |
| Over budget on the cartridge (ANA) | Tiles counted by Studio, not as the packer packs them | `packTiles()` counts like the packer: with rink-line cells, home tiles ≤ 81 (main 65 + `$6F0` 16) and rink tiles ≤ 32 (`$7C0`) |

## 2. Side by side: the handoff's last sets vs now

Left: the handoff's "best build per jersey" sheet. Right: the new converter (Studio 1.100.1) on the league's own pictures and jersey palettes: the automatic pick, and the best jersey-palette build (the one the cartridge uses).

Known differences that are not the converter:
- The handoff used its own **PC-matched jersey palettes** (`../tooling/palettes/colours_pc_matched.csv`). The league's palettes differ: VGK has no gold, and SJS's teal gradient comes out harsher.
- The handoff's sources had the line gap rebuilt from arena photos (`../tooling/shared/rec.py`); the league's big pictures have the gap filled by blending.
- The red line: where the jersey palette has no red, the line stops at the logo (decision "A1", pending).

![ANA](img/ANA.png)
![BOS](img/BOS.png)
![BUF](img/BUF.png)
![DAL](img/DAL.png)
![DET](img/DET.png)
![FLA](img/FLA.png)
![NYR](img/NYR.png)
![SJS](img/SJS.png)
![VAN](img/VAN.png)
![VGK](img/VGK.png)

## 3. All 37 teams as packed for the cartridge

`node tools/ice-full.js leagues/current` writes `art/ice/full/TEAM.png` (indexed, home jersey palette; 16-31 = the rink's line 0). This sheet decodes those files over the stock rink exactly as the ROM loader places them (not an emulator capture). All 37 pack with `romleague --ice full`.

![All teams packed](img/all-teams-packed-for-rom.png)

## 4. Abdul's spec (2026-12-11), as built

His words, summarised: it works like the jersey templates.

1. **Two palettes, team or rink.** If the logo is not a full circle, logo and text may use different palettes, provided they share no 8 x 8 tile. A full-circle logo (it fills its circle out to the ring) uses one palette for both. Built (1.101.0): `textLock`. Full circle = the band just inside the ring (80-92% radius) is at least 60% covered. In practice few teams qualify, because arena text usually shares tiles with the ring.
2. **Ranking** between rink and team builds. Abdul's earlier pick: prefer the team palette unless the rink build is 5+ dE closer. Split builds take the rink penalty in proportion to their rink-palette tiles.
3. **Render styles**: a recommended one, the others viewable and selectable. Built (1.102.0): Recommended (ordered dither, solid letters), Flat, Stronger dither, Bold letters, Thin letters.
4. **Per-jersey fallback mapping**: the crest is rendered once; other jerseys only get a palette mapping, with no re-render. Built in Studio (1.100.2): `jerseyMap()` points each colour the crest uses at the nearest colour of the jersey worn. Not yet on the cartridge (the ROM loader would apply the map to the tile pixels as it sends them, the way it remaps slots for the PC sprites mod) or the native port.

![Render styles](img/render-styles.png)

Per-jersey: top row of each team = the cartridge today (same pixels, the worn jersey's colours); bottom row = with the mapping.

![Other jerseys today](img/other-jerseys-today.png)
![Other jerseys mapped](img/other-jerseys-mapped.png)

## 5. Open questions for review

- Is the ordered dither (±10 Bayer) close to the handoff's M4? The handoff's ANA/FLA shading dithers more.
- Letters: solid from 50% coverage vs the handoff's "(d) supersampled": the handoff's letters read slightly bolder.
- The 96 x 76 ring forces 85-94% scale on busy logos (FLA, VGK) to fit 113 tiles. Is shrinking better than mirroring or nudging (the handoff's ladder had force-mirror and nudge first)?
- Rink-palette logos can't be packed for the cartridge yet: rink-line tiles must live in `$7C0` (32 tiles) because the loader remaps the main band and `$6F0` for the PC sprites mod.
- Should the league's jersey palettes adopt the handoff's PC-matched palettes? That would close most of the remaining colour gap (VGK gold, FLA).

## Reproduce

```
node test/genesis-centre-ice-auto.js
node tools/ice-full.js leagues/current            # art/ice/full for every team
```

In Studio: League > team > Centre ice > Automatic converter (Style, Ice, ranked builds).
