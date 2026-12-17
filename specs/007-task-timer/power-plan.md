# Plan: Less processor use with the screen off

**Status**: approved 2026-12-17 after the phone trial. No product code written yet.
**Branch**: `007-task-timer`
**Amends**: spec 006 (research R1, plan, service contract), spec 001 (research R2, how
often the engine runs), spec 007 contracts. **Blocks**: K12, K13 and K14.

## Problem

On 2026-12-17 the test phone's battery manager killed a running task after 20 minutes with the
screen off, although Cadence was exempt from battery optimisation. Its log flagged Cadence twice for
excessive processor use, at 16 % of a core, and showed the user "Cadence is draining your battery".
It also flagged a music app at 13 %, so its limit is somewhere below that; the exact value is not
known.

This is not new in spec 007. Keeping time works the same way since spec 006, so v1.1.0 very likely
has the same problem; it has not been measured.

## Trial results

Release build, screen off, 82 s per version, beep every 20 s. Percent of one core:

| Version                                           | Total  | Main thread | JS thread | Beeps off by |
| ------------------------------------------------- | ------ | ----------- | --------- | ------------ |
| A. Today                                          | 16.2 % | 10.9 %      | 3.7 %     | ≤ 43 ms      |
| A2. Today, no redraw while hidden                 | 11.9 % | 9.1 %       | 1.7 %     | ≤ 72 ms      |
| B. Timers from Android, not React Native          | 7.4 %  | 2.0 %       | 4.4 %     | ≤ 55 ms      |
| C. B, no redraw while hidden                      | 5.1 %  | 1.8 %       | 2.3 %     | ≤ 47 ms      |
| **D. C, engine runs every 500 ms instead of 100** | 2.2 %  | 0.7 %       | 0.7 %     | ≤ 60 ms      |

The main cause: while a headless JS task is active, React Native checks its timers on every display
frame, about 60 times a second, for as long as the session runs.

Limits of the trial: 2 minutes per version, phone charging, one phrase per version, no pause or
controls. The device checks below cover what it did not.

## Approach (version D)

1. **Timers from Android.** `startTimer(id, ms, repeat)`, `cancelTimer(id)` and an `onTimer` event in
   `modules/cadence-session`, behind `src/platform/timers.*`. iOS and web keep `setTimeout`. Used by
   the engine's scheduler, the cue player and the phrase cache. All timers end with the module.
2. **No headless task.** `SessionService` becomes a plain foreground service. Its notification, wake
   lock, 10 s watchdog and swipe-away behaviour stay. `keepAliveUntil` and the task registration go,
   as they have no other use.
3. **The engine runs every 500 ms while Cadence is hidden**, 100 ms while visible, and at once when
   it becomes visible. Cues are still handed out up to 1 s early, so each has at least 500 ms to be
   started exactly on time. Positions come from the clock as before, so nothing can drift.
4. **No screen updates while hidden**, then one at once on return. The notification, the saved
   session and the cues do not depend on them.

## Risks

| Risk                                                                                | Answer                                                                    |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Any timer still made with `setTimeout` stops with the screen off                    | Lint rule against it in `src/engine`, `src/audio` and `src/session`       |
| JS stops when the activity is closed with Back, which the headless task may prevent | K33 before anything else; if so, find another way to keep it, and re-plan |
| Phone asleep: Android timers stop too                                               | The wake lock is kept as today; K31                                       |
| A live phrase that needs more than 500 ms of head start comes up to 0.4 s later     | Only the few phrases that cannot be prepared                              |
| The battery manager still kills at a low percentage                                 | K31 before the long runs                                                  |

## Steps

Tests first. Each step stops for review before any commit.

1. Amend the specs and contracts (timers, service, engine rate, hidden screens).
2. Failing tests, then code: timers → engine rate and hidden screens → player and cache → service.
3. Release build and device checks:

| #   | Steps                                                          | Expected                                                    |
| --- | -------------------------------------------------------------- | ----------------------------------------------------------- |
| K30 | Task running, screen off, 5 min                                | Under 5 % of a core                                         |
| K31 | 45 min task, unplugged, screen off, no music                   | Every cue on time; no battery warning; not killed or frozen |
| K32 | Return to the app mid-task                                     | Right time at once, buttons work                            |
| K33 | Task running, leave with Back, wait for a reminder, reopen     | Reminder plays; the app shows the running task              |
| K34 | Pause, resume, skip and mute from the notification, screen off | Each works at once, as before                               |

Then K24 again, K28, K29 and K19 on silent, K11 and K15 again, one short session in each other mode.

4. Long runs: K12 (2 h), K13 (2 h), then K14 (8 h, unplugged, battery drop recorded).

## Alternatives considered

- **Only stop redrawing** (A2): 11.9 %, too close to the level that was flagged.
- **Play silence to count as an audio app**: the battery manager does spare those, but it costs power
  and works around the problem instead of fixing it.
- **Run the whole engine in Kotlin**: least power, but a second engine to keep in step with iOS.
