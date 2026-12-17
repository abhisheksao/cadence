import { FakeClock, FakeScheduler } from '@/test-utils/fakeClock';

import { Engine } from './engine';
import type { CueHandler, Phase } from './types';

const T0 = 1_000_000;

/** Says "<title> start", "<title> <sec>" each 10 s, "done" at the end and "paused <sec>" each 60 s. */
const handler: CueHandler = {
  cueFor: ({ phase, sec, isPhaseStart }) => {
    if (isPhaseStart)
      return { type: 'say', text: sec === 0 ? `${phase.title} start` : `${phase.title} back at ${sec}` };
    return sec % 10 === 0 ? [{ type: 'beep' }, { type: 'say', text: `${phase.title} ${sec}` }] : null;
  },
  completion: () => ({ type: 'say', text: 'done' }),
  pausedCueFor: ({ pausedSec }) => (pausedSec % 60 === 0 ? { type: 'say', text: `paused ${pausedSec}` } : null),
};

const timed = (title: string, durationSec: number): Phase => ({ kind: 'step', title, durationSec });

function setup(phases: Phase[], pauseLimitSec?: number) {
  const clock = new FakeClock(T0);
  const scheduler = new FakeScheduler(clock);
  const onCue = jest.fn();
  const engine = new Engine(phases, handler, { onCue }, { clock, scheduler }, { pauseLimitSec });
  const said = (withinMs = 30_000) => engine.upcoming(withinMs).flatMap((c) => (c.type === 'say' ? [c.text] : []));
  return { engine, scheduler, onCue, said };
}

describe('Engine: upcoming cues (EX12)', () => {
  it('lists what is due inside the window, then the next start and the completion', () => {
    const { engine, scheduler, said } = setup([timed('A', 100), timed('B', 100)]);
    engine.start();
    scheduler.advance(5_000);
    expect(said()).toEqual(['A 10', 'A 20', 'A 30', 'B start', 'done']);
  });

  it('looks across phase ends and to the completion', () => {
    const { engine, scheduler, said } = setup([timed('A', 20), timed('B', 15)]);
    engine.start();
    scheduler.advance(8_000);
    expect(said().slice(0, 4)).toEqual(['A 10', 'B start', 'B 10', 'done']);
  });

  it('includes every kind of cue, with its settings', () => {
    const { engine } = setup([timed('A', 100)]);
    engine.start();
    expect(engine.upcoming(10_000)).toEqual([
      { type: 'beep' },
      { type: 'say', text: 'A 10' },
      { type: 'say', text: 'done' },
    ]);
  });

  it('offers the next step while an untimed one waits, and stays inside its limit', () => {
    const { engine, scheduler, said } = setup([{ ...timed('A', 1), durationSec: null, maxSec: 20 }, timed('B', 5)]);
    engine.start();
    scheduler.advance(5_000);
    expect(said()).toEqual(['A 10', 'A 20', 'B start', 'done']);
  });

  it('while paused: the reminders, then what follows a resume', () => {
    const { engine, scheduler, said } = setup([timed('A', 100)], 120);
    engine.start();
    scheduler.advance(15_000);
    engine.pause();
    scheduler.advance(40_000);
    expect(said()).toEqual(['paused 60', 'A 20', 'A 30', 'A 40', 'done']);
    expect(said(200_000).slice(0, 2)).toEqual(['paused 60', 'paused 120']);
  });

  it('for a session recovered while paused: the phrase said on resume comes first', () => {
    const { engine, said } = setup([timed('A', 100)], 120);
    engine.startAt({ index: 0, phaseElapsedMs: 42_500, paused: true, pausedElapsedMs: 50_000 });
    expect(said()).toEqual(['A back at 42', 'paused 60', 'A 50', 'A 60', 'A 70', 'done']);
  });

  it('plays nothing and leaves the schedule alone', () => {
    const { engine, scheduler, onCue, said } = setup([timed('A', 30)]);
    engine.start();
    onCue.mockClear();
    const before = engine.snapshot();
    said(60_000);
    expect(onCue).not.toHaveBeenCalled();
    expect(engine.snapshot()).toEqual(before);
    scheduler.advance(31_000);
    expect(onCue.mock.calls.filter((c) => c[0].type === 'say').map((c) => c[0].text)).toEqual(['A 10', 'A 20', 'done']);
  });

  it('is empty before the start and after the end', () => {
    const { engine, said } = setup([timed('A', 10)]);
    expect(said()).toEqual([]);
    engine.start();
    engine.stop();
    expect(said()).toEqual([]);
  });
});
