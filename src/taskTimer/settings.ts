import type { TaskTimerSettings } from './types';

export const LIMITS = {
  nameMaxLength: 40,
  totalSec: { min: 600, max: 28_800, step: 300 },
  intervalSec: { min: 300, step: 300 },
  chunkCount: { min: 2, step: 1 },
} as const;

export type SplitSpec =
  | { split: 'every'; intervalSec: number }
  | { split: 'equal'; chunkCount: number }
  | Pick<TaskTimerSettings, 'split' | 'intervalSec' | 'chunkCount'>;

/** The setting a new user starts with (TS1). */
export function defaultSettings(): TaskTimerSettings {
  return {
    name: 'Task',
    totalSec: 7_200,
    split: 'every',
    intervalSec: 1_800,
    chunkCount: 4,
    warnFiveMin: true,
    vibrateOnly: false,
  };
}

/** Keeps the first 40 characters as typed without trimming (TS7). */
export function setName(s: TaskTimerSettings, text: string): TaskTimerSettings {
  return { ...s, name: text.slice(0, LIMITS.nameMaxLength) };
}

/** Trims leading/trailing whitespace and falls back to "Task" when empty (TS7). */
export function displayName(s: Pick<TaskTimerSettings, 'name'>): string {
  const trimmed = s.name.trim();
  return trimmed === '' ? 'Task' : trimmed;
}

/** Splits `totalSec` into whole-second chunk lengths whose sum equals `totalSec` (R2, TS8). */
export function chunkLengths(totalSec: number, split: SplitSpec): number[] {
  if (split.split === 'every') {
    const interval = split.intervalSec;
    const count = Math.floor(totalSec / interval);
    const rest = totalSec % interval;
    const chunks = Array.from({ length: count }, () => interval);
    if (rest > 0) chunks.push(rest);
    return chunks;
  }
  const n = split.chunkCount;
  const base = Math.floor(totalSec / n);
  const extra = totalSec % n;
  return Array.from({ length: n }, (_, i) => (i < extra ? base + 1 : base));
}
