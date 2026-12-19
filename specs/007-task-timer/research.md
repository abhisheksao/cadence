# Research: Task Timer

Decisions for [spec.md](./spec.md). Each one says what was chosen, why, and what else was
considered. Codes (EX, TC, TS, TN, TR, TU) refer to [contracts/](./contracts/).

## R1. A task is a session of chunk phases plus one overtime phase

- **Decision**: `taskTimerDefinition(settings)` builds one timed phase per chunk
  (`kind: 'chunk'`, `title: <name>`, `subtitle: 'Chunk N of M'`, or no subtitle for a single
  chunk) followed by one untimed phase (`kind: 'overtime'`, `title: <name>`,
  `subtitle: 'Overtime'`, `durationSec: null`, `maxSec: 7200`). The definition title is the name;
  the mode id is `task-timer`.
- **Rationale**: the engine already runs timed phases to the clock and holds untimed phases
  until the user acts (spec 002), and the notification already counts up for untimed phases
  (spec 006). Because overtime is a phase, recovery, the notification and the snapshot cover it
  with no special cases. The phase title and subtitle give exactly the notification text in
  FR-021 through the existing `subtitle: title` rule.
- **Alternatives**: a timed-only session that the controller restarts as "overtime" (two sessions,
  recovery breaks across the seam); overtime as many 30-minute timed phases (the count-up becomes
  a countdown, and the reminder interval leaks into the phase list).

## R2. Splitting the total into chunks

- **Decision**: one pure function `chunkLengths(totalSec, split)`.
  - `every`: `floor(total / interval)` chunks of `interval`, plus one chunk of the rest if the
    rest is above 0 (2 h every 45 min → 2700, 2700, 1800).
  - `equal`: `N` chunks of `floor(total / N)` seconds; the first `total mod N` chunks get one
    second more (2 h in 7 → four of 1029 s, three of 1028 s). The sum is always the total.
- **Rationale**: whole seconds keep the engine contract (`durationSec` is an integer ≥ 1) and the
  sum keeps "time left" exact. Putting the odd seconds first keeps the list stable and testable.
- **Alternatives**: rounding chunks to whole minutes in `equal` mode (the sum drifts from the
  total); fractional seconds (breaks `validateDefinition`).

## R3. Done ends the session from any phase: `Engine.complete()`

- **Decision**: add `complete()` to the engine and controller. It cancels pending cues, adds the
  current phase's elapsed time to the total, and finishes as `done` with `handler.completion(now)`
  (chime + "<name> is done."). The task timer's Done button and the notification's Done action
  call it. `skip()` is unchanged for other modes.
- **Rationale**: Done must work in a chunk as well as in overtime (FR-015). `skip()` in a chunk
  would move to the next chunk, not end the task.
- **Alternatives**: `stop()` then play the chime from the screen (the cue bypasses the player's
  scheduling and the ended view would say "Stopped").

## R4. Limits that stop a session by themselves

- **Decision**: two optional, mode-agnostic engine limits:
  - `Phase.maxSec` (untimed phases only): the engine offers seconds `0 … maxSec` of the phase and,
    once `maxSec` has passed, finishes as `stopped` **without** cancelling pending cues.
  - `SessionDefinition.pauseLimitSec`: the engine offers paused seconds `1 … pauseLimitSec` and,
    once the limit has passed, finishes as `stopped` the same way.

  The mode's handler says the stopping phrase on the last offered second (`sec === maxSec`, or
  `pausedSec === pauseLimitSec`). The controller winds the service down on an engine-initiated
  `stopped` as it does on `done`, so the phrase is heard.

- **Rationale**: the limits live in plain data, so recovery and validation see them, and the
  engine stays the one place that decides when a session ends. The handler stays pure.
- **Alternatives**: a controller timer (not on the session clock, lost on recovery); a timed
  7200-second overtime phase (ends as `done` with the completion chime, and the notification
  would count down).

## R5. Cues while paused

- **Decision**: the engine keeps its 100 ms tick while paused (it already does; the tick just
  returns early today). When the definition has `pauseLimitSec` and the handler has the optional
  `pausedCueFor(op)`, each tick while paused offers every whole paused second due within the 1 s
  look-ahead, with `{ index, phase, pausedSec, at }`. The task handler returns
  `[{ type: 'softBeep' }, { type: 'say', text: '<name> is paused.', offsetMs: 400 }]` when
  `pausedSec % 300 === 0` and below the limit, and the stopping phrase at the limit. `resume()`,
  `complete()` and `stop()` cancel cues handed out ahead (`onCancelPending`).
- **Rationale**: the paused reminder needs the same screen-off timing and focus handling as every
  other cue (FR-025). The 006 service keeps running while paused (heartbeat and wake lock are
  independent of the engine status), so the tick keeps firing with the screen off.
- **Alternatives**: an Android alarm (native code, and a second timing path to keep in step);
  scheduling from the screen (dies with the screen).

## R6. Sounds

