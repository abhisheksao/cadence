import { useSyncExternalStore } from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { runWalkDefinition } from '@/modes/runWalk';
import { taskTimerDefinition } from '@/modes/taskTimer';
import { defaultSettings as defaultRunWalkSettings } from '@/runWalk/settings';
import type { SessionState } from '@/session/controller';
import { useKeepScreenOn } from '@/session/useKeepScreenOn';
import { useSession } from '@/session/useSession';
import { defaultSettings } from '@/taskTimer/settings';
import { TaskTimerStore } from '@/taskTimer/store';
import { useTaskTimer } from '@/taskTimer/useTaskTimer';
import { MemoryStore } from '@/test-utils/fakes';

import TaskTimerScreen from './TaskTimerScreen';

jest.mock('@/session/useSession', () => ({ useSession: jest.fn() }));
jest.mock('@/session/useKeepScreenOn', () => ({ useKeepScreenOn: jest.fn() }));
jest.mock('@/taskTimer/useTaskTimer', () => ({ useTaskTimer: jest.fn() }));

const settings = defaultSettings();
const definition = taskTimerDefinition(settings);

const controller = {
  start: jest.fn(() => Promise.resolve()),
  pause: jest.fn(),
  resume: jest.fn(),
  skip: jest.fn(),
  back: jest.fn(),
  complete: jest.fn(),
  setMuted: jest.fn(),
  stop: jest.fn(),
};

function withSession(state: SessionState | null) {
  jest.mocked(useSession).mockReturnValue({
    state,
    controller: controller as unknown as ReturnType<typeof useSession>['controller'],
  });
}

function taskState(index: number, over: Partial<SessionState> = {}): SessionState {
  const phase = definition.phases[index];
  return {
    status: 'running',
    index,
    phase,
    phaseElapsedMs: 10_000,
    phaseRemainingMs: phase.durationSec === null ? null : phase.durationSec * 1_000 - 10_000,
    totalElapsedMs: 10_000,
    pausedElapsedMs: 0,
    title: definition.title,
    definition,
    backgroundWarning: false,
    ...over,
  };
}

let store: TaskTimerStore;

beforeEach(() => {
  jest.clearAllMocks();
  store = new TaskTimerStore({ store: new MemoryStore() });
  jest.mocked(useTaskTimer).mockImplementation(() => {
    const value = useSyncExternalStore(
      (fn) => store.subscribe(fn),
      () => store.get(),
    );
    return { settings: value.settings, recent: value.recent, value, store };
  });
});

describe('TaskTimerScreen: US1 (TU2–TU4, TU8–TU10)', () => {
  it('TU2: shows the name field filled with Task and a Start button when idle', async () => {
    withSession(null);
    await render(<TaskTimerScreen />);

    expect(screen.getByDisplayValue('Task')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen();
  });

  it('TU3: typing in the name field saves each change', async () => {
    withSession(null);
    await render(<TaskTimerScreen />);

    const input = screen.getByDisplayValue('Task');
    await fireEvent.changeText(input, '  Write report  ');

    expect(store.get().settings.name).toBe('  Write report  ');
    expect(screen.getByDisplayValue('  Write report  ')).toBeOnTheScreen();
  });

  it('TU4: Start calls controller.start(taskTimerDefinition(settings))', async () => {
    withSession(null);
    await render(<TaskTimerScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Start' }));

    expect(controller.start).toHaveBeenCalledTimes(1);
    expect(controller.start).toHaveBeenCalledWith(taskTimerDefinition(store.get().settings));
  });

  it('TU8: live view shows Pause/Resume, Done (-> complete()), Stop, and no Back or Skip', async () => {
    withSession(taskState(0, { status: 'running' }));
    await render(<TaskTimerScreen />);

    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Skip to next phase' })).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    expect(controller.pause).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(controller.complete).toHaveBeenCalledTimes(1);

    await fireEvent.press(screen.getByRole('button', { name: 'Stop' }));
    expect(controller.stop).toHaveBeenCalledTimes(1);

    withSession(taskState(0, { status: 'paused' }));
    await screen.rerender(<TaskTimerScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Resume' }));
    expect(controller.resume).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['done', 'Done'],
    ['stopped', 'Stopped'],
  ] as const)('TU9: ended view shows %s with elapsed time and Start again returning to settings', async (status, title) => {
    withSession(taskState(0, { status, totalElapsedMs: 315_000 }));
    await render(<TaskTimerScreen />);

    expect(screen.getByText(title)).toBeOnTheScreen();
    expect(screen.getByText('5:15')).toBeOnTheScreen();
    expect(screen.queryByText(/over$/)).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Start again' }));
    expect(controller.start).not.toHaveBeenCalled();
    expect(screen.getByDisplayValue('Task')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen();
  });

  it('TU9: ended view shows "<m:ss> over" when the last phase was overtime', async () => {
    withSession(
      taskState(4, {
        status: 'done',
        phaseElapsedMs: 125_000,
        phaseRemainingMs: null,
        totalElapsedMs: 7_325_000,
      }),
    );
    await render(<TaskTimerScreen />);

    expect(screen.getByText('Done')).toBeOnTheScreen();
    expect(screen.getByText('2:02:05')).toBeOnTheScreen();
    expect(screen.getByText('2:05 over')).toBeOnTheScreen();
  });

  it('TU10: another mode session shows the settings view', async () => {
    const rwDef = runWalkDefinition(defaultRunWalkSettings());
    withSession({
      status: 'running',
      index: 0,
      phase: rwDef.phases[0],
      phaseElapsedMs: 1_000,
      phaseRemainingMs: 9_000,
      totalElapsedMs: 1_000,
      pausedElapsedMs: 0,
      title: rwDef.title,
      definition: rwDef,
      backgroundWarning: false,
    });
    await render(<TaskTimerScreen />);

    expect(screen.getByDisplayValue('Task')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen();
    expect(useKeepScreenOn).toHaveBeenLastCalledWith(undefined, undefined);
  });
});
