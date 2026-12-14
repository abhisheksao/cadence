import { MemoryStore } from '@/test-utils/fakes';

import { defaultSettings } from './settings';
import { TASK_TIMER_KEY, TaskTimerStore, parseTaskTimer } from './store';
import type { TaskTimerValue } from './types';

describe('parseTaskTimer (US1)', () => {
  it.each([
    ['null', null],
    ['bad JSON', '{not json'],
    ['a primitive', JSON.stringify('hello')],
    ['an array', JSON.stringify([1, 2])],
    ['another version', JSON.stringify({ version: 2, settings: defaultSettings(), recent: [] })],
  ])('returns null for %s', (_label, raw) => {
    expect(parseTaskTimer(raw)).toBeNull();
  });

  it('round-trips a valid TaskTimerValue', () => {
    const val: TaskTimerValue = {
      version: 1,
      settings: { ...defaultSettings(), name: 'Write report', totalSec: 5400 },
      recent: [{ ...defaultSettings(), name: 'Study', totalSec: 3600 }],
    };
    expect(parseTaskTimer(JSON.stringify(val))).toEqual(val);
  });
});

describe('TaskTimerStore: US1 (TS11, TS12)', () => {
  it('TS11: empty store returns defaults + empty recent, saves under task-timer:v1, and notifies nobody', () => {
    const mem = new MemoryStore();
    const store = new TaskTimerStore({ store: mem });
    const listener = jest.fn();
    store.subscribe(listener);

    const value = store.get();
    expect(value).toEqual({ version: 1, settings: defaultSettings(), recent: [] });
    expect(listener).not.toHaveBeenCalled();
    expect(JSON.parse(mem.getSync(TASK_TIMER_KEY)!)).toEqual(value);
  });

  it('TS12: update saves the whole value under task-timer:v1 and notifies; a new store reads it', () => {
    const mem = new MemoryStore();
    const store1 = new TaskTimerStore({ store: mem });
    const listener = jest.fn();
    store1.subscribe(listener);

    store1.update((v) => ({ ...v, settings: { ...v.settings, name: 'Clean house' } }));

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ settings: expect.objectContaining({ name: 'Clean house' }) }),
    );
    expect(JSON.parse(mem.getSync(TASK_TIMER_KEY)!).settings.name).toBe('Clean house');

    const store2 = new TaskTimerStore({ store: mem });
    expect(store2.get().settings.name).toBe('Clean house');
  });
});
