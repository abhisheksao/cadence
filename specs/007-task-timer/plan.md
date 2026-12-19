# Implementation Plan: Task Timer

**Branch**: `007-task-timer` | **Date**: 2026-12-14 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/007-task-timer/spec.md`

## Summary

Add the fourth mode on the spec 001 cue engine. A task is a plain `SessionDefinition` (mode
`task-timer`): one timed phase per chunk, then one untimed overtime phase capped at 2 hours. The
chunks come from one pure function over the total and the split ("Remind every" or "Split into").
A pure cue handler says the start, the "X done. Y left." reminders, the 5-minute warning, the
time-up and overtime reminders, and the stopping phrases. The setting and the 5 recent tasks are
one versioned value in the key-value store.

Unlike specs 003 and 004, this mode needs a few **generic engine, controller and native
additions**, all optional so other modes are unchanged:

- `Engine.complete()` so Done ends the task from any phase (R3).
- Self-ending limits: `Phase.maxSec` for overtime and `SessionDefinition.pauseLimitSec` (R4).
- Cues while paused through an optional `CueHandler.pausedCueFor`, for "<name> is paused." every
  5 minutes (R5), and a new `softBeep` sound (R6).
- A per-session notification button: `notificationAction: 'done'` turns the 006 "Skip" button
  into "Done" (R8, native change).
- Vibrate only (R14, R15): the handler returns a `vibrate` cue next to each key moment's audible
  cues; the controller plays one form or the other from a live `definition.muted` flag, which
  Mute/Unmute on the screen or in the notification (a third button) switches mid-task. A new
  native `vibratePattern` vibrates with alarm usage so it is felt on silent.
- Recovery that keeps the real pause start, refreshes the record while paused, and respects the
  limits (R9); stopped snapshots that keep the time spent (R10).

Details: [research.md](./research.md).

## Technical Context

**Language/Version**: TypeScript ~6.0 (strict), React 19.2, React Native 0.86 (New Architecture,
Hermes); Kotlin in the local module `modules/cadence-session`

**Primary Dependencies**: Expo SDK 57 and the existing stack (`expo-router`, `expo-audio`,
`expo-speech`, `expo-sqlite` kv-store, local module `cadence-session`). **No new dependencies.**

**Storage**: `KeyValueStore`; new key `task-timer:v1` (settings + recent list); the session record
(`session-record:v1`) keeps its version and gains a backward-compatible meaning for `pausedAt` (TR5)

**Testing**: Jest (`jest-expo`), React Native Testing Library 14, the existing fakes (`FakeClock`,
`FakeScheduler`, `FakeCuePlayer`, `FakeBackgroundHost`, `MemoryStore`); on-device checks K1–K23 in
[quickstart.md](./quickstart.md)

**Target Platform**: Android primary (physical device, Android 9 test phone); iOS builds and shows
the screen (background in spec 009)

**Project Type**: Mobile app (Expo, Continuous Native Generation)

**Performance Goals**: cue accuracy as spec 001 SC-001 across sessions of up to 8 h + 2 h overtime
or 2 h paused; settings changes saved and shown immediately

**Constraints**: offline; no new permissions; handlers pure; no `Platform.OS` branches; text
through `@/components/Text` (`Text`, `TextInput`); no hand edits to `android/`

**Scale/Scope**: up to 96 chunks + overtime per session; one stored value with ≤ 5 recent
entries; 1 new screen, 1 live view, the home tile; ~12 engine/controller/record changes; Kotlin
changes for the Done and Mute buttons and `vibratePattern`

## Constitution Check

_GATE: Must pass before Phase 0 research. Re-check after Phase 1 design._

- [x] **I. Screen-off reliability**: tasks run through the existing controller, engine and
      foreground service. Paused reminders and limits are computed by the engine from the session
      clock (R4, R5), tested on the fake clock. The service already runs while paused (R13)
- [x] **II. Duck, never pause**: the new `softBeep` goes through the same player, focus and
      ducking path as `beep` (AU1); a muted task takes no audio focus at all (AU3, CT7)
- [x] **III. Offline & private**: settings and recent tasks stay on the device; no network, no new
      permissions (K18); the timing log carries no spoken text or task names
- [x] **IV. Android-first, iOS-ready**: the platform code is the Kotlin buttons (TN2, TN5) behind
      the existing `BackgroundHost` and `vibratePattern` behind `src/platform/audio.*` (TN6); iOS
      keeps no-ops (vibration on iOS is for spec 009). No iOS blocker added
- [x] **V. CNG**: the Kotlin change is in the local Expo module; no `android/` edits, no new
      config plugin
- [x] **VI. Local builds**: unchanged (quickstart §2)
- [x] **VII. Test-first**: every row TS/TD/TC/TU/EX/CT/TR/TN/AU gets a failing test first; the
      engine additions are tested before the mode uses them; on-device checks K1–K23 are tasks
- [x] **VIII. Quality gates**: strict TS; `npm run check`; no dependency changes
- [x] **IX. Traceability**: the generic additions are traced to FR-015, FR-016, FR-017, FR-024,
      FR-025 and listed under "Changes to earlier specs" below; those specs get a short amendment
      note in this branch

**Post-design re-check (after Phase 1)**: still passing. The engine grows by three optional
features with their own tests; existing modes pass no new fields and keep their behaviour, except
the stopped snapshot (EX9), which now reports the time spent and fixes run / walk's "Stopped"
time as a side effect.

## Changes to earlier specs

Recorded here and as a dated note in each spec's Assumptions (Principle IX):

| Spec | Change                                                                                                                                       | Why             |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| 001  | Engine: `complete()`, `Phase.maxSec`, `pauseLimitSec` + paused cues, `pausedElapsedMs`, stopped snapshot keeps the partial phase             | R3, R4, R5, R10 |
| 001  | Recovery: record stores the real pause start, is refreshed while paused, honours the limits                                                  | R9              |
| 006  | Notification's second button can be "Done" (`notificationAction`), action `done`; optional third button Mute/Unmute; native `vibratePattern` | R8, R14, R15    |

## Project Structure

### Documentation (this feature)

```text
specs/007-task-timer/
├── plan.md                       # This file
├── research.md                   # Phase 0: decisions R1–R15
├── data-model.md                 # Phase 1: settings, recent, chunks, definition, generic additions
├── quickstart.md                 # Phase 1: automated + on-device validation (K1–K23)
├── contracts/
│   ├── task-timer.md             # TS, TD, TC, TU
│   └── engine-and-service.md     # EX, CT, TR, TN, AU
├── checklists/requirements.md
└── tasks.md                      # Phase 2 (/speckit-tasks)
```

### Source Code (repository root)

New files are marked `+`, changed files `~`.

```text
assets/sounds/beep-soft.wav               + generated (AU1, AU2)
scripts/gen-sounds.mjs                    ~ adds the soft beep
modules/cadence-session/
├── index.ts                              ~ action type includes 'done'; payload `action`
└── android/src/main/java/…/session/
    ├── CadenceSessionModule.kt           ~ read `action` and `muted`; new `vibratePattern`
    ├── SessionService.kt                 ~ keep `currentAction`, pass it to the builder
    └── SessionNotification.kt            ~ second button Skip or Done; optional Mute/Unmute
