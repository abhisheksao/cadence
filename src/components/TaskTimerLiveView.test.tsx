import { StyleSheet } from 'react-native';
import { render, screen } from '@testing-library/react-native';

import { taskTimerDefinition } from '@/modes/taskTimer';
import type { SessionState } from '@/session/controller';
import { defaultSettings } from '@/taskTimer/settings';

import { TaskTimerLiveView } from './TaskTimerLiveView';

const definition = taskTimerDefinition({
  ...defaultSettings(),
  name: 'Write report',
  totalSec: 3600,
  intervalSec: 1800,
});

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

describe('TaskTimerLiveView: US4 (TU6, TU7)', () => {
  it('TU6: shows Chunk N of M (hidden for 1 chunk), Next reminder in m:ss (hidden on last chunk), and Paused label', async () => {
    const fourChunks = taskTimerDefinition({
      ...defaultSettings(),
      name: 'Write report',
      totalSec: 7_200,
      split: 'every',
      intervalSec: 1_800,
    });
    const { rerender } = await render(
      <TaskTimerLiveView
        state={{
          status: 'running',
          index: 1,
          phase: fourChunks.phases[1],
          phaseElapsedMs: 600_000,
          phaseRemainingMs: 1_200_000,
          totalElapsedMs: 2_400_000,
          pausedElapsedMs: 0,
          title: fourChunks.title,
          definition: fourChunks,
          backgroundWarning: false,
        }}
      />,
    );
    expect(screen.getByText('Chunk 2 of 4')).toBeOnTheScreen();
    expect(screen.getByText('Next reminder in 20:00')).toBeOnTheScreen();
    expect(screen.queryByText('Paused')).toBeNull();

    // Paused label when paused
    await rerender(
      <TaskTimerLiveView
        state={{
          status: 'paused',
          index: 1,
          phase: fourChunks.phases[1],
          phaseElapsedMs: 600_000,
          phaseRemainingMs: 1_200_000,
          totalElapsedMs: 2_400_000,
          pausedElapsedMs: 15_000,
          title: fourChunks.title,
          definition: fourChunks,
          backgroundWarning: false,
        }}
      />,
    );
    expect(screen.getByText('Paused')).toBeOnTheScreen();

    // Last chunk hides Next reminder
    await rerender(
      <TaskTimerLiveView
        state={{
          status: 'running',
          index: 3,
          phase: fourChunks.phases[3],
          phaseElapsedMs: 600_000,
          phaseRemainingMs: 1_200_000,
          totalElapsedMs: 6_000_000,
          pausedElapsedMs: 0,
          title: fourChunks.title,
          definition: fourChunks,
          backgroundWarning: false,
        }}
      />,
    );
    expect(screen.getByText('Chunk 4 of 4')).toBeOnTheScreen();
    expect(screen.queryByText(/^Next reminder/)).toBeNull();

    // One chunk hides both Chunk N of M and Next reminder
    const oneChunk = taskTimerDefinition({
      ...defaultSettings(),
      name: 'Write report',
      totalSec: 1_800,
      intervalSec: 1_800,
    });
    await rerender(
      <TaskTimerLiveView
        state={{
          status: 'running',
          index: 0,
          phase: oneChunk.phases[0],
          phaseElapsedMs: 300_000,
          phaseRemainingMs: 1_500_000,
          totalElapsedMs: 300_000,
          pausedElapsedMs: 0,
          title: oneChunk.title,
          definition: oneChunk,
          backgroundWarning: false,
        }}
      />,
    );
    expect(screen.queryByText(/^Chunk /)).toBeNull();
    expect(screen.queryByText(/^Next reminder/)).toBeNull();
  });

  it('TU7: overtime colour differs from chunk colour', async () => {
    const { rerender } = await render(<TaskTimerLiveView state={makeState(0)} />);
    const chunkColor = StyleSheet.flatten(screen.getByText('59:00').props.style).color;

    await rerender(
      <TaskTimerLiveView
        state={makeState(2, {
          phaseElapsedMs: 125_000,
          phaseRemainingMs: null,
          totalElapsedMs: 3_725_000,
        })}
      />,
    );
    const overtimeColor = StyleSheet.flatten(screen.getByText('2:05').props.style).color;
    expect(overtimeColor).not.toBe(chunkColor);
  });
});
