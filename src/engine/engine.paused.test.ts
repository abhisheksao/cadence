import { FakeClock, FakeScheduler } from '@/test-utils/fakeClock';

import { Engine } from './engine';
import type { CueHandler, PausedCueOpportunity, Phase } from './types';

const T0 = 1_000_000;
const timed = (title: string, durationSec: number): Phase => ({ kind: 'chunk', title, durationSec });

function setupPaused(
  phases: Phase[],
  {
    pauseLimitSec,
    withPausedHandler = true,
  }: { pauseLimitSec?: number; withPausedHandler?: boolean } = {},
) {
  const clock = new FakeClock(T0);
  const scheduler = new FakeScheduler(clock);
  const pausedOps: { op: PausedCueOpportunity; calledAt: number }[] = [];
  const cues: { type: string; at: number; phase: number }[] = [];
  const events: string[] = [];

  const handler: CueHandler = {
    cueFor: () => null,
    completion: () => null,
    ...(withPausedHandler
      ? {
          pausedCueFor(op) {
            pausedOps.push({ op, calledAt: clock.now() });
            return { type: 'softBeep' };
          },
        }
      : {}),
  };

  const engine = new Engine(
    phases,
    handler,
    {
      onCue: (cue, at, phase) => cues.push({ type: cue.type, at, phase }),
      onCancelPending: () => events.push('cancel'),
      onStatusChange: (s) => events.push(`status:${s}`),
    },
    { clock, scheduler },
    pauseLimitSec !== undefined ? { pauseLimitSec } : undefined,
  );

  return { clock, scheduler, engine, pausedOps, cues, events };
}

