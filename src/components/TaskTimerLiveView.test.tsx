import { render, screen } from '@testing-library/react-native';

import { taskTimerDefinition } from '@/modes/taskTimer';
import type { SessionState } from '@/session/controller';
import { defaultSettings } from '@/taskTimer/settings';

import { TaskTimerLiveView } from './TaskTimerLiveView';

const definition = taskTimerDefinition({ ...defaultSettings(), name: 'Write report', totalSec: 3600, intervalSec: 1800 });

function makeState(index: number, over: Partial<SessionState> = {}): SessionState {
  const phase = definition.phases[index];
  return {
    status: 'running',
    index,
    phase,
    phaseElapsedMs: 60_000,
    phaseRemainingMs: phase.durationSec === null ? null : phase.durationSec * 1_000 - 60_000,
    totalElapsedMs: 60_000,
    pausedElapsedMs: 0,
    title: definition.title,
    definition,
    backgroundWarning: false,
    ...over,
  };
}

describe('TaskTimerLiveView: US1 (TU6, TU7)', () => {
  it('TU6: shows the task name, time left in the task, and elapsed time while in a chunk', async () => {
    await render(<TaskTimerLiveView state={makeState(0, { totalElapsedMs: 60_000 })} />);
    expect(screen.getByText('Write report')).toBeOnTheScreen();
    expect(screen.getByText('59:00')).toBeOnTheScreen();
    expect(screen.getByText('Elapsed 1:00')).toBeOnTheScreen();
  });

  it('TU7: shows Overtime and time over counting up in the overtime phase', async () => {
    await render(
      <TaskTimerLiveView
        state={makeState(2, {
          phaseElapsedMs: 125_000,
          phaseRemainingMs: null,
          totalElapsedMs: 3_725_000,
        })}
      />,
    );
    expect(screen.getByText('Overtime')).toBeOnTheScreen();
    expect(screen.getByText('2:05')).toBeOnTheScreen();
    expect(screen.getByText('Elapsed 1:02:05')).toBeOnTheScreen();
  });
});
