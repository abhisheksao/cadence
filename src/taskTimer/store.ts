import type { KeyValueStore } from '@/storage/types';

import { LIMITS, defaultSettings, displayName, maxChunkCount } from './settings';
import type { RecentTask, TaskTimerSettings, TaskTimerValue } from './types';

/** Storage key of the task timer value (settings + recent list). */
export const TASK_TIMER_KEY = 'task-timer:v1';
const MAX_RECENT = 5;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function snapClamp(raw: unknown, min: number, max: number, step: number, fallback: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  const snapped = Math.round(raw / step) * step;
  return Math.max(min, Math.min(max, snapped));
}

function repairSettings(raw: unknown): TaskTimerSettings {
  const d = defaultSettings();
  if (!isObject(raw)) return d;
  const totalSec = snapClamp(raw.totalSec, LIMITS.totalSec.min, LIMITS.totalSec.max, LIMITS.totalSec.step, d.totalSec);
  const intervalSec = snapClamp(
    raw.intervalSec,
    LIMITS.intervalSec.min,
    totalSec,
    LIMITS.intervalSec.step,
    Math.min(d.intervalSec, totalSec),
  );
  const maxChunks = maxChunkCount(totalSec);
  const chunkCount = snapClamp(
    raw.chunkCount,
    LIMITS.chunkCount.min,
    maxChunks,
    LIMITS.chunkCount.step,
    Math.min(d.chunkCount, maxChunks),
  );
  const name = typeof raw.name === 'string' ? raw.name.slice(0, LIMITS.nameMaxLength) : d.name;
  const split = raw.split === 'every' || raw.split === 'equal' ? raw.split : d.split;
  const warnFiveMin = typeof raw.warnFiveMin === 'boolean' ? raw.warnFiveMin : d.warnFiveMin;
  const vibrateOnly = typeof raw.vibrateOnly === 'boolean' ? raw.vibrateOnly : d.vibrateOnly;
  return { name, totalSec, split, intervalSec, chunkCount, warnFiveMin, vibrateOnly };
}

function repairRecentEntry(raw: unknown): RecentTask | null {
  if (!isObject(raw) || typeof raw.name !== 'string') return null;
  const repaired = repairSettings(raw);
  return { ...repaired, name: displayName({ name: repaired.name }) };
}

export function sameTaskSettings(a: TaskTimerSettings, b: TaskTimerSettings): boolean {
  return (
    a.name === b.name &&
    a.totalSec === b.totalSec &&
    a.split === b.split &&
    a.intervalSec === b.intervalSec &&
    a.chunkCount === b.chunkCount &&
    a.warnFiveMin === b.warnFiveMin &&
    a.vibrateOnly === b.vibrateOnly
  );
}

/** Reads stored task timer state; unreadable JSON, non-object or wrong version gives null. */
export function parseTaskTimer(raw: string | null): TaskTimerValue | null {
  if (raw === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isObject(value) || value.version !== 1) return null;

  const settings = repairSettings(value.settings);
  const recent: RecentTask[] = [];
  if (Array.isArray(value.recent)) {
    for (const item of value.recent) {
      const entry = repairRecentEntry(item);
      if (!entry) continue;
      if (recent.some((existing) => sameTaskSettings(existing, entry))) continue;
      recent.push(entry);
      if (recent.length >= MAX_RECENT) break;
    }
  }
  return { version: 1, settings, recent };
}

/**
 * Holds the task timer settings and recent list in memory and saves every change as one value.
 * Loads synchronously on first use.
 */
export class TaskTimerStore {
  private value: TaskTimerValue | null = null;
  private readonly listeners = new Set<(v: TaskTimerValue) => void>();

  constructor(private readonly deps: { store: KeyValueStore }) {}

  get(): TaskTimerValue {
    if (this.value === null) {
      const saved = parseTaskTimer(this.deps.store.getSync(TASK_TIMER_KEY));
      this.value = saved ?? { version: 1, settings: defaultSettings(), recent: [] };
      // Initial fallback saves defaults without notifying listeners (TS11).
      if (!saved) this.save(this.value);
    }
    return this.value;
  }

  subscribe(fn: (v: TaskTimerValue) => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  update(fn: (v: TaskTimerValue) => TaskTimerValue) {
    const next = fn(this.get());
    if (next === this.value) return;
    this.value = next;
    this.save(next);
    this.listeners.forEach((l) => l(next));
  }

  /** Records a started task at the top of recent (trimmed, deduplicated, max 5) (TS13). */
  recordStart(settings: TaskTimerSettings) {
    const entry: RecentTask = { ...settings, name: displayName(settings) };
    this.update((v) => ({
      ...v,
      recent: [entry, ...v.recent.filter((r) => !sameTaskSettings(r, entry))].slice(0, MAX_RECENT),
    }));
  }

  /** Copies recent entry `index` into settings without touching `recent` (TS14). */
  applyRecent(index: number) {
    this.update((v) => {
      const entry = v.recent[index];
      if (!entry) return v;
      return { ...v, settings: { ...entry } };
    });
  }

  private save(value: TaskTimerValue) {
    this.deps.store.set(TASK_TIMER_KEY, JSON.stringify(value)).catch((e: unknown) => {
      console.warn('Could not save the task timer settings', e);
    });
  }
}
