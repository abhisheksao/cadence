import { createCuePlayer } from '@/audio/cuePlayer';
import { modes } from '@/modes';
import { backgroundHost } from '@/platform/background';
import { sessionClock } from '@/platform/clock';
import { timers } from '@/platform/timers';
import { visibility } from '@/platform/visibility';
import { kvStore } from '@/storage/kv';

import { SessionController } from './controller';

/** The app's single session controller, wired to the real adapters. */
export const sessionController = new SessionController({
  clock: sessionClock,
  scheduler: timers,
  player: createCuePlayer({ clock: sessionClock }),
  background: backgroundHost,
  visibility,
  store: kvStore,
  modes,
});
