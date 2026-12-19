# Feature Specification: Task Timer

**Feature Branch**: `007-task-timer`

**Created**: 2026-12-14

**Status**: Draft

**Input**: User description: "Timed tasks with reminders. If I have a timed task to be completed in
2 hours, I should be able to set up reminders for every customized time interval (15/30/45 mins
etc), so the entire 2-hour interval is distributed into a custom number of chunks. At the end of
every chunk, we remind the user, just like we did with the run/walk chunks in run training."

## Overview

Task timer is the fourth mode on the spec 001 cue engine. It is for a block of focused work or any
job with a time budget: writing a report in 2 hours, studying for 90 minutes, cleaning the house
in 45. The user gives the task a name, a total time, and either how often to be reminded, how
many equal chunks to split it into, or the length of each chunk. At the end of each chunk the app tells the user how much time
has gone and how much is left, so they can check their pace without watching a clock. If the time
runs out before the task is finished, the app keeps going in overtime until the user taps Done.

It works like run / walk (spec 003): each chunk is one phase, the end of a chunk is marked by beeps
and a spoken reminder, and everything that keeps cues reliable comes from specs 001 and 006 and is
reused unchanged: timing with the screen off, ducking music, the controls, the notification with
its countdown, and recovery after the OS kills the app. The difference is scale: a task runs for
hours rather than minutes, and the reminders are sparse.

## Clarifications

### Session 2026-12-14 (during specify)

- Q: One task setting, or a saved list of tasks? → A: One task setting, plus the last few tasks
  started as quick picks (no list editing screens).
- Q: How is the total split when the interval does not divide it? → A: The user chooses either
  "Remind every N minutes" (every chunk is the interval, the last one shorter) or "Split into N
  equal chunks".
- Q: What happens when the time is up? → A: The app says the time is up and keeps running in
  overtime, counting up and reminding at the same interval, until the user taps Done.

### Session 2026-12-14 (clarify)

- Q: Should the task timer keep Skip and Back? → A: No. The task timer shows Pause/Resume, Done,
  and Stop; the notification shows Pause/Resume and Done in place of Skip.
- Q: When are two recent tasks the same? → A: Only when every value matches (name, total, split,
  warning option, and, added later, vibrate only); the same name can appear more than once with different settings.
- Q: What does the chunk-end reminder say? → A: "<elapsed> done. <remaining> left." (no chunk
  number, no task name).
- Q: How long can overtime run? → A: 2 hours, fixed; then the task stops by itself. Also: the name
  field starts as "Task", which the user can overwrite.
- Q: Should the app remind the user while a task is paused? → A: Yes, every 5 minutes paused: a
  soft beep and "<name> is paused." ("Task is paused." with the default name).
- Q: Is there a limit on paused reminders? → A: Yes, 2 hours of pause, like overtime; then the task
  stops by itself.

### Session 2026-12-14 (vibrate only, added after clarify)

- Request: an option to run the task reminders muted, vibrating only.
- Q: When can vibrate only be turned on? → A: In the task setting before Start, and also on and
  off during a task, from the live screen and from the notification.
- Q: Which cues vibrate? → A: Key moments only, each with its own pattern: chunk end 2 short
  pulses, 5-minute warning 1 short, time-up 1 long, overtime reminder 2 short, paused reminder
  1 very short, Done or a limit stop 1 long. No vibration for the start or the 3-2-1 countdown.

### Session 2026-12-19 (custom chunks, added after the device tests)

- Request: a task split into chunks of different lengths, e.g. 2 hours as 10, 50, 20, 20 and
  20 minutes. Added to this spec at the user's request rather than a later one.
- Q: Where does the total come from? → A: It is the sum of the chunks; it is shown, not set.
- Q: How are the lengths entered? → A: One row per chunk with − / + in 5-minute steps, an "Add
  chunk" button, and a remove button on each row.
- Q: Limits? → A: Each chunk 5 to 120 minutes, at most 12 chunks, total within the usual 10 minutes
  to 8 hours.
- Q: Name of the option? → A: "Custom", beside "Remind every" and "Split into".

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Get reminded through a timed task (Priority: P1)

