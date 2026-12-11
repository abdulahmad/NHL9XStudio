# Review sheets: best centre-ice build per jersey (dE auto-pick)

13 sheets in `review/`. Each `*_best.png` shows only the best (picked) build for each jersey, plus an ice-fallback panel where that option wins or is close. The three `bos_*_de.png` sheets are Boston's detailed comparison (source / rink-lock / team-lock). Each sheet lists every jersey with its numbers from `tooling/palettes/de_pick.csv` and the not-clean notes from the team reports. Fill in the blank feedback line under each sheet.

Conventions: dE = area-weighted CIE76 Lab vs the source art (lower is better). Tile budget 113. Conversion option is (d)+hue45 unless noted; ANA/DAL have no hue switch, so (d). 'close' ice = raw dE within 0.5 of the normal pick; 'WINS' = ice dE + 1.0 penalty beats the normal pick. Ice tile counts are estimates. For ANA/DAL/DET 'rink' means the auto rink-start build and 'team' the forced all-team build.


## ANA: review/ana_best.png

![ANA best build per jersey](review/ana_best.png)

- **ANA home**: pick auto (team start, borrow), conversion d; dE auto rink-start 51.63 (79 tiles) vs forced all-team 20.83 (108 tiles); picked dE 19.68, 109 tiles; margin to next 1.15; earlier default auto (team start, borrow), flipped: no; ice fallback: cyan ice 21.32 (no); white ice 16.28 (WINS).
- **ANA away**: pick auto (team start, borrow), conversion d; dE auto rink-start 51.63 (80 tiles) vs forced all-team 17.4 (108 tiles); picked dE 16.25, 109 tiles; margin to next 1.15; earlier default auto (team start, borrow), flipped: no; ice fallback: cyan ice 21.21 (no); white ice 16.19 (close).
- **ANA alt1**: pick logo+ring team, text rink, conversion d; dE auto rink-start 50.47 (79 tiles) vs forced all-team 28.02 (103 tiles); picked dE 25.74, 108 tiles; margin to next 1.16; earlier default auto (team start, borrow), flipped: YES; ice fallback: cyan ice 25.79 (close); white ice 20.47 (WINS).

Not clean:
- ANA team ring two-tone (teal in tiles with team text/logo, rink blue elsewhere).
- Natives redo: photo blob removed (x 120-123, rows 61-68 transparent).

Abdul's feedback:


## BOS: review/bos_best.png

![BOS best build per jersey](review/bos_best.png)

- **BOS home**: pick rink-lock, conversion d+hue45; dE rink-lock 14.25 (88 tiles) vs team-lock 16.11 (82 tiles); picked dE 14.25, 88 tiles; margin to next 1.86; earlier default rink-lock, flipped: no; ice fallback: cyan ice 22.63 (no); white ice 14.01 (close).
- **BOS away**: pick rink-lock, conversion d+hue45; dE rink-lock 14.25 (88 tiles) vs team-lock 15.54 (89 tiles); picked dE 14.25, 88 tiles; margin to next 1.29; earlier default rink-lock, flipped: no; ice fallback: cyan ice 22.63 (no); white ice 14.01 (close).
- **BOS alt1**: pick rink-lock, conversion d+hue45; dE rink-lock 14.25 (88 tiles) vs team-lock 24.9 (83 tiles); picked dE 14.25, 88 tiles; margin to next 10.65; earlier default rink-lock, flipped: no; ice fallback: cyan ice 22.63 (no); white ice 14.01 (close).

Not clean:
- Green TD mark falls to grey (no green in team or rink palettes); needs Abdul's call.
- Home/away white fill in team-lock is light grey (206) (palette has no white); rink-lock gives true white. Alt1 team-lock white fill is pink (206,144,144).
- Rink-lock jerseys are identical (no team colours in the rink palette).
- Line outside the circle in the real rink is a solid patterned band; our A1 stock line (hollow rails) is used there (line_patterned not built).
- Photo registration/colour-fit error ~6 per channel in the recovered strip.
- Native rebuild: small line-band diffs vs earlier saved copies (160-192 px).