src/
├── app/
│   ├── _layout.tsx                       ~ screen title "Task timer"
│   └── task-timer.tsx                    + → screens/TaskTimerScreen
├── engine/
│   ├── types.ts                          ~ Phase.maxSec, softBeep cue, pausedCueFor, pausedElapsedMs
│   └── engine.ts (+ test)                ~ complete(), limits, paused offers, frozen end snapshot
├── session/
│   ├── types.ts                          ~ pauseLimitSec, notificationAction, ResumeAssessment.pausedElapsedMs
│   ├── validate.ts (+ test)              ~ EX11
│   ├── record.ts (+ test)                ~ TR1–TR5
│   └── controller.ts (+ test)            ~ CT1–CT8
├── platform/
│   ├── background.ts                     ~ SessionAction 'done' | 'mute' | 'unmute'
│   ├── audio.ts, audio.android.ts, audio.ios.ts ~ vibratePattern (iOS no-op)
│   └── notification.ts (+ test)          ~ TN1 action
├── audio/
│   ├── cuePlayer.ts (+ test)             ~ softBeep (AU1), vibrate cue (AU3)
│   └── timingLog.ts                      ~ softBeep and vibrate in the log type
├── format/clock.ts (+ test)              ~ spokenHoursMinutes (R7)
├── taskTimer/                            + pure logic and store
│   ├── types.ts                            TaskTimerSettings, RecentTask, TaskTimerValue, TaskVoice
│   ├── settings.ts (+ test)                defaults, limits, adjust, canAdjust, setSplit, setInterval, quick choices, setName, displayName, chunkLengths, chunkSummary
│   ├── store.ts (+ test)                   parseTaskTimer, TaskTimerStore (get, update, recordStart, applyRecent), TASK_TIMER_KEY
│   └── useTaskTimer.ts                     hook over the app's store
├── modes/
│   ├── taskTimer.ts (+ test)             + taskTimerDefinition, taskTimerMode, cue handler
│   └── index.ts                          ~ register taskTimerMode
├── screens/
│   ├── HomeScreen.tsx (+ test)           ~ Task timer tile
│   └── TaskTimerScreen.tsx (+ test)      + settings / live / ended views
├── components/
│   ├── Controls.tsx (+ test)             ~ onDone, skipBack, onMute (R12)
│   └── TaskTimerLiveView.tsx (+ test)    + time left, chunk, next reminder, overtime
└── test-utils/fakes.ts                   ~ fakes accept 'done' and softBeep
```

**Structure Decision**: same single Expo app as specs 001–006. Task logic lives in
`src/taskTimer/` (pure, plus one hook), the mode in `src/modes/`, the screen in `src/screens/`,
the route in `src/app/` only re-exports. Generic changes stay in their existing modules.

## Implementation Approach

Ordered so each slice is test-first (red commit, then green) and leaves `npm run check` green.
Slices 1–2 are generic and land before any task code uses them.

1. **Foundation: engine** (EX1–EX11): `complete()`, `maxSec`, paused offers and pause limit,
   `pausedElapsedMs`, the frozen end snapshot (update the affected 001 tests in the same green
   commit), validation.
2. **Foundation: session, recovery, audio, notification** (CT1–CT8, TR1–TR6, TN1, TN3, TN5,
   AU1–AU3, R7): controller `complete()`, `setMuted` and cue routing, `'done'`/`'mute'`/`'unmute'`
   actions, wind-down on a limit, refresh while paused, record changes, `notificationState`
   action and muted, `softBeep` and the asset, the `vibrate` cue, `spokenHoursMinutes`.
3. **US1 (P1) MVP**: settings types and defaults, `chunkLengths`, `parseTaskTimer` and the store
   (load/default), `taskTimerDefinition`, the mode and every cue (TC1–TC15) with the engine-level
   test, the screen's settings view with Start (defaults and name only), the live view with
   Pause/Done/Stop, the ended view, the home tile, the route. Kotlin "Done" button (TN2).
   Device: K2–K6, K10–K13, K15–K17.
4. **US2 (P1)**: `adjust`/`canAdjust`, quick choices, `setSplit`, `chunkSummary`, field repair in
   `parseTaskTimer`, the steppers and split choice on the screen; "Vibrate only" switch, the
   `vibrate` cues in the handler (TC16), native `vibratePattern` (TN6). Device: K1, K7, K8,
   K19–K21.
5. **US3 (P2)**: `recordStart`, `applyRecent`, the recent list. Device: K9.
6. **US4 (P2)**: the live view's full layout (next reminder, overtime colour, paused label),
   notification text checks. Device: K10.
7. **US5 (P2)**: Mute/Unmute on the live screen and the notification's third button (TN5, CT8),
   recovery of a mid-task mute. Device: K22, K23.
8. **Polish**: README section, amendment notes in specs 001 and 006, spec-vs-build review
   (Principle IX), `npm run check`, `npx expo-doctor`, local release build, K14 (8 h) and K18,
   PR into `develop`.

Implementation is done by agy, which leaves changes uncommitted; Claude reviews each session's
changes and makes the red and green commits after the user's OK.

### Addition: custom chunks (2026-12-19, User Story 6)

Research R16; contracts TS6, TS13, TS14, TS16–TS20, TD4, TC2, TU2, TU5, TU12; check K35. Only
`src/taskTimer/` (types, settings, store), `src/modes/taskTimer.ts` and
`src/screens/TaskTimerScreen.tsx` change: no engine, native or permission change, and the stored
value keeps its key. Order, each test-first: settings and store → definition and cues → screen.
Claude implements; each slice stops for the user's review before its commits.

## Complexity Tracking

No constitution violations. The engine additions are the main design risk and are isolated in
slice 1 with their own tests.
