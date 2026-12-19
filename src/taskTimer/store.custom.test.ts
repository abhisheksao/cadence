import { MemoryStore } from '@/test-utils/fakes';

import { defaultSettings } from './settings';
import { TaskTimerStore, parseTaskTimer } from './store';
import type { TaskTimerSettings } from './types';

const MIN = 60;
const custom = (minutes: number[], extra: Partial<TaskTimerSettings> = {}): TaskTimerSettings => ({
  ...defaultSettings(),
  split: 'custom',
  customChunksSec: minutes.map((m) => m * MIN),
  ...extra,
});
const parseSettings = (settings: Record<string, unknown>) =>
  parseTaskTimer(JSON.stringify({ version: 1, settings, recent: [] }))!.settings;

describe('parseTaskTimer: custom chunks (TS20)', () => {
  it('reads a value saved before custom chunks existed', () => {
    const { customChunksSec: _, ...old } = defaultSettings();
    const parsed = parseTaskTimer(JSON.stringify({ version: 1, settings: old, recent: [old] }))!;
    expect(parsed.settings).toEqual(defaultSettings());
    expect(parsed.recent).toEqual([defaultSettings()]);
  });

  it('keeps a valid list', () => {
    expect(parseSettings(custom([10, 50, 20, 20, 20]))).toEqual(custom([10, 50, 20, 20, 20]));
  });

  it('snaps and clamps each chunk, drops entries that are not numbers, and keeps 12', () => {
    const raw = { ...custom([]), customChunksSec: [610, 50, 9_000, 'x', null, ...Array(12).fill(600)] };
    expect(parseSettings(raw).customChunksSec).toEqual([600, 300, 7_200, ...Array(9).fill(600)]);
  });

  it.each([
    ['not an array', 'abc'],
    ['empty', []],
    ['under 10 minutes in all', [300]],
    ['over 8 hours in all', [7_200, 7_200, 7_200, 7_200, 300]],
  ])('forgets a list that is %s', (_label, list) => {
    expect(parseSettings({ ...defaultSettings(), customChunksSec: list }).customChunksSec).toBeNull();
  });

  it('gives Custom without a usable list 4 chunks of 30 minutes', () => {
    expect(parseSettings({ ...defaultSettings(), split: 'custom', customChunksSec: 'abc' })).toEqual(
      custom([30, 30, 30, 30]),
    );
  });

  it('keeps a list in a recent entry only for Custom', () => {
    const every = { ...defaultSettings(), customChunksSec: [600, 600] };
    const parsed = parseTaskTimer(JSON.stringify({ version: 1, settings: every, recent: [every, custom([10, 5])] }))!;
    expect(parsed.settings.customChunksSec).toEqual([600, 600]);
    expect(parsed.recent.map((r) => r.customChunksSec)).toEqual([null, [600, 300]]);
  });
});

describe('TaskTimerStore: custom chunks in recent tasks (TS13, TS14)', () => {
  it('TS13: records the list for Custom only, and tells Custom tasks apart by it', () => {
    const store = new TaskTimerStore({ store: new MemoryStore() });
    store.recordStart({ ...defaultSettings(), customChunksSec: [600, 600] });
    expect(store.get().recent[0].customChunksSec).toBeNull();
    store.recordStart({ ...defaultSettings(), customChunksSec: [1_200] });
    expect(store.get().recent).toHaveLength(1);

    store.recordStart(custom([10, 50]));
    store.recordStart(custom([50, 10]));
    expect(store.get().recent.map((r) => r.customChunksSec)).toEqual([[3_000, 600], [600, 3_000], null]);
    store.recordStart(custom([10, 50]));
    expect(store.get().recent).toHaveLength(3);
    expect(store.get().recent[0].customChunksSec).toEqual([600, 3_000]);
  });

  it('TS14: applies a Custom entry with its list, and keeps the current list for other entries', () => {
    const store = new TaskTimerStore({ store: new MemoryStore() });
    store.recordStart(custom([10, 50]));
    store.recordStart({ ...defaultSettings(), name: 'Plain' });
    store.update((v) => ({ ...v, settings: custom([20, 20, 20]) }));

    store.applyRecent(0);
    expect(store.get().settings).toEqual({
      ...defaultSettings(),
      name: 'Plain',
      customChunksSec: [1_200, 1_200, 1_200],
    });
    store.applyRecent(1);
    expect(store.get().settings).toEqual(custom([10, 50]));
  });
});
