# Arrow Escape 3.2 · campaign and Android renderer

## Data contract

The playable data is in `src/atlas/boards/`. Twenty JSON files hold 200 boards each. IDs are one-based. Each row is `[width, height, tier, outline, code]`. Tiers 0 through 3 are Normal, Hard, Expert and Master. A dot separates paths. The first two characters encode the tail x and y as character codes minus 65. Coordinates can exceed 25, so preserve punctuation and escaped backslashes in JSON. The remaining R, L, D and U characters are unit steps from the tail to the head. The final step sets the direction of escape.

The campaign is the “More arrows” array in `Arrow-Escape-4000-More-Arrows.html` (script ID `levels`). The comparison array `original` is excluded from the game. The app loads 463,123 arrows in 124 shapes. The SHA-256 of the compact JSON array is `3145b6b943d688c42c9c6e79c6b94e54ed8fed939980087940b0886ae7d785e1`. The hash of the full preview HTML is `114cc39ae3a477bb7b1256da4d3d64ff0edc563baaa8ac4fa47dc82fc8686d5f`. If artwork or board definitions change in a future campaign, validate the new data separately and migrate attempt IDs before changing the stored reference.

The Android entry point in `src/app/App.tsx` connects `Session` once and subscribes to its snapshots. The explicit imports in `catalog.ts` let Metro include all ranges in the Hermes bundle. Opening a page draws 25 previews. The game decodes collision geometry only for the active board. No remote level service or runtime generator is involved.

## Input and movement

See [reactions and presentation](REACTIONS.md) for opening animations, feedback, sound and result timing.

1. `ArrowSurface.kt` converts touch coordinates into grid units. It handles 1–6× zoom around the pinch midpoint, leaves extra padding for edge taps and cancels taps on drag or pinch. Holding for 420 ms sends a route inspection. A session number rejects events from earlier attempts. The magnifier targets a 25 dp grid spacing, subject to the zoom limits. It centers on an inspected arrow or a hint. A hint recenters an already zoomed view at the same scale.
2. `engine.ts` projects the tap onto nearby segments. Distance tolerance varies between 0.46 and 0.73 grid units with zoom. An exact tie is a miss. The first occupied cell along a head’s ray is the collision distance. Cells outside an outline count as empty until the rectangular board edge.
3. The session commits the move before storage, sound and animation finish. This makes the next move immediately eligible. A blocked path springs back over 270–435 ms. Repeated taps on the same blocker during that interval do not cost more hearts.
4. The React Native view manager transfers a single scene string on a state change. The Android view batches the stationary bodies, tips and cleared dots. It reuses those paths when only the viewport or preferences change. It advances each moving tail by arc length around the original bends and extends its head toward the viewport edge. The travel duration is clamped to 335–650 ms. It requests drawing frames only while something moves. Turning off animations skips flights, bounces and confetti.
5. Hints rank each legal exit by the number of available moves after its removal and use path length to break ties. The ruler and long press inspect a route without using hints.

The board is an Android native canvas registered by `RewardedAdsPackage`. The React Native controls, custom dialogs and progress logic live in `src/atlas`. Rebuild the Android binary after editing the view manager. The earlier React Native SVG campaign remains available for regression tests under `src/game` and `src/screens`.

## Progress and rewards

The AsyncStorage prefix is `arrow-escape/atlas/v1/`. The `settings` key holds the last selected ID and preferences for animation, the mascot and celebration sounds. The `scores` key holds per-board bests. A separate `attempt/dense/<id>` key stores the ordered exits, hearts, hints used, highlighted path, last collision earned continuation and optional reaction statistics. Reopening a level validates its moves in order. A corrupt attempt falls back to an intact starting board. Restart, failure or completion clears the pending attempt. An earned continuation saves the restored attempt immediately.

The previous `arrow-escape/flight/v3` and `arrow-escape/save/v1` keys retain their own level history. Sound, music, haptics, Midnight board and historical points are read through the existing SaveStore. Version 3.1 preserves 3.0 checkmarks, scores, preferences and the selected level. The old `attempt/<id>` keys stay untouched. Their move histories cannot safely apply to the new paths. All 4,000 levels remain selectable. The local standings use the previous lifetime score plus the sum of the new campaign bests. A clear awards ten points per arrow, 25 per remaining heart, 50 for using no hints and 100 for keeping all three hearts.

Starting at level 6, the player can opt into a rewarded ad for one more hint after two free hints or a heart after losing the last one. Each benefit is limited to once per attempt. The existing Kotlin bridge settles the reward after dismissal using the SDK earned callback. Ad failure leaves the free choices available. The test APK uses Google sample IDs. Test both placements and consent on a Play-enabled device before store distribution.

## Verification

Run `npm run levels:validate` on Node 24. It checks the actual pack loaders and game engine, compares all layouts across eight rotations and reflections, validates every cell and segment midpoint, and solves each puzzle in 20 randomized legal orders. A board passes if it has one or two opening moves, a dependency depth of at least half its arrow count and a complete solution. Exactly 3,199 levels have a single opening, including all 160 milestones at multiples of 25. Depth counts rounds of removing all currently available paths at once.

The signed APK smoke test uses Android 14 and a separate Python ray solver. It obtains the native board bounds through UI Automator, taps actual coordinates and records screenshots and accessibility trees in the Android-UI-check artifact. It verifies initial hearts, collision, ruler, long press, hint use, the full first puzzle, advancement, settings, level search, both optional reward prompts, retry, magnifying, panning and fitting the 240-arrow finale, restoring progress on two boards after process death, Midnight board and restart. It leaves the ad prompts without requesting a video.

During the first solve the test resets Android frame statistics and captures `dumpsys gfxinfo com.arrowescape framestats` in `rapid-exits.txt`. Review this file along with the screenshots and `launch.log`. The Android 14 emulator uses SwiftShader, which renders graphics in software. Frame deadlines in this environment include emulation and buffer waits. Physical display latency, frame pacing on a phone and actual rewarded video playback require separate device checks.
