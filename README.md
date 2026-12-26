# Arrow Escape · Android 3.5.0

Arrow Escape is a React Native puzzle with 4,000 fixed boards and 463,091 arrows. Tap anywhere along an arrow to send it out head first. The tail follows the bends. Remove the arrows blocking its exit lane first.

The [3.5.0 test build](PROGRESS.md#android-350-test-build) adds a 3D bird on Home and in every level, a new chirp and a matching launcher icon. Install it over the 3.4.0 test build to keep saved progress. It uses sample ads and the project's test signing key.

## Play

- The splash leads to Home. Continue resumes an unfinished puzzle or opens the next uncleared level. Tap the name at the top left to edit your profile. The initial name is SkyDash. Choose one of eight built-in avatars and enter a name or use the dice. Save Profile updates Home and your leaderboard entry. The game does not ask for a photo or access to device storage.
- Tap the blue bird on Home or beside the hint button to make it chirp and hop. Double-tap for a spin or hold for a curious look. The bird reacts to moves, streaks and wins on both board themes. Its gestures never spend a heart, hint or move. Turn off Mascot reactions to hide the game companion and keep a still illustration on Home.
- You get three hearts from level 1. A blocked move costs one heart. Empty space, exact ties and pinches are free.
- Hold any arrow or tap the ruler and then an arrow to see its route. A red ring marks the first obstacle. Tap the bulb for a suggested exit. Levels 1–10 start with three free hints each. Levels 11–4,000 start with one each. Reopening a saved board restores the remaining hints. Restarting starts a new attempt with the original allowance.
- Tap the magnifier or pinch to zoom, drag to pan and tap Fit to restore the full board. Settings controls game sounds, music, celebration sounds, haptics, the companion, animations and the Midnight board. Restart clears only the current attempt.
- Use the back chevron to return Home. Tap the level title or bottom grid to open Levels. Each numbered tile has three star slots. Clear a level to unlock the next one. Any star rating qualifies. Replay a completed level to improve your best stars and points.
- Browse eight sets of 500 levels in groups of 25. A locked level stays unavailable from the search field, grid and in-game arrows. The blue button takes you to the current level from any page.
- Level 1 teaches the rules with four arrows. The first two exits are highlighted for free. Find the third clear path and tap the final arrow to unlock Level 2. Try the heart at 6 (72), castle at 25 (102), robot at 501 (89) and crown at 4,000 (240). Every board starts with one or two possible moves. Every 25th board has exactly one.
- The completion panel shows time, moves, longest streak, stars, earned badges, arrows, hearts and hints used. Home and Settings open the local leaderboard. It compares your best scores with simulated rivals. Tap the portrait there to change your profile. No account is required.

Version 3.5 keeps all 3.4 puzzles, attempts, scores and profiles. Upgrading from 3.1 through 3.3 keeps scores, stars, completed boards, profiles and settings. An unfinished Level 1 starts over in the new tutorial. The other 3,999 layouts and their attempt IDs are unchanged. Previously solved boards remain replayable. Earlier unfinished attempts on locked boards resume when you reach them in sequence. An older attempt shows only the time measured since upgrade. Version 3.0 used different paths, so its unfinished puzzles start fresh.

## Run and test

Use Node 24, JDK 17 and the SDK versions in `android/build.gradle`. Install locked dependencies with `npm ci`. Start Metro with `npm start`, then run `npm run android` from another terminal. Rebuild the Android application after changes to Kotlin, the bird mesh, its shaders or the launcher icon. Gradle builds the companion assets with Node. The APK works without a separate model download.

| Command | What it checks |
| --- | --- |
| `npm run typecheck` | React Native, tests and tools |
| `npm test -- --runInBand` | Puzzle rules, hit testing, progress, ads, bird gestures and Android/npm version consistency |
| `npm run levels:validate` | Tutorial layout, levels 2–4,000 checksum, bounds, duplicates, opening choices, dependency depth, hint legality, 80,000 solves and 6,412,871 path taps |
| `npm run lint -- --quiet` | Lint errors |
| `npm run verify` | All of the above |
| `python3 tools/androidSmoke.py` | Signed APK on a freshly installed, unlocked Android emulator with the game open and adb connected |

## Build a standalone test APK

The application ID is `com.arrowescape`. Version 3.5.0 uses version code 8. The following command builds an installable APK with JavaScript bundled and Google's sample Android rewarded unit.

```sh
cd android
chmod +x gradlew
./gradlew assembleRelease --no-daemon --max-workers=2 -PreactNativeArchitectures=armeabi-v7a,arm64-v8a,x86_64 -PsampleAds=true
```

The output is `android/app/build/outputs/apk/release/app-release.apk`. The test build uses the project's existing debug signing key. Use a private release signing configuration for store distribution.

For a new release, update `versionName` and increment `versionCode` in `android/app/build.gradle`. Run `npm version <version> --no-git-tag-version` from the repository root with the same version name. Update the APK filename and manifest checks in `.github/workflows/build-apk.yml` and the sample ad test in `tools/androidSmoke.py`. Record the signed APK checksum and test results in [PROGRESS.md](PROGRESS.md).

On GitHub, checks run on pushes to main. A commit message containing `[apk]` or a manual launch of **Arrow Escape Android** also builds the APK, verifies the signature, manifest, bundle and native libraries, and runs the Android smoke test. The downloadable artifact is **ArrowEscape-Android-test**. A separate **Android-UI-check** artifact contains emulator evidence.

To retest an existing APK after changing the emulator setup, start the commit subject with `[device RUN_ID]`. Replace `RUN_ID` with the numeric ID of the 3.5.0 build run. The test script and APK must target the same app version. The device job downloads that run's APK while the checks use the current source. Compare the SHA-256 values in the assembly and device logs to confirm that the binary matches.

For a short animation check, use `[device RUN_ID] [bird-check]`. The emulator records ten frames per gesture, checks the renderer and confirms that tapping the level bird leaves the tutorial state intact. Review the PNG sequences under **Android-UI-check**.

To exercise the sample ad unit, use `[device RUN_ID] [sample-rewards]` as the commit prefix. This separate Android 14 run uses Google APIs, checks the APK for the sample unit, tests the heart offer twice on Level 1, plays through Level 10, checks the Level 11 allowance and tests the hint offer twice. The log reports actual rewards separately from unavailable ads. The default device run never requests a video.

## Rewarded ads

Google Mobile Ads is exposed through the existing Kotlin module and `src/ads/AdService.ts`. Two optional placements use the same rewarded unit on every level. Both offers can recur during the same attempt.

| Placement | Earned benefit | Free alternative |
| --- | --- | --- |
| Zero hearts | Continue the current puzzle with one heart | Restart the level |
| Tap the bulb with zero hints | Add two hints without spending either one | Keep playing or inspect routes |

The game grants a reward only after the SDK reports an earned reward and the ad closes. Early dismissal and load failures leave the offer available to retry. Neither action grants a reward. The game never triggers an interstitial during play or between levels. There are no banner ads over the puzzle.

Debug builds and builds with `-PsampleAds=true` use test IDs. To configure a production build, omit that flag, use a private signing key, configure consent messages in AdMob and provide both Gradle properties outside the repository.

```properties
ADMOB_APP_ID=ca-app-pub-YOUR_PUBLISHER_ID~YOUR_APP_ID
ADMOB_REWARDED_AD_UNIT_ID=ca-app-pub-YOUR_PUBLISHER_ID/YOUR_REWARDED_UNIT_ID
```

Production requests go through the UMP consent flow. An empty rewarded ID returns an unavailable result. Settings includes ad privacy choices. The development build earns no ad revenue.

## Technical documentation

- [Reactions, achievements, audio and source inventory](tools/REACTIONS.md)
- [Native surface, campaign format, save data and test procedure](tools/CAMPAIGN_4000.md)
- [Build checkpoint and verification evidence](PROGRESS.md)
- [DM Sans license](android/app/src/main/assets/fonts/DM-Sans-OFL.txt), [artwork credits](assets/art/LICENSES.md) and [audio inventory](assets/audio/LICENSES.md)

The previous 500-board campaign and its tests remain as historical fixtures. The Android entry point uses `src/atlas`. Commands prefixed with `legacy:` apply only to the earlier campaign.
