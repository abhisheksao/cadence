import type { CueOpportunity, PausedCueOpportunity } from '@/engine/types';
import { validateDefinition } from '@/session/validate';
import { defaultSettings } from '@/taskTimer/settings';
import type { TaskTimerSettings } from '@/taskTimer/types';

import { TASK_TIMER_MODE_ID, taskTimerDefinition, taskTimerMode } from './taskTimer';

const settings = (over: Partial<TaskTimerSettings> = {}): TaskTimerSettings => ({
  ...defaultSettings(),
  ...over,
});

describe('taskTimerDefinition (TD1–TD5)', () => {
  it('TD1 & TD2: builds chunk phases followed by one overtime phase with expected titles and subtitles', () => {
    const def = taskTimerDefinition(settings({ name: '  Write report  ', totalSec: 5400, intervalSec: 2700 }));
    expect(def.phases).toEqual([
      { kind: 'chunk', title: 'Write report', subtitle: 'Chunk 1 of 2', durationSec: 2700 },
      { kind: 'chunk', title: 'Write report', subtitle: 'Chunk 2 of 2', durationSec: 2700 },
      { kind: 'overtime', title: 'Write report', subtitle: 'Overtime', durationSec: null, maxSec: 7200 },
    ]);

    const single = taskTimerDefinition(settings({ name: '   ', totalSec: 1800, intervalSec: 1800 }));
    expect(single.title).toBe('Task');
    expect(single.phases).toEqual([
      { kind: 'chunk', title: 'Task', subtitle: undefined, durationSec: 1800 },
      { kind: 'overtime', title: 'Task', subtitle: 'Overtime', durationSec: null, maxSec: 7200 },
    ]);
  });

  it('TD3: sets modeId, title, keepScreenOn, notificationAction and pauseLimitSec', () => {
    const def = taskTimerDefinition(settings({ name: 'Study' }));
    expect(def).toMatchObject({
      modeId: TASK_TIMER_MODE_ID,
      title: 'Study',
      keepScreenOn: false,
      notificationAction: 'done',
      pauseLimitSec: 7200,
    });
    expect(TASK_TIMER_MODE_ID).toBe('task-timer');
    expect(taskTimerMode.id).toBe('task-timer');
    expect(taskTimerMode.route).toBe('/task-timer');
  });

  it('TD4: overtimeEverySec equals intervalSec for every, or first chunk rounded to nearest minute (min 300) for equal', () => {
    const everyDef = taskTimerDefinition(settings({ split: 'every', intervalSec: 2700 }));
    expect(everyDef.settings.overtimeEverySec).toBe(2700);

    // 7200 / 7 = 1029 s -> rounds to 17 min = 1020 s
    const equalDef = taskTimerDefinition(settings({ totalSec: 7200, split: 'equal', chunkCount: 7 }));
    expect(equalDef.settings.overtimeEverySec).toBe(1020);

    // 600 / 2 = 300 s -> 300 s (min 300)
    const minDef = taskTimerDefinition(settings({ totalSec: 600, split: 'equal', chunkCount: 2 }));
    expect(minDef.settings.overtimeEverySec).toBe(300);
  });

  it('TD5: every definition built from settings in range passes validateDefinition', () => {
    const known = (id: string) => id === TASK_TIMER_MODE_ID;
    expect(validateDefinition(taskTimerDefinition(settings()), known)).toEqual([]);
    expect(
      validateDefinition(taskTimerDefinition(settings({ totalSec: 28800, split: 'equal', chunkCount: 9 })), known),
    ).toEqual([]);
    expect(
      validateDefinition(taskTimerDefinition(settings({ name: '', totalSec: 600, intervalSec: 600 })), known),
    ).toEqual([]);
  });
});

