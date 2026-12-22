# Arrow Escape · development checkpoint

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
