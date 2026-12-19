import type { TaskSplit, TaskTimerSettings } from './types';

export const LIMITS = {
  nameMaxLength: 40,
  totalSec: { min: 600, max: 28_800, step: 300 },
  intervalSec: { min: 300, step: 300 },
  chunkCount: { min: 2, step: 1 },
  customChunkSec: { min: 300, max: 7_200, step: 300 },
  customChunks: { min: 1, max: 12 },
} as const;

/** Custom chunks when the split in use cannot be copied (TS16). */
export const DEFAULT_CUSTOM_CHUNKS_SEC = [1_800, 1_800, 1_800, 1_800];

export const QUICK_INTERVALS = [900, 1_800, 2_700, 3_600] as const;

export type TaskAdjustField = 'totalSec' | 'intervalSec' | 'chunkCount';

export type SplitSpec =
  | { split: 'every'; intervalSec: number }
  | { split: 'equal'; chunkCount: number }
  | { split: 'custom'; customChunksSec: number[] | null }
  | Pick<TaskTimerSettings, 'split' | 'intervalSec' | 'chunkCount' | 'customChunksSec'>;

export function maxChunkCount(totalSec: number): number {
  return Math.floor(totalSec / LIMITS.intervalSec.min);
}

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
    customChunksSec: null,
  };
}

/** Whether `field` can move in direction `dir` (TS2–TS4). */
export function canAdjust(s: TaskTimerSettings, field: TaskAdjustField, dir: 1 | -1): boolean {
  if (field === 'totalSec') {
    return dir === 1 ? s.totalSec < LIMITS.totalSec.max : s.totalSec > LIMITS.totalSec.min;
  }
  if (field === 'intervalSec') {
    return dir === 1 ? s.intervalSec < s.totalSec : s.intervalSec > LIMITS.intervalSec.min;
  }
  return dir === 1 ? s.chunkCount < maxChunkCount(s.totalSec) : s.chunkCount > LIMITS.chunkCount.min;
}

/** Adjusts `field` by one step within limits; lowering `totalSec` clamps interval/count down (TS2–TS4). */
export function adjust(s: TaskTimerSettings, field: TaskAdjustField, dir: 1 | -1): TaskTimerSettings {
  if (field === 'totalSec') {
    const { min, max, step } = LIMITS.totalSec;
    const totalSec = dir === 1 ? Math.min(max, s.totalSec + step) : Math.max(min, s.totalSec - step);
    const intervalSec = Math.min(s.intervalSec, totalSec);
    const chunkCount = Math.max(LIMITS.chunkCount.min, Math.min(s.chunkCount, maxChunkCount(totalSec)));
    return { ...s, totalSec, intervalSec, chunkCount };
  }
  if (field === 'intervalSec') {
    const { min, step } = LIMITS.intervalSec;
    const intervalSec = dir === 1 ? Math.min(s.totalSec, s.intervalSec + step) : Math.max(min, s.intervalSec - step);
    return { ...s, intervalSec };
  }
  const { min, step } = LIMITS.chunkCount;
  const max = maxChunkCount(s.totalSec);
  const chunkCount = dir === 1 ? Math.min(max, s.chunkCount + step) : Math.max(min, s.chunkCount - step);
  return { ...s, chunkCount };
}

/** Picks a quick reminder interval and switches to `'every'` (TS5). */
export function setInterval(s: TaskTimerSettings, sec: number): TaskTimerSettings {
  return {
    ...s,
    split: 'every',
    intervalSec: Math.min(s.totalSec, Math.max(LIMITS.intervalSec.min, sec)),
  };
}

/** Selection and disabled state for a quick interval button (TS5). */
export function quickState(s: TaskTimerSettings, sec: number): { selected: boolean; disabled: boolean } {
  return {
    selected: s.split === 'every' && s.intervalSec === sec,
    disabled: sec > s.totalSec,
  };
}

/**
 * Switches split mode, keeping the other splits' values (TS6). The first switch to Custom starts
 * from the chunks of the split in use if they fit the Custom limits (TS16).
 */
export function setSplit(s: TaskTimerSettings, split: TaskSplit): TaskTimerSettings {
  if (split !== 'custom' || s.customChunksSec !== null) return { ...s, split };
  const current = chunkLengths(taskTotalSec(s), s);
  return { ...s, split, customChunksSec: isCustomList(current) ? current : [...DEFAULT_CUSTOM_CHUNKS_SEC] };
}

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** Whether a list of chunk lengths fits the Custom limits (FR-028). */
export function isCustomList(list: readonly number[]): boolean {
  const { min, max, step } = LIMITS.customChunkSec;
  const total = sum(list);
  return (
    list.length >= LIMITS.customChunks.min &&
    list.length <= LIMITS.customChunks.max &&
    list.every((sec) => Number.isInteger(sec) && sec >= min && sec <= max && sec % step === 0) &&
    total >= LIMITS.totalSec.min &&
    total <= LIMITS.totalSec.max
  );
}

