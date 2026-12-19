# Data Model: Task Timer

Entities for [spec.md](./spec.md). Decisions: [research.md](./research.md).

## TaskTimerSettings (stored)

The current task setting (FR-001). Part of the stored value below.

| Field             | Type                             | Range / default                                                       | Notes                                                                    |
| ----------------- | -------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `name`            | string                           | 0–40 chars, default `"Task"`                                          | Stored as typed; trimmed when used; empty after trim → `"Task"` (FR-003) |
| `totalSec`        | integer                          | 600–28 800, step 300, default 7 200                                   | 10 min – 8 h                                                             |
| `split`           | `'every' \| 'equal' \| 'custom'` | default `'every'`                                                     | Which split is in use (FR-006)                                           |
| `intervalSec`     | integer                          | 300 – `totalSec`, step 300, default 1 800                             | Kept while `split` is `'equal'`                                          |
| `chunkCount`      | integer                          | 2 – `floor(totalSec / 300)`, default 4                                | Kept while `split` is `'every'`                                          |
| `warnFiveMin`     | boolean                          | default `true`                                                        | "Warn 5 minutes before the end"                                          |
| `vibrateOnly`     | boolean                          | default `false`                                                       | Start muted (FR-026); mid-task mute does not change it (FR-027)          |
| `customChunksSec` | integer[] or `null`              | 1–12 entries, each 300–7 200 step 300, sum 600–28 800; default `null` | Custom chunks (FR-028, R16); kept while another split is in use          |

Rules:

- Changing `totalSec` brings `intervalSec` down to `totalSec` and `chunkCount` down to its new
  maximum when needed (never up).
- Quick choices set `intervalSec` to 900, 1 800, 2 700 or 3 600; a choice longer than `totalSec`
  is disabled. A choice is selected when `split === 'every'` and `intervalSec` equals it.
- With Custom, the task's total is the sum of `customChunksSec` (`taskTotalSec(s)`); `totalSec`
  is left as it is for the other splits.

## RecentTask (stored)

A copy of a setting recorded at Start (FR-007): `name` (trimmed, `"Task"` if empty), `totalSec`,
`split`, `intervalSec`, `chunkCount`, `warnFiveMin`, `vibrateOnly`, and `customChunksSec` when
`split` is `'custom'` (`null` otherwise).

- At most 5, newest first.
- Two entries are the same when all eight fields are equal (name compared case-sensitively after
  trimming). Starting an equal setting moves that entry to the top; otherwise the new entry goes
  on top and the sixth is dropped.

## Stored value

Key `task-timer:v1`:

```json
{
  "version": 1,
  "settings": {
    "name": "Write report",
    "totalSec": 7200,
    "split": "every",
    "intervalSec": 1800,
    "chunkCount": 4,
    "warnFiveMin": true,
    "vibrateOnly": false,
    "customChunksSec": null
  },
  "recent": [
    {
      "name": "Write report",
      "totalSec": 7200,
      "split": "every",
      "intervalSec": 1800,
      "chunkCount": 4,
      "warnFiveMin": true,
      "vibrateOnly": false
    }
  ]
}
```

Parsing (TS4): unreadable JSON, a non-object or another version → defaults and an empty list.
Otherwise each field is repaired on its own: wrong type → default; numbers snapped to their step
and clamped; then the cross-field rules above. A recent entry that is not an object, or whose
name is not a string, is dropped; its numbers are repaired like the settings; the list is cut to
5 and duplicates after repair are removed (first kept).

## Chunks

`chunkLengths(totalSec, split)` → `number[]` of whole seconds (R2). Its sum is always `totalSec`.

| Settings                      | Chunks                                           |
| ----------------------------- | ------------------------------------------------ |
| 2 h, every 30 min             | 1800 × 4                                         |
| 2 h, every 45 min             | 2700, 2700, 1800                                 |
| 2 h, every 2 h                | 7200                                             |
| 2 h, 5 equal                  | 1440 × 5                                         |
| 2 h, 7 equal                  | 1029, 1029, 1029, 1029, 1028, 1028, 1028         |
| Custom 10, 50, 20, 20, 20 min | 600, 3000, 1200, 1200, 1200 (the list as stored) |

