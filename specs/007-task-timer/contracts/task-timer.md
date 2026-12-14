# Contract: Task Timer Mode

The task timer's settings, store, definition, cues and screen. Every row is a guarantee with at
least one test. Engine, recovery and native changes it relies on: [engine-and-service.md](./engine-and-service.md).
Entities: [../data-model.md](../data-model.md).

Durations in phrases use `spokenHoursMinutes` (R7): "2 hours", "1 hour 30 minutes", "45 minutes".
`<name>` is the trimmed name, `"Task"` if empty.

## Settings and store (`src/taskTimer/`)

| ID | Function | Guarantee | Spec |
|---|---|---|---|
| TS1 | `defaultSettings()` | `{ name: 'Task', totalSec: 7200, split: 'every', intervalSec: 1800, chunkCount: 4, warnFiveMin: true, vibrateOnly: false }` | FR-001, FR-003 |
| TS2 | `adjust(s, 'totalSec', ±1)` | Moves by 300 within 600–28 800; then `intervalSec` ≤ total and `chunkCount` ≤ `floor(total/300)` (lowered only). `canAdjust` is false at each limit | FR-002 |
| TS3 | `adjust(s, 'intervalSec', ±1)` | Moves by 300 within 300 – `totalSec` | FR-002 |
| TS4 | `adjust(s, 'chunkCount', ±1)` | Moves by 1 within 2 – `floor(totalSec/300)` | FR-002, FR-006 |
| TS5 | `QUICK_INTERVALS`, `setInterval(s, sec)`, `quickState(s, sec)` | Choices 900/1800/2700/3600; `setInterval` sets `intervalSec` and `split: 'every'`; a choice is `disabled` above `totalSec` and `selected` when `split === 'every'` and `intervalSec === sec` | FR-002 |
| TS6 | `setSplit(s, split)` | Changes only `split`; the other split's value is kept | FR-006 |
| TS7 | `setName(s, text)` | Keeps the first 40 characters as typed (no trimming); `displayName(s)` trims and gives `"Task"` when empty | FR-003 |
| TS8 | `chunkLengths(totalSec, split)` | As in the data-model table; sum always equals `totalSec`; every entry an integer ≥ 1 | FR-006 |
| TS9 | `chunkSummary(s)` | Texts as in the data model ("4 chunks of 30 minutes", "3 chunks: 45 + 45 + 30 minutes", "14 chunks of 35 minutes, last 25 minutes", "1 chunk of 2 hours") | FR-005 |
| TS10 | `parseTaskTimer(raw)` | Unreadable, non-object or other version → `null`; otherwise each field repaired on its own (data model), recent entries repaired, deduplicated, cut to 5 | FR-004 |
| TS11 | `TaskTimerStore.get()` | Loads synchronously; on `null` uses defaults and an empty list and saves them without notifying | FR-004 |
| TS12 | `TaskTimerStore.update(fn)` | Saves the whole value under `task-timer:v1` on every change and notifies; a new store over the same key reads the same value | FR-004 |
| TS13 | `TaskTimerStore.recordStart(settings)` | Puts the trimmed copy on top of `recent`; an equal entry (all seven fields) moves to the top instead; at most 5 | FR-007 |
| TS14 | `TaskTimerStore.applyRecent(i)` | Copies entry `i` into `settings` (all seven fields) without starting; `recent` unchanged | FR-008 |
| TS15 | `setVibrateOnly(s, on)` | Changes only `vibrateOnly` | FR-001 |

## Definition (`src/modes/taskTimer.ts`)

| ID | Guarantee | Spec |
|---|---|---|
| TD1 | `taskTimerDefinition(s)` has one `chunk` phase per `chunkLengths` entry, in order, then one `overtime` phase (`durationSec: null`, `maxSec: 7200`) | FR-009 |
| TD2 | Chunk phases: `title` = name, `subtitle` = `"Chunk N of M"`; no subtitle when there is one chunk. Overtime: `title` = name, `subtitle` = `"Overtime"` | FR-021 |
| TD3 | `modeId: 'task-timer'`, `title` = name, `keepScreenOn: false`, `notificationAction: 'done'`, `pauseLimitSec: 7200` | FR-009, FR-016, FR-024, FR-025 |
| TD4 | `settings.overtimeEverySec` = `intervalSec` for `every`; for `equal`, the first chunk's length rounded to the nearest minute, at least 300 | FR-014 |
| TD5 | Every definition built from settings in range passes `validateDefinition` (EX11) | FR-017 |
| TD6 | `muted` equals `vibrateOnly` | FR-026, FR-027 |

## Cues (`taskTimerMode.cueFor(definition)`)

`elapsedBefore(i)` is the sum of the chunk lengths before chunk `i`; `total` is their sum.

