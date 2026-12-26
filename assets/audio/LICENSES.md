# Audio licences

§14 requires every sound shipped in Arrow Escape to be original or licensed for
commercial redistribution, and requires that licence to be recorded here. This file is
the record; a build that ships a sound not listed below is not clearable for release.

## Android 3.5.0 audio

The [signed 3.5.0 APK](../../PROGRESS.md#android-350-test-build) contains **17 audio files**. All 17 match the files in [Android raw resources](../../android/app/src/main/res/raw) byte for byte. The package includes the score, 12 game effects, a bird chirp and three earlier star chimes.

| Files in `res/raw` | Source and use |
| --- | --- |
| `ambient_loop.m4a` | The 48-second background loop comes from [skyline.py](../../tools/audio/skyline.py). |
| `ui_click.m4a`, `arrow_move.m4a`, `arrow_blocked.m4a` | The same script synthesizes the menu click, arrow exit and collision effects. |
| `combo_three.m4a`, `combo_five.m4a`, `combo_eight.m4a`, `combo_ten.m4a`, `combo_fifteen.m4a` | The script generates five streak cues. |
| `glint.m4a`, `halfway.m4a`, `level_complete.m4a`, `reward.m4a` | These cues mark milestones, level completion, new badges and personal bests. |
| `chirp.m4a` | [chirp.cjs](../../tools/audio/chirp.cjs) synthesizes the interactive bird call added in 3.5.0. |
| `star_1.m4a`, `star_2.m4a`, `star_3.m4a` | The project retains these three synthesized star chimes from the earlier campaign. The original production record appears below. |

The current score, menu click and movement sounds use the project's synthesis scripts. The older recordings with the same filenames in the historical licence table have been replaced. See [the audio notes](../../tools/REACTIONS.md#animation-and-audio) for the tools that generate the current files.

[AudioService.ts](../../src/audio/AudioService.ts) also lists `hint`, `score_tick`, `life_lost` and `game_over`. These names have no dedicated audio files in 3.5.0. The service skips a sound when it cannot load the associated file.

## Earlier audio records

<details>
<summary>Original effect recipes, source notes and replacement history for earlier builds</summary>

### Status at the time

**Seven effects ship, and the music loop.** The rest are still absent, and `AudioService`
degrades silently when a file is missing — every `play()` call for an unshipped
sound is a no-op — so the game stays fully playable while the remainder is produced.

| Shipped | Still absent |
|---|---|
| `ui_click` `ambient_loop` `arrow_move` `arrow_blocked` `level_complete` `star_1` `star_2` `star_3` | `hint` `score_tick` `life_lost` `game_over` |

### Licence of the shipped effects

**Synthesised from first principles for this project; no third-party material.** Each
is a closed-form waveform rendered by ffmpeg from the expression recorded below — sums
of sine partials under an exponential envelope, and for `arrow_move` a uniform noise
source under a difference-of-exponentials envelope. There is no sample, recording,
library or pack anywhere in their provenance, so there is nothing to license and
nothing to attribute. They are original work owned outright, which is what §14 asks
for.

Reproducible verbatim — the expressions *are* the masters, so the files can be
regenerated or retuned at any time without re-clearing anything:

```
arrow_move    Original deterministic filtered-noise whoosh; see tools/audio/arrow_whoosh.py
arrow_blocked aevalsrc='(0.66*sin(2*PI*175*t)+0.22*sin(2*PI*262*t))*exp(-t*17)':d=0.22
              -af lowpass=f=900
```

All three: `-c:a aac -b:a 96k -ar 44100 -ac 1`, ~10KB the three together.

The reward chimes are built the same way. `N(o,f,k,a)` is one bell-like note starting
at `o` seconds: fundamental `f` plus octave (0.35), twelfth (0.1) and an inharmonic
2.76·f shimmer (0.12), under `exp(-(t-o)*k)` with a 2.5ms linear attack, scaled by `a`:

```
N(o,f,k,a) = a*gt(t,o)*min(1,(t-o)*400)*exp(-(t-o)*k)*(sin(2πf(t-o))
             + 0.35 sin(2π·2f(t-o)) + 0.1 sin(2π·3f(t-o))
             + 0.12 sin(2π·2.76f(t-o))*exp(-(t-o)*k))

level_complete d=1.1  C6→E6→G6 over a soft C5
               N(0,1046.5,7,.3)+N(.11,1318.5,7,.3)+N(.22,1568,3.8,.34)+N(.22,523.25,4.5,.14)
star_1         d=0.55 N(0,1318.5,9,.42)+N(.02,5274,30,.08)
star_2         d=0.55 N(0,1568,9,.42)+N(.02,6272,30,.08)
star_3         d=0.95 final reward: N(0,2093,4.5,.3)+N(0,1568,5,.18)+N(0,1046.5,5,.14)
                      + sparkle run N(.08,2637,18,.09)+N(.16,3136,18,.09)+N(.24,4186,16,.09)

all four: -af lowpass=f=9000,aecho=0.8:0.5:70|130:0.22|0.12,afade=t=out:st=<d-0.12>:d=0.12,
          volume=<2.4 level_complete | 2.6 star_1/2 | 2.3 star_3>
```

Peaks sit at −4 to −5.5dBFS, just under the tap and blocked sounds.

These are deliberately plain. They exist so the game is audible and the timing of the
tap can be felt, and they are meant to be replaced by produced audio rather than to be
the final voice of the game.

## Required files

Mono, 44.1kHz `.m4a`, whole payload under 1.5MB, preloaded during Splash (§14).
File names are fixed by `FILES` in `src/audio/AudioService.ts`.

| File | Event | Notes |
|---|---|---|
| `ui_click.m4a` | Every UI button (`ClickPressable`, `Button`) | |
| `arrow_move.m4a` | Arrow escapes | Pitch-varied ±1 semitone by path length; must survive a 45ms retrigger and four-voice overlap without turning into a buzz |
| `arrow_blocked.m4a` | Arrow blocked | Soft and low, played at −8dB relative to a move. Information, not a buzzer — no harshness, no alarm colour |
| `hint.m4a` | Hint used | |
| `star_1.m4a` `star_2.m4a` `star_3.m4a` | Stars land | Rising pitch across the three |
| `score_tick.m4a` | Score counts up | Very short; fires repeatedly |
| `level_complete.m4a` | Completion sequence | |
| `life_lost.m4a` | Heart spent | Deflating, not punishing (§3.2) |
| `game_over.m4a` | Out of lives | |
| `ambient_loop.m4a` | Background music | Seamless loop, played at −18dB and ducked a further 6dB during the win sequence |

## Licence record

| File | Source | Licence | Acquired |
|---|---|---|---|
| `arrow_move.m4a` | Original synthesis in `tools/audio/arrow_whoosh.py`: approved option 4, 260ms glassy glide with falling tone and soft edges; exact audition-master PCM | Original project-generated audio; no third-party samples | 2026-10-13 |
| `ui_click.m4a` | `ref/universfield-menu-click-147357.mp3` ("universfield", apparently Pixabay item 147357), 70ms of leading silence trimmed, cut to 0.40s with an 80ms fade, +4dB, mono 44.1kHz AAC 96k | **To confirm** — presumably the Pixabay Content License; verify on the item page before release | 2026-09-27 |
| `ambient_loop.m4a` | `ref/meditativetiger-ethereal-canopy-meditation-501353.mp3` ("meditativetiger", apparently Pixabay item 501353). Re-cut as a seamless 27s loop: `[3s,27s]` followed by `[27s,30s]` (quarter-sine fade out) mixed with `[0s,3s]` (quarter-sine fade in), so the file ends where it begins; +2dB, stereo 44.1kHz AAC 128k, 430KB | **To confirm** — presumably the Pixabay Content License; verify on the item page before release | 2026-09-27 |

For each file added, record where it came from, the exact licence granting commercial
redistribution, and the date. Original recordings are marked `Original — <author>`.

## Installing the files

Android resource names cannot contain uppercase or hyphens, and `react-native-sound`
loads from the raw resource directory:

```
```

Copy each file there. Nothing in `src/` changes.

## Replacement movement sound (2026-10-09)

The old `arrow_move.m4a` was replaced completely. The separate `ui_tap.m4a`
arrow-click tick and its playback call were removed. UI menu buttons keep their
existing click. Reproduce the replacement with `python3 tools/audio/arrow_whoosh.py`.
The whoosh peaks at about -10.5dBFS before the service's 0.65 gain, starts and ends
at silence, and is pitched within one semitone for paths of one to twelve cells.

## New arrow glide (2026-10-12)

Replaced the movement sample with a shorter 235ms original silky glide: a soft
rounded onset, filtered airy zip and warm falling tone, with silent edges and no
separate arrow-click effect. The service now varies pitch by ±0.8 semitone across
the full 4–64-cell range. Original synthesis only; no third-party samples.

## Approved Glassy glide (2026-10-13)

`arrow_move.m4a` now contains the user-approved option 4: an original 260ms
glassy glide, with a continuous-phase falling tone, quiet 1.5× and 2× partials,
smooth attack and tail, and matched audition-master gain. Reproduce it with
`python3 tools/audio/arrow_whoosh.py`. Original project synthesis; no third-party
samples. This replaces the earlier silky glide.

</details>
