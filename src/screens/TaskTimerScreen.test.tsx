import { useSyncExternalStore } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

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

  it('TU11: a tap on a setting while the name is being typed is not lost to closing the keyboard', async () => {
    withSession(null);
    await render(<TaskTimerScreen />);

    let node = screen.getByDisplayValue('Task').parent;
    while (node && node.props.keyboardShouldPersistTaps === undefined) node = node.parent;
    expect(node?.props.keyboardShouldPersistTaps).toBe('handled');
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
  ] as const)(
    'TU9: ended view shows %s with elapsed time and Start again returning to settings',
    async (status, title) => {
      withSession(taskState(0, { status, totalElapsedMs: 315_000 }));
      await render(<TaskTimerScreen />);

      expect(screen.getByText(title)).toBeOnTheScreen();
      expect(screen.getByText('5:15')).toBeOnTheScreen();
      expect(screen.queryByText(/over$/)).toBeNull();

      await fireEvent.press(screen.getByRole('button', { name: 'Start again' }));
      expect(controller.start).not.toHaveBeenCalled();
      expect(screen.getByDisplayValue('Task')).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: 'Start' })).toBeOnTheScreen();
    },
  );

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

describe('TaskTimerScreen: US2 settings controls (TU2)', () => {
  it('TU2: total stepper, split choice with active stepper, quick choices, switches, and live chunk summary', async () => {
    withSession(null);
    await render(<TaskTimerScreen />);

    expect(screen.getByText('4 chunks of 30 minutes')).toBeOnTheScreen();

    // Total stepper: 2:00 -> 1:55 -> 2:00 (and quick choice 30 min selected)
    expect(screen.getByRole('button', { name: '30 min', selected: true })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Decrease Total' }));
    expect(store.get().settings.totalSec).toBe(6_900);
    expect(screen.getByText('4 chunks: 30 + 30 + 30 + 25 minutes')).toBeOnTheScreen();

    // Quick choice 45 min sets split='every' and intervalSec=2700
    await fireEvent.press(screen.getByRole('button', { name: '45 min' }));
    expect(store.get().settings.intervalSec).toBe(2_700);
    expect(screen.getByRole('button', { name: '45 min', selected: true })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: '30 min', selected: false })).toBeOnTheScreen();

    // Lower total below 45 min disables 45 min and 60 min quick choices
    await fireEvent.press(screen.getByRole('button', { name: 'Increase Total' })); // back to 7200
    // Jump total to 1800 in store and re-verify quick choice disabled state
    await act(() => {
      store.update((v) => ({ ...v, settings: { ...v.settings, totalSec: 1800, intervalSec: 1800 } }));
    });
    expect(screen.getByRole('button', { name: '45 min' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '60 min' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '30 min', selected: true })).toBeOnTheScreen();
    expect(screen.getByText('1 chunk of 30 minutes')).toBeOnTheScreen();

    // Interval stepper
    await fireEvent.press(screen.getByRole('button', { name: 'Decrease Remind every' }));
    expect(store.get().settings.intervalSec).toBe(1500);

    // Switch to Split into -> shows chunk count stepper, hides quick choices
    await fireEvent.press(screen.getByRole('button', { name: 'Split into' }));
    expect(store.get().settings.split).toBe('equal');
    expect(screen.queryByRole('button', { name: '15 min' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Increase Split into' }));
    expect(store.get().settings.chunkCount).toBe(5);
    expect(screen.getByText('5 chunks of 6 minutes')).toBeOnTheScreen();

    // Switches
    const warnSwitch = screen.getByRole('switch', { name: 'Warn 5 minutes before the end' });
    expect(warnSwitch.props.value).toBe(true);
    await fireEvent(warnSwitch, 'valueChange', false);
    expect(store.get().settings.warnFiveMin).toBe(false);

    const vibrateSwitch = screen.getByRole('switch', { name: 'Vibrate only' });
    expect(vibrateSwitch.props.value).toBe(false);
    await fireEvent(vibrateSwitch, 'valueChange', true);
    expect(store.get().settings.vibrateOnly).toBe(true);
  });
});

describe('TaskTimerScreen: US3 recent tasks (TU4, TU5)', () => {
  it('TU4: Start calls recordStart as well as controller.start', async () => {
    withSession(null);
    await act(() => {
      store.update((v) => ({ ...v, settings: { ...v.settings, name: '  Write report  ' } }));
    });
    await render(<TaskTimerScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Start' }));

    expect(controller.start).toHaveBeenCalledTimes(1);
    expect(store.get().recent).toHaveLength(1);
    expect(store.get().recent[0].name).toBe('Write report');
  });

  it('TU5: recent list is hidden when empty; shows formatted rows including vibrate and tapping applies without starting', async () => {
    withSession(null);
    await render(<TaskTimerScreen />);
    expect(screen.queryByText('Recent')).toBeNull();

    await act(() => {
      store.recordStart({
        ...defaultSettings(),
        name: 'Study',
        totalSec: 5_400,
        split: 'equal',
        chunkCount: 3,
        vibrateOnly: true,
      });
      store.recordStart({
        ...defaultSettings(),
        name: 'Write report',
        totalSec: 7_200,
        split: 'every',
        intervalSec: 1_800,
        vibrateOnly: false,
      });
    });

    expect(screen.getByText('Recent')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Write report · 2 h · every 30 min' })).toBeOnTheScreen();
    const studyRow = screen.getByRole('button', { name: 'Study · 1 h 30 min · 3 parts · vibrate' });
    expect(studyRow).toBeOnTheScreen();

    await fireEvent.press(studyRow);
    expect(controller.start).not.toHaveBeenCalled();
    expect(store.get().settings).toMatchObject({
      name: 'Study',
      totalSec: 5_400,
      split: 'equal',
      chunkCount: 3,
      vibrateOnly: true,
    });
  });
});

describe('TaskTimerScreen: US5 mid-task mute (TU8)', () => {
  it('TU8: Mute/Unmute calls controller.setMuted, follows state.definition.muted, shows Muted badge, and leaves vibrateOnly unchanged', async () => {
    expect(store.get().settings.vibrateOnly).toBe(false);

    withSession(taskState(0, { status: 'running', definition: { ...definition, muted: false } }));
    const { rerender } = await render(<TaskTimerScreen />);

    expect(screen.queryByText('Muted')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Mute' }));
    expect(controller.setMuted).toHaveBeenCalledWith(true);
    expect(store.get().settings.vibrateOnly).toBe(false);

    withSession(taskState(0, { status: 'running', definition: { ...definition, muted: true } }));
    await rerender(<TaskTimerScreen />);

    expect(screen.getByText('Muted')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Unmute' }));
    expect(controller.setMuted).toHaveBeenCalledWith(false);
  });
});