describe('Engine: paused reminders and limits (EX4–EX7, EX10)', () => {
  it('EX4: offers each whole pausedSec >= 1 once with 1 s look-ahead and at = pausedAt + s * 1000', () => {
    const { engine, scheduler, pausedOps, cues } = setupPaused([timed('Task', 60)], { pauseLimitSec: 10 });
    engine.start();
    scheduler.advance(2_000);

    engine.pause(); // pausedAt = T0 + 2_000
    const pausedAt = T0 + 2_000;
    scheduler.advance(3_500);

    expect(pausedOps.map(({ op }) => [op.index, op.pausedSec, op.at - pausedAt])).toEqual([
      [0, 1, 1_000],
      [0, 2, 2_000],
      [0, 3, 3_000],
      [0, 4, 4_000],
    ]);
    pausedOps.forEach(({ op, calledAt }) => {
      expect(op.at - calledAt).toBeLessThanOrEqual(1_000);
      expect(op.at - calledAt).toBeGreaterThanOrEqual(0);
    });
    expect(cues.map((c) => [c.type, c.at - pausedAt])).toEqual([
      ['softBeep', 1_000],
      ['softBeep', 2_000],
      ['softBeep', 3_000],
      ['softBeep', 4_000],
    ]);
  });

  it('EX4: drops a paused second more than 2 s late', () => {
    const { engine, scheduler, pausedOps } = setupPaused([timed('Task', 60)], { pauseLimitSec: 30 });
    engine.start();
    scheduler.advance(1_000);
    engine.pause(); // pausedAt = T0 + 1_000

    scheduler.suspend(4_900); // now = pausedAt + 4_900
    scheduler.advance(100); // now = pausedAt + 5_000; secs 1, 2 are > 2 s late, 3 is exactly 2 s late

    expect(pausedOps.map(({ op }) => op.pausedSec)).toEqual([3, 4, 5, 6]);
  });

  it('EX5: resume() after paused offers calls onCancelPending first, and a later pause restarts at pausedSec 1', () => {
    const { engine, scheduler, pausedOps, events } = setupPaused([timed('Task', 60)], { pauseLimitSec: 30 });
    engine.start();
    scheduler.advance(1_000);
    engine.pause();
    scheduler.advance(2_500);
    expect(pausedOps.map(({ op }) => op.pausedSec)).toEqual([1, 2, 3]);

    events.length = 0;
    engine.resume();
    expect(events[0]).toBe('cancel');
    expect(events).toContain('status:running');

    pausedOps.length = 0;
    scheduler.advance(1_000);
    engine.pause();
    scheduler.advance(1_500);
    expect(pausedOps.map(({ op }) => op.pausedSec)).toEqual([1, 2]);
  });

  it('EX6: pause limit offers the limit second then ends as stopped without calling onCancelPending at that moment', () => {
    const { engine, scheduler, pausedOps, events } = setupPaused([timed('A', 10), timed('B', 60)], {
      pauseLimitSec: 5,
    });
    engine.start();
    scheduler.advance(10_000 + 3_000); // 3 s into B
    engine.pause();

    scheduler.advance(4_900); // limit second 5 already offered inside look-ahead
    expect(engine.snapshot().status).toBe('paused');
    expect(pausedOps.map(({ op }) => op.pausedSec)).toEqual([1, 2, 3, 4, 5]);

    events.length = 0;
    scheduler.advance(100); // pausedAt + 5_000
    expect(engine.snapshot()).toMatchObject({
      status: 'stopped',
      index: 1,
      phaseElapsedMs: 3_000,
      totalElapsedMs: 13_000,
      pausedElapsedMs: 0,
    });
    expect(pausedOps.map(({ op }) => op.pausedSec)).toEqual([1, 2, 3, 4, 5]);
    expect(events).not.toContain('cancel');
    expect(events).toContain('status:stopped');
  });

  it('EX6: a stall of more than 2 s across the pause limit still offers the limit second, due now', () => {
    const { engine, scheduler, clock, pausedOps } = setupPaused([timed('A', 60)], { pauseLimitSec: 5 });
    engine.start();
    scheduler.advance(3_000);
    engine.pause();
    scheduler.advance(2_000); // paused secs up to 3 offered

    scheduler.suspend(6_000); // frozen past the limit, which was due 3 s ago
    scheduler.advance(100);
    const now = clock.now();
    const limit = pausedOps.filter(({ op }) => op.pausedSec === 5);
    expect(limit).toHaveLength(1);
    expect(limit[0].op.at).toBe(now);
    expect(pausedOps.some(({ op }) => op.pausedSec === 4)).toBe(false); // ordinary stale seconds still dropped
    expect(engine.snapshot().status).toBe('stopped');
  });

  it('EX7: without pauseLimitSec or without pausedCueFor, nothing is offered while paused and there is no limit', () => {
    const noLimit = setupPaused([timed('Task', 60)]);
    noLimit.engine.start();
    noLimit.scheduler.advance(1_000);
    noLimit.engine.pause();
    noLimit.scheduler.advance(10_000_000);
    expect(noLimit.pausedOps).toHaveLength(0);
    expect(noLimit.engine.snapshot().status).toBe('paused');

    const noHandler = setupPaused([timed('Task', 60)], { pauseLimitSec: 5, withPausedHandler: false });
    noHandler.engine.start();
    noHandler.scheduler.advance(1_000);
    noHandler.engine.pause();
    noHandler.scheduler.advance(60_000);
    expect(noHandler.cues).toHaveLength(0);
    expect(noHandler.engine.snapshot().status).toBe('paused');
  });

  it('EX10: startAt paused with pausedElapsedMs sets pausedAt = now - pausedElapsedMs and continues from next whole second', () => {
    const { engine, scheduler, pausedOps } = setupPaused([timed('Task', 600)], { pauseLimitSec: 305 });
    engine.startAt({ index: 0, phaseElapsedMs: 15_000, paused: true, pausedElapsedMs: 299_400 });

    const expectedPausedAt = T0 - 299_400;
    expect(engine.snapshot()).toMatchObject({
      status: 'paused',
      phaseElapsedMs: 15_000,
      pausedElapsedMs: 299_400,
    });

    scheduler.advance(1_000); // now = T0 + 1_000; pausedElapsed = 300_400
    expect(pausedOps.map(({ op }) => [op.pausedSec, op.at - expectedPausedAt])).toEqual([
      [300, 300_000],
      [301, 301_000],
    ]);

    scheduler.advance(4_600); // reaches 305_000 ms paused -> limit
    expect(engine.snapshot().status).toBe('stopped');
    expect(pausedOps.some(({ op }) => op.pausedSec === 305)).toBe(true);
  });
});
