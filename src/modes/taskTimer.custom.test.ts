import { Engine } from '@/engine/engine';
import type { Cue, CueOpportunity } from '@/engine/types';
import { validateDefinition } from '@/session/validate';
import { defaultSettings } from '@/taskTimer/settings';
import type { TaskTimerSettings } from '@/taskTimer/types';
import { FakeClock, FakeScheduler } from '@/test-utils/fakeClock';

import { TASK_TIMER_MODE_ID, taskTimerDefinition, taskTimerMode } from './taskTimer';

const MIN = 60;
const T0 = 1_000_000;
const custom = (minutes: number[], extra: Partial<TaskTimerSettings> = {}): TaskTimerSettings => ({
  ...defaultSettings(),
  split: 'custom',
  customChunksSec: minutes.map((m) => m * MIN),
  ...extra,
});

const startCue = (s: TaskTimerSettings) => {
  const def = taskTimerDefinition(s);
  const phase = def.phases[0];
  const op: CueOpportunity = {
    phase,
    index: 0,
    sec: 0,
    remaining: phase.durationSec,
    prev: undefined,
    next: def.phases[1],
    at: T0,
    isPhaseStart: true,
  };
  return taskTimerMode.cueFor(def).cueFor(op);
};

describe('taskTimerDefinition: custom chunks (US6)', () => {
  it('TD1: one chunk phase per custom chunk, whatever totalSec says', () => {
    const def = taskTimerDefinition(custom([10, 50, 20, 20, 20], { name: 'Write report', totalSec: 600 }));
    expect(def.phases.map((p) => [p.subtitle, p.durationSec])).toEqual([
      ['Chunk 1 of 5', 600],
      ['Chunk 2 of 5', 3_000],
      ['Chunk 3 of 5', 1_200],
      ['Chunk 4 of 5', 1_200],
      ['Chunk 5 of 5', 1_200],
      ['Overtime', null],
    ]);
    expect(def.settings).toMatchObject({ split: 'custom', totalSec: 7_200 });
  });

  it('TD4: overtime reminds every 5 minutes', () => {
    expect(taskTimerDefinition(custom([60, 60])).settings.overtimeEverySec).toBe(300);
    expect(taskTimerDefinition(custom([5, 5])).settings.overtimeEverySec).toBe(300);
  });

  it('TD5: the widest custom tasks pass validateDefinition', () => {
    const known = (id: string) => id === TASK_TIMER_MODE_ID;
    expect(validateDefinition(taskTimerDefinition(custom([120, 120, 120, 120])), known)).toEqual([]);
    expect(validateDefinition(taskTimerDefinition(custom(Array.from({ length: 12 }, () => 5))), known)).toEqual([]);
    expect(validateDefinition(taskTimerDefinition(custom([10])), known)).toEqual([]);
  });
});

describe('taskTimerMode.cueFor: custom chunks (US6)', () => {
  it('TC2: the start phrase counts the parts', () => {
    expect(startCue(custom([10, 50, 20, 20, 20], { name: 'Write report' }))).toEqual({
      type: 'say',
      text: 'Starting Write report. 2 hours, in 5 parts.',
      interrupt: true,
    });
  });

  it('TC3: one custom chunk starts like any single chunk', () => {
    expect(startCue(custom([45], { name: 'Read' }))).toEqual({
      type: 'say',
      text: 'Starting Read. 45 minutes.',
      interrupt: true,
    });
  });

  it('runs 5 + 10 minutes, 10 minutes over and Done, speaking at the custom boundaries', () => {
    const clock = new FakeClock(T0);
    const scheduler = new FakeScheduler(clock);
    const def = taskTimerDefinition(custom([5, 10], { name: 'Test', totalSec: 3_600 }));
    const said: [number, string][] = [];
    const engine = new Engine(
      def.phases,
      taskTimerMode.cueFor(def),
      { onCue: (cue: Cue, at) => (cue.type === 'say' ? said.push([at - T0, cue.text]) : undefined) },
      { clock, scheduler },
      { pauseLimitSec: def.pauseLimitSec },
    );

    engine.start();
    scheduler.advance(1_500_000); // 15 min of chunks, then 10 min over
    engine.complete();

    expect(said).toEqual([
      [0, 'Starting Test. 15 minutes, in 2 parts.'],
      [300_000, '5 minutes done. 10 minutes left.'],
      [600_000, '5 minutes left.'],
      [900_700, "Time's up for Test. Tap Done when you finish."],
      [1_200_400, '5 minutes over.'],
      [1_500_400, '10 minutes over.'],
      [1_500_700, 'Test is done.'],
    ]);
  });
});
