---
description: 'Task list for spec 007: task timer'
---

# Tasks: Task Timer

**Input**: Design documents from `/specs/007-task-timer/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md),
[data-model.md](./data-model.md), [contracts/task-timer.md](./contracts/task-timer.md),
[contracts/engine-and-service.md](./contracts/engine-and-service.md), [quickstart.md](./quickstart.md)

**Tests**: Development is test-first (constitution Principle VII). In every phase, test tasks come
first. Run them and confirm they **fail** before starting the implementation tasks below them.
Guarantee IDs refer to the contracts: TS, TD, TC, TU in
[contracts/task-timer.md](./contracts/task-timer.md); EX, CT, TR, TN, AU in
[contracts/engine-and-service.md](./contracts/engine-and-service.md). On-device checks K1–K23 are in
[quickstart.md](./quickstart.md). Decisions R1–R15 are in [research.md](./research.md): read the
one a task names before starting it.

**Organization**: Tasks are grouped by user story so each story can be implemented and tested on
its own. Phase 2 is generic engine and platform work that every story needs.

## Working agreement (implementation by agy, review by Claude)

- **Do not commit, push, or create branches.** Leave every change in the working tree. At the end
  of each session Claude reviews the changes and, after the user's OK, commits them as the failing
  tests first (`test(007): …`) and then the code (`feat(007): …`).
- Work one phase per session, in order. Within a phase: write the test tasks, run
  `npx jest <files>` and confirm they fail for the right reason (not a syntax error), then do the
  implementation tasks until they pass.
- Tick a task (`- [X]`) in this file when it is done. Leave device tasks (`🔧 device`) unticked:
  the user runs them.
- Before ending a session: `npm run check` (lint + typecheck + all tests) must be green. Report
  which tasks were done and anything that did not match the contracts.
- Known flaky under parallel load: src/components/LaunchCheck.test.tsx and
  src/screens/RoutineEditScreen.test.tsx can hit the 10 s timeout in a full run. If they pass when
  re-run on their own, note it in the report and carry on; do not change them in this spec.
- Do not add dependencies, edit `android/` or `ios/`, change other modes' behaviour beyond what a
  contract row says, or use EAS. Text components come from `@/components/Text`
  (`Text`, `TextInput`), never from `react-native`.
- If a contract row looks wrong or impossible, stop and say so instead of working around it.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies on incomplete tasks)
- **[Story]**: The user story the task belongs to (US1–US5)
- Paths are relative to the repository root. Tests sit next to the code as `*.test.ts(x)`. Nothing
  but routes lives in `src/app/`; screens live in `src/screens/` and route files re-export them.
- Test helpers: `FakeClock`/`FakeScheduler` (src/test-utils/fakeClock.ts),
  `FakeCuePlayer`/`FakeBackgroundHost`/`MemoryStore`/`FakeAudioFocus` (src/test-utils/fakes.ts).
  RNTL 14's `render`/`fireEvent` are async: await them.
- Follow the run / walk mode as the pattern: src/runWalk/, src/modes/runWalk.ts,
  src/screens/RunWalkScreen.tsx, src/components/RunWalkLiveView.tsx, src/components/Stepper.tsx.

---

## Phase 1: Setup

**Purpose**: Confirm the starting point. No new dependencies (plan).

- [x] T001 Confirm the branch is `007-task-timer` (based on `develop`), `.specify/feature.json` points to `specs/007-task-timer`, and `npm run check` is green before any change

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: The generic engine, session, recovery, notification and audio additions (R3–R5,
R7–R10, R14, R15). Other modes must behave exactly as before, except the stopped snapshot (EX9).

**⚠️ CRITICAL**: No user story work can begin until this phase is complete.

### Tests first

- [x] T002 Extend src/engine/engine.test.ts: EX1, EX2 (`complete()`), EX3 (untimed phase with `maxSec`: offers up to `maxSec`, then `stopped`, no `onCancelPending` at that moment, no completion cue), EX8 (`pausedElapsedMs`), EX9 (after `stop()`/`complete()`/a limit the snapshot keeps the last phase's elapsed time). Update the existing assertions that expect `phaseElapsedMs: 0` after `stop()` to the EX9 values
- [x] T003 [P] Create src/engine/engine.paused.test.ts: EX4 (each whole paused second offered once, `at = pausedAt + s×1000`, 1 s look-ahead, > 2 s late dropped), EX5 (`resume()` cancels pending and a later pause restarts at 1), EX6 (pause limit: limit second offered, then `stopped` without `onCancelPending`), EX7 (no `pauseLimitSec` or no `pausedCueFor` → nothing offered while paused), EX10 (`startAt` paused with `pausedElapsedMs` continues the count)
- [x] T004 [P] Extend src/session/validate.test.ts: EX11 (`maxSec` only on untimed phases and integer ≥ 1; `pauseLimitSec` integer ≥ 1; `notificationAction` `'skip'|'done'`; `muted` boolean if present)
- [x] T005 [P] Extend src/session/record.test.ts: TR1–TR5
- [x] T006 [P] Extend src/session/controller.test.ts: CT1–CT8 and TR6 (save after `setMuted`, then `checkForInterrupted()` + `resumeInterrupted()` keeps `muted`). For CT3 use a definition with an untimed phase with `maxSec` and check the service stops after the 4 s wind-down
- [x] T007 [P] Extend src/platform/notification.test.ts: TN1 (`action` from `notificationAction`, default `'skip'`) and the JS side of TN5 (`muted: definition.muted ?? null`)
- [x] T008 [P] Extend src/platform/background.android.test.ts: `startService`/`updateNotification` receive `action` and `muted`; `onAction` forwards `'done'`, `'mute'`, `'unmute'` (TN3)
- [x] T009 [P] Extend src/audio/cuePlayer.test.ts: AU1 (`softBeep` plays its own sound with focus and ducking like `beep`) and AU3 (`vibrate` cue calls the injected `vibratePattern` at its due time, never requests focus, logs `vibrate`)
- [x] T010 [P] Extend src/format/clock.test.ts: `spokenHoursMinutes` (R7): 7200 → "2 hours", 5400 → "1 hour 30 minutes", 2700 → "45 minutes", 3660 → "1 hour 1 minute", 1029 → "17 minutes", 60 → "1 minute", 20 → "1 minute"

### Implementation

- [x] T011 Add the types from data-model.md "Engine and session additions": src/engine/types.ts (`Phase.maxSec`, `softBeep` and `vibrate` cues, `PausedCueOpportunity`, `CueHandler.pausedCueFor?`, `SessionSnapshot.pausedElapsedMs`), src/session/types.ts (`pauseLimitSec?`, `notificationAction?`, `muted?`, `ResumeAssessment.pausedElapsedMs?`), src/platform/background.ts (`SessionAction` adds `'done' | 'mute' | 'unmute'`), src/platform/notification.ts (`NotificationState.action`, `muted`), modules/cadence-session/index.ts (`SessionActionEvent.action`, payload `action`/`muted`, `vibratePattern(timings: number[]): void`)
- [x] T012 Update src/test-utils/fakes.ts: `FakeBackgroundHost` can emit the new actions and records `action`/`muted`; `FakeCuePlayer` records `softBeep` and `vibrate` cues
- [x] T013 Implement EX1–EX10 in src/engine/engine.ts to pass T002 and T003 (R3, R4, R5, R9, R10). Engine constructor takes `pauseLimitSec` from an options argument; keep ticking while paused only to offer paused seconds and check the limit
- [x] T014 [P] Implement EX11 in src/session/validate.ts to pass T004
- [x] T015 [P] Implement TR1–TR5 in src/session/record.ts to pass T005 (keep `version: 1`; older records still parse)
- [x] T016 [P] Implement TN1 and the JS side of TN5 in src/platform/notification.ts to pass T007
- [x] T017 Implement CT1–CT8 in src/session/controller.ts to pass T006: `complete()`, `setMuted()`, cue routing in `onCue` by `active.definition.muted`, actions `'done'|'mute'|'unmute'`, wind-down on an engine-initiated `stopped`, record refresh while running or paused, `pauseLimitSec` passed to the engine, `SessionState.definition` reflecting `muted`
- [x] T018 [P] Pass `action` and `muted` through in src/platform/background.android.ts to pass T008; add `vibratePattern` to src/platform/audio.ts, src/platform/audio.android.ts (calls `CadenceSession.vibratePattern` when present) and src/platform/audio.ios.ts (no-op)
- [x] T019 Add the soft beep to scripts/gen-sounds.mjs (R6: about 120 ms, lower pitch than `beep`, gain about 0.15), run `npm run sounds`, and confirm with `git diff --stat assets/sounds` that only `beep-soft.wav` is new and the other three files are unchanged (AU2)
- [x] T020 Implement AU1 and AU3 in src/audio/cuePlayer.ts (load `beep-soft.wav`, play `vibrate` through an injectable `vibratePattern` defaulting to the platform one) and src/audio/timingLog.ts (log types) to pass T009
- [x] T021 [P] Implement `spokenHoursMinutes` in src/format/clock.ts to pass T010

**Checkpoint**: `npm run check` green; every spec 001–006 test passes (only the EX9 expectations
changed). No task timer code yet.

---

## Phase 3: User Story 1 - Get reminded through a timed task (Priority: P1) 🎯 MVP

**Goal**: start the default task (or a named one) and hear the start, chunk reminders, 5-minute
warning, time-up, overtime reminders, paused reminders, the limits, and Done; screen-off safe.

**Independent Test**: quickstart K2–K6 with a 10-minute task every 5 minutes.

### Tests for User Story 1 (write first, confirm they fail) ⚠️

- [x] T022 [P] [US1] Create src/taskTimer/settings.test.ts (US1 part): TS1 defaults, TS7 (`setName` keeps 40 chars as typed; `displayName` trims and falls back to "Task"), TS8 (`chunkLengths` table from data-model.md, sum = total, integers ≥ 1)
- [x] T023 [P] [US1] Create src/taskTimer/store.test.ts (US1 part): `parseTaskTimer` returns `null` for `null`, bad JSON, a non-object, version ≠ 1, and round-trips a valid value; TS11 (empty store → defaults + empty `recent`, saved under `task-timer:v1`, nobody notified); TS12 (`update` saves the whole value and notifies; a new store on the same `MemoryStore` reads it)
- [x] T024 [P] [US1] Create src/modes/taskTimer.test.ts: TD1–TD5 and TC1–TC15 as table tests over `cueFor`, `completion` and `pausedCueFor` (use the phrases exactly as in the contract). Leave TC16 and TD6 for US2
- [x] T025 [P] [US1] Create src/modes/taskTimer.engine.test.ts: the engine-level run in contracts/task-timer.md (10 min every 5 min, 5-minute pause in chunk 2, 10 min of overtime, Done) on `FakeClock`, asserting every cue and its due time, plus a second run that reaches the 2-hour overtime limit and one that reaches the 2-hour pause limit
- [x] T026 [P] [US1] Extend src/components/Controls.test.tsx: with `skipBack={false}` there is no Back or Skip; with `onDone` a Done button calls it; defaults unchanged for existing callers (R12)
- [x] T027 [P] [US1] Create src/components/TaskTimerLiveView.test.tsx (US1 part): TU6 shows the name, time left in the task and elapsed; TU7 shows "Overtime" and the time over in the overtime phase
- [x] T028 [P] [US1] Create src/screens/TaskTimerScreen.test.tsx (US1 part): TU2 name field filled with "Task" and Start; TU3 typing saves; TU4 Start calls `controller.start(taskTimerDefinition(settings))`; TU8 live controls Pause/Resume, Done (→ `controller.complete()`), Stop, no Back/Skip; TU9 ended view "Done"/"Stopped", elapsed, "m:ss over"; TU10 another mode's session shows the settings view
- [x] T029 [P] [US1] Extend src/screens/HomeScreen.test.tsx: TU1 tile, route and "In progress"

### Implementation for User Story 1

- [x] T030 [P] [US1] Create src/taskTimer/types.ts (`TaskTimerSettings`, `RecentTask`, `TaskTimerValue`, `TaskVoice`) per data-model.md
- [x] T031 [US1] Create src/taskTimer/settings.ts with `defaultSettings`, `LIMITS`, `setName`, `displayName`, `chunkLengths` to pass T022 (R2)
- [x] T032 [US1] Create src/taskTimer/store.ts (`TASK_TIMER_KEY`, `parseTaskTimer` with type checks only, `TaskTimerStore.get/subscribe/update`) and src/taskTimer/useTaskTimer.ts, following src/runWalk/store.ts and useRunWalk.ts, to pass T023
- [x] T033 [US1] Create src/modes/taskTimer.ts (`TASK_TIMER_MODE_ID`, `taskTimerDefinition`, `taskTimerMode` with route `/task-timer`, the handler with `cueFor`, `completion`, `pausedCueFor`) and register it in src/modes/index.ts, to pass T024 and T025 (R1, R4, R5, R6)
- [x] T034 [US1] Add `onDone` and `skipBack` to src/components/Controls.tsx to pass T026
- [x] T035 [US1] Create src/components/TaskTimerLiveView.tsx (US1 part) to pass T027
- [x] T036 [US1] Create src/screens/TaskTimerScreen.tsx (settings view with the name field and Start, live view, ended view), src/app/task-timer.tsx (re-export) and the "Task timer" title in src/app/_layout.tsx, to pass T028. With `typedRoutes` on, a stale git-ignored `.expo/types/router.d.ts` rejects `'/task-timer'` in `tsc`: regenerate it by starting Metro once (`npx expo start`, then quit) or delete the file; never cast the route
- [x] T037 [US1] Add the Task timer tile to src/screens/HomeScreen.tsx to pass T029
- [x] T038 [US1] Native "Done" button (TN2): read `action` in `startService`/`updateNotification` in modules/cadence-session/android/src/main/java/io/github/abhisheksao/cadence/session/CadenceSessionModule.kt, keep it in SessionService.kt (`currentAction`, used on every rebuild), and in SessionNotification.kt build the second button as "Skip" (`ACTION_SKIP`, `skip`) or "Done" (`ACTION_DONE`, action `done`, a check icon such as `android.R.drawable.checkbox_on_background`). Build with `npx expo run:android` to confirm it compiles
- [x] T039 [US1] 🔧 device: release build (quickstart §2), then K2, K3, K4, K5, K6, K11, K15, K16, K17

**Checkpoint**: a default or named task runs end to end with sound; Done works from the screen and
the notification.

---

## Phase 4: User Story 2 - Set up my own task and reminders (Priority: P1)

**Goal**: total, split (every / equal), quick choices, warning switch, vibrate-only switch, chunk
summary, all saved; vibrate-only cues.

**Independent Test**: quickstart K1, K7, K8, K19, K20.

### Tests for User Story 2 (write first, confirm they fail) ⚠️

- [x] T040 [P] [US2] Extend src/taskTimer/settings.test.ts: TS2–TS6, TS9 (`chunkSummary` texts from data-model.md), TS15
- [x] T041 [P] [US2] Extend src/taskTimer/store.test.ts: TS10 field-by-field repair (wrong types, out of range, off-step, interval above total, chunk count above max, broken recent entries dropped, recent cut to 5 and deduplicated)
- [x] T042 [P] [US2] Extend src/modes/taskTimer.test.ts: TD6 and TC16 (one `vibrate` cue per key moment with the patterns in data-model.md; none for TC1–TC3, TC5, TC11)
- [x] T043 [P] [US2] Extend src/session/controller.test.ts with a task-timer run: muted from the start, only the TC16 vibrations reach the `FakeCuePlayer` and no focus is requested
- [x] T044 [P] [US2] Extend src/screens/TaskTimerScreen.test.tsx: total stepper, "Remind every"/"Split into" choice with the active stepper, quick choices (selected/disabled per TS5), warning switch, "Vibrate only" switch, chunk summary updating on each change (TU2)
- [x] T045 [P] [US2] Create src/platform/audio.android.test.ts: `vibratePattern` calls the native function with the timings and does nothing when the module is missing

### Implementation for User Story 2

- [x] T046 [US2] Add `adjust`, `canAdjust`, `QUICK_INTERVALS`, `setInterval`, `quickState`, `setSplit`, `setVibrateOnly`, `chunkSummary` to src/taskTimer/settings.ts to pass T040
- [x] T047 [US2] Add field-by-field repair to `parseTaskTimer` in src/taskTimer/store.ts to pass T041
- [x] T048 [US2] Add `muted: vibrateOnly` to `taskTimerDefinition` and the TC16 `vibrate` cues to the handler in src/modes/taskTimer.ts to pass T042 and T043
- [x] T049 [US2] Add the settings controls to src/screens/TaskTimerScreen.tsx (reuse src/components/Stepper.tsx) to pass T044
- [x] T050 [US2] Native `vibratePattern(timings)` (TN6, R15) in CadenceSessionModule.kt: `VibrationEffect.createWaveform([0, …timings], -1)` with `AudioAttributes` usage `USAGE_ALARM` on API 26+, the long-array form with the same attributes below; finish src/platform/audio.android.ts to pass T045. Build with `npx expo run:android`
- [ ] T051 [US2] 🔧 device: K1, K7, K8, K19, K20

**Checkpoint**: any total and split work; a task started with "Vibrate only" only vibrates.

---

## Phase 5: User Story 3 - Start a recent task again (Priority: P2)

**Goal**: the last 5 distinct tasks started are listed and can be applied with one tap.

**Independent Test**: quickstart K9 and the recent-list part of K21.

### Tests for User Story 3 (write first, confirm they fail) ⚠️

- [x] T052 [P] [US3] Extend src/taskTimer/store.test.ts: TS13 (`recordStart` trims, puts on top, moves an equal entry instead of duplicating, keeps 5) and TS14 (`applyRecent` copies all seven fields, leaves `recent` alone)
- [x] T053 [P] [US3] Extend src/screens/TaskTimerScreen.test.tsx: TU4 Start also calls `recordStart`; TU5 list hidden when empty, row text incl. " · vibrate", tap applies without starting

### Implementation for User Story 3

- [x] T054 [US3] Add `recordStart` and `applyRecent` to `TaskTimerStore` in src/taskTimer/store.ts to pass T052
- [x] T055 [US3] Add the recent list and the `recordStart` call to src/screens/TaskTimerScreen.tsx to pass T053
- [x] T056 [US3] 🔧 device: K9, K21

**Checkpoint**: repeated tasks start in 3 taps.

---

## Phase 6: User Story 4 - See where I am at a glance (Priority: P2)

**Goal**: the full live view and notification texts.

**Independent Test**: quickstart K10 (the Mute button is added in US5).

### Tests for User Story 4 (write first, confirm they fail) ⚠️

- [x] T057 [P] [US4] Extend src/components/TaskTimerLiveView.test.tsx: TU6 "Chunk N of M" (hidden for one chunk), "Next reminder in m:ss" (hidden on the last chunk), "Paused" label; TU7 overtime colour differs from the chunk colour
- [x] T058 [P] [US4] Extend src/platform/notification.test.ts with task definitions: "Chunk 2 of 4: Write report" with a countdown, "Write report" for one chunk, "Overtime: Write report" with an `elapsed` timer, "Paused · Chunk 2 of 4: Write report · m:ss left"
- [x] T059 [P] [US4] Extend src/screens/HomeScreen.test.tsx: a recovered task session's route is `/task-timer` (TU10)

### Implementation for User Story 4

- [x] T060 [US4] Complete src/components/TaskTimerLiveView.tsx to pass T057; fix src/modes/taskTimer.ts or src/platform/notification.ts only if T058/T059 fail
- [x] T061 [US4] 🔧 device: K10 (ignore the Mute button until US5)

**Checkpoint**: the screen and notification show where the task is.

---

## Phase 7: User Story 5 - Go quiet mid-task (Priority: P2)

**Goal**: Mute/Unmute on the live screen and in the notification while a task runs.

**Independent Test**: quickstart K22, K23.

### Tests for User Story 5 (write first, confirm they fail) ⚠️

- [x] T062 [P] [US5] Extend src/components/Controls.test.tsx: an `onMute` prop with `muted` shows "Mute"/"Unmute" and calls `onMute(!muted)`
- [x] T063 [P] [US5] Extend src/screens/TaskTimerScreen.test.tsx: TU8 Mute/Unmute calls `controller.setMuted`, its label follows `state.definition.muted`, a "Muted" label shows while muted; the stored setting's `vibrateOnly` is unchanged after muting

### Implementation for User Story 5

- [x] T064 [US5] Add `onMute`/`muted` to src/components/Controls.tsx and wire it in src/screens/TaskTimerScreen.tsx and src/components/TaskTimerLiveView.tsx to pass T062 and T063
- [x] T065 [US5] Native third button (TN5): read `muted` (boolean or absent) in CadenceSessionModule.kt, keep it in SessionService.kt, and in SessionNotification.kt add "Mute" (`ACTION_MUTE`, action `mute`) or "Unmute" (`ACTION_UNMUTE`, action `unmute`) with its own request code when it is a boolean. Build with `npx expo run:android`
- [x] T066 [US5] 🔧 device: K10 (full), K22, K23

**Checkpoint**: all five stories work.

---

## Phase 8: Polish & Cross-Cutting Concerns

- [x] T067 [P] Add a "Task timer" section to README.md (what it does, vibrate only, the limits), matching the other modes' sections
- [x] T068 [P] Add a dated amendment note (2026-12, spec 007) to the Assumptions of specs/001-cue-engine/spec.md and specs/006-native-foreground-service/spec.md listing the changes in plan.md "Changes to earlier specs"
- [x] T069 Spec-vs-build review (Principle IX): walk FR-001–FR-027 and every contract row against the code; update spec.md/contracts in this branch where the build differs, and list the differences for the user
- [x] T070 `npm run check`, `npx expo-doctor`, local release build (quickstart §2)
- [ ] T071 🔧 device: K12, K13 (2-hour limits), K14 (8-hour task), K18 (permission diff); record timing-log summaries for K3–K6, K14, K19
- [ ] T072 PR `007-task-timer` → `develop` (base set explicitly), with device results and the amendment list. Claude opens it after the user's go-ahead

### Added after the device tests

The long checks in T071 wait for T077. Plans: [speech-plan.md](./speech-plan.md),
[power-plan.md](./power-plan.md).

- [x] T073 Spoken cues on time (speech plan): EX12, CT9, CT10, TN8, AU4–AU9, with tests first
- [ ] T074 🔧 device: K24–K29
- [x] T075 Less processor use, specs and failing tests: EX13, CT11, CT12, TN9
- [x] T076 Less processor use, code: timers, engine rate, hidden updates, plain service (TN10), lint rule
- [ ] T077 🔧 device: K33 first, then K30–K34; K11, K15 and K24 again; a short session in each other mode

### User Story 6 - Chunks of my own lengths (added 2026-12-19)

Plan: [plan.md](./plan.md) "Addition: custom chunks", research R16.

- [x] T078 [US6] Spec, research, data model, contracts and quickstart for custom chunks
- [x] T079 [US6] Tests first, settings and store: TS6, TS13, TS14, TS16–TS20 in src/taskTimer/settings.test.ts and store.test.ts; confirm they fail
- [x] T080 [US6] src/taskTimer/types.ts, settings.ts, store.ts to pass T079
- [x] T081 [US6] Tests then code, definition and cues: TD4, TC2 and a custom engine-level run (src/modes/taskTimer.test.ts, taskTimer.engine.test.ts, taskTimer.ts)
- [x] T082 [US6] Tests then code, screen: TU2, TU5, TU12 (src/screens/TaskTimerScreen.test.tsx, TaskTimerScreen.tsx)
- [x] T083 [US6] 🔧 device: K35 (passed 2026-12-19: 10:00 and 1:20:00 reminders exact, recovery after a kill, rows and recent row kept after a restart; the 1:00:00 reminder fell while the app was killed)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** → **Foundational (Phase 2)** → user stories → **Polish (Phase 8)**.
- Phase 2 blocks everything: the task mode relies on `complete()`, the limits, paused cues,
  `softBeep`, `vibrate` routing and the notification fields.

### User Story Dependencies

- **US1 (P1)**: after Phase 2. Creates the settings, store, mode, screen and live view the others
  extend.
- **US2 (P1)**: after US1 (extends settings.ts, store.ts, the handler and the screen).
- **US3 (P2)**: after US1; independent of US2 except that the row text shows " · vibrate" (TS15).
- **US4 (P2)**: after US1.
- **US5 (P2)**: after US2 (needs `vibrate` cues) and US4 (live view layout).

### Within Each Phase

- Tests before implementation; see them fail first.
- Types (T011) before the engine and controller; engine (T013) before the controller (T017).
- Kotlin tasks (T038, T050, T065) need a native build; the JS side is testable without it.

### Parallel Opportunities

- Phase 2 tests T003–T010 touch different files and can be written together; T014, T015, T016,
  T018, T021 can be implemented in parallel once T011 is done.
- In each story, the [P] test tasks can be written together.
- US3 and US4 can be done in either order after US2.

---

## Parallel Example: Phase 2

```text
Write together: T003 engine.paused.test.ts, T004 validate.test.ts, T005 record.test.ts,
T006 controller.test.ts, T007 notification.test.ts, T008 background.android.test.ts,
T009 cuePlayer.test.ts, T010 clock.test.ts
Then: T011 types → T012 fakes → T013 engine → T017 controller; T014/T015/T016/T018/T021 alongside
```

---

## Implementation Strategy

### Suggested agy sessions (one review and commit pair each)

1. Phase 1 + Phase 2 (foundation)
2. Phase 3 (US1, MVP) → device check T039
3. Phase 4 (US2) + Phase 5 (US3) → device checks T051, T056
4. Phase 6 (US4) + Phase 7 (US5) → device checks T061, T066
5. Phase 8 (polish), then the long device checks and the PR

### MVP First

Phases 1–3 give a working task timer with sound, Done, overtime, paused reminders and the limits.
Stop there for the device check before going on.

---

## Notes

- [P] tasks = different files, no dependencies on incomplete tasks
- Each guarantee ID must have at least one test; name tests after the ID (e.g. `it('TC4: …')`)
- Exact phrases and patterns are in the contracts and data model; copy them, do not paraphrase
- Keep personal details (names, emails, device models, home paths) out of code, tests and docs
