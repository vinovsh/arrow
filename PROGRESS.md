# Arrow Escape · development checkpoint

## 2.0.0 test build

- Source branch is `main`. The game changes are in `b00c5125210ea5093ff31cbb3eabc172ceb7a6b2`. The campaign is in `7d4d54eb14ca96ba86c4cc1dd3f85520f2ddd678`.
- [Android build and checks](https://github.com/vinovsh/arrow/actions/runs/50660694114) include TypeScript, Jest, lint, level validation, APK assembly and the Android 14 device check. The run page records the result of each step.
- 500 boards are complete. The campaign contains 10,812 arrows, 20 chapter finales, and 100 optional gold goals. Validation passed 10,000 random legal solves. All 185 Jest tests passed on the game commit.
- The sampling audit checked 140,556 frames of path geometry. The board can be played with the default light colors or the optional Midnight board.
- The test package uses sample rewarded ads and the existing development signing key. Keep private production IDs and release signing credentials out of source control.

## Resuming work

Read the latest main commit and the build linked above. If assembly completed, use the Android test artifact from that run. Inspect the Android-UI-check logs for launch and tap verification. The reproducible commands are in the README. Preserve the original save key. Future playtesting should measure physical touch response on the target phones and adjust the level curve using actual play sessions.
