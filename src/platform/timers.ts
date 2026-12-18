import type { Scheduler } from '@/engine/clock';

/**
 * Timers that keep working with the screen off (TN9). Session code uses these, because React
 * Native stops setTimeout and setInterval while the app is in the background.
 */
export interface Timers extends Scheduler {
  /** Calls fn once after ms, unless the returned cancel function is called first. */
  after(ms: number, fn: () => void): () => void;
}

// Metro loads timers.android.ts or timers.ios.ts instead of this file. This export is for the type
// checker and other platforms (web), which get the JS timers.
export { timers } from './timers.ios';
