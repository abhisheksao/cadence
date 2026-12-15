# Quickstart: Validating Spec 007

How to show that the task timer works, automatically and on a device. Entities:
[data-model.md](./data-model.md). Guarantees: [contracts/task-timer.md](./contracts/task-timer.md)
and [contracts/engine-and-service.md](./contracts/engine-and-service.md). Spec 001's
[quickstart](../001-cue-engine/quickstart.md) covers the timing log and recovery; spec 006's
covers the service.

## 1. Automated checks

```sh
npm run check        # expo lint + tsc --noEmit + jest
```

Expected: all green. Every row TS1–TS15, TD1–TD6, TC1–TC16, TU1–TU10, EX1–EX11, CT1–CT8,
TR1–TR6, TN1–TN6 and AU1–AU3 has at least one test. `chunkLengths`, `chunkSummary`, `adjust` and
`parseTaskTimer` have table tests. One engine-level test runs a whole short task on the fake clock
(contracts: TC "engine-level test"). The spec 001–006 suites pass, with only the stopped-snapshot
expectations changed (EX9).

## 2. Build and install

The native module changes (TN2), so a new build is needed:
`npx expo prebuild -p android && (cd android && ./gradlew assembleRelease)`, then
`adb install -r android/app/build/outputs/apk/release/app-release.apk`. Cue timing:
`adb logcat -s ReactNativeJS | grep CADENCE_CUE`.

## 3. On-device checks

Quick task for most checks: name "Test", total 10 min, remind every 5 min, warning on.

| #   | Story | Steps                                                                                                                        | Expected                                                                                                                                                                                                                                                 |
| --- | ----- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| K1  | US2   | Fresh install, open Task timer from the home screen                                                                          | Name field reads "Task"; 2 h, Remind every 30 min (30 selected); summary "4 chunks of 30 minutes"; no recent list                                                                                                                                        |
| K2  | US1   | Quick task, Start, lock the screen, music playing                                                                            | "Starting Test. 10 minutes, with a reminder every 5 minutes."; music ducks and never pauses                                                                                                                                                              |
| K3  | US1   | Wait for 5:00                                                                                                                | Beeps at 3, 2, high beep at 1, then "5 minutes done. 5 minutes left." on time                                                                                                                                                                            |
| K4  | US1   | Wait for the end of chunk 2                                                                                                  | Beeps, chime, "Time's up for Test. Tap Done when you finish."; notification "Overtime: Test" counting up                                                                                                                                                 |
| K5  | US1   | Wait 5 more minutes                                                                                                          | Beep, "5 minutes over."                                                                                                                                                                                                                                  |
| K6  | US1   | Tap Done in the notification                                                                                                 | Chime, "Test is done."; notification gone; screen "Done", elapsed 15:00, "5:00 over"                                                                                                                                                                     |
| K7  | US1   | Total 15 min every 5 min; let chunk 3 run                                                                                    | "5 minutes left." is **not** said (last chunk is 5 min); 20 min every 10 min: said at 15:00                                                                                                                                                              |
| K8  | US2   | 2 h, Remind every 45 min; switch to Split into, set 5; switch back                                                           | Summaries "3 chunks: 45 + 45 + 30 minutes", "5 chunks of 24 minutes"; 45 still set after switching back                                                                                                                                                  |
| K9  | US3   | Start three different tasks (stop each), reopen the screen, tap the oldest                                                   | Listed newest first; tapping fills its values, does not start; starting it moves it to the top                                                                                                                                                           |
| K10 | US4   | During a chunk, look at the screen and notification; pause                                                                   | Screen: time left, "Chunk 1 of 2", "Next reminder in", elapsed, Pause/Done/Mute/Stop, no ⏮/⏭. Notification "Chunk 1 of 2: Test" with countdown, buttons Pause, Done, Mute; paused: "Paused · Chunk 1 of 2: Test · m:ss left", buttons Resume, Done, Mute |
| K11 | US1   | Pause with the screen off for 11 minutes, then resume                                                                        | Soft beep + "Test is paused." at 5:00 and 10:00 of pause; the next reminder moves later by the pause                                                                                                                                                     |
| K12 | US1   | Pause and leave it for 2 h (screen off)                                                                                      | Reminders every 5 min; at 2:00:00 "Stopping Test after 2 hours paused."; notification gone; screen "Stopped"                                                                                                                                             |
| K13 | US1   | Let overtime run 2 h                                                                                                         | At 2:00:00 over: "Stopping Test after 2 hours over."; screen "Stopped" with "2:00:00 over"                                                                                                                                                               |
| K14 | US1   | 8 h task every 1 h, battery exemption on, screen off all day                                                                 | Every reminder heard on time; timing log within spec 001 SC-001                                                                                                                                                                                          |
| K15 | US1   | Mid-chunk `adb shell am force-stop io.github.abhisheksao.cadence`, reopen within a minute, Resume                            | Resumes at the right second; says "Test. <time> left."; reminders continue                                                                                                                                                                               |
| K16 | US1   | Pause, wait 6 min, force-stop, reopen, Resume prompt → Resume                                                                | Comes back paused; next paused reminder at 10:00 of the original pause                                                                                                                                                                                   |
| K17 | —     | Start run / walk and look at the notification                                                                                | Buttons are still Pause and Skip, no Mute (other modes unchanged)                                                                                                                                                                                        |
| K18 | —     | Release build permission list                                                                                                | Identical to v1.1.0 (no new permissions; `VIBRATE` was already there)                                                                                                                                                                                    |
| K19 | US2   | Quick task with "Vibrate only" on, ringer on silent, music playing, screen off; let it run into overtime                     | Nothing spoken or beeped, music never ducks; 2 short pulses at 5:00, 1 long at time-up, 2 short at 5:00 over; no buzz at Start or on 3-2-1                                                                                                               |
| K20 | US2   | Same, warning on, total 20 min every 10 min                                                                                  | 1 short pulse at 15:00                                                                                                                                                                                                                                   |
| K21 | US2   | Muted task: pause 5 min, then tap Done                                                                                       | 1 very short pulse at 5:00 paused; 1 long pulse on Done; recent list shows " · vibrate"                                                                                                                                                                  |
| K22 | US5   | Task with sound; tap Mute in the notification (screen off), wait for a reminder; tap Unmute on the screen, wait for the next | First reminder vibrates only, the next is spoken; the stored setting's "Vibrate only" is unchanged                                                                                                                                                       |
| K23 | US5   | Muted mid-task, force-stop, reopen, Resume                                                                                   | Still muted; button reads Unmute                                                                                                                                                                                                                         |

Record the timing-log summaries of K3–K6, K14 and K19 in the PR description.
