# Arrow Escape · Android 2.0

A 2D path puzzle built with React Native CLI and TypeScript. Tap any part of an arrow to send it out in the direction of its head. Its tail follows the bends. Clear the arrows crossing its exit lane first.

![Twelve campaign layouts drawn by the game geometry code](tools/out/campaign-500-overview.svg)

## Player guide

- Levels 1–5 are free practice. From level 6 onward a blocked move costs a heart. A miss, an exact tie between two paths and a pinch do not cost a heart.
- Each exit frees its lane immediately. A green dot identifies an arrow opened by the last move. Tap it next to extend a chain. Each link adds 10, 20, 30, 40, then 50 points per link. There is no time limit.
- Every fifth puzzle has one optional gold arrow. Free it within the displayed number of successful moves for 150 points. You can still finish the level if the bonus expires. Chapter finales give the exact minimum number of moves for gold.
- Three free hints are available per attempt with an eight-second cooldown. A hint points along an open exit. During an active gold challenge it prioritizes a needed blocker. A hint caps the result at two stars.
- Pinch to zoom, drag to pan and tap Fit to reset the view. Restart clears the current attempt. Continue goes directly to the next puzzle. The standings are available from Home.
- Settings → Midnight board changes the puzzle surface and the arrow colors. The default white board retains the blue menu theme.

The 500 redesigned boards are packaged locally. No login, network or ad view is required to solve a puzzle.

## Run and test

Use Node 24 for the level tools, JDK 17 and the Android SDK versions in `android/build.gradle`. Install the locked dependencies once.

```sh
npm ci
npm start
```

In a second terminal run `npm run android`. For a full automated check use `npm run verify`.

| Command | Coverage |
| --- | --- |
| `npm run typecheck` | App, tests and build-time tools |
| `npm test -- --runInBand` | Engine, input, score, rewards, UI, migration and playback tests |
| `npm run levels:generate` | Rebuild all 20 JSON packs and the campaign report using deterministic seeds |
| `npm run levels:validate` | Opening chapter parity, geometry, unique layouts, solvability, 10,000 random solves, hit tests, gold budgets and sampled motion |
| `npm run levels:curve` | Print the full campaign report |
| `npm run levels:contactsheet` | Refresh the 12-board review sheet above |

## Build a standalone test APK

The application ID is `com.arrowescape`. Version 2.0.0 uses version code 2. The following command builds an installable APK with JavaScript bundled and Google's sample Android rewarded unit.

```sh
cd android
chmod +x gradlew
./gradlew assembleRelease --no-daemon --max-workers=2 -PreactNativeArchitectures=armeabi-v7a,arm64-v8a,x86_64 -PsampleAds=true
```

The output is `android/app/build/outputs/apk/release/app-release.apk`. The test build uses the project's existing debug signing key. Use a private release signing configuration for store distribution.

On GitHub, checks run on pushes to main. A commit message containing `[apk]` or a manual launch of **Arrow Escape Android** also builds the APK, verifies the signature, manifest, bundle and native libraries, and runs the Android smoke test. The downloadable artifact is **ArrowEscape-Android-test**. A separate **Android-UI-check** artifact contains emulator evidence.

To retest an existing APK after changing the emulator setup, start the commit subject with `[device RUN_ID]`. Replace `RUN_ID` with the numeric ID of the build run, for example `[device 50660694114]`. The device job downloads that run's APK while the checks use the current source. Compare the SHA-256 values in the assembly and device logs to confirm that the binary matches.

## Rewarded ads

Google Mobile Ads is exposed through the existing Kotlin module and `src/ads/AdService.ts`. Two optional placements use the same rewarded unit from level 6.

| Placement | Earned benefit | Free alternative |
| --- | --- | --- |
| Zero hearts | Continue the current puzzle with one heart | Restart the level |
| After the three free hints | Reveal one extra hint, once per attempt | Keep playing |

The game grants a reward only after the SDK reports an earned reward and the ad closes. Early dismissal and load failures give no reward. The game never triggers an interstitial during play or between levels. There are no banner ads over the puzzle.

Debug builds and builds with `-PsampleAds=true` use test IDs. To configure a production build, omit that flag, use a private signing key, configure consent messages in AdMob and provide both Gradle properties outside the repository.

```properties
ADMOB_APP_ID=ca-app-pub-YOUR_PUBLISHER_ID~YOUR_APP_ID
ADMOB_REWARDED_AD_UNIT_ID=ca-app-pub-YOUR_PUBLISHER_ID/YOUR_REWARDED_UNIT_ID
```

Production requests go through the UMP consent flow. An empty rewarded ID returns an unavailable result. Settings includes ad privacy choices. The development build earns no ad revenue.

## Engineering notes

| Area | Implementation |
| --- | --- |
| Tap handling | `BoardViewport.tsx` forwards the finger-release timestamp with the transformed coordinates in one JS call. `HitTester.ts` searches a local row of nearby segments, checks distance and ignores exact ties. |
| Motion | `src/config/arrowMotion.ts` defines 220–380 ms glides. `arrowGeometry.ts` removes redundant straight points and rounds corners. `EscapingArrow.tsx` advances from the release time on the UI thread and limits its drawing surface to the visible exit. |
| Rules | `FlightChallenge.ts` indexes all blockers and their dependents at entry. On a successful move, only dependents of the exiting arrow need to be checked for new links. The transitive prerequisite count plus one gives the minimum move count for gold. |
| Rendering | Static arrows have no idle animation subscriptions. The scene only animates moving pieces. Restart invalidates old completion callbacks and clears scheduled effects. |
| Saves | Campaign 3 writes to `arrow-escape/flight/v3`. On first load it reads the old `arrow-escape/save/v1` when needed. The original data stays intact. Campaign 2 settings, lifetime points and earned level access carry over. New board scores, times, stars and the opening tutorial start fresh. Prior unlocked levels remain selectable from Levels. |
| Validation | `tools/validateMotion.ts` replays one complete solve per board. It checks every active arrow head, new links, all 100 optional gold objectives, start geometry and final tail position. The sampled geometry test does not measure frame rate or physical touch latency. |

[Campaign generation](tools/CAMPAIGN_500.md) · [Build checkpoint](PROGRESS.md) · [Artwork credits](assets/art/LICENSES.md)
