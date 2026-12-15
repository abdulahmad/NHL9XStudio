# NHL 94 Realistic organ mod in the sound test

The Audio tab of NHL 94 (Genesis) can play every in-game organ tune (`$30`-`$77`) the way the NHL94Genesis
`mods/organ` ROM mod plays it: the Hammond-style FM patch 11 and the hardware FM echo (each organ note again 18 frames
later at 45% velocity on midi channel 6, only on a free FM voice, and only where the tune's own notes keep their voices).

- **Organ** row on an organ tune: **Cartridge** / **Realistic organ mod**. Switching while it plays carries on from the
  same place on the other sound image; **O** does the same from the keyboard. The choice is kept (localStorage
  `nhl9x.soundTest.organMod`), so ↑ ↓ through the list keeps the mod on.
- **Check notes** plays the song twice on the game's own 68k + Z80 sound drivers (cartridge and mod) and lists every
  moment where the tune's own notes (midi channel 0) that hold an FM voice are not the same. Each time is a link that
  plays from half a second before it. Note names are the driver's octaves (note 48 = C4, middle C).

How it plays: `lib/audio/nhl94-organ.js` makes the mod's sound data from the bundled sound segment at run time
(`romWithOrgan`): a copy of the image with patch 11 replaced and songs `$30`-`$7A` pointing at new streams after the
image, as the mod lays them out. Its stream code is a copy of `mods/organ/organEcho.js`; `test/nhl94-organ.js` runs the
mod's own script on the same streams and checks all 72 tunes and the patch table byte for byte (when an NHL94Genesis
checkout is next to this repo, or `NHL94G_DIR`). The mod's driver hooks only map ROM past 2 MB, so the retail driver
plays the streams unchanged. Nothing from the game is stored: the image is made in the page.

## The fix: echo v2 (2026-12-14)