Abdul's feedback:


## BUF: review/buf_best.png

![BUF best build per jersey](review/buf_best.png)

- **BUF home**: pick rink-lock, conversion d+hue45; dE rink-lock 28.97 (106 tiles) vs team-lock 43.43 (99 tiles); picked dE 28.97, 106 tiles; margin to next 14.47; earlier default team-lock, flipped: YES; ice fallback: cyan ice 33.92 (no); white ice 28.27 (close).
- **BUF away**: pick rink-lock, conversion d+hue45; dE rink-lock 28.97 (94 tiles) vs team-lock 36.17 (89 tiles); picked dE 28.97, 94 tiles; margin to next 7.2; earlier default team-lock, flipped: YES; ice fallback: cyan ice 33.93 (no); white ice 28.28 (close).
- **BUF alt1**: pick rink-lock, conversion d+hue45; dE rink-lock 28.97 (106 tiles) vs team-lock 29.51 (94 tiles); picked dE 28.97, 106 tiles; margin to next 0.54; earlier default team-lock, flipped: YES; ice fallback: cyan ice 33.92 (no); white ice 28.27 (close).
- **BUF alt2**: pick team-lock, conversion d+hue45; dE rink-lock 28.97 (106 tiles) vs team-lock 26.71 (102 tiles); picked dE 26.71, 102 tiles; margin to next 2.26; earlier default team-lock, flipped: no; ice fallback: cyan ice 31.74 (no); white ice 25.98 (close).

Not clean:
- The PC-matched BUF team palettes have no blue: team-lock dE is 29-43 and the dE pick is rink-lock for home/away/alt1, a plain grey oval where the source is blue. Likely a gap in derive_pc_matched.py.
- Home/away lack white (home white fill pink; away light grey 206); ring gold becomes orange in home/away.
- Native 'y' marks stay in the big logo layer (as in repo); line_patterned not built.
- Native rebuild: small line-band diffs vs earlier saved copies.

Abdul's feedback:


## DAL: review/dal_best.png

![DAL best build per jersey](review/dal_best.png)

- **DAL home**: pick logo+ring team, text rink, conversion d; dE auto rink-start 38.7 (103 tiles) vs forced all-team 15.31 (105 tiles); picked dE 13.18, 106 tiles; margin to next 2.13; earlier default auto (team start, borrow), flipped: YES; ice fallback: cyan ice 16.4 (no); white ice 13.09 (close).
- **DAL away**: pick auto (team start, borrow), conversion d; dE auto rink-start 38.7 (103 tiles) vs forced all-team 16.28 (105 tiles); picked dE 13.93, 106 tiles; margin to next 0.17; earlier default auto (team start, borrow), flipped: no; ice fallback: cyan ice 17.35 (no); white ice 14.04 (close).
- **DAL alt1**: pick auto (team start, borrow), conversion d; dE auto rink-start 38.7 (103 tiles) vs forced all-team 20.79 (107 tiles); picked dE 16.56, 107 tiles; margin to next 0.59; earlier default auto (team start, borrow), flipped: no; ice fallback: cyan ice 19.99 (no); white ice 16.66 (close).
- **DAL alt2**: pick auto (team start, borrow), conversion d; dE auto rink-start 38.7 (103 tiles) vs forced all-team 16.21 (105 tiles); picked dE 13.85, 106 tiles; margin to next 0.19; earlier default auto (team start, borrow), flipped: no; ice fallback: cyan ice 17.28 (no); white ice 13.97 (close).

Not clean:
- DAL Alt1: 11 team-palette ring tiles only partly AA (no intermediate grey).
- DAL alt1 needed ladder step 1 (text force-mirror) to fit 113.
- Natives: the tiny pattern outside the circle is the repo's simplified version (1-px red dots every 4 px), not the photo's small tree icons; kept as decided.

