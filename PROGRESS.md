# Arrow Escape · development checkpoint

## Android 3.5.0 test build

The [signed build](https://github.com/vinovsh/arrow/actions/runs/51288132495/job/158432198273) from [revision 07dbd20d](https://github.com/vinovsh/arrow/commit/07dbd20d39bad49ba44cc88d0f161c8e1e3a7569) adds the interactive 3D bird, its chirp and the bird-and-maze launcher icon. Install over the 3.4.0 test build to keep saved games, scores, settings and profiles.

| Build detail | Verified value |
| --- | --- |
| APK | `ArrowEscape-3.5.0-test.apk` · 63,638,159 bytes |
| SHA-256 | `48073a889c776444fe5739f4c62a750153568ecd2b501984e096cfa8fc33152a` |
| Android | `com.arrowescape` · version code 8 · arm64-v8a, armeabi-v7a and x86_64 |
| Signing and ads | Same test certificate as 3.4.0, APK signature scheme v2 and Google sample rewarded ads |

The APK contains all 4,000 boards, 463,091 arrows, the 3D bird and its shaders, the launcher artwork and [17 audio files](assets/audio/LICENSES.md).

- The [build checks](https://github.com/vinovsh/arrow/actions/runs/51288132495/job/158432197743) passed TypeScript, lint and 233 tests in 25 suites at the build revision. The level audit covered 80,000 randomized solves and 6,412,871 tap checks.
- The [Android 14 emulator](https://github.com/vinovsh/arrow/actions/runs/51288132495/job/158441294473) cleared five boards, checked both themes, restored a saved game and profile after restart, and registered 25 consecutive exits on a compact screen without accidental collisions.
- The [gesture test](https://github.com/vinovsh/arrow/actions/runs/51292386409/job/158446660584) used the same APK and exercised single taps, double taps and holds. Tapping the level bird left four arrows, three hearts, three hints and the tutorial prompt unchanged. The emulator screenshots missed the middle of the spin. A separate render of the packaged mesh and shaders checked the turn and found no clipping across 1,220 sampled poses.

The software emulator reported a 200 ms median frame time during the Level 2 rapid solve. Before publishing, check performance, audio, haptics and rewarded video playback on a physical phone. See the [build instructions](README.md#build-a-standalone-test-apk) for release signing and the [ad settings](README.md#rewarded-ads) for production configuration.

## Android 3.4.0 test build

[Revision 1ae061b4](https://github.com/vinovsh/arrow/commit/1ae061b41c6d3b64526a28a840a481a59e8bb9c0) produced the [signed APK](https://github.com/vinovsh/arrow/actions/runs/51143039136/job/157943537262). `ArrowEscape-3.4.0-test.apk` is 63,183,352 bytes with SHA-256 `2d94df80187eb121bdb3c90d02d9e80189ab8e62948be23a5db68ed1d2093c33`. Version code 7 uses the same certificate as 3.3 and Google's sample rewarded ad unit. Both emulator runs verified this hash. Subsequent changes cover tests and documentation only.

- Level 1 now teaches four arrows with two free guided moves. Its previous unfinished attempt starts over. Earlier wins, stars, profile and scores stay intact. The package contains the new tutorial, all 3,999 unchanged follow-up boards, both art sheets and the 13 recordings introduced in 3.2. The leaderboard no longer displays the connection label.
- Each attempt starts with three hints on levels 1–10 and one after that. Empty hints or hearts can repeatedly earn two hints or one heart respectively. The player chooses when to use earned hints. See [saves and rewards](tools/CAMPAIGN_4000.md) and [reaction rules](tools/REACTIONS.md).
- [TypeScript, lint and 232 tests in 25 suites](https://github.com/vinovsh/arrow/actions/runs/51143039136/job/157943537495) passed alongside 80,000 randomized solves and 6,412,871 path checks. A separate session simulation cleared all 4,000 levels with 40 reloads. Testing 135 simulated ad requests covered retries, errors, double taps, early dismissal and resumed attempts.
- The [Android 14 gameplay test](https://github.com/vinovsh/arrow/actions/runs/51143039136/job/157951221222) checked the tutorial, profile, standings, sequential unlocks, repeat prompts, settings, restart, saved state and 25 consecutive compact-screen exits. The [Google APIs emulator](https://github.com/vinovsh/arrow/actions/runs/51145415364/job/157951715372) earned one heart twice in the same Level 1 attempt, played through Level 10, verified the drop from three hints to one and earned two hints twice in Level 11.
- The software-rendered Level 2 rapid solve reported a 300 ms median frame time. Check performance on physical devices and verify production signing, consent and ad configuration before release.

## Android 3.3.0 test build

[Revision dc1ef38d](https://github.com/vinovsh/arrow/commit/dc1ef38da6328546eff03e72d2128b9e6ba1bfb9) produced the [signed APK](https://github.com/vinovsh/arrow/actions/runs/51077255753/job/157712807268). The Android 14 test used the same `ArrowEscape-3.3.0-test.apk` (63,182,204 bytes, SHA-256 `0496c987e81d594a2e4538d0a059f8bc35297bb6efdaddddff5791ae356b392b`). Version code 6 uses the 3.2 test certificate and sample rewarded ads. Install over 3.2 to keep local progress.

- The new splash leads to Home. Tap SkyDash to edit the default name and choose from eight included avatars. Home and the offline leaderboard use the saved profile. The APK has no camera or photo library permissions.
- Level tiles show stars and locks without puzzle previews. Finishing a board unlocks the next one. All 4,000 packaged layouts and 13 audio files matched the approved content. See [campaign notes](tools/CAMPAIGN_4000.md) for migration and replay behavior.
- [Checks](https://github.com/vinovsh/arrow/actions/runs/51080514563/job/157724125600) passed TypeScript, lint, 230 tests across 25 suites, 80,000 randomized solves and 6,413,309 tap checks.
- The [Android 14 run](https://github.com/vinovsh/arrow/actions/runs/51080514563/job/157724127208) saved Orbit with the Dragon avatar, checked the ranking and blocked skips, cleared five boards, verified stars and restored the profile and level 6 after a cold restart. At 720 × 1440, 25 rapid exits registered without unintended collisions.
- SwiftShader disconnected during screen capture. The repeat run passed with Mesa Lavapipe. Its first rapid solve had a 200 ms median frame time under software rendering. Verify frame pacing, audio, haptics and rewarded ad playback on physical hardware before release.

## Android 3.2.0 test build

[Revision fd5be557](https://github.com/vinovsh/arrow/commit/fd5be5573117f888a653640f765208e7efd1c643) and the [successful build, checks and Android 14 run](https://github.com/vinovsh/arrow/actions/runs/51027354256) produced `ArrowEscape-3.2.0-test.apk` (67,349,916 bytes, SHA-256 `e5cf4ac9dbae9268d1a97a329e6b64a46587d2e0ae57519561e6643df31b957c`). Version code 5 uses the 3.1 test signing certificate, sample ads and the same three ABIs. Keep the existing install for in-place updates.

- Verified all 4,000 approved board strings in the Hermes bundle and matched all 13 new audio files to the packaged recordings. No board data, movement rules, point formula or gameplay dependency changed.
- TypeScript, lint, 219 tests in 23 suites, 80,000 randomized solves and 6,413,309 hit checks passed. A separate full-campaign simulation verified 24,000 milestone crossings, rejected 463,123 duplicate submissions and checked 1,334 collisions.
- [Emulator tests](https://github.com/vinovsh/arrow/actions/runs/51027354256/job/157552031265) covered the drawing entrance, collisions, ruler, hint, streaks, completion, time, moves, stars, settings, both ad prompts, retry, zoom, foreground, process restart, Midnight mode and restarting an attempt. At 720 × 1440 the restored crown accepted all 24 additional rapid exits, reaching a streak of 25 with 215 arrows and all three hearts left.
- The two-core 2 GB SwiftShader emulator recorded 165 late frames out of 171 on the first rapid solve (113 ms median) and 62 out of 76 on the compact crown (85 ms median). The earlier run before caching reported 109 ms on the first solve. These samples do not establish a speedup. Confirm frame pacing, sound balance, haptic strength and live ad playback on physical hardware before a store release.

See [event rules and changed files](tools/REACTIONS.md) and [campaign notes](tools/CAMPAIGN_4000.md). The application code is at the build revision above. Later documentation commits do not need a new APK.

## Android 3.1.0 test build

[Revision e6c4b966](https://github.com/vinovsh/arrow/commit/e6c4b9664dafd5259a2d87fa90f417979b23b8e7) includes the 4,000 approved “More arrows” layouts. The [Android build and checks](https://github.com/vinovsh/arrow/actions/runs/50992064709) passed after retrying a rate-limited Maven dependency download. `ArrowEscape-3.1.0-test.apk` is 67,320,056 bytes. Its SHA-256 is `60e5c7bf8101d324b2f56f501fdebda6f4ea4404ef68931b54870ab3eb34b11a`.

- Android verified the signature and manifest for `com.arrowescape` version code 4. This APK uses the same development certificate as 3.0.0, sample rewarded ads and three ABIs (arm64-v8a, armeabi-v7a and x86_64).
- Found all 4,000 approved layouts in the Hermes bundle. The campaign has 463,123 arrows across 124 shapes. The preview and app agreed on 8,000 hints and 463,123 sampled taps.
- TypeScript, lint, 198 Jest tests, 80,000 randomized solves and 6,413,309 path taps passed. The upgrade keeps best scores, completed levels and settings. The new `attempt/dense/` keys isolate unfinished puzzles from the 3.0 layouts.
- [Android 14 device test](https://github.com/vinovsh/arrow/actions/runs/50992064709/job/157433673056) cleared level 1 and checked hints, collisions, route inspection, both optional ad prompts, search, retry, zoom and pan on level 4,000, process restart, two saved attempts and Midnight mode. The finale resumed with 239 arrows after clearing its first path.
- The SwiftShader emulator reported 88 late frames out of 92 during the rapid solve, with a median of 105 ms. The trace includes substantial waits around rendering and buffer swaps. Check frame pacing on physical devices and test ad playback before distribution.

The [campaign notes](tools/CAMPAIGN_4000.md) contain the exact preview checksums, save keys and touch behavior. The [README](README.md) covers rebuilding the signed test APK.

## Android 3.0.0 test build

The app and validated Android test build are from [main revision 7bb87bd0](https://github.com/vinovsh/arrow/commit/7bb87bd0019e51efb1a44e082a3474f4981ebae6). The APK is `ArrowEscape-3.0.0-test.apk` (66,514,268 bytes). Its SHA-256 is `ad53168ab5abac6c707d916ef62e7652a224ebead379feb842dadeacc5d825fa`.

| Check | Result |
| --- | --- |
| [Build and signing](https://github.com/vinovsh/arrow/actions/runs/50828018701/job/156867655805) | Version code 3, application ID `com.arrowescape`, packaged for arm64-v8a, armeabi-v7a and x86_64. The signer matches the 2.0.0 test build. |
| [Automated checks](https://github.com/vinovsh/arrow/actions/runs/50828018701/job/156867655008) | TypeScript and lint passed. All 196 Jest tests passed. The level audit passed 80,000 solves and 4,110,142 path taps. |
| Campaign | Found all 4,000 encoded board layouts in the packaged Hermes bundle. The campaign contains 124 outlines and 251,560 arrows. |
| [Signed app on Android 14](https://github.com/vinovsh/arrow/actions/runs/50831056082/job/156878082567) | Verified a collision, free path inspection, hint use, clearing level 1, level 2, search, optional reward prompts, retry, level 4,000, saved progress after process death, Midnight board and restart. |

The first run of the expanded smoke test selected the “Restart this level?” heading by substring. [The corrected test](https://github.com/vinovsh/arrow/commit/124c4975cfdc1f8c5462a0a088881b3946495b44) prefers exact matches. The successful retest used the identical APK checksum above.

### Performance on the emulator

The rapid-clear sample on the Android 14 SwiftShader emulator recorded 37 late frames out of 44, a median of 85 ms and a 95th percentile of 129 ms. All taps in the solve were accepted. The raw frame trace shows substantial waits around rendering and buffer swaps. These measurements cover a short run on a software GPU. Verify responsiveness on physical hardware before making a frame-rate claim.

### Resuming work on 3.0

The active campaign lives in `src/atlas`. The native renderer is `android/app/src/main/java/com/arrowescape/ArrowSurface.kt`. The [README](README.md) and [campaign notes](tools/CAMPAIGN_4000.md) cover rebuilding, saved progress, ad configuration and test procedures. On a later checkout compare the current branch with the app revision above before reusing its APK. Preserve the 4,000-board order and the separate attempt keys.

The Android-UI-check artifact contains screenshots, UI Automator output, the launch log and rendering statistics for the emulator. Physical touch latency, frame pacing on production phones and actual video ad playback remain device checks. The package uses the development signing key and sample rewarded units. Production signing and publisher configuration remain separate.

## 2.0.0 test build

- Source branch is `main`. The game changes are in `b00c5125210ea5093ff31cbb3eabc172ceb7a6b2`. The campaign is in `7d4d54eb14ca96ba86c4cc1dd3f85520f2ddd678`.
- [Android assembly and signature verification](https://github.com/vinovsh/arrow/actions/runs/50660694114/job/156322572667) passed. The artifact `ArrowEscape-Android-test` contains `ArrowEscape-2.0.0-test.apk` (67,016,063 bytes). Its SHA-256 is `66ed5e0f0301108e0adbd91263efc1c5cde3b4611597094404aadbab20c5aba6`.
- The first emulator setup timed out before installation. After the workflow set the virtual device directory explicitly, the [Android 14 retest](https://github.com/vinovsh/arrow/actions/runs/50663079186/job/156329995878) passed with the same APK checksum. The emulator installed and opened the game, removed the first arrow, completed level 1 and advanced to level 2. The retest's `Android-UI-check` artifact includes screenshots of all four states.
- 500 boards are complete. The campaign contains 10,812 arrows, 20 chapter finales, and 100 optional gold goals. Validation passed 10,000 random legal solves. All 185 Jest tests passed on the game commit.
- The sampling audit checked 140,556 frames of path geometry. The board can be played with the default light colors or the optional Midnight board.
- The test package uses sample rewarded ads and the existing development signing key. Keep private production IDs and release signing credentials out of source control.