- **Decision**:
  - Chunk countdown: `beep` at 3 and 2, `beepLast` at 1 (there is always a next phase, overtime).
  - Time-up: `chime`, then the phrase. Done: `chime`, then "<name> is done." (same sound: both
    mean the task is over).
  - Overtime reminder: `beep`, then "<time> over.".
  - Paused reminder: a new cue type `softBeep`, a new asset `assets/sounds/beep-soft.wav`: a short
    (about 120 ms) sine at a lower pitch than `beep`, about 12 dB quieter (gain about 0.15 vs 0.6).
    It is added to the existing generator `scripts/gen-sounds.mjs` (`npm run sounds`) and committed
    like the other sounds.
- **Rationale**: FR-025 asks for a beep that is quieter and distinct. A new asset is clearer than
  playing `beep.wav` at a lower volume, which still sounds like a countdown. The existing
  generator already documents how every cue sound is made.
- **Alternatives**: `beep.wav` on a second player at 35 % volume (quieter, not distinct);
  a third-party sound (licence to track).

## R7. Spoken durations in hours and minutes

- **Decision**: a new `spokenHoursMinutes(sec)` in `src/format/clock.ts`: rounds to the nearest
  minute and says "2 hours", "1 hour 30 minutes", "45 minutes"; never seconds, never "0 minutes"
  (a value under 30 s rounds up to "1 minute", which cannot happen with 5-minute steps but keeps
  the function total). The existing `spokenDuration` stays for other modes.
- **Rationale**: FR-012 rounds to the nearest minute; equal chunks can be 17:09.

## R8. Notification buttons per session

- **Decision**: `SessionDefinition` gains optional `notificationAction: 'skip' | 'done'`
  (absent = `'skip'`). `notificationState()` copies it into `NotificationState.action`. The native
  module reads `action` in `startService` and `updateNotification` and builds the second button as
  either "Skip" (`ACTION_SKIP`, icon `ic_media_next`) or "Done" (`ACTION_DONE`, a check icon),
  with action string `done`. `SessionAction` gains `'done'`; the controller maps it to
  `complete()`. A third button is added when `NotificationState.muted` is a boolean (sessions with
  `definition.muted` set): "Mute" (`ACTION_MUTE`) or "Unmute" (`ACTION_UNMUTE`), emitting
  `onAction { action: 'mute' | 'unmute' }`; `null` means no third button (R14).
- **Rationale**: one field keeps the native side generic: it renders what it is told. Other modes
  keep "Skip" with no change to their definitions.
- **Alternatives**: hide the second button for tasks (Done is the main thing to do from the lock
  screen); a mode-id switch in Kotlin (native code learning about modes).

## R9. Recovery while paused and across the limits

- **Decision**:
  - `SessionSnapshot` gains `pausedElapsedMs` (0 unless paused).
  - `toRecord` stores the real pause start: `pausedAt = now − pausedElapsedMs`, and
    `phaseStartAt = (pausedAt ?? now) − phaseElapsedMs`, so `pausedAt − phaseStartAt` is still the
    phase position.
  - The controller refreshes the record every 60 s while running **or paused** (today: running
    only). A paused session whose process is alive stays resumable.
  - `assessRecord` returns `pausedElapsedMs = now − pausedAt` for paused records, and returns
    `interrupted('finished')` when a pause limit or an untimed phase's `maxSec` has passed while
    the app was dead.
  - `Engine.startAt` takes `pausedElapsedMs` and continues the paused reminders from it.
- **Rationale**: without the real pause start, a recovered task would restart its 5-minute count
  and could pause for 2 hours more than allowed. Refreshing while paused fixes a gap that only
  matters now that a pause can last 2 hours: the record would turn stale after 1 hour.
- **Alternatives**: a task-specific record (two recovery paths).

## R10. Stopped and done snapshots keep the time actually spent

- **Decision**: when the engine finishes, it freezes the current phase's elapsed time. After
  `stop()`, `complete()` or a limit, `snapshot().phaseElapsedMs` is the time spent in the last
  phase and `totalElapsedMs` includes it. A natural end keeps today's values.
- **Rationale**: the ended view shows the elapsed time and the time over (FR-022). Today a stopped
  snapshot reports `phaseElapsedMs = 0`, dropping the partial phase, and run / walk's "Stopped"
  view under-reports by the same amount; this fixes both.

## R11. Settings and recent tasks in one stored value

- **Decision**: key `task-timer:v1` holds `{ version: 1, settings, recent }`. `TaskTimerStore`
  loads it synchronously, repairs it field by field (out-of-range values clamped and snapped to
  5-minute steps; an interval above the total set to the total; a chunk count above the maximum
  set to the maximum; a broken recent entry dropped), and saves on every change. The name is
  stored as typed (up to 40 characters) and trimmed when a session or recent entry is built.
- **Rationale**: one value means the setting and the recent list can never be half-written
  relative to each other. Storing the name untrimmed lets the user type a space between words.
- **Alternatives**: two keys (two writes per Start); trimming on every keystroke (eats the space
  the user just typed).

## R16. Custom chunks (added 2026-12-19, User Story 6)

