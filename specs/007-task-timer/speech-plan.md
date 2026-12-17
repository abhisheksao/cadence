# Plan: Spoken cues on time

**Status**: phone trial passed 2026-12-17 (results below); implementation under review. **Branch**: `007-task-timer`
**Amends on approval**: spec 001 (SC-001, research R3/R4), spec 006 ("native text-to-speech is out of
scope"), spec 007 contracts. **Needed before**: K14, which checks cue timing.

## Problem

Measured on the test phone, release build, 2026-12-16 (absolute error against the due time):

| Cue                               | Count | p50     | p95     | Target (SC-001) |
| --------------------------------- | ----- | ------- | ------- | --------------- |
| Speech                            | 31    | 1313 ms | 4874 ms | 300 ms          |
| Beeps and chime (all four sounds) | 31    | —       | ≤ 90 ms | 150 ms          |

The player calls `speak()` at most 0.9 s early. The phone's voice engine then generates the phrase,
which took from under 1 s to more than 4 s. Asking earlier by a fixed amount does not help: with
that spread, some phrases would come seconds too soon, over the 3-2-1 beeps.

## Approach

Generate each upcoming phrase to a sound file about 60 s ahead, load it, and play it at its due time
the way beeps are played. If the file is not ready, speak live as today, so no phrase is ever lost.

### 1. Engine: which phrases are coming (`src/engine/engine.ts`)

`upcoming(withinMs): Cue[]`, read-only. It calls the mode's `cueFor`, which is already required to be
pure, and delivers nothing. No second cursor to keep in step with pause, skip and back. In order:

1. Cues due within the window, across phase ends, and the completion cue if it falls inside.
2. While paused: paused reminders inside the window, then the cues that follow a resume.
3. A recovered, paused session: the phrase announced on resume.
4. Always: the next phase's start cue and the completion cue, because Skip and Done can come at any
   moment. This also covers the untimed steps of the morning routine.

### 2. Controller: ask regularly (`src/session/controller.ts`)

Every 2 s (with the heartbeat), and right after start, resume, skip, back and mute changes, pass the
texts of the upcoming `say` cues to `player.prepare(texts)`. While muted, pass an empty list.

### 3. Player: prepare, then play (`src/audio/cuePlayer.ts`, new `src/audio/phraseCache.ts`)

- `prepare(texts)` is safe to repeat. It generates what is missing, soonest first, one at a time.
  Phrases are keyed by text, so "Inhale." is generated once. Least recently needed ones are removed
  above a cap (start with 24, confirm in the spike).
- `play(say)`: prepared → start the loaded player at `at - BEEP_LATENCY_MS`; not prepared → the
  present live path, unchanged.
- **One voice at a time.** `interrupt: true` stops live and prepared speech. Without it, a phrase
  waits for the one being spoken, as the live queue does now.
- **Live speech goes first.** The voice engine handles one request at a time (seen in the trial), so
  a live phrase MUST cancel file generation in progress, which is retried afterwards.
- Focus, ducking, the 1 s hold, focus loss and `silence()` treat prepared speech like live speech.
- Players from `createAudioPlayer` are not released automatically: call `remove()` on eviction and
  when the session ends.

### 4. Native: text to file (`modules/cadence-session`, `src/platform/speech.*`)

- `synthesizeSpeech(text): Promise<string | null>` using Android's own `TextToSpeech`, plus
  `cancelSpeechSynthesis()`, `deleteSpeechFile(uri)` and `clearSpeechFiles()`. Any failure resolves `null`, meaning speak live.
- Same language, rate (1.05) and voice as the live path.
- Files go in the app's cache folder under random names, since phrases contain task names. They are
  deleted when the session ends and at the next start. Phrase text is never logged (FR-022a).
- iOS and web resolve `null`, so they keep speaking live (Principle IV).
- No new dependency or permission, and no network use by Cadence.

### 5. Timing log

`CADENCE_CUE` v=1 lines keep their exact format (CP9). One extra line per phrase,
`CADENCE_SPEECH v=1 planned=<ms> source=prepared|late|live`, shows which path was used and whether a
live phrase should have been ready.
`scripts/timing-report.mjs` reports `live` ones separately, and also learns `softBeep` and `vibrate`,
which it ignores today.

## What stays a little late

Phrases with no time to prepare: the first one after Start, and the one after resuming a session that
was killed while running. They are spoken live, as now.

## Alternatives considered

- **Raise the early-start limit above 0.9 s**: the delay varies too much (see Problem).
- **Keep the engine warm with silent phrases**: warm engines were also seconds late here.
- **Recorded clips**: task names and routine steps are free text.
- **A fully native speech player**: more native code, and audio focus would need redoing.

## Trial results (2026-12-17)

Test phone, release build, screen off, music playing. The trial code is not in this repository.

| Question                                      | Result                                                                                      |
| --------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Time to generate a phrase (45 different ones) | p50 3.3 s; longest phrase 5.1 to 15.9 s; none failed                                        |
| Start error of prepared phrases (18 plays)    | 21 to 79 ms early                                                                           |
| Silence at the start of a file                | 19 to 106 ms, about the same each time for a phrase; it offsets the early start above       |
| 24 players loaded at once                     | No errors, 63 to 161 ms each                                                                |
| Live phrase while a file is being generated   | 6.8 to 16.0 s late; 1.4 to 3.4 s when generation is cancelled first; 0.7 to 2.6 s when idle |
| Voice                                         | Engine reports the same voice; by ear, voice and volume are the same (user)                 |
| Music                                         | Gets quieter and comes back (user)                                                          |

What this changes: the window goes from 30 s to 60 s, because two long phrases in a row can take
over 30 s; and cancelling for live speech is required, not a precaution. The early start stays the
same as for beeps. Generating a phrase twice is fast because the engine caches it, so timings must
always be measured with new phrases.

## Steps

Each step stops for review before any commit. Tests come first (Principle VII).

0. **Commit the pending fixes**, once reviewed: resume position (TR7), the lost tap after typing
   (TU11), the hidden battery link (TN7).
1. **Spike on the phone, thrown away afterwards.** Go on only if:
   - the longest phrase is generated well inside 30 s, five times in a row, with the screen off
     (otherwise widen the window and repeat);
   - the file uses the same voice as live speech, by ear;
   - silence at the start of the file is under 100 ms, or is constant and can be compensated. The
     timing log cannot see it: it records when playback starts, not when the voice is heard;
   - 24 loaded players cause no errors, and music ducks without pausing.
2. **Amend the specs and contracts**: EX12 (`upcoming`), CT9 (when `prepare` is called), AU4–AU9
   (prepared, fallback, one voice, live first, focus and `silence()`, clean-up), TN8 (native).
3. **Failing tests, then code**: engine → phrase cache and player → controller → timing report →
   native module. Finish with `npm run check` and a release build.
4. **Short device checks** (K24 to K29), including one quick session in each of the other modes, because
   they share this player.
5. **K19** with the phone on silent, then the long runs: **K12** (2 h), **K13** (2 h and a short
   task), **K14** (8 h). About 12 hours of phone time in total, so probably more than one day.
6. **PR into `develop`**, only when the user says so.

## Device checks

K24 to K29 in [quickstart.md](./quickstart.md).

## Risks

| Risk                                     | Answer                                                       |
| ---------------------------------------- | ------------------------------------------------------------ |
| Generating files blocks a live phrase    | Live speech cancels it (AU7); K25                            |
| Voice or volume differs from live speech | Checked in the spike, before building on it                  |
| Change affects every mode                | Live path kept as the fallback; K25–K27                      |
| More battery use over 8 h                | Phrases are generated once each; compare battery drop in K14 |

## Decisions

1. Approach: as above, confirmed by the phone trial.
2. SC-001 covers phrases with time to prepare; the rest are reported separately.
3. Claude implements, because the trial and tuning need the phone at each step.
