import CadenceSession, { type CadenceSessionModule } from 'modules/cadence-session';

import type { Timers } from './timers';
import { timers as jsTimers } from './timers.ios';

export function createTimers(native: CadenceSessionModule | null): Timers {
  if (!native) return jsTimers;
  const running = new Map<number, { fn: () => void; repeat: boolean }>();
  let lastId = 0;

  native.addListener('onTimer', ({ id }) => {
    const timer = running.get(id);
    // It may have been cancelled after Android sent the event.
    if (!timer) return;
    if (!timer.repeat) running.delete(id);
    timer.fn();
  });

  function start(ms: number, fn: () => void, repeat: boolean) {
    const id = ++lastId;
    running.set(id, { fn, repeat });
    native!.startTimer(id, ms, repeat);
    return () => {
      if (running.delete(id)) native!.cancelTimer(id);
    };
  }

  return {
    after: (ms, fn) => start(ms, fn, false),
    every: (ms, fn) => start(ms, fn, true),
  };
}

export const timers = createTimers(CadenceSession);