Abdul's feedback:


## DET: review/det_best.png

![DET best build per jersey](review/det_best.png)

- **DET home**: pick auto (team start, borrow), conversion d+hue45; dE auto rink-start 48.21 (86 tiles) vs forced all-team 19.48 (108 tiles); picked dE 18.17, 109 tiles; margin to next 1.32; earlier default auto (team start, borrow), flipped: no; ice fallback: cyan ice 20.65 (no); white ice 18.04 (close).
- **DET away**: pick auto (team start, borrow), conversion d+hue45; dE auto rink-start 49.53 (86 tiles) vs forced all-team 19.54 (108 tiles); picked dE 18.23, 109 tiles; margin to next 1.32; earlier default auto (team start, borrow), flipped: no; ice fallback: cyan ice 20.71 (no); white ice 18.1 (close).
- **DET alt1**: pick auto (team start, borrow), conversion d+hue45; dE auto rink-start 50.72 (86 tiles) vs forced all-team 22.81 (108 tiles); picked dE 21.44, 108 tiles; margin to next 1.37; earlier default auto (team start, borrow), flipped: no; ice fallback: cyan ice 22.22 (no); white ice 19.58 (WINS).
- **DET alt2**: pick auto (team start, borrow), conversion d+hue45; dE auto rink-start 49.73 (86 tiles) vs forced all-team 19.48 (108 tiles); picked dE 18.04, 108 tiles; margin to next 1.44; earlier default auto (team start, borrow), flipped: no; ice fallback: cyan ice 20.37 (no); white ice 17.73 (close).

Not clean:
- Rink mode: ring is rink blue above the line but team teal below it; ring in the band is rink red on rows 45-47 and team red on rows 48-50.
- Team mode: outer rails of the patterned line map light pink to grey; line looks pale.
- Alt1 logo white: cream reads pinkish; rink-white borrow rejected by divide check.
- Team ring two-tone: rink-blue tiles vs team-teal tiles.
- DET native: visible seam/step between rows 64/65 in the filled gap.
- Open: which text option Abdul prefers (d+hue45 vs 25 vs s1).

Abdul's feedback:


## FLA: review/fla_best.png

![FLA best build per jersey](review/fla_best.png)

- **FLA home**: pick team-lock, conversion d+hue45; dE rink-lock 28.03 (109 tiles) vs team-lock 20.49 (110 tiles); picked dE 20.49, 110 tiles; margin to next 7.55; earlier default team-lock, flipped: no; ice fallback: cyan ice 22.47 (no); white ice 20.39 (close).
- **FLA away**: pick team-lock, conversion d+hue45; dE rink-lock 28.03 (109 tiles) vs team-lock 24.96 (113 tiles); picked dE 24.96, 113 tiles; margin to next 3.07; earlier default team-lock, flipped: no; ice fallback: cyan ice 26.96 (no); white ice 24.87 (close).
- **FLA alt1**: pick team-lock, conversion d+hue45; dE rink-lock 28.03 (109 tiles) vs team-lock 24.09 (112 tiles); picked dE 24.09, 112 tiles; margin to next 3.94; earlier default team-lock, flipped: no; ice fallback: cyan ice 23.63 (close); white ice 21.57 (WINS).

Not clean:
- Ring is neutral dark grey in team-lock (no navy/blue slot); the real ring is slate blue-grey, so 'blue outline' is only dark-grey.
- Home/away red field is dull maroon; alt1 white is pink.
- Outside the circle the real line is a solid starred band; canvas keeps stock A1 (solid-line mode deferred). rgba/big share one line layer.
- Native rebuild: small line-band diffs vs earlier saved copies.

Abdul's feedback:


## NYR: review/nyr_best.png

![NYR best build per jersey](review/nyr_best.png)

