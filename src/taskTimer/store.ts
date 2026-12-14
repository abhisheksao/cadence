import type { KeyValueStore } from '@/storage/types';

import { defaultSettings } from './settings';
import type { TaskTimerSettings, TaskTimerValue } from './types';

/** Storage key of the task timer value (settings + recent list). */
export const TASK_TIMER_KEY = 'task-timer:v1';

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function isSettings(v: unknown): v is TaskTimerSettings {
  if (!isObject(v)) return false;
  return (
    typeof v.name === 'string' &&
    typeof v.totalSec === 'number' &&
    Number.isFinite(v.totalSec) &&
    (v.split === 'every' || v.split === 'equal') &&
    typeof v.intervalSec === 'number' &&
    Number.isFinite(v.intervalSec) &&
    typeof v.chunkCount === 'number' &&
    Number.isFinite(v.chunkCount) &&
    typeof v.warnFiveMin === 'boolean' &&
    typeof v.vibrateOnly === 'boolean'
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
  if (!isSettings(value.settings) || !Array.isArray(value.recent)) return null;
  if (!value.recent.every(isSettings)) return null;
  return value as TaskTimerValue;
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

  private save(value: TaskTimerValue) {
    this.deps.store.set(TASK_TIMER_KEY, JSON.stringify(value)).catch((e: unknown) => {
      console.warn('Could not save the task timer settings', e);
    });
  }
}
