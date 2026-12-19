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

describe('parseTaskTimer: US2 field-by-field repair (TS10)', () => {
  it('repairs wrong types, out-of-range and off-step values while preserving valid fields', () => {
    const raw = JSON.stringify({
      version: 1,
      settings: {
        name: 123, // wrong type -> 'Task'
        totalSec: 1_300, // off step 300 -> 1200
        split: 'invalid', // wrong -> 'every'
        intervalSec: 9_999, // > totalSec 1200 -> clamped to 1200
        chunkCount: 10, // > floor(1200/300)=4 -> clamped to 4
        warnFiveMin: false, // valid -> kept
        vibrateOnly: 'yes', // wrong type -> false
      },
      recent: 'not-an-array',
    });

    expect(parseTaskTimer(raw)).toEqual({
      version: 1,
      settings: {
        name: 'Task',
        totalSec: 1_200,
        split: 'every',
        intervalSec: 1_200,
        chunkCount: 4,
        warnFiveMin: false,
        vibrateOnly: false,
        customChunksSec: null,
      },
      recent: [],
    });
  });

  it('clamps extreme settings numbers and slices name to 40 chars', () => {
    const raw = JSON.stringify({
      version: 1,
      settings: {
        name: '1234567890123456789012345678901234567890EXTRA',
        totalSec: 100, // min 600
        split: 'equal',
        intervalSec: 50, // min 300
        chunkCount: 1, // min 2
        warnFiveMin: true,
        vibrateOnly: true,
      },
      recent: [],
    });

    expect(parseTaskTimer(raw)?.settings).toEqual({
      name: '1234567890123456789012345678901234567890',
      totalSec: 600,
      split: 'equal',
      intervalSec: 300,
      chunkCount: 2,
      warnFiveMin: true,
      vibrateOnly: true,
      customChunksSec: null,
    });
  });

  it('drops broken recent entries, repairs valid ones, deduplicates after repair, and cuts to 5', () => {
    const makeEntry = (name: string, totalSec = 3600) => ({
      ...defaultSettings(),
      name,
      totalSec,
    });
    const raw = JSON.stringify({
      version: 1,
      settings: defaultSettings(),
      recent: [
        'bad-entry',
        { name: 42 }, // missing/non-string name -> dropped
        { ...makeEntry('  Alpha  ', 3700), intervalSec: 9999 }, // repaired: Alpha, 3600, interval 3600
        { ...makeEntry('Alpha', 3600), intervalSec: 3600 }, // duplicate after repair -> dropped
        makeEntry('Beta'),
        makeEntry('Gamma'),
        makeEntry('Delta'),
        makeEntry('Epsilon'),
        makeEntry('Zeta'), // 6th valid -> cut to 5
      ],
    });

    const parsed = parseTaskTimer(raw);
    expect(parsed?.recent.map((r) => [r.name, r.totalSec, r.intervalSec])).toEqual([
      ['Alpha', 3600, 3600],
      ['Beta', 3600, 1800],
      ['Gamma', 3600, 1800],
      ['Delta', 3600, 1800],
      ['Epsilon', 3600, 1800],
    ]);
  });
});

describe('TaskTimerStore: US3 recent tasks (TS13, TS14)', () => {
  it('TS13: recordStart trims name, puts on top, moves equal entry instead of duplicating, and keeps 5', () => {
    const mem = new MemoryStore();
    const store = new TaskTimerStore({ store: mem });

    const s1 = { ...defaultSettings(), name: '  First  ', totalSec: 3600 };
    const s2 = { ...defaultSettings(), name: 'Second', totalSec: 5400 };
    const s3 = { ...defaultSettings(), name: 'Third', split: 'equal' as const, chunkCount: 3 };
    const s4 = { ...defaultSettings(), name: 'Fourth', vibrateOnly: true };
    const s5 = { ...defaultSettings(), name: 'Fifth', warnFiveMin: false };
    const s6 = { ...defaultSettings(), name: 'Sixth', totalSec: 1800 };

    store.recordStart(s1);
    expect(store.get().recent[0]).toEqual({ ...s1, name: 'First' });

    store.recordStart(s2);
    store.recordStart(s3);
    store.recordStart(s4);
    store.recordStart(s5);
    expect(store.get().recent.map((r) => r.name)).toEqual(['Fifth', 'Fourth', 'Third', 'Second', 'First']);

    // Starting an equal entry (after trimming) moves it to the top instead of duplicating
    store.recordStart({ ...s2, name: '  Second  ' });
    expect(store.get().recent.map((r) => r.name)).toEqual(['Second', 'Fifth', 'Fourth', 'Third', 'First']);

    // Same name with a different setting is distinct; 6th distinct drops oldest ('First')
    store.recordStart(s6);
    expect(store.get().recent.map((r) => r.name)).toEqual(['Sixth', 'Second', 'Fifth', 'Fourth', 'Third']);
  });

  it('TS14: applyRecent copies all seven fields into settings and leaves recent unchanged', () => {
    const mem = new MemoryStore();
    const store = new TaskTimerStore({ store: mem });
    const s1 = {
      name: 'Write report',
      totalSec: 5400,
      split: 'equal' as const,
      intervalSec: 900,
      chunkCount: 3,
      warnFiveMin: false,
      vibrateOnly: true,
      customChunksSec: null,
    };
    const s2 = { ...defaultSettings(), name: 'Clean house' };

    store.recordStart(s1);
    store.recordStart(s2);
    const recentBefore = store.get().recent;

    store.applyRecent(1); // s1
    expect(store.get().settings).toEqual(s1);
    expect(store.get().recent).toEqual(recentBefore);
  });
});
