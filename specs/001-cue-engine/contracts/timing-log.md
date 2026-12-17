# Contract: Timing Log and Report

## Log line (FR-022a)

One line per played cue, written with `console.info` (Android tag `ReactNativeJS`), in all build
types:

```text
CADENCE_CUE v=1 type=<beep|beepLast|softBeep|chime|say|vibrate> planned=<wall ms> actual=<wall ms> err=<actual-planned ms> phase=<index>
```

- `planned` is the cue's `at`; `actual` is the player's start-of-playback event (sounds) or the
  speech `onStart` callback (speech).
- Each spoken phrase also writes `CADENCE_SPEECH v=1 planned=<wall ms> source=<prepared|late|live>`
  (spec 007 AU9): played from a file, spoken live although there was time to prepare it, or spoken
  live because there was not.
- No other fields. No spoken text, settings, or identifiers (Principle III). The log never
  leaves the device.

Capture:

```sh
adb logcat -c && adb logcat -s ReactNativeJS:I | grep CADENCE_ > cues.log
```

## Report (FR-022b)

```sh
node scripts/timing-report.mjs cues.log
```

Output (per cue type): count, p50 and p95 of `|err|`, and p95 for the first 5 minutes vs the last
5 minutes of the session. Exit code 1 if sounds or vibrations p95 > 150 ms or speech p95 > 300 ms (SC-001), or
the last-5-minutes p95 is more than 50 ms worse than the first 5 minutes (SC-002). Phrases with
`source=live` are listed as `sayLive` and have no limit. Pass `--no-fail` to just print.

The parser is a pure function with unit tests (sample logs in `scripts/__fixtures__/`).
