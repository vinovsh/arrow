# Arrow Escape · development checkpoint

## 3.0.0 · Android validation in progress

The active campaign on main is in `src/atlas`. It uses the approved 4,000 layouts. The TypeScript engine audit passed 80,000 solves and 4,110,142 taps. Run `npm run levels:validate` to repeat it. Check the latest Android workflow for the signed package and emulator results before sharing it. The older campaign below is retained as history.

## 2.0.0 test build

- Source branch is `main`. The game changes are in `b00c5125210ea5093ff31cbb3eabc172ceb7a6b2`. The campaign is in `7d4d54eb14ca96ba86c4cc1dd3f85520f2ddd678`.
- [Android assembly and signature verification](https://github.com/vinovsh/arrow/actions/runs/50660694114/job/156322572667) passed. The artifact `ArrowEscape-Android-test` contains `ArrowEscape-2.0.0-test.apk` (67,016,063 bytes). Its SHA-256 is `66ed5e0f0301108e0adbd91263efc1c5cde3b4611597094404aadbab20c5aba6`.
- The first emulator setup timed out before installation. After the workflow set the virtual device directory explicitly, the [Android 14 retest](https://github.com/vinovsh/arrow/actions/runs/50663079186/job/156329995878) passed with the same APK checksum. The emulator installed and opened the game, removed the first arrow, completed level 1 and advanced to level 2. The retest's `Android-UI-check` artifact includes screenshots of all four states.
- 500 boards are complete. The campaign contains 10,812 arrows, 20 chapter finales, and 100 optional gold goals. Validation passed 10,000 random legal solves. All 185 Jest tests passed on the game commit.
- The sampling audit checked 140,556 frames of path geometry. The board can be played with the default light colors or the optional Midnight board.
- The test package uses sample rewarded ads and the existing development signing key. Keep private production IDs and release signing credentials out of source control.

## Resuming work

Check the latest main commit against the game revision above before reusing the APK. The [README](README.md) covers rebuilding, validation, save migration and ad configuration. Preserve the original save key. Remaining device checks include measuring touch response and frame pacing on physical phones and verifying both rewarded placements with test ads on a device with Google Play services.