| ID | When | Cue(s) | Spec |
|---|---|---|---|
| TC1 | Chunk 0, `isPhaseStart`, `sec === 0`, split `every`, more than one chunk | say "Starting <name>. <total>, with a reminder every <interval>." `interrupt` | FR-010 |
| TC2 | Same, split `equal` | say "Starting <name>. <total>, in <N> parts." `interrupt` | FR-010 |
| TC3 | Same, one chunk | say "Starting <name>. <total>." `interrupt` | FR-010 |
| TC4 | Chunk `i > 0`, `isPhaseStart`, `sec === 0` | say "<elapsedBefore(i)> done. <total − elapsedBefore(i)> left." `interrupt` | FR-012 |
| TC5 | Any chunk, `remaining` 3 or 2 → `beep`; `remaining` 1 → `beepLast` | as stated | FR-011 |
| TC6 | Last chunk, `warnFiveMin`, `durationSec > 300`, `remaining === 300` | say "5 minutes left." | FR-013 |
| TC7 | `warnFiveMin` off, or last chunk ≤ 300 s | no TC6 cue | FR-013 |
| TC8 | Overtime, `isPhaseStart`, `sec === 0` | `chime`, then say "Time's up for <name>. Tap Done when you finish." (`offsetMs: 700`) `interrupt` | FR-014 |
| TC9 | Overtime, `0 < sec < maxSec`, `sec % overtimeEverySec === 0` | `beep`, then say "<sec> over." (`offsetMs: 400`) | FR-014 |
| TC10 | Overtime, `sec === maxSec` | say "Stopping <name> after 2 hours over." `interrupt` | FR-016 |
| TC11 | `isPhaseStart` with `sec > 0` (recovery or catch-up) | chunk: say "<name>. <time left in task> left." overtime: say "<name>. <sec> over." `interrupt` | FR-017 |
| TC12 | `completion(at)` (Done) | `chime`, then say "<name> is done." (`offsetMs: 700`) | FR-015 |
| TC13 | `pausedCueFor`, `pausedSec % 300 === 0`, `pausedSec < pauseLimitSec` | `softBeep`, then say "<name> is paused." (`offsetMs: 400`) | FR-025 |
| TC14 | `pausedCueFor`, `pausedSec === pauseLimitSec` | say "Stopping <name> after 2 hours paused." `interrupt` | FR-025 |
| TC15 | Every other second | `null` | — |
| TC16 | Every cue list above also contains exactly one `{ type: 'vibrate', pattern }`, per the data-model table: TC4 and TC9 `[200, 150, 200]`; TC6 `[200]`; TC8, TC10, TC12, TC14 `[800]`; TC13 `[80]`. TC1–TC3, TC5 and TC11 contain none. The handler output does not depend on `muted` (routing is the controller's job, CT7) | FR-026 |

One engine-level test (fake clock) runs a 10-minute task every 5 minutes with a 5-minute pause in
chunk 2, 10 minutes of overtime and Done, and checks every cue and its due time. A controller-level
test runs the same task muted from the start and mutes/unmutes another mid-chunk, checking which
cues reach the `FakeCuePlayer`.

## Screen (`src/screens/TaskTimerScreen.tsx`)

| ID | View | Guarantee | Spec |
|---|---|---|---|
| TU1 | Home | Tile "Task timer", description "Work on a task for a set time, with reminders along the way.", opens `/task-timer`; "In progress" while a task session runs or is paused | FR-023 |
| TU2 | Settings | Name field (filled with the stored name; "Task" by default), total stepper, split choice ("Remind every" / "Split into") with the active value's stepper, quick choices under "Remind every", warning switch, "Vibrate only" switch, chunk summary, recent list, Start | FR-018 |
| TU3 | Settings | Typing in the name field saves each change (TS7); the field is a `TextInput` from `@/components/Text` | FR-003, FR-004 |
| TU4 | Settings | Start calls `recordStart(settings)` and `controller.start(taskTimerDefinition(settings))` | FR-007, FR-009 |
| TU5 | Settings | Recent list hidden when empty; each row "<name> · <total> · every <interval>" or "· <N> parts", plus " · vibrate" when vibrate only, e.g. "Write report · 2 h · every 30 min"; tapping applies it (TS14) | FR-008 |
| TU6 | Live, chunk | Name; time left in the task (`total − totalElapsedMs`) in large text; "Chunk N of M" (hidden for one chunk); "Next reminder in m:ss" (hidden on the last chunk); "Elapsed h:mm:ss"; "Paused" label when paused | FR-019 |
| TU7 | Live, overtime | "Overtime" and the time over (`phaseElapsedMs`) counting up, in large text, in the overtime colour; elapsed | FR-020 |
| TU8 | Live | Controls are Pause/Resume, Done, Mute/Unmute, Stop; no Back or Skip. Done calls `controller.complete()`; Mute/Unmute calls `controller.setMuted(!muted)` and its label follows `state.definition.muted`; a "Muted" label shows while muted | FR-015, FR-024, FR-027 |
| TU9 | Ended | "Done" or "Stopped", elapsed (`totalElapsedMs`), and "<m:ss> over" when the last phase was overtime; Start again shows the settings | FR-022 |
| TU10 | Any | A session of another mode never takes over this screen; a task session recovered after a kill opens it (`route: '/task-timer'`) | FR-023 |