- **NYR home**: pick rink-lock, conversion d+hue45; dE rink-lock 17.03 (91 tiles) vs team-lock 17.64 (91 tiles); picked dE 17.03, 91 tiles; margin to next 0.61; earlier default team-lock, flipped: YES; ice fallback: cyan ice 27.07 (no); white ice 17.4 (close).
- **NYR away**: pick team-lock, conversion d+hue45; dE rink-lock 17.03 (91 tiles) vs team-lock 16.7 (93 tiles); picked dE 16.7, 93 tiles; margin to next 0.33; earlier default team-lock, flipped: no; ice fallback: cyan ice 26.73 (no); white ice 17.06 (close).
- **NYR alt1**: pick team-lock, conversion d+hue45; dE rink-lock 17.03 (91 tiles) vs team-lock 13.86 (88 tiles); picked dE 13.86, 88 tiles; margin to next 3.17; earlier default team-lock, flipped: no; ice fallback: cyan ice 23.52 (no); white ice 13.89 (close).
- **NYR alt2**: pick rink-lock, conversion d+hue45; dE rink-lock 17.03 (91 tiles) vs team-lock 17.27 (89 tiles); picked dE 17.03, 91 tiles; margin to next 0.24; earlier default team-lock, flipped: YES; ice fallback: cyan ice 23.54 (no); white ice 13.87 (WINS).
- **NYR alt3**: pick rink-lock, conversion d+hue45; dE rink-lock 17.03 (91 tiles) vs team-lock 24.9 (87 tiles); picked dE 17.03, 91 tiles; margin to next 7.87; earlier default team-lock, flipped: YES; ice fallback: cyan ice 27.07 (no); white ice 17.4 (close).

Not clean:
- Home/alt2/alt3 have no white slot (grey/pink/cream interior); rink-lock gives white but turns the blue band grey.
- Away/alt1 band goes dark grey (no blue slots).
- Photo colour fit error 14.5.
- Sponsor boards in the photo (Chase, Verizon, Razr) are not in any native layer.
- Open: may the ring borrow a blue slot (home navy, alt3 teal)?
- Native rebuild: small line-band diffs vs earlier saved copies.

Abdul's feedback:


## SJS: review/sj_best.png

![SJS best build per jersey](review/sj_best.png)

- **SJS home**: pick team-lock, conversion d+hue45; dE rink-lock 24.74 (113 tiles) vs team-lock 22.53 (105 tiles); picked dE 22.53, 105 tiles; margin to next 2.21; earlier default team-lock, flipped: no; ice fallback: cyan ice 24.03 (no); white ice 22.66 (close).
- **SJS away**: pick team-lock, conversion d+hue45; dE rink-lock 24.74 (113 tiles) vs team-lock 21.61 (113 tiles); picked dE 21.61, 113 tiles; margin to next 3.13; earlier default team-lock, flipped: no; ice fallback: cyan ice 23.18 (no); white ice 21.65 (close).
- **SJS alt1**: pick team-lock, conversion d+hue45; dE rink-lock 24.74 (113 tiles) vs team-lock 22.46 (109 tiles); picked dE 22.46, 109 tiles; margin to next 2.28; earlier default rink-lock, flipped: YES; ice fallback: cyan ice 23.95 (no); white ice 22.46 (close).
- **SJS alt2**: pick team-lock, conversion d+hue45; dE rink-lock 24.74 (113 tiles) vs team-lock 21.16 (109 tiles); picked dE 21.16, 109 tiles; margin to next 3.57; earlier default team-lock, flipped: no; ice fallback: cyan ice 20.3 (close); white ice 18.79 (WINS).

Not clean:
- Team-locks have no light teal so the gradient is 2-3 flat slots (home/away) or one flat slot (alt1: shark invisible).
- Rink-lock turns the whole teal circle grey.
- Photo colour fit error 17.9: recovered gap band in native big slightly lighter/hazier; shark white is cut by the line.
- SJS alt2 cyan-ice: metric calls it close (20.30 vs 21.16) but the shark becomes a cyan hole: overrule. White-ice fallback wins (18.79).
- Sponsor boards (Aven, Coors Light, Kaiser, tech CU) not in any native layer.

