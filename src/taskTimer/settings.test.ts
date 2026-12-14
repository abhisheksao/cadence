import { LIMITS, chunkLengths, defaultSettings, displayName, setName } from './settings';

describe('taskTimer settings: US1 (TS1, TS7, TS8)', () => {
  it('TS1: defaultSettings returns the documented defaults', () => {
    expect(defaultSettings()).toEqual({
      name: 'Task',
      totalSec: 7200,
      split: 'every',
      intervalSec: 1800,
      chunkCount: 4,
      warnFiveMin: true,
      vibrateOnly: false,
    });
  });

  it('LIMITS defines the ranges and steps', () => {
    expect(LIMITS.totalSec).toEqual({ min: 600, max: 28_800, step: 300 });
    expect(LIMITS.intervalSec.min).toBe(300);
    expect(LIMITS.intervalSec.step).toBe(300);
    expect(LIMITS.chunkCount.min).toBe(2);
    expect(LIMITS.chunkCount.step).toBe(1);
    expect(LIMITS.nameMaxLength).toBe(40);
  });

  it('TS7: setName keeps up to 40 chars as typed without trimming; displayName trims and falls back to Task', () => {
    const s = defaultSettings();
    expect(setName(s, '  Write report  ').name).toBe('  Write report  ');
    const long = '1234567890123456789012345678901234567890EXTRA';
    expect(setName(s, long).name).toBe('1234567890123456789012345678901234567890');
    expect(setName(s, long).name).toHaveLength(40);

    expect(displayName(setName(s, '  Write report  '))).toBe('Write report');
    expect(displayName(setName(s, ''))).toBe('Task');
    expect(displayName(setName(s, '   \t  '))).toBe('Task');
  });

  it.each([
    [7200, { split: 'every' as const, intervalSec: 1800 }, [1800, 1800, 1800, 1800]],
    [7200, { split: 'every' as const, intervalSec: 2700 }, [2700, 2700, 1800]],
    [7200, { split: 'every' as const, intervalSec: 7200 }, [7200]],
    [7200, { split: 'equal' as const, chunkCount: 5 }, [1440, 1440, 1440, 1440, 1440]],
    [7200, { split: 'equal' as const, chunkCount: 7 }, [1029, 1029, 1029, 1029, 1028, 1028, 1028]],
  ])('TS8: chunkLengths(%i, %p) matches the data-model table', (totalSec, split, expected) => {
    const lengths = chunkLengths(totalSec, split);
    expect(lengths).toEqual(expected);
    expect(lengths.reduce((a, b) => a + b, 0)).toBe(totalSec);
    lengths.forEach((len) => {
      expect(Number.isInteger(len)).toBe(true);
      expect(len).toBeGreaterThanOrEqual(1);
    });
  });
});