The user opens Task timer from the home screen and taps Start with the default task (2 hours,
reminder every 30 minutes). The app announces the task. Every 30 minutes it beeps and says how
much time is done and how much is left. Near the end it warns that 5 minutes are left. When the
time is up it says so and starts counting overtime, reminding at the same interval, until the user
taps Done. The phone can sit on the desk with the screen off and music playing.

**Why this priority**: This is the feature. With only the default settings it is already a usable
work timer with interval reminders.

**Independent Test**: On a fresh install, open Task timer, set a short task (e.g. 10 minutes,
reminder every 5 minutes), tap Start, lock the phone, and listen. The start, the reminder at
5 minutes, the 5-minute warning, the time-up, and the first overtime reminder all play on time;
Done ends the task.

**Acceptance Scenarios**:

1. **Given** the home screen, **When** the user taps Task timer, **Then** the task timer screen
   opens with the current settings, the chunk summary, and a Start button.
2. **Given** a task "Write report" of 2 hours with a reminder every 30 minutes, **When** the user
   taps Start, **Then** the app says "Starting Write report. 2 hours, with a reminder every 30
   minutes."
3. **Given** a running task, **When** a chunk is 3, 2, and 1 seconds from its end, **Then** the
   app beeps, with the higher final beep at 1 second.
4. **Given** the end of chunk 1 of 4 in that task, **Then** the app says "30 minutes done. 1 hour
   30 minutes left."
5. **Given** the 5-minute warning is on and the last chunk is longer than 5 minutes, **When**
   5 minutes are left in the task, **Then** the app says "5 minutes left."
6. **Given** the last chunk ends, **Then** the app plays the time-up sound and says "Time's up for
   Write report. Tap Done when you finish.", and the task goes into overtime.
7. **Given** a task in overtime with a 30-minute interval, **When** each further 30 minutes pass,
   **Then** the app beeps and says "30 minutes over.", "1 hour over.", and so on.
8. **Given** a running task, in its chunks or in overtime, **When** the user taps Done, **Then**
   the completion chime plays followed by "Write report is done.", and the session ends.
9. **Given** a running task, **When** the screen is off or music is playing, **Then** reminders
   keep their timing and music is ducked, never paused (spec 001 and 006 guarantees apply).

---

### User Story 2 - Set up my own task and reminders (Priority: P1)

The user names the task, sets how long it should take, and chooses how to split it: a reminder
every so many minutes (with quick choices of 15, 30, 45, 60) or a number of equal chunks. The screen
shows how the time is split. The settings are saved and are still there next time.

**Why this priority**: Tasks differ in length and in how often the user wants to be nudged. A
fixed 2-hour, 30-minute timer fits only one task.

**Independent Test**: Name the task, set 2 hours, choose a reminder every 45 minutes and check the
summary, then switch to 5 equal chunks and check it again. Force-stop the app, reopen it, and
confirm the settings are as left. Start it and check the announcements match.

**Acceptance Scenarios**:

1. **Given** the task timer screen, **When** the user types a task name, **Then** it is used in the
   start, time-up, and done announcements and in the notification. An empty name falls back to
   "Task".
2. **Given** the total time, **When** the user adjusts it, **Then** it changes in 5-minute steps
   within 10 minutes to 8 hours.
3. **Given** "Remind every" is chosen, **When** the user taps 15, 30, 45, or 60 minutes, **Then**
   the interval is set to it and that choice shows as selected; **When** the user adjusts it with
   − / +, **Then** it changes in 5-minute steps within 5 minutes and the total time.
4. **Given** "Remind every" 45 minutes and a total of 2 hours, **Then** the summary reads
   "3 chunks: 45 + 45 + 30 minutes"; with 30 minutes it reads "4 chunks of 30 minutes".
5. **Given** "Split into" is chosen, **When** the user adjusts the number of chunks, **Then** it
   changes by 1 within 2 and the largest number that keeps each chunk at least 5 minutes long, and
   the summary reads e.g. "5 chunks of 24 minutes".
6. **Given** any changes, **When** the app is closed and reopened (including after a force-stop),
   **Then** the settings are as last set, including which split was chosen.
7. **Given** "Vibrate only" is on, **When** the user starts the task, **Then** nothing is spoken
   or played; each reminder is a vibration with its own pattern (FR-026), and music is not ducked.

---

### User Story 3 - Start a recent task again (Priority: P2)

Tasks repeat: the same study block every evening, the same 90-minute writing session. The screen
lists the last few tasks the user started; tapping one fills in its name, time, and split.