describe('taskTimerMode.cueFor (TC1–TC15)', () => {
  const reportDef = taskTimerDefinition(settings({ name: 'Write report' }));
  const reportHandler = taskTimerMode.cueFor(reportDef);

  const op = (
    def: ReturnType<typeof taskTimerDefinition>,
    index: number,
    sec: number,
    isPhaseStart = sec === 0,
  ): CueOpportunity => {
    const phase = def.phases[index];
    return {
      phase,
      index,
      sec,
      remaining: phase.durationSec === null ? null : phase.durationSec - sec,
      prev: def.phases[index - 1],
      next: def.phases[index + 1],
      at: 1_000_000,
      isPhaseStart,
    };
  };

  it.each([
    [
      'TC1: chunk 0, every, multiple chunks',
      settings({ name: 'Write report', totalSec: 7200, split: 'every', intervalSec: 1800 }),
      { type: 'say', text: 'Starting Write report. 2 hours, with a reminder every 30 minutes.', interrupt: true },
    ],
    [
      'TC2: chunk 0, equal, multiple chunks',
      settings({ name: 'Write report', totalSec: 7200, split: 'equal', chunkCount: 5 }),
      { type: 'say', text: 'Starting Write report. 2 hours, in 5 parts.', interrupt: true },
    ],
    [
      'TC3: chunk 0, one chunk (every === total)',
      settings({ name: 'Write report', totalSec: 7200, split: 'every', intervalSec: 7200 }),
      { type: 'say', text: 'Starting Write report. 2 hours.', interrupt: true },
    ],
  ])('%s', (_label, s, expected) => {
    const def = taskTimerDefinition(s);
    const h = taskTimerMode.cueFor(def);
    expect(h.cueFor(op(def, 0, 0, true))).toEqual(expected);
  });

  it('TC4: chunk i > 0 start says elapsed done and remaining left', () => {
    expect(reportHandler.cueFor(op(reportDef, 1, 0, true))).toEqual([
      { type: 'say', text: '30 minutes done. 1 hour 30 minutes left.', interrupt: true },
      { type: 'vibrate', pattern: [200, 150, 200] },
    ]);
    expect(reportHandler.cueFor(op(reportDef, 3, 0, true))).toEqual([
      { type: 'say', text: '1 hour 30 minutes done. 30 minutes left.', interrupt: true },
      { type: 'vibrate', pattern: [200, 150, 200] },
    ]);
  });

  it.each([
    [3, { type: 'beep' }],
    [2, { type: 'beep' }],
    [1, { type: 'beepLast' }],
  ])('TC5: remaining %i in any chunk returns %p', (rem, expected) => {
    const dur = reportDef.phases[0].durationSec!;
    expect(reportHandler.cueFor(op(reportDef, 0, dur - rem, false))).toEqual(expected);
    expect(reportHandler.cueFor(op(reportDef, 3, dur - rem, false))).toEqual(expected);
  });

  it('TC6 & TC7: 5-minute warning fires only on last chunk when warnFiveMin is on and durationSec > 300', () => {
    // Non-last chunk at remaining 300 -> null
    expect(reportHandler.cueFor(op(reportDef, 0, 1800 - 300, false))).toBeNull();
    // Last chunk (index 3, duration 1800 > 300) at remaining 300 -> warning
    expect(reportHandler.cueFor(op(reportDef, 3, 1800 - 300, false))).toEqual([
      { type: 'say', text: '5 minutes left.' },
      { type: 'vibrate', pattern: [200] },
    ]);

    // warnFiveMin off -> null
    const noWarnDef = taskTimerDefinition(settings({ warnFiveMin: false }));
    expect(taskTimerMode.cueFor(noWarnDef).cueFor(op(noWarnDef, 3, 1800 - 300, false))).toBeNull();

    // Last chunk <= 300 s -> null
    const shortLastDef = taskTimerDefinition(settings({ totalSec: 600, intervalSec: 300, warnFiveMin: true }));
    expect(taskTimerMode.cueFor(shortLastDef).cueFor(op(shortLastDef, 1, 0, true))).toEqual([
      { type: 'say', text: '5 minutes done. 5 minutes left.', interrupt: true },
      { type: 'vibrate', pattern: [200, 150, 200] },
    ]);
    const shortLastSingle = taskTimerDefinition(
      settings({ totalSec: 600, split: 'equal', chunkCount: 2, warnFiveMin: true }),
    );
    expect(taskTimerMode.cueFor(shortLastSingle).cueFor(op(shortLastSingle, 1, 1, false))).toBeNull();
  });

  it("TC8: overtime start plays chime and Time's up phrase", () => {
    expect(reportHandler.cueFor(op(reportDef, 4, 0, true))).toEqual([
      { type: 'chime' },
      { type: 'say', text: "Time's up for Write report. Tap Done when you finish.", offsetMs: 700, interrupt: true },
      { type: 'vibrate', pattern: [800] },
    ]);
  });

  it('TC9: overtime reminders fire at 0 < sec < maxSec when sec % overtimeEverySec === 0', () => {
    expect(reportHandler.cueFor(op(reportDef, 4, 1800, false))).toEqual([
      { type: 'beep' },
      { type: 'say', text: '30 minutes over.', offsetMs: 400 },
      { type: 'vibrate', pattern: [200, 150, 200] },
    ]);
    expect(reportHandler.cueFor(op(reportDef, 4, 3600, false))).toEqual([
      { type: 'beep' },
      { type: 'say', text: '1 hour over.', offsetMs: 400 },
      { type: 'vibrate', pattern: [200, 150, 200] },
    ]);
  });

  it('TC10: overtime at sec === maxSec says stopping phrase', () => {
    expect(reportHandler.cueFor(op(reportDef, 4, 7200, false))).toEqual([
      { type: 'say', text: 'Stopping Write report after 2 hours over.', interrupt: true },
      { type: 'vibrate', pattern: [800] },
    ]);
  });

  it('TC11: catch-up / recovery (isPhaseStart with sec > 0) announces remaining in chunk or time over in overtime', () => {
    // 45 minutes into chunk 1 (index 1 starts at 1800s; sec 900 -> 2700s elapsed -> 4500s = 1 hour 15 minutes left)
    expect(reportHandler.cueFor(op(reportDef, 1, 900, true))).toEqual({
      type: 'say',
      text: 'Write report. 1 hour 15 minutes left.',
      interrupt: true,
    });
    // 12 minutes into overtime
    expect(reportHandler.cueFor(op(reportDef, 4, 720, true))).toEqual({
      type: 'say',
      text: 'Write report. 12 minutes over.',
      interrupt: true,
    });
  });

  it('TC12: completion(at) returns chime and done phrase', () => {
    expect(reportHandler.completion(1_000_000)).toEqual([
      { type: 'chime' },
      { type: 'say', text: 'Write report is done.', offsetMs: 700 },
      { type: 'vibrate', pattern: [800] },
    ]);
  });

  it('TC13 & TC14: pausedCueFor gives softBeep + paused phrase every 5 min and stopping phrase at 2 hours', () => {
    const pausedOp = (pausedSec: number): PausedCueOpportunity => ({
      index: 0,
      phase: reportDef.phases[0],
      pausedSec,
      at: 1_000_000,
    });
    expect(reportHandler.pausedCueFor?.(pausedOp(300))).toEqual([
      { type: 'softBeep' },
      { type: 'say', text: 'Write report is paused.', offsetMs: 400 },
      { type: 'vibrate', pattern: [80] },
    ]);
    expect(reportHandler.pausedCueFor?.(pausedOp(7200))).toEqual([
      { type: 'say', text: 'Stopping Write report after 2 hours paused.', interrupt: true },
      { type: 'vibrate', pattern: [800] },
    ]);
    expect(reportHandler.pausedCueFor?.(pausedOp(299))).toBeNull();
  });

  it('TC15: every other second returns null', () => {
    expect(reportHandler.cueFor(op(reportDef, 0, 10, false))).toBeNull();
    expect(reportHandler.cueFor(op(reportDef, 4, 10, false))).toBeNull();
  });

  it('TD6 & TC16: muted equals vibrateOnly, and handler emits vibrate cues regardless of muted', () => {
    const mutedDef = taskTimerDefinition(settings({ name: 'Write report', vibrateOnly: true }));
    const unmutedDef = taskTimerDefinition(settings({ name: 'Write report', vibrateOnly: false }));
    expect(mutedDef.muted).toBe(true);
    expect(unmutedDef.muted).toBe(false);

    const mutedHandler = taskTimerMode.cueFor(mutedDef);
    const unmutedHandler = taskTimerMode.cueFor(unmutedDef);

    // Identical output whether muted or not
    expect(mutedHandler.cueFor(op(mutedDef, 1, 0, true))).toEqual(unmutedHandler.cueFor(op(unmutedDef, 1, 0, true)));

    // TC1-TC3, TC5, TC11 contain no vibrate cues
    const list = (c: ReturnType<typeof mutedHandler.cueFor>) => (c === null ? [] : Array.isArray(c) ? c : [c]);
    expect(list(mutedHandler.cueFor(op(mutedDef, 0, 0, true))).some((c) => c.type === 'vibrate')).toBe(false);
    expect(list(mutedHandler.cueFor(op(mutedDef, 0, 1797, false))).some((c) => c.type === 'vibrate')).toBe(false);
    expect(list(mutedHandler.cueFor(op(mutedDef, 0, 1799, false))).some((c) => c.type === 'vibrate')).toBe(false);
    expect(list(mutedHandler.cueFor(op(mutedDef, 1, 120, true))).some((c) => c.type === 'vibrate')).toBe(false);
    expect(list(mutedHandler.cueFor(op(mutedDef, 4, 120, true))).some((c) => c.type === 'vibrate')).toBe(false);
  });
});
