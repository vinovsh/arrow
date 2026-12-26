# Arrow Escape 3.5.0 · reactions and presentation

The four-arrow tutorial replaces the first board. Levels 2–4,000 keep their original geometry. Collision rules, legal hint selection and point formulas are unchanged. The app uses the Android canvas, React Native Animated, SVG, Reanimated, react-native-sound and haptics already included in the project. No new runtime dependencies are required.

## Events and priorities

`Session.input` receives the native view's session number and grid coordinates. Its existing hit test, free inspections, collision debounce and move logic run first. A committed change in the ordered removal list or lost hearts is the only input to `GameReactionManager.committed`. The manager ignores repeated snapshots, stale progress and unrelated events. A single cue has a sequence number, expiration, mood, message, optional sound, arrow and effect strength.

| Priority | Event | Behavior |
| --- | --- | --- |
| 1 | Last arrow | Native flight completion, board glow, stars, confetti, title, performance and next-level action |
| 2 | 10%, 25%, 50%, 75%, 90% | Increasing sparkle and star bursts, with a separate halfway melody |
| 3 | First milestone clears and special performances | Earned badges on the results screen. A streak of 15 triggers the strongest in-game reaction when a milestone does not take precedence |
| 4 | 3, 5, 8, 10 consecutive clears | Rising two-note cues and a counter that continues beyond 15 |
| 5 | Blocked taps | Reset streak, warm flash, short shake, occasional encouragement on repeated errors |
| 6 | Other successful moves | Spaced praise, a glow and small sparks. Perfect Move adds a glint |

Only one major message is visible at a time. A higher-priority event can replace it. The combo counter keeps its real value when higher-priority feedback wins. Ordinary praise has a three-second minimum interval and a move-spacing rule. Warning messages have a 900 ms cooldown. The usual red collision indicator and heart rules are independent of this cooldown.

The milestone test is `cleared * 100 >= total * threshold`. One move can cross multiple thresholds. The manager advances through them all and emits the highest. The tutorial therefore reaches 25%, 50%, 75% and 100% in four taps, with instructions in the message area until completion. Restoring an attempt skips every already crossed threshold. Restart clears progress, timer, streak, longest streak and visual feedback. Back-to-back taps commit to the shared session synchronously. Exits can overlap without waiting for a prior animation.

## Performance and achievements

- Moves count successful exits and charged collisions. Inspections, hints, empty space, gestures and repeated contacts filtered by the collision guard do not count. The number of charged collisions is `3 + revives - hearts`. Each continuation increases both revives and hearts by one, preserving every previous mistake even after repeated ads.
- Three stars mean zero collisions, two mean one collision and one means two or more collisions. Stars do not change points or unlocks. A new best requires improving a previously saved score.
- A quick clear requires a known positive active play time averaging at most 1.5 seconds per arrow. Time pauses for menus, ads and backgrounding. A partial 3.1 attempt has no earlier time record. The screen shows a plus sign after its measured time and excludes it from quick-clear awards.
- Flawless requires zero charged mistakes. Legendary streak requires at least 15 consecutive exits. A player earns a level-count badge for the 10th, 50th and 100th distinct clear. First clears of levels 500, 1000, 2000, 3000 and 4000 earn a separate badge. Opening a level through search cannot award it.
- The existing attempt object carries optional timing and streak fields inside `stats`. All bests retain their storage keys. Only the new Level 1 geometry needs its own attempt key.

## Interactive companion

`Bird.tsx` renders one instance on Home or beside the hint button on either board theme. Its Pressable is outside the arrow view. A tap plays a short original chirp and a light haptic. Two taps less than 350 ms apart trigger a sparkling spin. A 465 ms hold produces a head tilt. The first tap responds immediately. None of these actions go through `Session.input`. Mascot reactions, game sounds, vibration and reduced motion use their existing settings.

After a committed move, `Session` sends the bird a new sequence number and action. Clear paths get a wing flap, milestones a hop, streak cues a dance and collisions a startled expression. The bird looks concerned at one heart, looks around when idle, celebrates earned refills and joins the victory sequence after the final arrow leaves. A new event supersedes the last one. Restart and level changes clear temporary actions. The expression stays visible for a short time without a moving camera or hop when motion is off.

The Gradle task `generateArrowBird` runs `tools/bird/model.cjs` and copies the vertex and fragment shaders into generated assets. The indexed mesh contains 17,968 vertices and 32,436 triangles. It starts with two little-endian counts, followed by 14 floats per vertex and unsigned 16-bit indices. The shader deforms the body, wings, scarf tips, feet, bill, brows and eyes and shades the model with directional light and catchlights. Rebuild when changing asset files. Keep action indices in `Bird.tsx`, `bird.vert` and the Kotlin durations table aligned.