Abdul's feedback:


## VAN: review/van_best.png

![VAN best build per jersey](review/van_best.png)

- **VAN home**: pick rink-lock, conversion d+hue45; dE rink-lock 16.15 (113 tiles) vs team-lock 16.43 (109 tiles); picked dE 16.15, 113 tiles; margin to next 0.28; earlier default team-lock, flipped: YES; ice fallback: cyan ice 23.67 (no); white ice 15.56 (close).
- **VAN away**: pick team-lock, conversion d+hue45; dE rink-lock 16.15 (113 tiles) vs team-lock 15.89 (110 tiles); picked dE 15.89, 110 tiles; margin to next 0.26; earlier default team-lock, flipped: no; ice fallback: cyan ice 23.52 (no); white ice 15.38 (close).
- **VAN alt1**: pick rink-lock, conversion d+hue45; dE rink-lock 16.15 (113 tiles) vs team-lock 31.45 (105 tiles); picked dE 16.15, 113 tiles; margin to next 15.3; earlier default team-lock, flipped: YES; ice fallback: cyan ice 23.67 (no); white ice 15.56 (close).
- **VAN alt2**: pick rink-lock, conversion d+hue45; dE rink-lock 16.15 (113 tiles) vs team-lock 29.75 (110 tiles); picked dE 16.15, 113 tiles; margin to next 13.61; earlier default team-lock, flipped: YES; ice fallback: cyan ice 23.67 (no); white ice 15.56 (close).

Not clean:
- Navy has no close navy slot in away/rink so the orca is neutral dark grey.
- Home/alt1/alt2 C is pink (no white slot); away is the only team-lock with a white C.
- Ring is neutral grey rather than the real light grey-blue plus thin dark-blue outline.
- Faint lighter smudge in the native big gap band; text reads close to the ring on the right at 97% scale.
- Sponsor boards not in any native layer.

Abdul's feedback:


## VGK: review/vgk_best.png

![VGK best build per jersey](review/vgk_best.png)

- **VGK home**: pick rink-lock, conversion d+hue45; dE rink-lock 21.15 (112 tiles) vs team-lock 22.3 (111 tiles); picked dE 21.15, 112 tiles; margin to next 1.15; earlier default team-lock, flipped: YES; ice fallback: cyan ice 22.97 (no); white ice 21.05 (close).
- **VGK away**: pick team-lock, conversion d+hue45; dE rink-lock 21.15 (112 tiles) vs team-lock 20.34 (111 tiles); picked dE 20.34, 111 tiles; margin to next 0.81; earlier default team-lock, flipped: no; ice fallback: cyan ice 22.19 (no); white ice 20.16 (close).
- **VGK alt1**: pick rink-lock, conversion d+hue45; dE rink-lock 21.15 (112 tiles) vs team-lock 23.58 (113 tiles); picked dE 21.15, 112 tiles; margin to next 2.43; earlier default team-lock, flipped: YES; ice fallback: cyan ice 22.62 (no); white ice 20.57 (close).
- **VGK alt2**: pick rink-lock, conversion d+hue45; dE rink-lock 21.15 (112 tiles) vs team-lock 25.96 (112 tiles); picked dE 21.15, 112 tiles; margin to next 4.81; earlier default team-lock, flipped: YES; ice fallback: cyan ice 22.97 (no); white ice 21.05 (close).

Not clean:
- Home/alt1/alt2 have no gold slot so gold becomes tan/pink; alt1 loses the white X lines.
- The white boxes/diamonds of the photo's line pattern are not reproduced (stock pattern used).
- Photo dot left in the recovered logo (hidden by stock dot); text at 97% sits close to the ring.
- Sponsor boards not in any native layer.

