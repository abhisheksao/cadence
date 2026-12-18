import CadenceSession from 'modules/cadence-session';

import { createTimers, timers } from './timers.android';

jest.mock('modules/cadence-session', () => ({
  __esModule: true,
  default: {
    startTimer: jest.fn(),
    cancelTimer: jest.fn(),
    addListener: jest.fn(() => ({ remove: jest.fn() })),
  },
}));

const native = jest.mocked(CadenceSession!);
// Subscribed once, when the module loads.
const [event, listener] = native.addListener.mock.calls[0] as unknown as [string, (e: { id: number }) => void];
const lastId = () => native.startTimer.mock.calls.at(-1)![0];

describe('timers on Android (TN9)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('listens for the native event', () => {
    expect(event).toBe('onTimer');
  });

  it('after: calls once', () => {
    const fn = jest.fn();
    timers.after(250, fn);
    expect(native.startTimer).toHaveBeenCalledWith(expect.any(Number), 250, false);
    const id = lastId();
    expect(fn).not.toHaveBeenCalled();
    listener({ id });
    listener({ id });
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('every: calls each time, until cancelled', () => {
    const fn = jest.fn();
    const cancel = timers.every(500, fn);
    expect(native.startTimer).toHaveBeenCalledWith(expect.any(Number), 500, true);
    const id = lastId();
    listener({ id });
    listener({ id });
    cancel();
    expect(native.cancelTimer).toHaveBeenCalledWith(id);
    listener({ id }); // Already on its way when it was cancelled.
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('keeps timers apart, and one may cancel itself', () => {
    const a = jest.fn();
    const b = jest.fn(() => cancelB());
    timers.after(100, a);
    const idA = lastId();
    const cancelB = timers.every(100, b);
    const idB = lastId();
    expect(idA).not.toBe(idB);
    listener({ id: idB });
    listener({ id: idB });
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });

  it('does not cancel a timer that has already fired', () => {
    const cancel = timers.after(100, jest.fn());
    listener({ id: lastId() });
    cancel();
    expect(native.cancelTimer).not.toHaveBeenCalled();
  });

  it('uses the JS timers when the native module is missing', () => {
    jest.useFakeTimers();
    const fn = jest.fn();
    const fallback = createTimers(null);
    fallback.after(100, fn);
    const cancel = fallback.every(100, fn);
    jest.advanceTimersByTime(250);
    expect(fn).toHaveBeenCalledTimes(3);
    cancel();
    jest.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(3);
    jest.useRealTimers();
  });
});
