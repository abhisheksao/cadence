import {
  LIMITS,
  QUICK_INTERVALS,
  adjust,
  canAdjust,
  chunkLengths,
  chunkSummary,
  defaultSettings,
  displayName,
  quickState,
  setInterval,
  setName,
  setSplit,
  setVibrateOnly,
} from './settings';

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
      customChunksSec: null,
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

describe('taskTimer settings: US2 (TS2–TS6, TS9, TS15)', () => {
  it('TS2: adjust totalSec moves by 300 within 600..28800, lowers intervalSec and chunkCount when needed, never raises them', () => {
    const base = defaultSettings(); // totalSec 7200, intervalSec 1800, chunkCount 4
    expect(canAdjust(base, 'totalSec', 1)).toBe(true);
    expect(canAdjust(base, 'totalSec', -1)).toBe(true);

    const minTotal = { ...base, totalSec: 600, intervalSec: 600, chunkCount: 2 };
    expect(canAdjust(minTotal, 'totalSec', -1)).toBe(false);
    expect(adjust(minTotal, 'totalSec', -1).totalSec).toBe(600);

    const maxTotal = { ...base, totalSec: 28_800 };
    expect(canAdjust(maxTotal, 'totalSec', 1)).toBe(false);
    expect(adjust(maxTotal, 'totalSec', 1).totalSec).toBe(28_800);

    // Lowering totalSec below intervalSec and max chunkCount clamps both down
    const high = { ...base, totalSec: 1_500, intervalSec: 1_500, chunkCount: 5 };
    const lowered = adjust(high, 'totalSec', -1);
    expect(lowered.totalSec).toBe(1_200);
    expect(lowered.intervalSec).toBe(1_200);
    expect(lowered.chunkCount).toBe(4);

    // Raising totalSec never raises intervalSec or chunkCount
    const raised = adjust(lowered, 'totalSec', 1);
    expect(raised.totalSec).toBe(1_500);
    expect(raised.intervalSec).toBe(1_200);
    expect(raised.chunkCount).toBe(4);
  });

  it('TS3: adjust intervalSec moves by 300 within 300..totalSec', () => {
    const s = { ...defaultSettings(), totalSec: 1_800, intervalSec: 300 };
    expect(canAdjust(s, 'intervalSec', -1)).toBe(false);
    expect(adjust(s, 'intervalSec', -1).intervalSec).toBe(300);

    const up = adjust(s, 'intervalSec', 1);
    expect(up.intervalSec).toBe(600);

    const atMax = { ...s, intervalSec: 1_800 };
    expect(canAdjust(atMax, 'intervalSec', 1)).toBe(false);
    expect(adjust(atMax, 'intervalSec', 1).intervalSec).toBe(1_800);
  });

  it('TS4: adjust chunkCount moves by 1 within 2..floor(totalSec/300)', () => {
    const s = { ...defaultSettings(), totalSec: 1_200, chunkCount: 2 }; // max 4
    expect(canAdjust(s, 'chunkCount', -1)).toBe(false);
    expect(adjust(s, 'chunkCount', -1).chunkCount).toBe(2);

    const up = adjust(s, 'chunkCount', 1);
    expect(up.chunkCount).toBe(3);

    const atMax = { ...s, chunkCount: 4 };
    expect(canAdjust(atMax, 'chunkCount', 1)).toBe(false);
    expect(adjust(atMax, 'chunkCount', 1).chunkCount).toBe(4);
  });

  it('TS5: QUICK_INTERVALS, setInterval and quickState handle selection and disabled states', () => {
    expect(QUICK_INTERVALS).toEqual([900, 1_800, 2_700, 3_600]);
    const s = { ...defaultSettings(), totalSec: 2_700, split: 'equal' as const, intervalSec: 900 };

    expect(quickState(s, 900)).toEqual({ selected: false, disabled: false });
    expect(quickState(s, 3_600)).toEqual({ selected: false, disabled: true });

    const picked = setInterval(s, 1_800);
    expect(picked.split).toBe('every');
    expect(picked.intervalSec).toBe(1_800);
    expect(quickState(picked, 1_800)).toEqual({ selected: true, disabled: false });
    expect(quickState(picked, 900)).toEqual({ selected: false, disabled: false });
  });

  it('TS6: setSplit changes only split and keeps both intervalSec and chunkCount', () => {
    const s = { ...defaultSettings(), intervalSec: 2_700, chunkCount: 6 };
    const equal = setSplit(s, 'equal');
    expect(equal.split).toBe('equal');
    expect(equal.intervalSec).toBe(2_700);
    expect(equal.chunkCount).toBe(6);

    const every = setSplit(equal, 'every');
    expect(every.split).toBe('every');
    expect(every.intervalSec).toBe(2_700);
    expect(every.chunkCount).toBe(6);
  });

  it('TS15: setVibrateOnly changes only vibrateOnly', () => {
    const s = defaultSettings();
    const on = setVibrateOnly(s, true);
    expect(on).toEqual({ ...s, vibrateOnly: true });
    expect(setVibrateOnly(on, false)).toEqual(s);
  });

  it.each([
    [{ totalSec: 7200, split: 'every' as const, intervalSec: 1800 }, '4 chunks of 30 minutes'],
    [{ totalSec: 7200, split: 'every' as const, intervalSec: 2700 }, '3 chunks: 45 + 45 + 30 minutes'],
    [{ totalSec: 7200, split: 'every' as const, intervalSec: 7200 }, '1 chunk of 2 hours'],
    [{ totalSec: 7200, split: 'equal' as const, chunkCount: 7 }, '7 chunks of 17 minutes'],
    [{ totalSec: 10_800, split: 'equal' as const, chunkCount: 2 }, '2 chunks of 1:30'],
    [{ totalSec: 28_800, split: 'every' as const, intervalSec: 2100 }, '14 chunks of 35 minutes, last 25 minutes'],
    [{ totalSec: 27_000, split: 'every' as const, intervalSec: 2100 }, '13 chunks of 35 minutes, last 30 minutes'],
  ])('TS9: chunkSummary(%p) -> %s', (over, expected) => {
    expect(chunkSummary({ ...defaultSettings(), ...over })).toBe(expected);
  });
});
