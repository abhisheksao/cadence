import { FakeClock, FakeScheduler } from '@/test-utils/fakeClock';

import { Engine } from './engine';
import type { Phase } from './types';

const T0 = 1_000_000;
const timed = (durationSec: number): Phase => ({ kind: 'step', title: 'Step', durationSec });

function setup(phases: Phase[] = [timed(60)], pauseLimitSec?: number) {
  const clock = new FakeClock(T0);
  const scheduler = new FakeScheduler(clock);
  const every = jest.spyOn(scheduler, 'every');
  const cues: { at: number; notice: number }[] = [];
  const engine = new Engine(
    phases,
    {
      cueFor: () => ({ type: 'beep' }),
      completion: () => ({ type: 'chime' }),
      pausedCueFor: () => ({ type: 'softBeep' }),
    },
    { onCue: (_cue, at) => cues.push({ at: at - T0, notice: at - clock.now() }) },
    { clock, scheduler },
    { pauseLimitSec },
  );
  return { scheduler, every, engine, cues, rates: () => every.mock.calls.map(([ms]) => ms) };
}

describe('Engine: hidden app (EX13)', () => {
  it('runs every 500 ms while hidden and every 100 ms otherwise', () => {
    const { engine, rates } = setup();
    engine.start();
    engine.setHidden(true);
    engine.setHidden(false);
    expect(rates()).toEqual([100, 500, 100]);
  });

  it('runs only the timer of the current rate', () => {
    const { engine, scheduler } = setup();
    engine.start();
    const seen = jest.fn();
    engine.subscribe(seen);
    engine.setHidden(true);
    seen.mockClear();
    scheduler.advance(5_000);
    expect(seen).toHaveBeenCalledTimes(10);
  });

  it('gives each cue at least 500 ms of notice, with its exact due time', () => {
    const { engine, scheduler, cues } = setup([timed(5), timed(5)]);
    engine.start();
    scheduler.advance(300);
    engine.setHidden(true);
    scheduler.advance(10_000);
    expect(cues.map((c) => c.at)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => s * 1_000));
    expect(Math.min(...cues.slice(2).map((c) => c.notice))).toBeGreaterThanOrEqual(500);
  });

  it('keeps 500 ms of notice when the change comes between two runs', () => {
    const { engine, scheduler, cues } = setup();
    engine.start();
    scheduler.advance(950);
    cues.length = 0;
    engine.setHidden(true);
    scheduler.advance(3_000);
    expect(Math.min(...cues.map((c) => c.notice))).toBeGreaterThanOrEqual(500);
  });

  it('runs at once when shown again', () => {
    const { engine, scheduler } = setup();
    engine.start();
    engine.setHidden(true);
    scheduler.advance(1_250);
    const seen = jest.fn();
    engine.subscribe(seen);
    seen.mockClear();
    engine.setHidden(false);
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ phaseElapsedMs: 1_250 }));
  });

  it('keeps the rate set before the start, for a new and for a resumed session', () => {
    const fresh = setup();
    fresh.engine.setHidden(true);
    expect(fresh.rates()).toEqual([]);
    fresh.engine.start();
    expect(fresh.rates()).toEqual([500]);

    const resumed = setup();
    resumed.engine.setHidden(true);
    resumed.engine.startAt({ index: 0, phaseElapsedMs: 1_000, paused: false });
    expect(resumed.rates()).toEqual([500]);
  });

  it('keeps paused reminders on time', () => {
    const { engine, scheduler, cues } = setup([timed(60)], 5);
    engine.start();
    engine.setHidden(true);
    scheduler.advance(1_000);
    engine.pause();
    cues.length = 0;
    scheduler.advance(5_500);
    expect(cues.map((c) => c.at)).toEqual([2_000, 3_000, 4_000, 5_000, 6_000]);
    expect(engine.snapshot().status).toBe('stopped');
  });

  it('does nothing when the value is the same, or after the end', () => {
    const { engine, rates } = setup();
    engine.start();
    engine.setHidden(false);
    expect(rates()).toEqual([100]);
    engine.stop();
    engine.setHidden(true);
    expect(rates()).toEqual([100]);
  });
});
