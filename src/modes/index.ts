import { breatheMode } from './breathe';
import { createModeRegistry } from './registry';
import { routineMode } from './routine';
import { runWalkMode } from './runWalk';
import { sampleMode } from './sample';
import { taskTimerMode } from './taskTimer';

/** Every mode the app knows. */
export const modes = createModeRegistry();
modes.register(sampleMode);
modes.register(routineMode);
modes.register(runWalkMode);
modes.register(breatheMode);
modes.register(taskTimerMode);
