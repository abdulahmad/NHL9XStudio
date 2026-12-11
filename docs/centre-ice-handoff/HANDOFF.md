# Centre-ice prototypes and importer: handoff for Claude (Friday afternoon)

Merged and cleaned from Geoff's box handoff (`tor-leaf/HANDOFF.md`, on Geoff's box, not in repo) and importer spec notes (`tor-leaf/importer_spec_notes.md`, on Geoff's box, not in repo), Dec 10, 2026. Paths written as `tor-leaf/...` are on Geoff's box, not in this repo. Everything under `docs/centre-ice-handoff/` is in the repo.

## (a) State now
- The centre-ice importer is merged to main as 9201714 (v1.97.0, from branch cursor/centre-ice-importer-b3a2; tests were skipped at Abdul's request). It contains only the spec up to the evening of Dec 9. NONE of the Dec 9 night or Dec 10 morning spec additions in this doc are implemented yet: red-line rules, the one-palette lock, AA circle, curved squeeze, patterned line, slivers, natives, the dE auto-pick of rink vs team palette, the per-jersey fallback picker and custom mapping, ice as a fallback, and the ice colour setting. Building those is Friday's job. Centre-ice PRs #415 and #527 still need Abdul's OK.
- Toolbar (todo): at 1440p the header toolbar should fit on one line beside the title; the Scale slider currently wraps to a second line since League editor and Build ROM were added. Cause found: the importer commit 6f30bc5 (merged in 9201714) added `flex-wrap: wrap` to `.head` in public/viewer.css and put a hidden `<p id="studio-usage-bar">` between the title block and `.head-controls`; with wrapping on, `.head-controls` keeps its full one-line width (~1320 px) as its minimum, so below ~1780 px wide the whole toolbar drops under the title. An older `@media (max-width: 1100px)` rule also sets `.head { flex-wrap: wrap }`, so at ~1024 px it drops even without the new line. An untested local edit removing both `.head` flex-wrap lines was discarded uncommitted because of usage; at 1440 and 1600 removing only the new line kept the toolbar beside the title but Pin/Scale still wrapped inside it. Checked Dec 10: at 1920 and 2560 wide, local main and live GitHub Pages both already show the whole toolbar on one line beside the title.
- Prototype art and studies (DAL, ANA, DET, BOS, BUF, FLA, NYR, SJS, VAN, VGK) are done on Geoff's box. This folder holds the handoff text, the 13 review sheets, and the scripts/data needed to reproduce.
- The PC-matched palette study and the dE auto-pick are read-only studies, not landed.
- Abdul has more feedback pending.

## (b) Importer spec: every spec decision from Abdul (Dec 9-10, 2026)
Message ids are from Abdul's chat with Geoff.

- UX principle (t2047u): one source logo auto-fills every slot, with per-slot overrides and deeper layers you open only if needed.
- Usage bar (t2048u/t2049u): small live bar in Studio's top bar showing league size in the ROM and ROM size vs the limit (low priority).
- Circle (t2050u): colour presets (blue, red, black, teal, none, custom team slot) plus a thickness option. Handle non-full circles, asymmetric text, and text tight to the line.
- Palette rule (t2051u): logo and text each pick team or rink palette. Mixed palettes: the tile divide applies (logo in logo tiles, text in text tiles). Same palette: no divide restriction, and the circle is redrawn in that palette.
- Full-circle logos (t2068u): logo, ring and text MUST share one palette.
- Jerseys (t2022u/t2023u): preview the logo across ALL of the team's jerseys. Offer several fallback palettes from both the team and rink palettes (e.g. a black-and-white leaf for St. Pats green).
- Layouts: (1) shrink-to-fit (text touches the circle, rink palette + fallbacks); (2) full-circle centre ice (text uses the team palette); (3) replace the blue circle: the logo keeps proper scale, circle colour selectable (default best match), circle pushed to the OUTER edge of the left/right tiles and scaled to match.
- Ring-conflict tiles (t2032u-t2034u, t2044u): default overwrite the blue circle; option to protect it (the logo is clipped there). Custom scale control with live highlighting of tiles where pixels would be cut (no red beside green). Top/bottom circle tiles are untouched unless the logo reaches them.
- Aspect (t2045u): small X/Y aspect tweak alongside scale and nudge.
- Sizing (t2040u, t2042u, t2043u): tile-budget aware (113 tiles); every build fits. When budget allows, match the SOURCE logo-to-circle ratio. The source composite is stretched per axis so the source circle matches the game circle; team mode uses that directly, rink mode shrinks uniformly to fit. Nudge and scale controls are clamped to bounds.
- Mirroring (t2039u): symmetric text/circle designs are built mirrored (half or quadrant then flip) so tiles dedupe; reuse the hollow-line tiles.
- Over-budget ladder: 1) force-mirror the text, 2) nudge, 3) scale the whole team-mode composition (FLA 94%, SJS 94%, VAN 97%, VGK 96-97%).
- No pixel-saving tricks when under budget (t2065u).
- Render defaults: text M3 Floyd-Steinberg, logo M4 ordered dither, overridable league-wide or per team. Text conversion default (d) with hue check 45 degrees (dE can't separate the options).
- Custom mapping (t2024u): user picks the palette slot for each logo role (fill, veins, lettering, halo, dot, line).
- Text squeeze must follow the circle's curve (t2065u). AA circle on every sheet/mode.
- Red line (t2064u): the line draws over the circle, which turns red where crossed; on hollow/patterned lines the solid part starts at the circle edge. Patterned lines use the real in-game 24 px pattern, continued, ice inside the hollow. Exceptions: FLA and VAN show the blue outline inside the hollow; MTL and VAN start the pattern beyond the circle edge; NSH has a solid red bar where the line meets the circle; SJ's teal circle continues inside the hollow; PHI has three separate lines with no blue under the gaps. Types: solid EDM, NYR, OTT, FLA (hollow inside); hollow ANA, BOS, BUF, CGY, CAR, CHI, COL, CBJ, MIN; patterned DET, LA (black circle), NYI, MTL, NSH, SJ, VAN; DAL mostly hollow with a tiny pattern and a black circle.
- Slivers under the line (t2069u/t2070u): recover them from thefaceoff.net/ice-nhl photos, or draw the right line type.
- Natives (t2071u): remake the native (PC-res) versions for every team.
- dE auto-pick (t2075u): pick rink vs team palette per jersey by CIE76 dE against the source, same as `lib/pcs-fit.js`.
- Fallback list (t2077u): show all options per jersey ranked by dE, start on the best, allow switching and a fully custom mapping.
- Ice fallback (t2078u): transparent (ice) is a last-resort colour; scoring knows whether the ice is cyan or white.
- Ice setting (t2079u): ice colour (cyan/white) control on the importer page; changing it re-scores and re-previews.
- Palettes (t2073u): pure Genesis fallback jersey palettes are remade from the PC jerseys with the full Genesis range; PC-sprite side unchanged (study done, not landed).
- On/off switch for centre-ice replacement; all options global plus per team.

Importer needs found in the prototypes: one palette lock per build (logo+ring+text); photo/source sliver recovery step; ring continuous through hollow rows; only rail rows red over ring; non-ice nearest fallback for opaque logo pixels; force-mirror text when over budget; scale as a team-mode parameter; per-logo-size hollow line layers (rgba vs big); per-team line type flag (hollow / solid / solid-with-squares / patterned band); arbitrary line pattern per team (VGK box/diamond vs stock); recover gap rows from photo only up to the line height.

## (c) PC-matched palette study and dE auto-pick method

### PC-matched Genesis fallback jersey palettes (read-only study)
Direction (Abdul): the project targets PC sprites on Genesis; the pure-Genesis fallback jersey palettes (non-PC-sprite) must match the PC jerseys (pcjerseys.csv), full Genesis range (0BGR, levels 0/52/87/116/144/172/206/255). If a PC jersey has white/gold/navy as a main colour, the Genesis palette must too. PC-sprite implementation is NOT touched.

Where the Genesis jersey palettes live (must agree): (1) Studio `leagues/<set>/colours.csv` (team,palette,16 words; sets current/opening/deadline/opening27; generated by pc-sprite-gaps `cport/mods/rosters-modern/uniforms.py`; pcjerseys.csv by pcjerseys.py); (2) NHL94Genesis-C-Port `native/rosters.c` read_colours() reads the same colours.csv from a roster-set folder (the ROM's own TeamList palettes are the fallback; docs/ROSTERS.md); (3) Sprite-Tagger `palettes/teams_94g.json` + `palettes/pc_to_genesis_map.json`; (4) the tor-leaf pipelines read colours.csv through `<team>/<team>_pal.py`. Landing = regenerate colours.csv, then re-export Tagger's teams_94g.json.

Files in this repo: `tooling/palettes/derive_pc_matched.py` (derivation), `tooling/palettes/colours_pc_matched.csv` (output, same format as colours.csv, 207 rows, 133 changed), `rerun_tl.py`, `sheets_pcmatch.py`. The palette comparison sheets (`pc_matched_palette_sheet.png`, `tl_compare_*.png`) are on Geoff's box, not in repo.

Derivation rules (slot roles from Sprite-Tagger zones/genesis94.json + pc_to_genesis_map.json; slots 0,1,2,6,7,14,15 and all matchup/logo rows unchanged): slot 12/11/13 = PC 'jersey light/medium/dark'; 3/4 = 'pants dark/medium', 5 = pants medium lightened by the PC jersey light/medium ratio; ramp B (8 dark, 9 light) = the non-body colour family that wins a weighted vote over arm stripe 1 (x2), arm stripe 3, waist 2, socks stripe 1; colour C (10) = same vote over arm stripe 2 (x2), socks stripe 2, waist 3 (x0.5), medium shade, or the light shade if that is true white (>=240 neutral). Families = Lab dE<22; each colour -> nearest of the 512 Genesis colours in Lab; neutrals (<7% sat) stay neutral.

Team-lock tiles old -> new (budget 113, text d + hue 45, 0 conflicts): BOS 77/82/79 -> 82/89/83; NYR 89/93/93/86/90 -> 91/93/88/89/87; SJS 105/107/74/107 -> 105/113/109/109; VAN 110/110/105/108 -> 109/110/105/110; VGK 111/113/112/112 -> 111/111/113/112 (new needs the 96% scale step; at 97% alt1 115, alt2 114); DET (older element-decision build) 109/109/106/109 -> 109/109/108/108.

Now has the PC main colour on Genesis: BOS home white (C 0EEE) + gold ramp; BOS away white jersey + gold stripes; DET home/away/alt2 white stripes; NYR home/away white stripes, alt1 orange-red pants/stripes; VAN home white+green, alt1 black/orange/yellow, alt2 navy; VGK home/away gold + white; SJS home white.

Not clean: (a) the jersey ramp can collapse on near-black PC colours (BOS home 11/13 both 0000); (b) PC zones are not one-per-slot, so ramp B / colour C come from a heuristic vote, not pixel areas; (c) VGK away gets red from PC arm stripe 3 with gold only in C; (d) slot 5 is synthesised; (e) 'same as 1993-94' teams previously kept the cartridge's own palettes, now replaced by PC-derived ones; (f) only six teams were rendered/verified; (g) matchup/matchup2 rows unchanged; (h) DET build is not the v2 lock pipeline.

### dE auto-pick (rink-lock vs team-lock, conversion option, ice fallback)
Source of the metric: NHL9XStudio `lib/pcs-fit.js` (`lab()`, `dEl()`, `onTemplate()`), the PC-jersey-to-Genesis template fallback. Copy: `tooling/palettes/ref/pcs-fit.js`.
- dE = CIE76 Euclidean Lab distance. sRGB -> linear -> XYZ with X/0.9505, Z/1.089; f(t) = cbrt(t) if t>0.008856 else 7.787t+16/116; L=116fy-16, a=500(fx-fy), b=200(fy-fz).
- The template fallback cost is sum(IW*dE)/sum(IW) (IW = PC-frame colour counts). Centre ice uses weight 1 per opaque source pixel (alpha >= 0.5 of the native rgba + text composite), i.e. an area-weighted mean dE of the composed 128x96 result vs the source art.
- Code: `tooling/palettes/de_pick_core.py` (formula), `de_pick.py` (lock teams BOS BUF FLA NYR SJ VAN VGK; PC-matched palettes via env `JERSEY_CSV`; VGK at SCALE_OVERRIDE=0.96), `de_pick_el.py` (ANA DAL DET: element-decision builds, 6 variants: auto team-start, auto rink-start, and forced logo+ring / text in {team,rink}^2; only conflict-free builds of 113 tiles or fewer can win; an over-budget variant gets ladder step 1, text force-mirror, needed for DAL alt1), `de_ice.py` (ice fallback), `de_pick_table.py` (-> `de_pick.csv`), `sheets_de.py` (-> `review/`).
- Rules: full-circle/lock teams: logo+ring+text use one palette per build (whole composition scored). ANA/DAL/DET may pick logo+ring and text independently. The lock is decided at conversion option (d)+hue45 (ANA/DAL: (d), no hue switch exists). Lowest dE wins; `margin_to_next` shows how close.
- Conversion options ((b), (d), (d)+hue25, (d)+hue45): dE spread per jersey/lock 0.0-1.2 (<0.6 for most); no option beat the default by the 1.0 dE separation threshold, so Abdul's default stays: text (d) + hue check 45. The text covers few pixels, so AA fringe differences are sub-dE; decide those by eye.
- Ice fallback: ice is a last resort. Near-white opaque source pixels (Lab L>=85, chroma<12) become transparent (ice), scored under cyan ice (144,255,255) and white ice, +1.0 dE penalty. WINS if dE+1.0 < normal pick; shown in review sheets when WINS or raw dE within 0.5 of the normal pick. Ice tile counts are estimates; the AA fringe is not re-blended for white ice. Cyan ice never wins. White ice wins: FLA alt1, NYR alt2, SJS alt2, ANA home, ANA alt1, DET alt1.

Results (`tooling/palettes/de_pick.csv`, 38 jerseys). For ANA/DAL/DET the "rink" column is the auto rink-start build and the "team" column is the forced all-team build. "current" = earlier default.

| team | jersey | dE rink | tiles rink | dE team | tiles team | pick | option | dE pick | tiles pick | margin | current | flip | ice cyan dE/verdict | ice white dE/verdict |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
|BOS|home|14.25|88|16.11|82|rink|d+hue45|14.25|88|1.86|rink|no|22.63 no|14.01 close|
|BOS|away|14.25|88|15.54|89|rink|d+hue45|14.25|88|1.29|rink|no|22.63 no|14.01 close|
|BOS|alt1|14.25|88|24.9|83|rink|d+hue45|14.25|88|10.65|rink|no|22.63 no|14.01 close|
|BUF|home|28.97|106|43.43|99|rink|d+hue45|28.97|106|14.47|team|YES|33.92 no|28.27 close|
|BUF|away|28.97|94|36.17|89|rink|d+hue45|28.97|94|7.2|team|YES|33.93 no|28.28 close|
|BUF|alt1|28.97|106|29.51|94|rink|d+hue45|28.97|106|0.54|team|YES|33.92 no|28.27 close|
|BUF|alt2|28.97|106|26.71|102|team|d+hue45|26.71|102|2.26|team|no|31.74 no|25.98 close|
|FLA|home|28.03|109|20.49|110|team|d+hue45|20.49|110|7.55|team|no|22.47 no|20.39 close|
|FLA|away|28.03|109|24.96|113|team|d+hue45|24.96|113|3.07|team|no|26.96 no|24.87 close|
|FLA|alt1|28.03|109|24.09|112|team|d+hue45|24.09|112|3.94|team|no|23.63 close|21.57 WINS|
|NYR|home|17.03|91|17.64|91|rink|d+hue45|17.03|91|0.61|team|YES|27.07 no|17.4 close|
|NYR|away|17.03|91|16.7|93|team|d+hue45|16.7|93|0.33|team|no|26.73 no|17.06 close|
|NYR|alt1|17.03|91|13.86|88|team|d+hue45|13.86|88|3.17|team|no|23.52 no|13.89 close|
|NYR|alt2|17.03|91|17.27|89|rink|d+hue45|17.03|91|0.24|team|YES|23.54 no|13.87 WINS|
|NYR|alt3|17.03|91|24.9|87|rink|d+hue45|17.03|91|7.87|team|YES|27.07 no|17.4 close|
|SJS|home|24.74|113|22.53|105|team|d+hue45|22.53|105|2.21|team|no|24.03 no|22.66 close|
|SJS|away|24.74|113|21.61|113|team|d+hue45|21.61|113|3.13|team|no|23.18 no|21.65 close|
|SJS|alt1|24.74|113|22.46|109|team|d+hue45|22.46|109|2.28|rink|YES|23.95 no|22.46 close|
|SJS|alt2|24.74|113|21.16|109|team|d+hue45|21.16|109|3.57|team|no|20.3 close|18.79 WINS|
|VAN|home|16.15|113|16.43|109|rink|d+hue45|16.15|113|0.28|team|YES|23.67 no|15.56 close|
|VAN|away|16.15|113|15.89|110|team|d+hue45|15.89|110|0.26|team|no|23.52 no|15.38 close|
|VAN|alt1|16.15|113|31.45|105|rink|d+hue45|16.15|113|15.3|team|YES|23.67 no|15.56 close|
|VAN|alt2|16.15|113|29.75|110|rink|d+hue45|16.15|113|13.61|team|YES|23.67 no|15.56 close|
|VGK|home|21.15|112|22.3|111|rink|d+hue45|21.15|112|1.15|team|YES|22.97 no|21.05 close|
|VGK|away|21.15|112|20.34|111|team|d+hue45|20.34|111|0.81|team|no|22.19 no|20.16 close|
|VGK|alt1|21.15|112|23.58|113|rink|d+hue45|21.15|112|2.43|team|YES|22.62 no|20.57 close|
|VGK|alt2|21.15|112|25.96|112|rink|d+hue45|21.15|112|4.81|team|YES|22.97 no|21.05 close|
|ANA|home|51.63|79|20.83|108|auto team-start (borrow)|d|19.68|109|1.15|auto team-start|no|21.32 no|16.28 WINS|
|ANA|away|51.63|80|17.4|108|auto team-start (borrow)|d|16.25|109|1.15|auto team-start|no|21.21 no|16.19 close|
|ANA|alt1|50.47|79|28.02|103|logo+ring team, text rink|d|25.74|108|1.16|auto team-start|YES|25.79 close|20.47 WINS|
|DAL|home|38.7|103|15.31|105|logo+ring team, text rink|d|13.18|106|2.13|auto team-start|YES|16.4 no|13.09 close|
|DAL|away|38.7|103|16.28|105|auto team-start (borrow)|d|13.93|106|0.17|auto team-start|no|17.35 no|14.04 close|
|DAL|alt1|38.7|103|20.79|107|auto team-start (borrow)|d|16.56|107|0.59|auto team-start|no|19.99 no|16.66 close|
|DAL|alt2|38.7|103|16.21|105|auto team-start (borrow)|d|13.85|106|0.19|auto team-start|no|17.28 no|13.97 close|
|DET|home|48.21|86|19.48|108|auto team-start (borrow)|d+hue45|18.17|109|1.32|auto team-start|no|20.65 no|18.04 close|
|DET|away|49.53|86|19.54|108|auto team-start (borrow)|d+hue45|18.23|109|1.32|auto team-start|no|20.71 no|18.1 close|
|DET|alt1|50.72|86|22.81|108|auto team-start (borrow)|d+hue45|21.44|108|1.37|auto team-start|no|22.22 no|19.58 WINS|
|DET|alt2|49.73|86|19.48|108|auto team-start (borrow)|d+hue45|18.04|108|1.44|auto team-start|no|20.37 no|17.73 close|

Picks that flip the earlier default: BUF home/away/alt1 -> rink; NYR home/alt2/alt3 -> rink; SJS alt1 -> team; VAN home/alt1/alt2 -> rink; VGK home/alt1/alt2 -> rink; ANA alt1 and DAL home -> logo+ring team, text rink. Close calls (<1 dE margin): BUF alt1, NYR home/away/alt2, VAN home/away, VGK away, DAL away/alt1/alt2.

BOS has 3 jerseys (home, away, alt1) in both colours_pc_matched.csv (plus matchup/matchup2 rows, not jerseys) and pcjerseys.csv; no alt2/alt3. NYR has alt1-3.

## (d) Per-team status
| Team | Status | Tiles (old palette, earlier sheets) | Notes |
|---|---|---|---|
| TOR | done earlier | team 87 | needs high-res ref; x1.18 vs x1.20 and circle blue open |
| CHI | done; open questions | perms 106/106/112/112; (d)+snap 113/113/111/111 | recolour team-coloured A1 line/dot to rink colours? rink hollow-line fix |
| DET | v2 sheets done | (d)+hue45 109/109/106/109, rink 86 | patterned line = real 24-px in-game template; natives done |
| ANA | v2 sent; natives redone | 109/107/106, rink 80 | hollow line; photo blob removed |
| DAL | v2 sent; natives redone | 105/107/111/107, rink 103 | mostly hollow with tiny pattern; repo's simplified dot pattern kept and flagged |
| BOS | v2 + natives done | team-lock 77/82/79, rink-lock 88 | logo ring redrawn as AA thick ellipse |
| BUF | v2 + natives done | team-lock 112/101/99/106, rink-lock 106/94/106/106 | away uses text force-mirror |
| FLA | v2 + natives done | team-lock 111/108/112, rink-lock 109 | text force-mirror + 94% scale |
| NYR | v2 + natives done | team-lock 89/93/93/86/90, rink-lock 91 | solid red line with white squares over whole circle |
| SJS | v2 + natives done | team-lock 105/107/74/107, rink-lock 113 | text force-mirror + 94% scale |
| VAN | v2 + natives done | team-lock 110/110/105/108, rink-lock 113 | text force-mirror + 97% scale |
| VGK | v2 + natives done | team-lock 111/113/112/112, rink-lock 113 | 97% scale (96% for PC-matched) |

Native assets target: NHL9XStudio `leagues/current/art/ice/{rgba,text (116x94),line (256x6),big,big/text (164x130),proposed line_hollow, line_patterned}`. Copies of the rebuilt natives are in `tooling/native/natives_png/` (not yet landed in `leagues/`). Natives rebuild notes: DAL/ANA recovered the gap from the thefaceoff photo; DET continued source rows above/below the gap; BOS/BUF/FLA/NYR rebuilt natives differ from the saved copies in 160-192 px, all on the centre-line band (max channel diff 11-27), cause not investigated; SJS/VAN/VGK identical.

Shared tooling (on Geoff's box; copies in `tooling/shared/`): `rec.py` (recover logo slivers from the rotated photo; `drop_spanning_first=True` option for ANA/DET), `natives.py`, `natives_dad.py`, `sheets_v2.py`. The per-team pipeline scripts (`<team>/<team>_build.py`, `_run2.py`, `_pal.py`, `_text.py`, snap/line_over etc., plus `chi/`, `aa/`, `v12/`, `v15/`, `text/` libraries) are on Geoff's box, NOT in repo; `de_pick*.py` import them, so a rerun needs those folders. The thefaceoff reference photos (`<team>/refs/`) are deliberately not committed.

## (e) Open issues and questions
- The PC-matched BUF team palettes have no blue, so BUF falls back to a grey rink oval (rink-lock pick). Likely a gap in derive_pc_matched.py; check before landing palettes.
- SJS alt2 cyan-ice: the metric calls it close (20.30 vs 21.16) but the shark becomes a cyan hole. Overrule it; white ice is the good one (18.79).
- Ring blue borrow: may the ring take a team blue slot (NYR/FLA/VAN) for the 'blue outline', or must ring and band follow the same slot?
- VGK: the photo's real box-and-diamond line pattern is not reproduced (stock pattern used). Use the real pattern?
- Sponsor boards in the photos (NYR, SJS, VAN, VGK) are not in any native layer. Add an arena-text layer?
- DET text pick: (d)+hue45 vs 25 vs s1. DET Alt1 logo white: cream vs current.
- DET gap seam: visible seam/step between rows 64/65 in the filled gap of the DET native.
- Line-band diffs: BOS/BUF/FLA/NYR small line-band diffs after the native rebuild, not investigated.
- Close dE calls (see table) where the pick could go either way; NYR home/alt2/alt3 have no white slot.
- Land the PC-matched palettes (Studio generators uniforms.py/pcjerseys.py, leagues/*/colours.csv, Tagger teams_94g.json)?
- Older: CHI recolour team A1 line/dot to rink colours in rink tiles; TOR high-res ref; TOR x1.18 vs x1.20.
- Known not-clean: ANA team ring two-tone; DAL Alt1 11 team-palette ring tiles only partly AA; BOS green TD mark falls to grey; FLA/VAN ring reads grey; SJS alt1 shark invisible in team-lock (earlier default rink-lock, dE now picks team).

## (f) Standing rules (Abdul)
- HARD: on full-circle logos the logo AND its ring are locked to the SAME palette as the text. One palette per build (team or rink), no per-element team/rink split (`run2.build(mode, jersey, tm, lock='team'|'rink')`). Where the team palette has no white, show team-lock and rink-lock side by side; the default pick is flagged for Abdul.
- HARD: where the logo meets the red line, do not leave gaps or remap the logo. Recover the slivers hidden under/cut by the line from the team's thefaceoff.net centre-ice photo and draw the real line type (hollow inside the circle showing logo + ring; rails red, only rails turn the ring red).
- Source of truth for lines: thefaceoff.net centre-ice photos (https://www.thefaceoff.net/ice-nhl). Photos are drawn with the line vertical; in-game art is the photo rotated 90 deg CCW. Reference only, not committed. Abdul's Dec 10 night line descriptions win over the Dec 9 table.
- Natives: remake natives for every team from the thefaceoff source with recovered slivers and the correct line type.
- Budget 113 tiles. Over-budget ladder: force-mirror, then nudge to tile grid, then scale down slightly, then switch palette mode; automatic, show result, allow override. NO pixel-saving tricks (nudge, clip, snap) when under budget.
- Mirroring always on; force-mirror near-identical elements (similarity >= 0.85).
- Clip rule: max 1-2 px rows/cols of logo clipped at a tile edge.
- AA circle (8x8 supersampled, in-palette shades) default on every sheet, team and rink.
- Text: only (b) in-palette AA and (d) supersampled, (e) bolder fallback. No outline/drop-shadow options. Text colour matches source hue, rink-palette fallback. Squeezed text follows the circle curve.
- Neutral colours stay neutral. Opaque logo pixels never fall to ice (unless the ice-fallback option is chosen deliberately).
- Red line draws OVER the circle; circle outline turns red where the line crosses; on hollow/patterned lines the solid part starts at the circle edge (exceptions in (b)).
- Patterned lines: real in-game 24-px pattern continued; hollow interior = ice, not grey.
- Show every jersey palette; automatic fallback palettes; per-jersey override incl. team/rink switch for logo or text.
- Native to-scale includes arena text by default (toggle).
- Deferred: solid-line mode, custom red lines, stock circle dither.
- Images <= 1000 px wide, labels outside art, never red beside green.
- Never use folders named out/build/dist/target/coverage (a box refresh wipes them).
- Commit finished work to main by normal merge; no force-push.
- Key tech: A1 hollow line rows 45,46,49,50; 47-48 open. Genesis colours 0BGR (rink slot 10 $064C red, 11 $0C86 blue). Fallback chain: nearest hue-aware slot, borrow rink, reverse; divide check rejects borrow if >25% of element tiles share with other-palette art. Per-tile palette: ring tiles move to rink palette where their other art is rink.

## Review sheets
See REVIEW_SHEETS.md (13 sheets in `review/`).