`BirdSurface.kt` uses a transparent TextureView, a dedicated EGL worker, two GPU buffers and one indexed draw per frame. Active gestures target 32 ms per frame. Idle Home and gameplay poses update every 60 ms and 96 ms respectively. The worker pauses when hidden and schedules no idle frames under reduced motion. It releases GL resources and the texture on teardown. A failed renderer switches to the included illustrated expressions. All gesture logic and feedback run locally. The bird adds no native or JavaScript library dependencies.

## Animation and audio

Fresh boards draw from tail to tip, then settle into the fitted view. The status and tool rows fade in. A touch can interrupt the opening and is mapped through the displayed transform. Exit times range from 335 to 650 ms. The same directed grid paths and distance-based travel are used. A single settled event starts the victory sequence after the last flight, with a timeout for an interrupted native view.

The fixed-height feedback strip above the board carries messages and the combo count. It never intercepts taps. The native renderer reuses drawing paths and one bounded burst with at most 21 glints, reduced to 9 on devices identified by Android as low memory. The fitted play surface on Android 10 and above can reuse a hardware RenderNode for stationary paths. It bypasses this cache for zoom, previews, low-memory devices and surfaces over 2.8 megapixels. Reduced motion removes the opening, flights, bursts, confetti and spring movement while retaining messages and scores.

Settings independently control game sounds, music, celebration sounds, haptic feedback, mascot reactions, animations and the Midnight board. Audio has a four-voice limit and a retrigger guard. The 48-second original score runs at 0.36 gain and drops to 0.18 during an audible victory.

The [audio inventory](../assets/audio/LICENSES.md) lists all 17 packaged files. From the repository root, run `python3 tools/audio/skyline.py` with NumPy, SciPy and ffmpeg to generate the score and 12 effects. Run `node tools/audio/chirp.cjs` with ffmpeg to rebuild the bird call. The three earlier star chimes remain separate.

## Source inventory

| New files | Purpose |
| --- | --- |
| `src/atlas/GameReactionManager.ts` | Event policy, milestones, streaks, run clock, result summary and achievement conditions |
| `src/atlas/Bird.tsx`, `src/atlas/Home.tsx`, `src/atlas/Play.tsx` | Gesture recognition and layout on Home and the tool row |
| `android/app/src/main/java/com/arrowescape/BirdSurface.kt`, `tools/bird/` | Texture lifecycle, geometry, lighting and animation |
| `tools/audio/chirp.cjs` | Generate `android/app/src/main/res/raw/chirp.m4a` |
| `android/app/src/main/res/drawable-nodpi/arrow_mark.webp` | Bird-and-maze artwork for the adaptive and legacy launcher icons |
| `src/atlas/ReactionView.tsx` | Illustrated fallback, feedback, intro and finale components |
| `android/app/src/main/java/com/arrowescape/BoardEffects.kt` | Reusable native stars and glow |
| `tools/audio/skyline.py` | Score and effect synthesis |
| `android/app/src/main/res/raw/` | New combo_three, combo_five, combo_eight, combo_ten, combo_fifteen, glint, halfway and reward M4A files |
| `__tests__/gameReactions.test.ts` | Progress crossings, priority, timing, achievements, mistakes and resumes |
| `tools/REACTIONS.md` | Behavior and maintenance notes |

| Updated files | Purpose |
| --- | --- |
| `src/atlas/Session.ts`, `Controls.tsx`, `Play.tsx`, `Panels.tsx` | Game events, native scene, settings and results |
| `android/app/src/main/java/com/arrowescape/ArrowSurface.kt` | Path drawing, move feedback and native completion signal |
| `src/components/StarRow.tsx`, `Confetti.tsx` | Reusable animation cleanup and sound control |
| `src/audio/AudioService.ts`, `android/app/src/main/res/raw/` | Audio settings, lifecycle, mixing and replacement ambient_loop, arrow_move, arrow_blocked, ui_click and level_complete M4A recordings |
| `__tests__/atlasSession.test.ts`, `tools/androidSmoke.py` | Live session tests, Android input and result checks |
| `android/app/build.gradle`, `.github/workflows/build-apk.yml` | Version code 8, Android assembly, artifact and device checks |
| `README.md`, `tools/CAMPAIGN_4000.md`, `PROGRESS.md` | Build instructions, renderer notes and evidence |

## Verification

Run `npm run verify` in the repository. The device workflow installs the signed test APK, uses UI Automator and an independent solver to tap real arrows, records screenshots, exercises sound and companion switches, checks sequential unlocks and restores the saved level and player identity. The workflow switches to 720 × 1440 and checks 25 consecutive exits on the level 6 heart. The 3.2 build evidence retains the earlier crown run. Its graphics report measures the emulator. [Build results and limitations](../PROGRESS.md) include frame timing and package verification. Test audio balance, haptic strength, frame pacing and actual ad playback on a physical phone before publishing.
