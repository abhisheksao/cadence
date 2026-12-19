import {
  addChunk,
  adjustChunk,
  canAddChunk,
  canAdjustChunk,
  canRemoveChunk,
  chunkLengths,
  chunkSummary,
  defaultSettings,
  removeChunk,
  setSplit,
  taskTotalSec,
} from './settings';
import type { TaskTimerSettings } from './types';

const MIN = 60;
const custom = (minutes: number[], extra: Partial<TaskTimerSettings> = {}): TaskTimerSettings => ({
  ...defaultSettings(),
  split: 'custom',
  customChunksSec: minutes.map((m) => m * MIN),
  ...extra,
});
const minutesOf = (s: TaskTimerSettings) => s.customChunksSec?.map((sec) => sec / MIN);

describe('taskTimer settings: custom chunks (US6)', () => {
  describe('TS16: the first switch to Custom', () => {
    it.each([
      ['2 h every 30 min', { totalSec: 7_200, split: 'every', intervalSec: 1_800 }, [30, 30, 30, 30]],
      ['2 h every 45 min', { totalSec: 7_200, split: 'every', intervalSec: 2_700 }, [45, 45, 30]],
      ['2 h every 2 h', { totalSec: 7_200, split: 'every', intervalSec: 7_200 }, [120]],
      ['2 h in 4', { totalSec: 7_200, split: 'equal', chunkCount: 4 }, [30, 30, 30, 30]],
      ['2 h every 5 min (24 chunks)', { totalSec: 7_200, split: 'every', intervalSec: 300 }, [30, 30, 30, 30]],
      ['2 h in 7 (not whole 5 min)', { totalSec: 7_200, split: 'equal', chunkCount: 7 }, [30, 30, 30, 30]],
      ['4 h every 3 h (a chunk over 2 h)', { totalSec: 14_400, split: 'every', intervalSec: 10_800 }, [30, 30, 30, 30]],
    ] as const)('%s', (_label, from, expected) => {
      const s = setSplit({ ...defaultSettings(), ...from }, 'custom');
      expect(s.split).toBe('custom');
      expect(minutesOf(s)).toEqual(expected);
    });

    it('keeps chunks already set, and the other values when switching away and back (TS6)', () => {
      const s = custom([10, 50, 20, 20, 20], { intervalSec: 2_700, chunkCount: 6, totalSec: 5_400 });
      const every = setSplit(s, 'every');
      expect(every).toEqual({ ...s, split: 'every' });
      expect(setSplit(every, 'custom')).toEqual(s);
    });
  });

  describe('TS17: changing one chunk', () => {
    it('moves it by 5 minutes and changes nothing else', () => {
      const s = custom([10, 50, 20]);
      expect(adjustChunk(s, 1, 1)).toEqual(custom([10, 55, 20]));
      expect(adjustChunk(s, 0, -1)).toEqual(custom([5, 50, 20]));
    });

    it('stays within 5 and 120 minutes', () => {
      const s = custom([5, 120]);
      expect(canAdjustChunk(s, 0, -1)).toBe(false);
      expect(canAdjustChunk(s, 1, 1)).toBe(false);
      expect(adjustChunk(s, 0, -1)).toBe(s);
      expect(adjustChunk(s, 1, 1)).toBe(s);
      expect(canAdjustChunk(s, 0, 1)).toBe(true);
      expect(canAdjustChunk(s, 1, -1)).toBe(true);
    });

    it('keeps the total within 10 minutes and 8 hours', () => {
      expect(canAdjustChunk(custom([5, 5]), 0, -1)).toBe(false);
      expect(canAdjustChunk(custom([10]), 0, -1)).toBe(false);
      expect(canAdjustChunk(custom([15]), 0, -1)).toBe(true);
      const full = custom([60, 60, 60, 60, 60, 60, 60, 60]);
      expect(canAdjustChunk(full, 3, 1)).toBe(false);
      expect(adjustChunk(full, 3, 1)).toBe(full);
      expect(canAdjustChunk(custom([60, 60, 60, 60, 60, 60, 60, 55]), 7, 1)).toBe(true);
    });

    it('does nothing for a chunk that does not exist, or without chunks', () => {
      const s = custom([10, 20]);
      expect(canAdjustChunk(s, 2, 1)).toBe(false);
      expect(adjustChunk(s, -1, 1)).toBe(s);
      expect(canAdjustChunk(defaultSettings(), 0, 1)).toBe(false);
    });
  });

  describe('TS18: adding and removing chunks', () => {
    it('adds a 5-minute chunk at the end', () => {
      expect(addChunk(custom([10, 50]))).toEqual(custom([10, 50, 5]));
    });

    it('adds at most 12 chunks, and not past 8 hours', () => {
      const twelve = custom(Array.from({ length: 12 }, () => 10));
      expect(canAddChunk(custom(Array.from({ length: 11 }, () => 10)))).toBe(true);
      expect(canAddChunk(twelve)).toBe(false);
      expect(addChunk(twelve)).toBe(twelve);
      expect(canAddChunk(custom([120, 120, 120, 120]))).toBe(false);
      expect(canAddChunk(custom([120, 120, 120, 115]))).toBe(true);
    });

    it('removes the chosen chunk', () => {
      expect(removeChunk(custom([10, 50, 20]), 1)).toEqual(custom([10, 20]));
    });

    it('keeps at least one chunk and 10 minutes', () => {
      const one = custom([30]);
      expect(canRemoveChunk(one, 0)).toBe(false);
      expect(removeChunk(one, 0)).toBe(one);
      expect(canRemoveChunk(custom([5, 5]), 0)).toBe(false);
      expect(canRemoveChunk(custom([5, 10]), 0)).toBe(true);
      expect(canRemoveChunk(custom([5, 10]), 1)).toBe(false);
      expect(canRemoveChunk(custom([10, 20]), 2)).toBe(false);
    });

    it('cannot add or remove without chunks', () => {
      expect(canAddChunk(defaultSettings())).toBe(false);
      expect(canRemoveChunk(defaultSettings(), 0)).toBe(false);
    });
  });

  describe('TS19: total, chunks and summary', () => {
    it('the total is the sum of the chunks with Custom, and totalSec otherwise', () => {
      expect(taskTotalSec(custom([10, 50, 20, 20, 20], { totalSec: 600 }))).toBe(7_200);
      expect(taskTotalSec({ ...defaultSettings(), totalSec: 5_400 })).toBe(5_400);
    });

    it('the chunks are the list', () => {
      const s = custom([10, 50, 20, 20, 20]);
      expect(chunkLengths(taskTotalSec(s), s)).toEqual([600, 3_000, 1_200, 1_200, 1_200]);
    });

    it.each([
      [[10, 50, 20, 20, 20], '5 chunks, 2 h in all'],
      [[45, 45], '2 chunks, 1 h 30 min in all'],
      [[45], '1 chunk, 45 min'],
    ])('%j reads "%s"', (minutes, text) => {
      expect(chunkSummary(custom(minutes))).toBe(text);
    });
  });
});
