# Contract: Engine, Controller, Recovery and Notification Additions

Generic additions the task timer needs. All are optional for other modes: a definition without
the new fields behaves exactly as before, and the existing spec 001–006 tests stay green
unchanged except where a row below says otherwise. Decisions: [../research.md](../research.md).

## Engine (`src/engine/`)

| ID   | Guarantee                                                                                                                                                                                                                                                                                                                        | Research    |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| EX1  | `complete()` while running or paused: calls `onCancelPending`, adds the current phase's elapsed time (paused time excluded) to the total, delivers `handler.completion(now)` at `now`, and ends as `done`                                                                                                                        | R3          |
| EX2  | `complete()` when idle, done or stopped does nothing                                                                                                                                                                                                                                                                             | R3          |
| EX3  | Untimed phase with `maxSec`: `cueFor` is offered for `sec` 0 … `maxSec` (not beyond); once `phaseStart + maxSec` s has passed the engine ends as `stopped`, delivers no completion cue, and does **not** call `onCancelPending` at that moment. The `maxSec` second is never dropped as stale: after a gap it is offered due now | R4          |
| EX4  | Paused, definition has `pauseLimitSec` and handler has `pausedCueFor`: each tick offers every whole `pausedSec` ≥ 1 due before `now + 1 s`, once each, with `at = pausedAt + pausedSec × 1000`; a second more than 2 s late is dropped, except the limit second (EX6)                                                            | R5          |
| EX5  | `resume()` after paused offers calls `onCancelPending` first; a later pause starts again at `pausedSec` 1                                                                                                                                                                                                                        | R5          |
| EX6  | Paused until `pausedAt + pauseLimitSec` s: the limit second is offered (EX4; after a gap of more than 2 s it is offered due now, not dropped), then the engine ends as `stopped` without calling `onCancelPending` at that moment                                                                                                | R4          |
| EX7  | Without `pauseLimitSec` or without `pausedCueFor`, nothing is offered while paused and there is no pause limit                                                                                                                                                                                                                   | R5          |
| EX8  | `snapshot().pausedElapsedMs` is `now − pausedAt` while paused, else 0                                                                                                                                                                                                                                                            | R9          |
| EX9  | After `stop()`, `complete()` or a limit, `snapshot().phaseElapsedMs` is the time spent in the last phase and `totalElapsedMs` includes it. **Changes** the existing stopped snapshot (was `phaseElapsedMs: 0`); update the affected 001 tests in the same commit                                                                 | R10         |
| EX10 | `startAt({ …, paused: true, pausedElapsedMs })` sets `pausedAt = now − pausedElapsedMs`, so paused offers continue from the next whole second                                                                                                                                                                                    | R9          |
| EX11 | `validateDefinition`: `maxSec` only on untimed phases, integer ≥ 1; `pauseLimitSec` integer ≥ 1; `notificationAction` is `'skip'` or `'done'`; `muted`, if present, is a boolean                                                                                                                                                 | R4, R8, R14 |

The engine is the only place that decides a session's end; the handler stays pure.

## Controller (`src/session/controller.ts`)

| ID  | Guarantee                                                                                                                                                                                                                                                             | Research |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| CT1 | `complete()` calls the active engine's `complete()`; wind-down follows as for `done`                                                                                                                                                                                  | R3       |
| CT2 | A notification action `'done'` calls `complete()`; `'skip'` still calls `skip()`                                                                                                                                                                                      | R8       |
| CT3 | When the engine ends as `stopped` by itself (a limit), the controller clears the record and winds down as for `done` (service kept 4 s so the phrase is heard), then stops the service. `stop()` from the user still stops at once                                    | R4       |
| CT4 | The record is refreshed every 60 s while running **or paused**                                                                                                                                                                                                        | R9       |
| CT5 | The notification state passed to `background.start` and `update` carries `action` from `definition.notificationAction ?? 'skip'` and `muted` from `definition.muted ?? null`                                                                                          | R8, R14  |
| CT6 | `setMuted(m)` on a session whose definition has `muted`: replaces the active definition with `muted: m`, calls `player.silence()`, publishes the state, updates the notification, saves the record. On a session without `muted`, or with no session, it does nothing | R14      |
| CT7 | Cue routing: with `definition.muted === true` only `vibrate` cues are passed to the player; otherwise `vibrate` cues are dropped and the rest are passed as before                                                                                                    | R14      |
| CT8 | Notification actions `'mute'` and `'unmute'` call `setMuted(true)` / `setMuted(false)`                                                                                                                                                                                | R14      |

## Recovery (`src/session/record.ts`)

| ID  | Guarantee                                                                                                                                                | Research |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| TR1 | `toRecord` for a paused snapshot stores `pausedAt = now − pausedElapsedMs` and `phaseStartAt = pausedAt − phaseElapsedMs`; running records are unchanged | R9       |
| TR2 | `assessRecord` for a paused record returns `paused: true`, the same `phaseElapsedMs` as before, and `pausedElapsedMs = now − pausedAt`                   | R9       |
| TR3 | Paused record whose definition has `pauseLimitSec` and `now − pausedAt ≥ pauseLimitSec × 1000` → `interrupted('finished')`                               | R9       |
| TR4 | Running record that walks into an untimed phase with `maxSec` whose limit has passed → `interrupted('finished')`                                         | R9       |
| TR5 | Records written before this change (paused `pausedAt` = write time) still parse and resume                                                               | R9       |
| TR6 | A record saved after `setMuted` resumes with the same `muted` (it is part of the stored definition)                                                      | R14      |

## Notification (`src/platform/notification.ts`, `modules/cadence-session`)

| ID  | Guarantee                                                                                                                                                                                                                                                    | Research |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| TN1 | `notificationState()` returns `action: definition.notificationAction ?? 'skip'`; text and timer unchanged (overtime: `"Overtime: <name>"` with an `elapsed` timer; paused: `"Paused · …"`)                                                                   | R8       |
| TN2 | `startService` and `updateNotification` read `action` (default `skip`). `skip` builds the existing "Skip" button; `done` builds a "Done" button (`ACTION_DONE`, check icon) whose broadcast emits `onAction { action: 'done' }` for the current session only | R8       |
| TN3 | `SessionAction` and `SessionActionEvent.action` include `'done'`, `'mute'` and `'unmute'`                                                                                                                                                                    | R8, R14  |
| TN5 | `notificationState()` returns `muted: definition.muted ?? null`. Native: a boolean adds a third button, "Mute" (`ACTION_MUTE`, emits `mute`) when false, "Unmute" (`ACTION_UNMUTE`, emits `unmute`) when true; `null` adds none                              | R14      |
| TN6 | Native `vibratePattern(timings)` vibrates the on/off pattern once with alarm usage attributes; `src/platform/audio.*` exports it (iOS no-op)                                                                                                                 | R15      |
| TN4 | iOS: no change (`background.ios.ts` stays a no-op)                                                                                                                                                                                                           | —        |

## Audio (`src/audio/`)

| ID  | Guarantee                                                                                                                                         | Research |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| AU1 | `softBeep` plays `assets/sounds/beep-soft.wav` with the same scheduling, focus, ducking and timing-log handling as `beep`                         | R6       |
| AU2 | `npm run sounds` (`scripts/gen-sounds.mjs`) writes `beep-soft.wav` too, and leaves the existing three files byte-for-byte unchanged               | R6       |
| AU3 | A `vibrate` cue is played at its due time by calling `vibratePattern(pattern)`; it never requests or holds audio focus and is logged as `vibrate` | R15      |
