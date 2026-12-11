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

## Feedback from Geoff: how to match the earlier centre-ice pipeline

Abdul's verdict on this rework: the results are pretty awful next to the handoff's `../review/*_best.png` sets. I checked the rework's images (`img/*.png`, all 10 team sheets plus the packed sheet) and its code (`lib/genesis-centre-ice-auto.js`, `tools/ice-full.js`) against the scripts that made the earlier sets (my `tor-leaf/` build scripts, copies of the shared parts are in `../tooling/`). Everything below is something I saw in the pictures or the code. Where I am inferring a cause rather than seeing it, I say so. I did not review the Studio UI, only the library and the output images.

I also re-ran the rework's own `auto()` on ANA, SJS, VGK and NYR twice: once with the league's `colours.csv` and once with the handoff's `../tooling/palettes/colours_pc_matched.csv` (home rows). Result: the PC-matched palettes fix some things (NYR's ring goes from navy to the black and white of the handoff, SJS gets clean teal) but not the main problems below. So the converter is the larger part of the gap, not just the palettes.

### A. What is visibly wrong in the rework outputs

1. The line is drawn as a flat single-colour slab. NYR (every jersey, both columns) has a solid maroon or pink bar through the crest with no white squares, FLA has the same, and the ANA "Automatic pick" has two flat pink rails over the face. In `all-teams-packed-for-rom.png` the same flat bar crosses CHI, CAR, FLA, NYR and WSH. The handoff's NYR, FLA and ANA sheets keep the crest readable at the line.
2. Rink-lock "Automatic pick" builds have a pale lavender ring and lettering (NYR, DET, ANA, SJS alt1). The handoff's rink-lock NYR has a dark grey ring with white and navy, and its ANA home has the blue ring with orange-red HONDA. These are not what ships: the packer only takes team builds, so the left-hand "Automatic pick" column is not the cartridge look.
3. Dither is noisy where the handoff is smooth. SJS home and away have a hard one-pixel white/teal speckle across the shark's body, where the handoff has a smooth steel-blue gradient. ANA's best jersey-palette build has speckled white spots in the face and a thin salmon ring, where the handoff has a bold blue ring and dark mask. NYR alt1 is a navy/black checker.
4. Fills go flat or wrong. NYR alt2 is a salmon disc and alt3 is an olive disc. SJS alt1 is flat teal. The handoff keeps grey and white detail for the same jerseys.
5. Lettering is weaker. DET's vertical HOCKEYTOWN is mush. ANA's HONDA and the arena text are thinner and pinker than the handoff's orange-red and bold grey. FLA's AMERANT BANK ARENA is jagged.
6. The logos are smaller than ours. My run of the rework's own `auto()` on the league palettes gives team-build scales of VGK 91%, FLA 85%, SJS 88% and BOS 94%. The handoff's builds were FLA 94%, SJS 94%, VGK 96-97% and VAN 97%.

### B. Why: code vs our pipeline

