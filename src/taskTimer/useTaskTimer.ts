import { useSyncExternalStore } from 'react';

import { kvStore } from '@/storage/kv';

import { TaskTimerStore } from './store';
import type { RecentTask, TaskTimerSettings, TaskTimerValue } from './types';

/** The app's single task timer store, over the device key-value store. */
export const taskTimerStore = new TaskTimerStore({ store: kvStore });

/** The saved task timer settings and recent tasks for screens, plus the store to change them. */
export function useTaskTimer(): {
  settings: TaskTimerSettings;
  recent: RecentTask[];
  value: TaskTimerValue;
  store: TaskTimerStore;
} {
  const value = useSyncExternalStore(
    (onChange) => taskTimerStore.subscribe(onChange),
    () => taskTimerStore.get(),
  );
  return { settings: value.settings, recent: value.recent, value, store: taskTimerStore };
}