`chunkSummary(settings)` gives the screen text (FR-005): `"4 chunks of 30 minutes"`,
`"3 chunks: 45 + 45 + 30 minutes"`, `"1 chunk of 2 hours"`, and past 4 uneven chunks
`"14 chunks of 35 minutes, last 25 minutes"` (8 h every 35 min). Equal chunks that differ by a
second count as equal (`"7 chunks of 17 minutes"`). Lengths here are shown rounded to the nearest minute,
as `h:mm` from 1 hour up (e.g. `"2 chunks of 1:30"`). Custom: `"5 chunks, 2 h in all"`,
`"1 chunk, 45 min"` (FR-028).

## Session definition (mode `task-timer`)

`taskTimerDefinition(settings)` (R1):

```ts
{
  modeId: 'task-timer',
  title: name,                              // trimmed, "Task" if empty
  phases: [
    ...chunkLengths(...).map((d, i, all) => ({
      kind: 'chunk',
      title: name,
      subtitle: all.length > 1 ? `Chunk ${i + 1} of ${all.length}` : undefined,
      durationSec: d,
    })),
    { kind: 'overtime', title: name, subtitle: 'Overtime', durationSec: null, maxSec: 7200 },
  ],
  settings: {                                // TaskVoice: what the cue handler reads
    name, totalSec, split, intervalSec, chunkCount, warnFiveMin,
    overtimeEverySec,                        // intervalSec, the chunk length rounded to the nearest minute (min 300), or 300 for custom
  },
  keepScreenOn: false,
  muted: vibrateOnly,                        // live: controller.setMuted replaces it (R14)
  notificationAction: 'done',
  pauseLimitSec: 7200,
}
```

## Engine and session additions (generic)

| Where               | Addition                                                 | Default / absent means                  |
| ------------------- | -------------------------------------------------------- | --------------------------------------- |
| `Phase`             | `maxSec?: number` (untimed phases only; integer ≥ 1)     | no limit                                |
| `SessionDefinition` | `pauseLimitSec?: number` (integer ≥ 1)                   | no paused cues, no limit                |
| `SessionDefinition` | `notificationAction?: 'skip' \| 'done'`                  | `'skip'`                                |
| `SessionDefinition` | `muted?: boolean`                                        | no mute control; `vibrate` cues dropped |
| `CueHandler`        | `pausedCueFor?(op: PausedCueOpportunity)`                | silent while paused                     |
| `Cue`               | `{ type: 'softBeep' }`                                   | —                                       |
| `Cue`               | `{ type: 'vibrate'; pattern: number[] }` (ms on/off/on…) | —                                       |
| `SessionSnapshot`   | `pausedElapsedMs: number`                                | 0 when not paused                       |
| `ResumeAssessment`  | `pausedElapsedMs?: number`                               | 0                                       |
| `NotificationState` | `action: 'skip' \| 'done'`; `muted: boolean \| null`     | `null` = no Mute button                 |
| `SessionAction`     | `'done'`, `'mute'`, `'unmute'`                           | —                                       |

`PausedCueOpportunity = { index: number; phase: Phase; pausedSec: number; at: number }`.

## States

```text
idle ──start──▶ running (chunk i) ──chunk ends──▶ running (chunk i+1) … ──last chunk ends──▶ running (overtime)
running ⇄ paused                (pause / resume; paused reminders every 5 min)
running|paused ──Done──▶ done   (chime + "<name> is done.")
running|paused ──Stop──▶ stopped
running (overtime) ──2 h over──▶ stopped   ("Stopping <name> after 2 hours over.")
paused ──2 h paused──▶ stopped             ("Stopping <name> after 2 hours paused.")
```

`muted` is orthogonal to these states: Mute/Unmute while running or paused changes only which
cues are played (R14).

## Vibration patterns (FR-026)

| Moment                                  | Pattern (ms)      |
| --------------------------------------- | ----------------- |
| Chunk end, overtime reminder            | `[200, 150, 200]` |
| 5-minute warning                        | `[200]`           |
| Time-up, Done, overtime or pause limit  | `[800]`           |
| Paused reminder                         | `[80]`            |
| Start, countdown, recovery announcement | none              |