**Why this priority**: It saves retyping for repeated tasks, but Story 2 already covers setting
a task up by hand.

**Independent Test**: Start and stop three different tasks, reopen the screen, and check they are
listed newest first; tap the oldest and confirm the settings match it; start it and confirm it
moves to the top.

**Acceptance Scenarios**:

1. **Given** the user has started tasks before, **Then** the screen lists up to the 5 most
   recently started, newest first, each showing its name, total time, and split (e.g. "Write
   report · 2 h · every 30 min").
2. **Given** a recent task, **When** the user taps it, **Then** the name, total time, split, and
   5-minute warning are set to it; it does not start until the user taps Start.
3. **Given** the user starts a task identical to one in the list, **Then** it moves to the top
   instead of appearing twice; starting a sixth distinct task drops the oldest.
4. **Given** no task has been started yet, **Then** the recent list is not shown.

---

### User Story 4 - See where I am at a glance (Priority: P2)

A glance at the screen or the notification shows the task, which chunk is running, the time to the
next reminder, and the time left in the whole task, or how far over it is.

**Why this priority**: The voice reminders carry the feature. The screen helps when the user is
already looking at the phone, but the task works without it.

**Independent Test**: Run a short task into overtime and check the screen and notification in each
chunk, in overtime, while paused, and after Done or Stop.

**Acceptance Scenarios**:

1. **Given** a running task, **Then** the screen shows the task name, the time left in the task in
   large text, "Chunk N of M", the time to the next reminder, the elapsed time, and the controls
   Pause/Resume, Done, Mute/Unmute, and Stop.
2. **Given** a task in overtime, **Then** the screen shows "Overtime" and the time over, counting
   up, in large text, in a colour distinct from the chunks, plus the elapsed time and Done.
3. **Given** a running task, **Then** the notification reads "Chunk N of M: <task name>" with a
   countdown to the end of the chunk; in overtime it reads "Overtime: <task name>" with the time
   over counting up; "Paused · " is in front while paused. Its buttons are Pause/Resume, Done, and
   Mute/Unmute.
4. **Given** the task was ended with Done or Stop, **Then** the screen says "Done" or "Stopped"
   with the elapsed time (and the time over, if any) and offers Start again, and the settings can
   be changed again.
5. **Given** the user leaves the screen mid-task, **Then** the home screen's Task timer tile shows
   "In progress" and opening it shows the live task.

---

### User Story 5 - Go quiet mid-task (Priority: P2)

The user is half-way through a task when a meeting starts. They mute the task from the live screen
or the notification; from then on reminders only vibrate. After the meeting they unmute it.

**Why this priority**: vibrate only before Start (Story 2) covers quiet places known in advance;
switching mid-task saves stopping and restarting the task.

**Independent Test**: Start a short task with sound, mute it from the notification with the screen
off, feel the next reminder vibrate, unmute it from the screen, and hear the next one.

**Acceptance Scenarios**:

1. **Given** a running or paused task with sound, **When** the user taps Mute on the live screen or
   in the notification, **Then** any cue about to play is dropped and every later cue vibrates
   instead (FR-026); the button then reads Unmute.
2. **Given** a muted task, **When** the user taps Unmute, **Then** later cues are spoken and played
   again.
3. **Given** a muted task killed by the OS, **When** it is resumed, **Then** it is still muted.
4. **Given** a task was muted mid-way, **Then** the stored setting and the recent list keep the
   value chosen before Start; muting mid-task changes only the running task.

---

### User Story 6 - Chunks of my own lengths (Priority: P2)

Some tasks have uneven parts: 10 minutes to plan, 50 to write, then three 20-minute reviews. The
user chooses "Custom" and sets each chunk's length; the total is their sum. Everything else works
as for the other splits: the reminders at each chunk end, the warning, overtime, the recent list.

**Why this priority**: Equal chunks fit most tasks, and Stories 1 and 2 already cover them.

**Independent Test**: Choose Custom, set chunks of 10, 50, 20, 20 and 20 minutes, check the total
reads 2 h, start, and confirm the first reminder comes at 10 minutes ("10 minutes done. 1 hour 50
minutes left.") and the second at 1 hour. Force-stop and reopen: the chunks are as left.

**Acceptance Scenarios**:

1. **Given** the task timer screen, **When** the user chooses Custom for the first time, **Then**
   the rows start as the chunks of the split shown before, if they fit the limits (FR-028), and as
   4 chunks of 30 minutes otherwise.
2. **Given** Custom, **When** the user changes a row with − / +, adds a chunk, or removes one,
   **Then** the total and the summary update at once, and the change is saved (FR-004).
3. **Given** Custom, **Then** − is disabled at 5 minutes or when the total would fall below
   10 minutes, + and Add chunk are disabled when the total would pass 8 hours or a chunk
   120 minutes, Add chunk at 12 chunks, and remove when only one chunk is left.
4. **Given** Custom with 10, 50, 20, 20, 20, **When** the task runs, **Then** "Chunk 2 of 5" lasts
   50 minutes, and overtime reminds every 5 minutes.
5. **Given** a custom task was started, **Then** the recent list shows it as e.g. "Write report ·
   2 h · 10 + 50 + 20 + 20 + 20 min", and tapping it brings the same chunks back.
6. **Given** the user switches from Custom to another split and back, **Then** the custom chunks
   are as they were.

---

### Edge Cases

- **Interval equal to the total**: one chunk; there are no mid-task reminders, only the 5-minute
  warning (if on) and the time-up.
- **Equal chunks that are not whole minutes** (e.g. 2 hours in 7 chunks): chunks differ by at most
  one second, and spoken times are rounded to the nearest minute ("17 minutes done").
- **Switching the split**: switching between "Remind every", "Split into" and "Custom" keeps the
  other choices' values, so switching back restores them. Changing the total brings the interval or the
  chunk count back into range if needed. Custom has its own total, the sum of its chunks; the
  total set for the other two splits is kept for them.
- **Done before the time is up**: allowed at any time; the task ends as done, with the elapsed
  time shown.
- **Pause**: pausing stops the clock; the next reminder, the time-up, and overtime all move later
  by the paused time. Reminders count working time, not wall-clock time since Start. While paused,
  the app gives a soft beep and "<name> is paused." every 5 minutes (FR-025), in a chunk or in
  overtime, until the user resumes, taps Done, or stops. Resuming resets this count. After 2 hours
  paused in one go, the task stops by itself (FR-025).
- **No Skip or Back**: the task timer does not offer the spec 001 Skip and Back controls, so the
  planned time can only be shortened by tapping Done. The notification's Skip button is replaced
  by Done (FR-024).
- **Short last chunk**: if the last chunk is 5 minutes or shorter, the reminder at its start
  already says the time left ("… 5 minutes left."), so the 5-minute warning is not said.
- **Overtime left running**: if the user never taps Done, overtime ends by itself after 2 hours
  with "Stopping Write report after 2 hours over." and the task shows as stopped.
- **Long sessions**: a task can run for up to 8 hours plus overtime with the screen off, kept
  alive as in spec 006; OEM kills are handled by spec 001 recovery, including in overtime. The
  resumed task uses the settings it was started with.
- **Settings changed during a task**: not possible; while a task session is running or paused,
  the screen shows the live task. A running task always uses the settings it was started with.
- **Another session is running** (e.g. run / walk): the task timer screen shows its settings view.
  Starting the task stops the other session (spec 001 FR-011).
- **Stored data missing or unreadable**: the defaults are used and saved; an unreadable recent
  list is treated as empty. Out-of-range values are brought into range; an interval longer than
  the total is set to the total.
- **Vibrate only and music**: a muted task never takes audio focus, so music plays on at full
  volume.
- **Phone on silent or Do Not Disturb**: vibrations are sent as alarm vibrations, so they are felt
  when the ringer is silent; with Do Not Disturb they follow the phone's setting for alarms.
- **Muting during the countdown**: cues already due within the next second are dropped, so a
  reminder can be missed only if Mute is tapped in the second before it.
- **Long or odd task names**: names are trimmed and limited to 40 characters. The name is spoken
  as typed; the app does not check that it reads well aloud.

## Requirements _(mandatory)_

### Functional Requirements

**Task settings**

- **FR-001**: The app MUST keep one current task setting: a name (up to 40 characters, default
  "Task"), a total time (10 minutes to 8 hours, default 2 hours), a split (FR-006; default a
  reminder every 30 minutes), a "Warn 5 minutes before the end" option (default on), and a
  "Vibrate only" option (default off).
- **FR-002**: The total time, the reminder interval, and the chunk count MUST be changed with − / +
  step buttons, each disabled at its limit: the total and interval in 5-minute steps, the chunk
  count by 1. The reminder interval MUST also offer quick choices of 15, 30, 45, and 60 minutes
  (those longer than the total are disabled), and a choice MUST show as selected exactly when the
  interval matches it.
- **FR-003**: The task name MUST be entered as text. The field MUST start filled with "Task" (as
  text the user can overwrite, not a placeholder) on first use and after any reset to defaults.
  Leading and trailing spaces MUST be trimmed; an empty name MUST be treated as "Task".
- **FR-004**: Every change MUST be saved on the device as it is made, with no separate save action,
  and MUST survive closing, force-stopping, and restarting the app. Missing or unreadable stored
  settings MUST fall back to the defaults; out-of-range values MUST be brought into range.
- **FR-005**: The task timer screen MUST show how the total is split into chunks, updated on every
  change: "N chunks of <length>" when the chunks are equal, otherwise "N chunks: <a> + <b> + …"
  (or, past 4 chunks, "N chunks of <length>, last <length>").
- **FR-006**: The user MUST be able to choose one of three splits, and the screen MUST keep the
  values of those not in use:
  - **Remind every** (5 minutes up to the total, default 30 minutes): every chunk is the interval
    long, and the last chunk takes whatever is left, so it may be shorter.
  - **Split into** (2 chunks up to the most that keeps every chunk at least 5 minutes, default 4):
    the total is divided into that many chunks of equal length, differing by at most one second.
  - **Custom** (FR-028): the chunks are set one by one, and the total is their sum.

- **FR-028**: With Custom, the screen MUST show one row per chunk, numbered, each with its length
  and − / + in 5-minute steps, a remove button, and an "Add chunk" button below (adding a 5-minute
  chunk at the end); the total MUST be shown as the sum, not as a stepper. Each chunk MUST be 5 to
  120 minutes, there MUST be 1 to 12 chunks, and the total MUST stay within 10 minutes and 8 hours;
  each control MUST be disabled where it would break a limit. The first time Custom is chosen, the
  chunks MUST start as those of the split in use if they fit these limits, otherwise as 4 chunks
  of 30 minutes. The summary MUST read "<N> chunks, <total> in all" ("1 chunk, <total>" for one).

**Recent tasks**

- **FR-007**: Each time a task is started, the app MUST record its setting (name, total, split
  with its chunk lengths for Custom,
  warning option, vibrate only) at the top of a recent list on the device, keeping the 5 most recent distinct
  settings. Two settings are the same only when every value matches (the name compared after
  trimming, case-sensitive); starting a setting already in the list MUST move it to the top
  instead of adding it again. The same name MAY appear more than once with different settings.
- **FR-008**: When the list is not empty, the screen MUST show it, newest first, each entry giving
  the name, total, and split; for Custom, the chunk lengths in minutes joined by " + " when there
  are at most 5 chunks, otherwise "<N> custom chunks". Tapping an entry MUST copy its values into
  the current setting without starting it.

**The task**

- **FR-009**: Starting the task MUST run it as a session of the cue engine from spec 001, titled
  with the task name in the notification, with one phase per chunk followed by an overtime phase.
  All spec 001 and spec 006 guarantees apply: screen-off timing, ducking, controls, notification,
  recovery, and the timing log.
- **FR-010**: At the start the app MUST say "Starting <name>. <total>, with a reminder every
  <interval>." for "Remind every", "Starting <name>. <total>, in <N> parts." for "Split into" and
  "Custom", and
  "Starting <name>. <total>." when there is a single chunk.
- **FR-011**: When 3, 2, and 1 seconds remain in a chunk, the app MUST beep, with the higher final
  beep at 1 second.
- **FR-012**: At the end of every chunk except the last, the app MUST say "<elapsed> done.
  <remaining> left." and nothing more (no chunk number or task name), with durations spoken in hours and minutes, rounded to the nearest minute
  (e.g. "1 hour 30 minutes"). Elapsed and remaining count the task's planned time, not time spent
  paused.
- **FR-013**: If "Warn 5 minutes before the end" is on and the last chunk is longer than 5 minutes,
  the app MUST say "5 minutes left." when 5 minutes remain in the task.
- **FR-014**: When the last chunk ends, the app MUST play the time-up sound, say "Time's up for
  <name>. Tap Done when you finish.", and enter overtime. In overtime the time over MUST count up,
  and the app MUST beep and say "<time over> over." each time a further reminder interval passes
  ("Remind every"), a further chunk length rounded to the nearest minute passes ("Split into"),
  or a further 5 minutes pass ("Custom").
- **FR-015**: Done MUST be available throughout the task, on the screen and in the notification.
  Tapping it MUST end the session as done, playing the completion chime followed by "<name> is
  done."
- **FR-016**: Overtime MUST end by itself after 2 hours: the app MUST say "Stopping <name> after
  2 hours over." and end the session as stopped.
- **FR-017**: The task session MUST be fully described by its plain data (chunks, overtime, name,
  split, warning option, muted state, mode "task-timer"), so that spec 001 recovery rebuilds the
  same cues after an OS kill, including in overtime and including a mute made mid-task.

**Task timer screen**

- **FR-018**: When no task session is running or paused, the task timer screen MUST show the name,
  the total time, the split choice with its value (and the quick choices for "Remind every"), the
  5-minute warning option, the "Vibrate only" option, the chunk summary, the recent tasks, and
  Start.
- **FR-019**: While a chunk is running or paused, the screen MUST show the task name, the time left
  in the task in large text, "Chunk N of M", the time to the next reminder (hidden on the last
  chunk), the elapsed time, a paused label when paused, and the controls (FR-024).
- **FR-020**: In overtime, the screen MUST show "Overtime" and the time over counting up in large
  text, in a colour distinct from the chunks, plus the elapsed time and the controls (FR-024).
- **FR-021**: The notification MUST read "Chunk N of M: <name>" (just "<name>" for a single chunk)
  with the spec 006 countdown to the end of the chunk; in overtime "Overtime: <name>" with the time
  over counting up; and "Paused · " in front while paused. Its action buttons MUST be Pause/Resume,
  Done, and Mute/Unmute (FR-024, FR-027).
- **FR-022**: After the task ends with Done, Stop, the overtime limit, or the pause limit, the screen MUST say
  "Done" or "Stopped" with the elapsed time and the time over (if any), and offer Start again,
  returning to the settings view.
- **FR-023**: The home screen MUST show a Task timer tile that opens the task timer screen. While a
  task session is running or paused, the tile MUST show "In progress" and the screen MUST show the
  live task. A task session recovered after an OS kill MUST open the task timer screen.
- **FR-024**: The task timer MUST offer only Pause/Resume, Done, Mute/Unmute, and Stop as controls
  on its screen, and Pause/Resume, Done, and Mute/Unmute as notification buttons. It MUST NOT offer
  Skip or Back,
  and the notification's Skip button MUST be replaced by Done for task sessions; other modes keep
  their controls unchanged.
- **FR-025**: While a task session is paused, the app MUST play a soft beep (quieter and distinct
  from the countdown beeps) followed by "<name> is paused." each time a further 5 minutes of pause
  pass (at 5, 10, 15 … minutes), with the screen off and with the same timing accuracy and ducking
  as other cues. It MUST stop on resume, Done, or Stop, and MUST be rebuilt by recovery if the app
  is killed while paused. After 2 hours paused in one go, the app MUST say "Stopping <name> after
  2 hours paused." in place of the last paused reminder and end the session as stopped. Other
  modes stay silent while paused.

**Vibrate only**

- **FR-026**: While a task is muted, the app MUST NOT speak, play any sound, or take audio focus.
  Instead it MUST vibrate, with the screen off and the same timing accuracy as other cues, at
  these moments only:

  | Moment                                                  | Pattern            |
  | ------------------------------------------------------- | ------------------ |
  | Chunk end (FR-012)                                      | 2 short pulses     |
  | 5-minute warning (FR-013)                               | 1 short pulse      |
  | Time-up (FR-014)                                        | 1 long pulse       |
  | Overtime reminder (FR-014)                              | 2 short pulses     |
  | Paused reminder (FR-025)                                | 1 very short pulse |
  | Done (FR-015), overtime or pause limit (FR-016, FR-025) | 1 long pulse       |

  The start, the 3-2-1 countdown, and recovery announcements MUST NOT vibrate. Vibrations MUST be
  felt with the ringer on silent.

- **FR-027**: While a task is running or paused, the user MUST be able to mute and unmute it from
  the live screen and from the notification. The change MUST apply from the next cue, MUST survive
  recovery after an OS kill, and MUST NOT change the stored setting or the recent list. A task
  started with "Vibrate only" on starts muted.

### Key Entities

- **Task setting**: a name, a total time, a split (which kind, plus the interval, the chunk
  count and the custom chunk lengths, all kept), the 5-minute warning option, and "Vibrate only". Stored on the device; versioned so later
  changes can migrate it.
- **Recent task**: a copy of a task setting recorded when it was started. Up to 5, newest first,
  distinct. Stored on the device.
- **Chunk**: one stretch of the task between two reminders. Its length comes from the total and
  the split (FR-006), or is set by the user (Custom, FR-028). Chunks are numbered from 1.
- **Overtime**: the open-ended stretch after the last chunk, up to 2 hours, with reminders at the
  chunk interval (every 5 minutes for Custom).
- **Task session**: a spec 001 session built from a snapshot of the task setting when Start is
  tapped. Each chunk becomes one phase that knows its number, the chunk count, and the elapsed and
  remaining task time at its end; overtime is a final phase; the title is the task name.

## Success Criteria _(mandatory)_

### Measurable Outcomes

- **SC-001**: From the home screen, the user starts the last-used task in 2 taps (Task timer,
  Start), and any recent task in 3.
- **SC-002**: Setting a new name, total, and split and starting takes under 30 seconds.
- **SC-003**: Every reminder, beep, warning, overtime reminder, and paused reminder plays on its
  due second with the accuracy of spec 001 SC-001, with the screen off and music playing,
  across a full 2-hour task with a 15-minute pause and 30 minutes of overtime.
- **SC-004**: A task of 8 hours runs to the end with the screen off without the user opening the
  app, on the test phone with the battery exemption granted.
- **SC-005**: In 100% of trials, settings and the recent list are present after a force-stop and
  relaunch.
- **SC-006**: A task killed by the OS mid-session, in a chunk or in overtime, resumes in 2 taps on
  relaunch, at the position the clock gives (spec 001 SC-008), with the task's own cues.
- **SC-007**: With vibrate only, every vibration in FR-026 is felt on its due second within the
  accuracy of spec 001 SC-001 for beeps, with the screen off and the ringer on silent, and music
  playing alongside is never ducked.
- **SC-008**: Muting or unmuting a running task takes 1 tap from the notification.
- **SC-009**: Setting up 10, 50, 20, 20 and 20 minutes from the default setting takes under
  45 seconds.

## Assumptions

- The end of a chunk sounds like the end of a run/walk phase: beeps on 3, 2, 1 with the higher
  final beep, then the spoken reminder. Unlike run / walk there is no spoken "ends in" lead-in and
  no "time left every 30 seconds": a task is long and quiet, and the reminders are the only cues.
- There is no get-ready phase; the task starts when Start is tapped, since the user is not putting
  the phone in a pocket and moving off.
- Times are set in 5-minute steps. Reminders more often than every 5 minutes would interrupt rather
  than help, and 8 hours covers a working day.
- Overtime is capped at 2 hours (clarified) so a forgotten task does not keep the phone awake
  indefinitely; a task therefore runs for at most 10 hours of task time. A single pause is
  capped at 2 hours for the same reason (clarified).
- 5 recent tasks are enough for repeated daily tasks without needing a list to manage; there is no
  way to rename, reorder, or delete entries other than by starting newer tasks.
- The screen turns off as usual during a task; there is no "Keep screen on" option.
- Reminder wording is English only, like the other modes.
- Vibration patterns are fixed, not user-editable. Vibrate only applies to the task timer; other
  modes are unchanged.
- Out of scope: task history and statistics (roadmap: later), a saved and editable task library,
  recurring or scheduled tasks that start at a set time of day, to-do lists, sub-tasks with their
  own names per chunk, calendar integration, and system alarms that fire when the app is not
  running a session.
- Depends on spec 001 (cue engine, session controller, recovery, key-value store), the mode routing,
  untimed phases, and home tile "In progress" from spec 002, and the native foreground service and
  notification countdown and count-up from spec 006, all merged to `develop`.