/** The task's total: the sum of the chunks with Custom, otherwise `totalSec` (TS19). */
export function taskTotalSec(s: TaskTimerSettings): number {
  return s.split === 'custom' && s.customChunksSec ? sum(s.customChunksSec) : s.totalSec;
}

/** The custom list with `change` applied, if the result keeps the limits (TS17, TS18). */
function changeChunks(s: TaskTimerSettings, change: (list: number[]) => number[] | null): TaskTimerSettings | null {
  if (!s.customChunksSec) return null;
  const next = change([...s.customChunksSec]);
  return next && isCustomList(next) ? { ...s, customChunksSec: next } : null;
}

function stepChunk(list: number[], i: number, dir: 1 | -1) {
  if (i < 0 || i >= list.length) return null;
  list[i] += dir * LIMITS.customChunkSec.step;
  return list;
}

function dropChunk(list: number[], i: number) {
  if (i < 0 || i >= list.length) return null;
  list.splice(i, 1);
  return list;
}

const appendChunk = (list: number[]) => [...list, LIMITS.customChunkSec.min];

export const canAdjustChunk = (s: TaskTimerSettings, i: number, dir: 1 | -1) =>
  changeChunks(s, (l) => stepChunk(l, i, dir)) !== null;
/** Moves chunk `i` by 5 minutes within the limits; otherwise returns `s` (TS17). */
export const adjustChunk = (s: TaskTimerSettings, i: number, dir: 1 | -1) =>
  changeChunks(s, (l) => stepChunk(l, i, dir)) ?? s;
export const canAddChunk = (s: TaskTimerSettings) => changeChunks(s, appendChunk) !== null;
/** Adds a 5-minute chunk at the end within the limits; otherwise returns `s` (TS18). */
export const addChunk = (s: TaskTimerSettings) => changeChunks(s, appendChunk) ?? s;
export const canRemoveChunk = (s: TaskTimerSettings, i: number) => changeChunks(s, (l) => dropChunk(l, i)) !== null;
/** Removes chunk `i` within the limits; otherwise returns `s` (TS18). */
export const removeChunk = (s: TaskTimerSettings, i: number) => changeChunks(s, (l) => dropChunk(l, i)) ?? s;

/** Toggles `vibrateOnly` without changing any other field (TS15). */
export function setVibrateOnly(s: TaskTimerSettings, vibrateOnly: boolean): TaskTimerSettings {
  return { ...s, vibrateOnly };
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
  if (split.split === 'custom') return [...(split.customChunksSec ?? DEFAULT_CUSTOM_CHUNKS_SEC)];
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

const pad = (n: number) => String(n).padStart(2, '0');

function formatSummaryMinutes(mins: number): string {
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'}`;
  if (mins % 60 === 0) {
    const h = mins / 60;
    return `${h} hour${h === 1 ? '' : 's'}`;
  }
  return `${Math.floor(mins / 60)}:${pad(mins % 60)}`;
}

function formatShortMinutes(mins: number): string {
  if (mins < 60) return String(mins);
  if (mins % 60 === 0) return `${mins / 60} h`;
  return `${Math.floor(mins / 60)}:${pad(mins % 60)}`;
}

/** Screen text describing how the total is split into chunks (TS9, FR-005). */
export function chunkSummary(s: TaskTimerSettings): string {
  if (s.split === 'custom') {
    const count = chunkLengths(taskTotalSec(s), s).length;
    const total = formatCompactDuration(taskTotalSec(s));
    return count === 1 ? `1 chunk, ${total}` : `${count} chunks, ${total} in all`;
  }
  const lengths = chunkLengths(s.totalSec, s);
  const mins = lengths.map((sec) => Math.max(1, Math.round(sec / 60)));
  if (lengths.length === 1) {
    return `1 chunk of ${formatSummaryMinutes(mins[0])}`;
  }
  if (Math.max(...lengths) - Math.min(...lengths) <= 1) {
    return `${lengths.length} chunks of ${formatSummaryMinutes(mins[0])}`;
  }
  if (lengths.length <= 4) {
    const parts = mins.map(formatShortMinutes).join(' + ');
    const suffix = mins[mins.length - 1] < 60 ? ' minutes' : '';
    return `${lengths.length} chunks: ${parts}${suffix}`;
  }
  return `${lengths.length} chunks of ${formatSummaryMinutes(mins[0])}, last ${formatSummaryMinutes(mins[mins.length - 1])}`;
}

/** Compact duration label for steppers and recent task rows, e.g. "2 h", "1 h 30 min", "45 min". */
export function formatCompactDuration(sec: number): string {
  const totalMin = Math.max(1, Math.round(sec / 60));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}