**1. Circle sizes: you applied the big circle to everything (Abdul's concern).** There are two different modes and they use two different sizes.
- Team mode ("replace the blue circle"): the source ring is mapped to 96 x 76 (`CL.axis_scales(96, 76)`). The stock blue ring (86 x 68) is erased (`out[RING]=ICE`), and our own AA ring is drawn at the outer edge of the left and right tiles. This is the big circle, and it is what ships.
- Rink mode: the source ring is mapped to the game's own 86 x 68 (`axis_scales(86, 68)`) and then shrunk by a uniform `S_logo = 0.90`. The stock rink circle is kept and only the logo and text go inside it, in the rink's palette.
- The rework has one `RING` constant (rx 48, ry 38 = 96 x 76) used by every build, including rink-lock. A rink-lock build therefore erases the stock circle, redraws a bigger ring (in the lavender that `RINK_SLOTS` including slot 15 probably gives), and skips the 0.90 shrink. That is why the rink builds look wrong and why "rink-palette logos can't be packed" became a limitation. Fix: rink-lock = 86 x 68 at 0.90 with the stock circle kept; team-lock = 96 x 76 with the stock circle erased. Do not use one `RING` for both.
- The handoff's over-budget ladder was: 1) force-mirror near-identical text and logo parts (similarity 0.85) so tiles dedupe, 2) nudge to the tile grid, 3) only then scale down (FLA 94%, SJS 94%, VAN 97%, VGK 96-97%). While under budget, no pixel-saving tricks. The rework has no mirroring, nudge or clip code at all (`grep` finds none). It goes straight to 3% steps down to 79%, which is why FLA, SJS and VGK come out 6-10 points smaller.
- Also keep the clip rule: at most 1-2 px rows or columns of the logo may be clipped at a tile edge (Abdul's rule). Scale down until that holds, not further.

**2. Resampling and colour reduction (Abdul's concern: quality of colour reduction and AA).**
- Ours: the source is sampled at 8 x 8 per output pixel (bilinear, `map_coordinates order=1`), premultiplied by alpha, in linear light. It is then composited over the actual ice in linear light (`target_over_ice`), and the palette pick is done on that composite target. Ordered dither is a 2 x 2 Bayer offset spanning 64 levels, about +-24 (`m4`). `m4n` skips the dither where a pixel already sits on a palette colour (Lab distance squared 30 or less), so flat fills stay perfectly flat. An opaque logo pixel is never allowed to fall to ice; it takes the nearest non-ice colour.
- Rework: 4 x 4 nearest-neighbour samples (`Math.floor(map.sx(...))`) averaged straight in gamma-space sRGB (`resample()`), the straight colour is picked (not the colour over the ice), and the offset is a 4 x 4 Bayer of +-10 per channel on top of a free pick among all 14 slots. A smaller sample count and gamma-space averaging make the edges and gradients coarser, and the free pick among 14 near-equal colours is what gives the speckle.
- Ours also limits each logo to the slots it actually uses: `pick_slots` keeps up to 8 slots that cover at least 2% of the logo's opaque pixels, so dither only happens between a few real neighbours. The rework has no such cap, so SJS and ANA scatter across many close colours. Copy `pick_slots`.
- The rework excludes slot 15 (the shared steel blue, 0A84 = 87,144,172) from team builds (`TEAM_SLOTS` 1-14). Our `pick_slots` considers every slot except 0. The steel blue is exactly the mid-tone SJS's body gradient uses, and without it the rework has only white and teal to dither between (I confirmed this with the PC-matched palette too: white/teal split, no blue). Inference: that is the main cause of the SJS speckle. Let `pick_slots` decide, and fix the over-pull of slot 15 with the usage cap and the hue check instead of banning it. Note `RINK_SLOTS` does include 15, which is the lavender in the rink builds.

**3. Anti-aliasing and ice colour: what we actually did.**
- Our look was composited to the real ice, not background-agnostic. Every sheet was built over `ICE = (144,255,255)` ($EE8, cyan): `target_over_ice` for the logo, and `aa_pixel(ICE, circle_colour, palette, coverage)` for the ring and the text. `aa_pixel` only allows a palette colour that lies on the line between the colour underneath and the colour of the ring or text (distance in OKLab at most 0.10, 0.16 for ANA where the palette has nothing closer); the best of those is picked. That is why we had no white halos.
- The white-ice panels in the review sheets were not a different render. They are the same pixels with near-white opaque source pixels (Lab L 85 or more, chroma under 12) turned into transparent ice, scored under white ice, with a +1.0 dE penalty. `de_ice.py` notes the AA fringe was not re-blended for white ice. So the earlier pipeline was cyan-baked, with a white-ice experiment.
- The rework's `fringe()` does the same job in principle (an edge may only be the solid colour, the ice, or a palette colour on the Lab segment between them, within 6 dE) and it does re-blend for the selected ice colour ($EE8 or $EEC). That is fine with Abdul and is better than ours: keep it, keep it per selected ice colour, and do not lose the "fade only toward the actual ice" rule. The quality gap is therefore not the fringe. It is the resampling, the dither and the palette choice above, and the line and the text below.

**4. Text.**
- Ours: the text is split into two classes (grey and orange, `ta_g`, `ta_o`), each with its own palette and its own colour. The coverage is 16 x bicubic super-sampled with contrast gain 4 around 0.5 (`cov16`, option (d)), then forced left-right symmetric (`symmetrise_cov`), then each pixel gets an in-palette AA shade on the way to the ice (`aa_pixel`). (e) is the bolder fallback.
- Rework: 4 x 4 nearest samples, solid from alpha 0.5, no gain, no symmetry, one class. The README's own note, "the handoff's letters read slightly bolder", is this. Implement cov16 with gain 4 and `symmetrise_cov`, and split the text into grey and orange classes.

**5. Red line (hollow, solid, patterned).**
- Ours (`draw_a1`): hollow rows 45, 46, 49, 50 (47-48 open) drawn from the real 8 px repeating rink pattern (`opt3.REPN`) in four colours: grey-white dashes, pale pink, light red (255,144,144) and dark red (206,87,116). Rink palette gives these exactly; a team palette takes the nearest slots (`a1_colours`). Patterned lines use the real 24 px in-game pattern, ice inside the hollow. The line is drawn last.
- Rework: for hollow, `put(i, red)` on rows 45, 46, 49, 50, a single flat colour. For solid it fills all 6 rows (45-50) with one flat colour, which ignores Abdul's "solid (hollow inside)" for FLA and the white squares for NYR. That is the slab you see. Redraw the lines from the handoff's patterns, with the solid-with-squares type, rather than one red.

**6. Palette decisions.**
- Ours: `decide()` makes a team-or-rink choice per element (logo, ring, grey text, orange text), checks tile-divide conflicts per tile, and the dE score is the area-weighted CIE76 mean against the source. The rework scores the same way (pixel-weighted CIE76 dE) and does the auto-pick (team and rink, each with and without the ice fallback, plus a team+line borrow and a split-text build, ranked within the 113-tile budget), so that part is implemented, with the +5 rink penalty and +1 ice-fallback penalty. But it is a single lock (`lock`) with a single `textLock` special case, and the per-element picks are not there: a team palette missing a ring or text colour pushes the whole build to another palette.
- The ice fallback is the last resort in both. In the rework it is gated tighter than ours (only when the palette has no light neutral at all, `solidFor`), while the earlier test treated any near-white opaque pixel as ice-able and scored it; none of the rework images shows an ice-fallback panel, so I could not compare them.
- dE alone is not trusted: SJS alt2 was overruled by eye. The rework's "Automatic pick" winners (rink-lock NYR 12.1, ANA 16.1, SJS alt1 18.2 dE) win on dE even after the +5 penalty, yet they are among the ugliest panels (lavender ring, flat line). Rank by dE but look at the picture, and fix the rink-lock sizing above before letting a rink build win.

### C. Checklist for the next pass

1. Two modes: team-lock = 96 x 76 ring, stock circle erased; rink-lock = 86 x 68 x 0.90, stock circle kept. Remove the single shared `RING`.
2. Resample at 8 x 8 bilinear, premultiplied, in linear light; composite over the selected ice (cyan $EE8 or white $EEC) in linear light; pick the palette colour on that target.
3. Logo palette: `pick_slots` (up to 8 slots, 2% or more of opaque pixels, slot 15 allowed), ordered 2 x 2 dither (+-32) with no dither where already within the flat tolerance; opaque never falls to ice (except the explicit ice-fallback option).
4. Ring and text edges: keep `fringe()` / `aa_pixel`, re-blended for the selected ice.
5. Text: 16 x bicubic coverage, gain 4, symmetrised, grey and orange as separate classes.
6. Lines: the real A1 hollow rows 45, 46, 49, 50 with the repeating pattern in the four rink colours; patterned and solid-with-squares per team (per the handoff's line-type list), not one red.
7. Ladder: force-mirror, then nudge, then scale (target FLA 94%, SJS 94%, VGK 96-97%, VAN 97%), only when over 113 tiles. Clip rule: 1-2 px at most.
8. Per-element team/rink picks with the tile-divide check, as `decide()`.
9. Compare like for like: render the rework with the same PC-matched palettes (`../tooling/palettes/colours_pc_matched.csv`) as the handoff sets and re-make these sheets, one jersey per row and the same crop, before drawing conclusions.
10. Show the actual packed cartridge build, not the rink-lock winner, as the main panel.

### D. Reference implementation map (full source of the earlier pipeline)

The complete Python source of the earlier pipeline is now in `../tooling/reference/` (105 scripts, folder layout kept, plus `../tooling/reference/REFERENCE.md` with the function map, the two pipelines and the data files needed to run them). Already-committed pieces stay where they are: `../tooling/shared/rec.py` (gap recovery), `../tooling/shared/sheets_v2.py` (review sheets), `../tooling/palettes/de_pick*.py`, `de_ice.py`, `de_pick_core.py`. Paths below are relative to `../tooling/reference/`.

| Cited in the feedback | File and function |
|---|---|
| Circle sizing, source geometry, `axis_scales` | `chi/chi_lib.py` (`axis_scales`, `sample_src`, source circle `SO`) |
| Team mode 96 x 76 (times `SCALE`), stock ring erased | `<team>/<team>_build.py` `build_team`, `ring_covs(False)`; `SCALE` / `set_scale` |
| Rink mode 86 x 68 | `<team>/<team>_build.py` `build_rink`: `rsx,rsy=CL.axis_scales(86,68)`, then uniform `S_logo`. Correction to section B.1: the 0.90 default is only in ANA, DAL and DET; BOS, BUF, FLA, NYR, SJS, VAN and VGK default to 1.0. In the v2 teams the rink build also clears the stock ring (`out[RING]=ICE`) and `aa_rink_ring` (`<team>_run2.py`) redraws it as an anti-aliased ring in the source ring colour, so "stock circle kept" is not exact for them. |
| 8 x 8 bilinear, premultiplied, linear-light resampling, slight unsharp | `chi/chi_lib.py` `sample_src`; `v12/lib12.py` `shrink` (sigma .8, amount .5) |
| Composite over the ice in linear light | `v12/methods12.py` `target_over_ice` (ice `ICE=(144,255,255)`) |
| Ordered 2 x 2 Bayer dither | `v12/methods12.py` `m4`; with flat-area exemption (Lab squared <= 30) and opaque-never-ice: `m4n` in the v2 `<team>_build.py`. ANA, DAL, DET use plain `m4`. |
| Logo slot cap | `<team>/<team>_build.py` `pick_slots(cap=8, min_share=0.02)` |
| Per-element palette choice | `<team>/<team>_build.py` `decide`, `score`, `score_n`; hue-aware `nearest_slot` in `<team>_pal.py` |
| In-palette AA of ring and text edges (`aa_pixel`, OKLab segment rule) | `aa/aa_lib.py` (`aa_pixel` limit 0.10, `ring_cov` 8 x 8, `oklab`, `blend`); overridden with limit 0.16 in every build except DAL |
| Text coverage (16 x bicubic, gain 4), squeeze along the curve, nudge | `<team>/<team>_text.py` `cov_adj`, `text_cov`, `text_render` |
| Text classes grey / orange, key colours | top of `<team>/<team>_build.py` (`ta_g`, `ta_o`, `KEY`) |
| Text quantising and orange hue limit 45 | `<team>/<team>_build.py` `_quant2`, `HUE_AA` |
| Force-mirror (similarity 0.85), tile snap | `<team>/snap.py` `symmetrise_cov`, `snap_tiles` |
| Ladder: force-mirror, nudge, scale | `det/ladder_chi.py` `ladder`; per-team flags `SYM_BY` in `<team>_run2.py`; `set_scale(0.94)` FLA and SJS, `set_scale(0.97)` VAN and VGK |
| Hollow line, line colours, ring gap factor | `<team>/<team>_build.py` `draw_a1`, `a1_colours`, `gapfac`; pattern table `REPN` and shift `SH=3` in `opt3.py` |
| Patterned line continued (period 24) | `det/pattern_line.py`, `dal/pattern_line.py`, `det/patterned/pattern_line.py`, applied in `det_run2.py` / `dal_run.py` |
| Solid line with ice squares (NYR) | `nyr/nyr_build.py` `draw_a1` |
| Line over the circle | `<team>/line_over.py`; `LINE_OVER` in `<team>_run2.py` |
| Tile count with flip dedupe, conflicts, roles | `v15/lib15.py` `analyse`; `<team>_build.py` `conflicts`, `tile_roles` |
| Text AA fix, ring retiling, rink-mode AA ring | `<team>_build.py` `fix_text_aa`; `<team>_run2.py` `retile_ring`, `aa_rink_ring` |
| dE score, auto-pick, ice fallback | `../palettes/de_pick_core.py`, `de_pick.py`, `de_pick_el.py`, `de_ice.py` |

Data the scripts read that is not committed: the stock rink base `base128.png`, the older TOR leaf arrays, the magenta tile reference, and thefaceoff.net photos. The rink palette words and the source-art locations are listed in `../tooling/reference/REFERENCE.md`. The red-line repeat image is the repo's `data/genesis-centre-ice/red-line-repeat.png`.
