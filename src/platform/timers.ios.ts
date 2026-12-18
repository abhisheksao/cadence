import type { Timers } from './timers';

/** The JS timers. On iOS they run while the app is in front (background: spec 009). */
export const timers: Timers = {
  after(ms, fn) {
    const id = setTimeout(fn, ms);
    return () => clearTimeout(id);
  },
  every(ms, fn) {
    const id = setInterval(fn, ms);
    return () => clearInterval(id);
  },
};