- **Decision**: a third split, `'custom'`, with its own field `customChunksSec: number[] | null`:
  each entry 300–7 200 s in 300 s steps, 1–12 entries, sum 600–28 800 s. `null` until Custom is
  first chosen; `setSplit(s, 'custom')` then fills it from `chunkLengths` of the split in use if
  every chunk fits, otherwise with 4 × 1 800. With Custom, the task's total is the sum
  (`taskTotalSec(s)`); `totalSec` stays as the total of the other two splits. Overtime reminds
  every 300 s. The start phrase is the "Split into" one ("in N parts").
- **Stored value**: still `task-timer:v1`. The new field is optional: a value written before this
  change has none and parses as `null`. A broken list (not an array, a bad entry, too many, sum out
  of range) is repaired entry by entry like the other numbers, then cut to 12; if it is still out
  of range it becomes `null`, and a stored `split: 'custom'` without a usable list becomes 4 × 1 800.
- **Recent tasks**: an entry keeps the list only when its split is Custom (`null` otherwise), so two
  "every 30 min" tasks never differ by a hidden list. Applying an entry without a list keeps the
  current one, as the other splits' hidden values are kept.
- **Rationale**: the engine already runs phases of any length, so only the settings, the store,
  the definition and the screen change. No native or engine change, no new permission. Deriving
  the total means it can never disagree with the chunks.
- **Alternatives**: chunk lengths as free text ("10 50 20 20 20": quick, but needs the keyboard
  and parsing errors); a total plus a last chunk that takes the rest (more taps, can go negative);
  overtime every last-chunk length (the user chose 5 minutes).

## R12. Screen and controls

- **Decision**: `Controls` gains props `onDone?` and `skipBack?: boolean` (default `true`).
  The task live view renders `Controls` with `skipBack={false}` and `onDone`, giving
  Pause/Resume, Done and Stop. Other screens are unchanged. The task timer has no "Keep screen
  on" option (`keepScreenOn: false`).
- **Rationale**: one controls component keeps the look consistent; the defaults keep other
  screens' tests green.

## R13. Long sessions

- **Decision**: no change to the 006 service. It uses the `mediaPlayback` foreground service type,
  which has no time limit, renews its 10-minute wake lock on every 2 s heartbeat, and keeps
  running while paused. The device check K14 runs an 8-hour task with the screen off.
- **Risk**: OEM battery managers. Covered by the battery exemption (spec 001) and recovery.

## R14. Vibrate only, set before Start and switchable mid-task

- **Decision**:
  - The setting gains `vibrateOnly` (default off). `SessionDefinition` gains optional
    `muted?: boolean`; the task timer always sets it (from `vibrateOnly`), other modes leave it
    out, which means "no mute control".
  - The cue handler stays pure and **always returns both forms** for each moment: the audible cues
    and one `{ type: 'vibrate', pattern }` cue (TC16). The controller routes them at hand-out time:
    with `definition.muted === true` only `vibrate` cues reach the player; otherwise `vibrate` cues
    are dropped. Modes that never emit `vibrate` are unaffected.
  - `controller.setMuted(m)` replaces the active definition with `{ ...definition, muted: m }`,
    calls `player.silence()` (drops cues already handed out within the 1 s look-ahead and any
    speech in progress), publishes the new state, updates the notification, and saves the record.
    Because the record stores the definition, recovery restores the muted state with no extra
    field. The stored setting and recent list are not touched.
  - Patterns (ms, on/off/on…): chunk end and overtime reminder `[200, 150, 200]`; 5-minute warning
    `[200]`; time-up, Done and limit stops `[800]`; paused reminder `[80]`. No vibration for the
    start, the countdown or recovery announcements.
- **Rationale**: keeping the handler pure and deterministic (a recovered session gets the same
  cues) while letting a runtime flag choose the output. Routing in the controller keeps the engine
  unaware of muting.
- **Alternatives**: rebuilding the engine with a new handler on mute (loses the cursor, risks
  double cues); a `muted` argument to `cueFor` (makes the handler depend on runtime state, so
  recovery tests need a second input).

## R15. Vibration that works with the screen off and the ringer silent

- **Decision**: a new native function `vibratePattern(timings: number[])` in the local module,
  using `VibrationEffect.createWaveform([0, …timings], -1)` with `AudioAttributes` usage
  `USAGE_ALARM` (API 26+), and the long-array form with the same attributes below API 26.
  `src/platform/audio.*` exports `vibratePattern`; iOS is a no-op until spec 009. The player
  plays a `vibrate` cue on its due time (same latency-free scheduling as a sound with 0 ms
  latency), never requests audio focus for it, and logs it as `vibrate` in the timing log.
  `VIBRATE` is already in the merged manifest (no new permission; K18 checks).
- **Rationale**: React Native's `Vibration` API uses default attributes, which some Android builds
  suppress on silent; alarm usage is the documented way to be felt then. The service keeps the
  process alive with the screen off, so a JS-timed vibration fires on time like a beep.
- **Alternatives**: RN `Vibration.vibrate(pattern)` (no attributes; may be silenced); a
  notification with a vibration pattern (channel settings decide, not the app).
