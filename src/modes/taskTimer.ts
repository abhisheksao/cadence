import type { Cue, CueHandler, Phase } from '@/engine/types';
import { spokenHoursMinutes } from '@/format/clock';
import type { SessionDefinition } from '@/session/types';
import { chunkLengths, displayName, taskTotalSec } from '@/taskTimer/settings';
import type { TaskTimerSettings, TaskVoice } from '@/taskTimer/types';

import type { ModeDefinition } from './types';

export const TASK_TIMER_MODE_ID = 'task-timer';

const OVERTIME_LIMIT_SEC = 7_200;
const PAUSE_LIMIT_SEC = 7_200;
const PAUSED_REMINDER_SEC = 300;
const FIVE_MIN_WARN_SEC = 300;
const CUSTOM_OVERTIME_EVERY_SEC = 300;

/**
 * Builds the SessionDefinition for a task: one timed phase per chunk followed by one
 * capped overtime phase (R1, TD1–TD5).
 */
export function taskTimerDefinition(settings: TaskTimerSettings): SessionDefinition<TaskVoice> {
  const name = displayName(settings);
  const totalSec = taskTotalSec(settings);
  const lengths = chunkLengths(totalSec, settings);
  const chunks: Phase[] = lengths.map((durationSec, i) => ({
    kind: 'chunk',
    title: name,
    subtitle: lengths.length > 1 ? `Chunk ${i + 1} of ${lengths.length}` : undefined,
    durationSec,
  }));
  const overtime: Phase = {
    kind: 'overtime',
    title: name,
    subtitle: 'Overtime',
    durationSec: null,
    maxSec: OVERTIME_LIMIT_SEC,
  };
  // TD4: the interval; the first chunk rounded to the minute for equal; every 5 minutes for custom.
  const overtimeEverySec =
    settings.split === 'every'
      ? settings.intervalSec
      : settings.split === 'custom'
        ? CUSTOM_OVERTIME_EVERY_SEC
        : Math.max(300, Math.round(lengths[0] / 60) * 60);

  return {
    modeId: TASK_TIMER_MODE_ID,
    title: name,
    phases: [...chunks, overtime],
    settings: {
      name,
      totalSec,
      split: settings.split,
      intervalSec: settings.intervalSec,
      chunkCount: settings.chunkCount,
      warnFiveMin: settings.warnFiveMin,
      overtimeEverySec,
    },
    keepScreenOn: false,
    muted: settings.vibrateOnly,
    notificationAction: 'done',
    pauseLimitSec: PAUSE_LIMIT_SEC,
  };
}

function handlerFor(definition: SessionDefinition<TaskVoice>): CueHandler {
  const voice = definition.settings;
  const chunkCount = definition.phases.filter((p) => p.kind === 'chunk').length;
  const elapsedBefore: number[] = [];
  let total = 0;
  for (const phase of definition.phases) {
    if (phase.kind !== 'chunk') break;
    elapsedBefore.push(total);
    total += phase.durationSec ?? 0;
  }

  function startPhrase(): string {
    const totalSpoken = spokenHoursMinutes(total);
    if (chunkCount === 1) return `Starting ${voice.name}. ${totalSpoken}.`;
    if (voice.split === 'every') {
      return `Starting ${voice.name}. ${totalSpoken}, with a reminder every ${spokenHoursMinutes(voice.intervalSec)}.`;
    }
    return `Starting ${voice.name}. ${totalSpoken}, in ${chunkCount} parts.`;
  }

  return {
    cueFor({ phase, index, sec, remaining, next, isPhaseStart }) {
      if (phase.kind === 'overtime') {
        if (phase.maxSec !== undefined && sec === phase.maxSec) {
          return [
            { type: 'say', text: `Stopping ${voice.name} after 2 hours over.`, interrupt: true },
            { type: 'vibrate', pattern: [800] },
          ];
        }
        if (isPhaseStart && sec === 0) {
          return [
            { type: 'chime' },
            {
              type: 'say',
              text: `Time's up for ${voice.name}. Tap Done when you finish.`,
              offsetMs: 700,
              interrupt: true,
            },
            { type: 'vibrate', pattern: [800] },
          ];
        }
        if (isPhaseStart && sec > 0) {
          return { type: 'say', text: `${voice.name}. ${spokenHoursMinutes(sec)} over.`, interrupt: true };
        }
        if (sec > 0 && (phase.maxSec === undefined || sec < phase.maxSec) && sec % voice.overtimeEverySec === 0) {
          return [
            { type: 'beep' },
            { type: 'say', text: `${spokenHoursMinutes(sec)} over.`, offsetMs: 400 },
            { type: 'vibrate', pattern: [200, 150, 200] },
          ];
        }
        return null;
      }

      if (isPhaseStart && sec > 0) {
        const leftSec = Math.max(0, total - ((elapsedBefore[index] ?? 0) + sec));
        return { type: 'say', text: `${voice.name}. ${spokenHoursMinutes(leftSec)} left.`, interrupt: true };
      }
      if (isPhaseStart && sec === 0) {
        if (index === 0) {
          return { type: 'say', text: startPhrase(), interrupt: true };
        }
        const doneSec = elapsedBefore[index] ?? 0;
        const leftSec = total - doneSec;
        return [
          {
            type: 'say',
            text: `${spokenHoursMinutes(doneSec)} done. ${spokenHoursMinutes(leftSec)} left.`,
            interrupt: true,
          },
          { type: 'vibrate', pattern: [200, 150, 200] },
        ];
      }

      if (remaining === 1) return { type: 'beepLast' };
      if (remaining === 2 || remaining === 3) return { type: 'beep' };

      if (
        voice.warnFiveMin &&
        next?.kind === 'overtime' &&
        (phase.durationSec ?? 0) > FIVE_MIN_WARN_SEC &&
        remaining === FIVE_MIN_WARN_SEC
      ) {
        return [
          { type: 'say', text: '5 minutes left.' },
          { type: 'vibrate', pattern: [200] },
        ];
      }

      return null;
    },

    completion(): Cue[] {
      return [
        { type: 'chime' },
        { type: 'say', text: `${voice.name} is done.`, offsetMs: 700 },
        { type: 'vibrate', pattern: [800] },
      ];
    },

    pausedCueFor({ pausedSec }) {
      if (pausedSec === PAUSE_LIMIT_SEC) {
        return [
          { type: 'say', text: `Stopping ${voice.name} after 2 hours paused.`, interrupt: true },
          { type: 'vibrate', pattern: [800] },
        ];
      }
      if (pausedSec > 0 && pausedSec < PAUSE_LIMIT_SEC && pausedSec % PAUSED_REMINDER_SEC === 0) {
        return [
          { type: 'softBeep' },
          { type: 'say', text: `${voice.name} is paused.`, offsetMs: 400 },
          { type: 'vibrate', pattern: [80] },
        ];
      }
      return null;
    },
  };
}

export const taskTimerMode: ModeDefinition = {
  id: TASK_TIMER_MODE_ID,
  route: '/task-timer',
  cueFor: (definition) => handlerFor(definition as SessionDefinition<TaskVoice>),
};
