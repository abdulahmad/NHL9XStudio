# Reference implementation of the earlier centre-ice pipeline (Geoff's `tor-leaf` scripts)

These are the Python scripts that produced the handoff's review sheets (`../../review/*_best.png`), copied from Geoff's box folder `/workspace/tor-leaf/` with their folder layout kept. They are reference code to read and port, not a turnkey package: they use absolute box paths and need a few data files that are not here (see "Running them" below). No ROMs or binary dumps are included.

## Two pipelines

- **Element-decision pipeline** (ANA, DAL, DET): `ana/`, `dal/`, `det/`. Each element (logo, ring, grey text, orange text) picks team or rink palette on its own (`decide()`), with tile-divide checks.
- **v2 one-palette-lock pipeline** (BOS, BUF, FLA, NYR, SJS, VAN, VGK): logo, ring and text share one palette per build (`lock='team'` or `lock='rink'`, see `<team>_run2.py`, function `build`).

Each team folder has: `<team>_src.py` (source loading), `<team>_pal.py` (palettes, `nearest_slot`), `<team>_build.py` (the builder), `<team>_text.py` (text coverage and squeeze), `<team>_run2.py` (`dal_run.py` for DAL; composes, fixes, line, retile), `snap.py` (mirror/symmetry, identical in all folders), `line_over.py` (identical in all folders), plus sheet scripts. Shared libraries: `chi/`, `aa/`, `v12/`, `v15/`, `v10/`, and the root files.

## Function map

| Topic | Where |
|---|---|
| Source circle geometry, `axis_scales(TW,TH)` = TW/SOW, TH/SOH; `sample_src` (8x8 bilinear, premultiplied, linear light) | `chi/chi_lib.py` lines 16-33 |
| 8x oversampling and linear-light area average with slight unsharp (`shrink`, sigma .8, amt .5) | `v12/lib12.py` `samples`, `shrink` |
| Target = source composited over the ice in linear light | `v12/methods12.py` `target_over_ice` |
| Ordered 2x2 Bayer dither (`m4`) | `v12/methods12.py` |
| `m4n`: `m4` plus flat-area exemption (Lab squared <= 30) and opaque-never-ice | in each v2 team's `<team>_build.py` (e.g. `nyr/nyr_build.py` line 96). ANA, DAL, DET use plain `m4` |
| Nearest palette colour in Lab | `v12/lib12.py` `nearest` |
| Logo slot cap `pick_slots` (cap 8, min share 2%) | `<team>_build.py` |
| Per-element palette choice `decide`, `score`, `score_n` (neutral penalty) | `<team>_build.py` (used by ANA/DAL/DET; the v2 teams lock all elements) |
| Hue-aware `nearest_slot` (neutral stays neutral) | `<team>_pal.py` (DAL also in `dal_build.py`) |
| OKLab, `ring_cov` (8x8 supersampled ring), `aa_pixel` (in-palette AA, OKLab 0.10) | `aa/aa_lib.py`. Most builds override `aa_pixel` with limit 0.16 (all teams except DAL) |
| Ring coverage per mode `ring_covs(rink)` and `SCALE` / `set_scale` | `<team>_build.py` |
| Text: `cov16` / `cov_adj` (16x bicubic, gain 4 around 0.5; option (b) bilinear; (e) bolder x1.6), curve squeeze, nudge | `<team>_text.py` (older `cov16` also in `<team>_build.py`) |
| Text classes grey/orange `ta_g`, `ta_o` and key colours `KEY` | top of `<team>_build.py` |
| Text quantising `_quant2` (orange AA hue limit `HUE_AA` 45) | `<team>_build.py` |
| Element force-mirror `symmetrise_cov` (similarity 0.85), tile snap `snap_tiles` (tau 3) | `<team>/snap.py` |
| Ladder (force-mirror, nudge, scale), CHI study | `det/ladder_chi.py`. Scale values used: `set_scale(0.94)` FLA and SJS, `set_scale(0.97)` VAN and VGK; text force-mirror flags `SYM_BY` in each `<team>_run2.py` |
| Hollow line `draw_a1`, `a1_colours`, `gapfac` | `<team>_build.py` |
| Line pattern table `REPN` (from `red-line-repeat.png`), shift `SH=3` | `opt3.py` |
| Patterned line continued (period 24) | `det/pattern_line.py`, `dal/pattern_line.py`, `det/patterned/pattern_line.py`; used in `det_run2.py` / `dal_run.py` |
| Line over the circle | `<team>/line_over.py`, `LINE_OVER` flag in `<team>_run2.py` |
| NYR solid line with ice squares | `nyr/nyr_build.py` `draw_a1` |
| Tile count with flip dedupe `analyse` | `v15/lib15.py` |
| Tile-divide conflicts `conflicts`, `tile_roles` | `<team>_build.py` |
| Text AA fix per tile palette `fix_text_aa`, ring retiling `retile_ring`, rink-mode AA ring `aa_rink_ring` | `<team>_build.py`, `<team>_run2.py` |
| White borrow study | `det/det_white.py` |
| Clip depth measurement (older TOR studies) | `v3depth.py`, `v3depth2.py` |
| Gap/sliver recovery from photos | `../shared/rec.py` (already in the repo) |
| dE scoring, auto-pick, ice fallback | `../palettes/de_pick_core.py`, `de_pick.py`, `de_pick_el.py`, `de_ice.py` (already in the repo) |
| Review sheet rendering | `../shared/sheets_v2.py` (already in the repo) |

## Running them (data not included)

- Source art: `<team>_src.py` reads `/workspace/tor-leaf/native/studio-main/leagues/current/art/ice/big/<TEAM>.png` and `big/text/<TEAM>.png`. That is the repo's `leagues/current/art/ice/big/` (same files).
- Jersey palettes: `<team>_pal.py` reads `JERSEY_CSV`, default `/workspace/tor-leaf/native/studio-main/leagues/current/colours.csv`. The handoff's PC-matched palettes are `../palettes/colours_pc_matched.csv`.
- `v2lib.py` reads `base128.png` (the stock 128x96 rink base) and `rot_rgb.npy` / `rot_a.npy` (older TOR leaf source, only for the early TOR studies).
- `opt3.py` and `v2run.py` read `abdul-refs/red-line-repeat.png`, which is the same file as the repo's `data/genesis-centre-ice/red-line-repeat.png`. `mask_abdul.py` reads `abdul-refs/tor-magenta-tiles-abdul.png`.
- `v12/lib12.py` reads the rink palette (line 0) from a Genesis graphics map file on the box, `/workspace/nhl94-doc/Extracted/NHL94/Graphics/IceRink94.map.jim`, offset 0x38ca, 16 big-endian words: `0EE8 0EEE 0EEC 0CCC 0000 0AAA 0666 0444 0AAC 088E 064C 0C86 02AC 0EA8 0222 0EC8`. Use these words instead of the file.
- The gap recovery reads thefaceoff.net photos from `<team>/refs/` (reference photos, not committed).
- `sys.path` entries point at `/workspace/tor-leaf/...`; put this folder at that path, or edit the paths.