With the echo as fitted now, **no tune** loses or swaps a note: Check notes on all 72 tunes, retail 68k + Z80 driver.
`addEcho` still fits the echo the first way, then checks every echo note on a copy of the driver's voice choice
(`voiceSim`: which voice a key-on takes, the ageing, and `handle_command_10` keying on voice 0 when the oldest voice
already has the patch). An echo note stays only if the tune's own notes hold their voices exactly as on the cartridge,
frame by frame; otherwise it ends where it would first change them, or goes (8245 of 11947 echo notes stay; v1 kept
8436). Notes ending on a frame where one starts also count as holding a voice. The same code is in the ROM mod
(NHL94Genesis #581) and the native port (#609). The NHL94Genesis sound test ROM (`mods/soundtest`) plays the
cartridge, v1 and v2 of every tune in one ROM (C flips).

Loudness by pitch: on a level meter the Hammond matches the cartridge's patch 11, but the cartridge patch is bright and
the Hammond close to pure tones, so to the ear (A-weighted) the Hammond is quieter, more for lower notes (1.5 dB from C6
up, 3 dB at C5, 6 dB at C4, 10.5 dB at C3). `louder` keys each organ note on that much louder (`LOUDER_STEPS`), but not
past attenuation `$0A`, where the Hammond's four carriers would clip the YM2612 channel. `$3F`'s low C3 / C#3 notes went
from about 9 dB short of the cartridge to about 3.5 dB; the rest are within about 1 dB.

## What the check found with the first echo (v1, 2026-12-14)

32 of the 72 tunes lost or swapped a note of the tune with the v1 mod on. Two causes, both in how the echo is fitted into the
driver's five FM voices (`organEcho.js` `addEcho`):

1. **Chords of six notes.** Some tunes key on six notes within a frame or two, one more than the driver's five FM voices.
   The driver then takes the voice that was keyed on longest ago (`handle_command_10` `.old`). On the cartridge that is a
   note about to end; with the echo, the echo's key-ons have reset the voice ages, so a different note goes, often the
   bass (song `$30` at 9.3 s: the cartridge drops A#4 after one frame, the mod drops the bass D#2).
2. **Key-on before key-off in the same frame.** The echo fitter treats every event of a frame as happening at once and
   counts the frame's key-offs first. The tunes often key the new notes on before the old ones off in the same frame, so
   for a moment the driver needs one voice more than the fitter counted; with an echo still holding a voice, the driver
   takes a real note's voice instead (song `$3B` at 1.6 s: the mod loses E4 of a C chord for 12 frames).

Both are fixed in v2 (above).

Times are from the song's start; "loses" = a tune note the cartridge holds and the mod doesn't, "holds" = what plays
in its place. Places shorter than three frames are left out of this table (Check notes lists them all).

| Song | Name | Places | First ones |
| --- | --- | --- | --- |
| $30 | Go Team Go [E-flat] (BOS) | 4 | 9.3 s: loses D#2, holds A#4 (12 fr); 19.7 s: loses B4, holds E3 (9 fr) |
| $31 | Here We Go [E-flat] (BOS) | 4 | 18.4 s: loses F4, holds F3 (15 fr); 18.6 s: holds F3 (3 fr) |
| $36 | Kalinka [Em] (CGY) | 6 | 3.4 s: loses B4, holds B3 (4 fr); 3.5 s: holds B3 (5 fr) |
| $37 | You Say It's Your Birthday {Claps} (CGY) | 3 | 18.5 s: loses G4, holds G5 (5 fr) |
| $39 | Gypsy Spain [G, rising] (CHI) | 13 | 5.7 s: loses G#5, holds G#2 (11 fr); 6.6 s: loses C#5, holds A3 (18 fr); 8.4 s: loses A#5, holds F5 (15 fr); 11.7 s: loses B4, holds B3 (16 fr); +1 more |
| $3B | La Raspa [C] (DET) | 2 | 1.6 s: loses E4 (12 fr) |
| $3C | O'Malleys Steps / Charge [C] (DET) | 4 | 11.2 s: loses F#4, holds D3 (24 fr) |
| $3F | Here We Go [C] (EDM) | 8 | 4.1 s: loses A4 (18 fr); 7.2 s: loses A#3 (18 fr) |
| $40 | Brass Bonanza (HFD) | 1 | 18.8 s: loses G5 (10 fr) |
| $42 | William Tell Overture (HFD) | 6 | 6.4 s: loses C6, holds E5 (8 fr); 6.5 s: loses C6, holds E5 (18 fr); 6.8 s: loses C6, holds E5 (8 fr); 7.0 s: holds E5 (5 fr) |
| $43 | O'Malley's Steps [C] (LA) | 6 | 9.3 s: loses D5, holds D4 (33 fr); 11.3 s: loses D5, holds D4 (30 fr) |
| $44 | You Say It's Your Birthday (LA) | 6 | 2.2 s: loses B4, holds G5 (5 fr); 5.3 s: loses B4, holds G3 (5 fr); 11.3 s: loses G4, holds G3 (5 fr) |
| $45 | Las Chiapanecas {Mexican Hat Dance} [G] (LA) | 5 | only 1-2 frame blips |
| $46 | Go Team Go [C] (LA) | 2 | only 1-2 frame blips |
| $4A | Here We Go [G] (DAL) | 5 | 6.0 s: loses D5, holds G3 (9 fr); 9.3 s: loses C5, holds G#3 (11 fr) |
| $4C | Let's Go Claps [C only] (MTL) | 3 | 2.5 s: loses A4, holds C5 (6 fr) |
| $4D | Halte la Les Canadiens sont la (MTL) | 4 | 10.1 s: loses C5 (19 fr); 10.4 s: loses C5 (4 fr); 13.7 s: loses C5 (26 fr) |
| $52 | La Raspa [F] (NJ) | 3 | 7.4 s: loses F5 (7 fr) |
| $56 | Let's Go [C] {Alternate} (PHI) | 10 | 2.0 s: loses C4, holds C5 (6 fr); 5.5 s: loses G4, holds C4 (7 fr); 6.3 s: loses A#3, holds D4 (5 fr); 8.9 s: loses E5, holds G4 (7 fr); +1 more |
| $58 | Zorba the Greek / Charge [C] (PHI) | 6 | 22.5 s: loses C5, holds A4 (51 fr) |
| $5C | What Do You Do With A Drunken Sailor? (PIT) | 11 | 12.8 s: holds G2 (3 fr); 12.8 s: holds G2 (8 fr); 13.0 s: holds G2 (9 fr) |
| $5E | Kalinka [Em] {Alternate} (QUE) | 10 | 1.4 s: loses B3, holds B4 (23 fr); 3.3 s: loses D#5, holds B3 (21 fr); 3.7 s: loses D#5, holds B3 (4 fr); 3.7 s: holds B3 (5 fr); +2 more |
| $5F | Charge [C] (SJ) | 5 | 20.7 s: loses C5, holds F3 (62 fr); 21.8 s: holds F3 (14 fr) |
| $61 | Let's Go Claps [F] (SJ) | 2 | 4.7 s: loses A4 (19 fr) |
| $62 | Go Team Go [C] (Longer) | 6 | 7.2 s: loses G4, holds C3 (3 fr) |
| $63 | Blue Danube Waltz [C] (SJ) | 2 | only 1-2 frame blips |
| $65 | Hava Nagila (CHI, SJ) | 16 | 1.3 s: loses A2 (6 fr); 1.4 s: loses A2 (4 fr); 1.5 s: loses A2 (5 fr); 1.6 s: loses A2 (10 fr); +5 more |
| $66 | Tarantella Napoletana [Cm] / O'Malley's Steps [F] | 1 | 13.7 s: loses B4 (3 fr) |
| $6A | Here We Go [F] (TB) | 5 | 4.5 s: loses D5 (18 fr) |
| $70 | Charge Fanfare [C] (VAN) | 9 | 2.7 s: loses C4, holds G5 (58 fr); 3.7 s: holds G5 (12 fr); 6.5 s: loses G5, holds D#4 (58 fr); 7.5 s: holds D#4 (3 fr); +1 more |
| $75 | O'Malley's Steps [G] {Alternate} (ANA, FLA, OTT, WPG) | 13 | 1.5 s: loses G4, holds G3 (27 fr); 3.7 s: loses G5, holds G3 (28 fr); 7.7 s: loses G#5, holds G#2 (28 fr); 14.0 s: loses D5, holds A#4 (36 fr) |
| $76 | Gypsy Spain [E] / Charge [F-sharp] (ANA, FLA, OTT, WPG) | 16 | 6.7 s: loses C5, holds F3 (3 fr); 10.5 s: loses B4, holds G3 (8 fr); 14.3 s: loses G5, holds G2 (7 fr) |