Abdul's feedback:


## BOS home detail: review/bos_home_de.png

![BOS home source vs rink-lock vs team-lock](review/bos_home_de.png)

Panels: source art / rink-lock / team-lock, each labelled with dE and tiles; the pick has a blue frame and 'PICK'. Full circle: logo + ring + text from ONE palette.

- **BOS home**: pick rink-lock, conversion d+hue45; dE rink-lock 14.25 (88 tiles) vs team-lock 16.11 (82 tiles); picked dE 14.25, 88 tiles; margin to next 1.86; earlier default rink-lock, flipped: no; ice fallback: cyan ice 22.63 (no); white ice 14.01 (close).

Not clean:
- Green TD mark falls to grey (no green in team or rink palettes); needs Abdul's call.
- Home/away white fill in team-lock is light grey (206) (palette has no white); rink-lock gives true white. Alt1 team-lock white fill is pink (206,144,144).
- Rink-lock jerseys are identical (no team colours in the rink palette).
- Line outside the circle in the real rink is a solid patterned band; our A1 stock line (hollow rails) is used there (line_patterned not built).
- Photo registration/colour-fit error ~6 per channel in the recovered strip.
- Native rebuild: small line-band diffs vs earlier saved copies (160-192 px).

Abdul's feedback:


## BOS away detail: review/bos_away_de.png

![BOS away source vs rink-lock vs team-lock](review/bos_away_de.png)

Panels: source art / rink-lock / team-lock, each labelled with dE and tiles; the pick has a blue frame and 'PICK'. Full circle: logo + ring + text from ONE palette.

- **BOS away**: pick rink-lock, conversion d+hue45; dE rink-lock 14.25 (88 tiles) vs team-lock 15.54 (89 tiles); picked dE 14.25, 88 tiles; margin to next 1.29; earlier default rink-lock, flipped: no; ice fallback: cyan ice 22.63 (no); white ice 14.01 (close).

Not clean:
- Green TD mark falls to grey (no green in team or rink palettes); needs Abdul's call.
- Home/away white fill in team-lock is light grey (206) (palette has no white); rink-lock gives true white. Alt1 team-lock white fill is pink (206,144,144).
- Rink-lock jerseys are identical (no team colours in the rink palette).
- Line outside the circle in the real rink is a solid patterned band; our A1 stock line (hollow rails) is used there (line_patterned not built).
- Photo registration/colour-fit error ~6 per channel in the recovered strip.
- Native rebuild: small line-band diffs vs earlier saved copies (160-192 px).

Abdul's feedback:


## BOS alt1 detail: review/bos_alt1_de.png

![BOS alt1 source vs rink-lock vs team-lock](review/bos_alt1_de.png)

Panels: source art / rink-lock / team-lock, each labelled with dE and tiles; the pick has a blue frame and 'PICK'. Full circle: logo + ring + text from ONE palette.

- **BOS alt1**: pick rink-lock, conversion d+hue45; dE rink-lock 14.25 (88 tiles) vs team-lock 24.9 (83 tiles); picked dE 14.25, 88 tiles; margin to next 10.65; earlier default rink-lock, flipped: no; ice fallback: cyan ice 22.63 (no); white ice 14.01 (close).

Not clean:
- Green TD mark falls to grey (no green in team or rink palettes); needs Abdul's call.
- Home/away white fill in team-lock is light grey (206) (palette has no white); rink-lock gives true white. Alt1 team-lock white fill is pink (206,144,144).
- Rink-lock jerseys are identical (no team colours in the rink palette).
- Line outside the circle in the real rink is a solid patterned band; our A1 stock line (hollow rails) is used there (line_patterned not built).
- Photo registration/colour-fit error ~6 per channel in the recovered strip.
- Native rebuild: small line-band diffs vs earlier saved copies (160-192 px).

Abdul's feedback:

