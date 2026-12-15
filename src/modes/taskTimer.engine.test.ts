import { Engine } from '@/engine/engine';
import type { Cue } from '@/engine/types';
import { defaultSettings } from '@/taskTimer/settings';
import { FakeClock, FakeScheduler } from '@/test-utils/fakeClock';

import { taskTimerDefinition, taskTimerMode } from './taskTimer';

const T0 = 1_000_000;

function runEngine(
  settingsOver: Parameters<typeof defaultSettings> extends [] ? Partial<ReturnType<typeof defaultSettings>> : never,
) {
  const clock = new FakeClock(T0);
  const scheduler = new FakeScheduler(clock);
  const def = taskTimerDefinition({ ...defaultSettings(), ...settingsOver });
  const cues: { cue: Cue; at: number; phase: number }[] = [];
  const engine = new Engine(
    def.phases,
    taskTimerMode.cueFor(def),
    {
      onCue: (cue, at, phase) => cues.push({ cue, at, phase }),
    },
    { clock, scheduler },
    { pauseLimitSec: def.pauseLimitSec },
  );
  return { clock, scheduler, def, cues, engine };
}

describe('taskTimer engine integration (US1)', () => {
  it('runs 10 min every 5 min with a 5-min pause in chunk 2, 10 min overtime, and Done', () => {
    const { scheduler, cues, engine } = runEngine({
      name: 'Write report',
      totalSec: 600,
      split: 'every',
      intervalSec: 300,
      warnFiveMin: true,
    });

    engine.start();
    scheduler.advance(360_000); // 6 min -> 1 min into chunk 2
    engine.pause();
    scheduler.advance(301_000); // 5 min 1 s paused
    engine.resume();
    scheduler.advance(240_000); // finish remaining 4 min of chunk 2
    scheduler.advance(600_000); // 10 min overtime
    engine.complete();

    const mapped = cues.map((c) => [c.at - T0, c.phase, c.cue]);
    expect(mapped).toEqual([
      [
        0,
        0,
        { type: 'say', text: 'Starting Write report. 10 minutes, with a reminder every 5 minutes.', interrupt: true },
      ],
      [297_000, 0, { type: 'beep' }],
      [298_000, 0, { type: 'beep' }],
      [299_000, 0, { type: 'beepLast' }],
      [300_000, 1, { type: 'say', text: '5 minutes done. 5 minutes left.', interrupt: true }],
      [300_000, 1, { type: 'vibrate', pattern: [200, 150, 200] }],
      [660_000, 1, { type: 'softBeep' }],
      [660_400, 1, { type: 'say', text: 'Write report is paused.', offsetMs: 400 }],
      [660_000, 1, { type: 'vibrate', pattern: [80] }],
      [898_000, 1, { type: 'beep' }],
      [899_000, 1, { type: 'beep' }],
      [900_000, 1, { type: 'beepLast' }],
      [901_000, 2, { type: 'chime' }],
      [
        901_700,
        2,
        { type: 'say', text: "Time's up for Write report. Tap Done when you finish.", offsetMs: 700, interrupt: true },
      ],
      [901_000, 2, { type: 'vibrate', pattern: [800] }],
      [1_201_000, 2, { type: 'beep' }],
      [1_201_400, 2, { type: 'say', text: '5 minutes over.', offsetMs: 400 }],
      [1_201_000, 2, { type: 'vibrate', pattern: [200, 150, 200] }],
      [1_501_000, 2, { type: 'beep' }],
      [1_501_400, 2, { type: 'say', text: '10 minutes over.', offsetMs: 400 }],
      [1_501_000, 2, { type: 'vibrate', pattern: [200, 150, 200] }],
      [1_501_000, 2, { type: 'chime' }],
      [1_501_700, 2, { type: 'say', text: 'Write report is done.', offsetMs: 700 }],
      [1_501_000, 2, { type: 'vibrate', pattern: [800] }],
    ]);
    expect(engine.snapshot()).toMatchObject({
      status: 'done',
      phaseElapsedMs: 600_000,
      totalElapsedMs: 1_200_000,
    });
  });

  it('stops automatically after the 2-hour overtime limit', () => {
    const { scheduler, cues, engine } = runEngine({
      name: 'Task',
      totalSec: 600,
      split: 'every',
      intervalSec: 600,
    });

    engine.start();
    scheduler.advance(600_000 + 7_200_000);

    expect(engine.snapshot()).toMatchObject({
      status: 'stopped',
      index: 1,
      phaseElapsedMs: 7_200_000,
      totalElapsedMs: 7_800_000,
    });
    expect(cues.slice(-2)).toEqual([
      {
        cue: { type: 'say', text: 'Stopping Task after 2 hours over.', interrupt: true },
        at: T0 + 7_800_000,
        phase: 1,
      },
      { cue: { type: 'vibrate', pattern: [800] }, at: T0 + 7_800_000, phase: 1 },
    ]);
  });

  it('stops automatically after the 2-hour pause limit', () => {
    const { scheduler, cues, engine } = runEngine({
      name: 'Task',
      totalSec: 600,
      split: 'every',
      intervalSec: 600,
    });

    engine.start();
    scheduler.advance(60_000);
    engine.pause();
    scheduler.advance(7_200_000);

    expect(engine.snapshot()).toMatchObject({
      status: 'stopped',
      index: 0,
      phaseElapsedMs: 60_000,
      totalElapsedMs: 60_000,
      pausedElapsedMs: 0,
    });
    const pausedSay = cues.filter((c) => c.cue.type === 'say' && c.cue.text === 'Task is paused.');
    expect(pausedSay).toHaveLength(23); // every 5 min from 5 to 115 min
    expect(cues.slice(-2)).toEqual([
      {
        cue: { type: 'say', text: 'Stopping Task after 2 hours paused.', interrupt: true },
        at: T0 + 60_000 + 7_200_000,
        phase: 0,
      },
      { cue: { type: 'vibrate', pattern: [800] }, at: T0 + 60_000 + 7_200_000, phase: 0 },
    ]);
  });
});
