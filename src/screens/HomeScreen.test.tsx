import { fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { Text } from 'react-native';

import { defaultSettings as defaultBreatheSettings } from '@/breathe/settings';
import { breatheDefinition } from '@/modes/breathe';
import { routineDefinition } from '@/modes/routine';
import { modes } from '@/modes';
import { runWalkDefinition } from '@/modes/runWalk';
import { sampleDefinition } from '@/modes/sample';
import { TASK_TIMER_MODE_ID, taskTimerDefinition } from '@/modes/taskTimer';
import { defaultRoutine } from '@/routine/defaults';
import { defaultSettings } from '@/runWalk/settings';
import type { SessionState } from '@/session/controller';
import { useSession } from '@/session/useSession';
import { defaultSettings as defaultTaskSettings } from '@/taskTimer/settings';

import HomeScreen from './HomeScreen';

jest.mock('@/components/BatteryLink', () => {
  const { Text: MockText } = jest.requireActual<typeof import('react-native')>('react-native');
  return { BatteryLink: () => <MockText>Battery link</MockText> };
});

jest.mock('@/session/useSession', () => ({ useSession: jest.fn(() => ({ state: null, controller: {} })) }));

function SampleStub() {
  return <Text>Sample screen</Text>;
}

function RoutineStub() {
  return <Text>Routine screen</Text>;
}

function RunWalkStub() {
  return <Text>Run / walk screen</Text>;
}

function BreatheStub() {
  return <Text>Breathe screen</Text>;
}

function TaskTimerStub() {
  return <Text>Task timer screen</Text>;
}

const routes = {
  index: HomeScreen,
  sample: SampleStub,
  'routine/index': RoutineStub,
  'run-walk': RunWalkStub,
  breathe: BreatheStub,
  'task-timer': TaskTimerStub,
};

describe('Home screen (FR-019)', () => {
  it('shows a description for each of the four modes and none are marked coming soon (BU1, TU1)', async () => {
    await renderRouter(routes);
    expect(screen.queryByText('Coming soon')).toBeNull();
    expect(screen.getAllByTestId('mode-description')).toHaveLength(4);
    expect(screen.queryByLabelText(/^Breathe, coming soon/)).toBeNull();
    expect(screen.queryByLabelText(/^Run \/ walk, coming soon/)).toBeNull();
  });

  it('TU1: opens task timer', async () => {
    const router = renderRouter(routes);
    await router;
    await fireEvent.press(screen.getByRole('button', { name: /^Task timer/ }));
    expect(router.getPathname()).toBe('/task-timer');
    expect(screen.getByText('Task timer screen')).toBeOnTheScreen();
  });

  it('opens run / walk (WU1)', async () => {
    const router = renderRouter(routes);
    await router;
    await fireEvent.press(screen.getByRole('button', { name: /^Run \/ walk/ }));
    expect(router.getPathname()).toBe('/run-walk');
    expect(screen.getByText('Run / walk screen')).toBeOnTheScreen();
  });

  it('opens breathe (BU1)', async () => {
    const router = renderRouter(routes);
    await router;
    await fireEvent.press(screen.getByRole('button', { name: /^Breathe/ }));
    expect(router.getPathname()).toBe('/breathe');
    expect(screen.getByText('Breathe screen')).toBeOnTheScreen();
  });

  it('opens the morning routine (FR-021)', async () => {
    const router = renderRouter(routes);
    await router;
    await fireEvent.press(screen.getByRole('button', { name: /^Morning routine/ }));
    expect(router.getPathname()).toBe('/routine');
    expect(screen.getByText('Routine screen')).toBeOnTheScreen();
  });

  it('opens the sample session', async () => {
    // RNTL 14's render is async; renderRouter adds getPathname() to the returned promise.
    const router = renderRouter(routes);
    await router;
    await fireEvent.press(screen.getByRole('button', { name: /Sample session/ }));
    expect(router.getPathname()).toBe('/sample');
    expect(screen.getByText('Sample screen')).toBeOnTheScreen();
  });

  it('shows the battery link', async () => {
    await renderRouter(routes);
    expect(screen.getByText('Battery link')).toBeOnTheScreen();
  });

  describe('"In progress" (FR-021)', () => {
    const live = (definition: SessionState['definition'], status: SessionState['status']): SessionState => ({
      status,
      index: 0,
      phase: definition.phases[0],
      phaseElapsedMs: 0,
      phaseRemainingMs: null,
      totalElapsedMs: 0,
      pausedElapsedMs: 0,
      title: definition.title,
      definition,
      backgroundWarning: false,
    });
    const withState = (state: SessionState | null) =>
      jest.mocked(useSession).mockReturnValue({
        state,
        controller: {} as ReturnType<typeof useSession>['controller'],
      });
    const routine = routineDefinition(defaultRoutine(() => 'x'));

    afterEach(() => withState(null));

    it.each(['running', 'paused'] as const)('shows on the routine tile while a routine is %s', async (status) => {
      withState(live(routine, status));
      await renderRouter(routes);
      expect(screen.getByText('In progress')).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: /^Morning routine, in progress/ })).toBeOnTheScreen();
    });

    it('does not show for a finished routine or another mode', async () => {
      withState(live(routine, 'done'));
      await renderRouter(routes);
      expect(screen.queryByText('In progress')).toBeNull();

      withState(live(sampleDefinition(), 'running'));
      await renderRouter(routes);
      expect(screen.queryByText('In progress')).toBeNull();
    });

    const runWalk = runWalkDefinition(defaultSettings());

    it.each(['running', 'paused'] as const)('shows on the run / walk tile while run-walk is %s', async (status) => {
      withState(live(runWalk, status));
      await renderRouter(routes);
      expect(screen.getByText('In progress')).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: /^Run \/ walk, in progress/ })).toBeOnTheScreen();
    });

    it('does not show on the run / walk tile for a routine session or when idle', async () => {
      withState(live(routine, 'running'));
      await renderRouter(routes);
      expect(screen.getByRole('button', { name: /^Run \/ walk\./ })).toBeOnTheScreen();

      withState(null);
      await renderRouter(routes);
      expect(screen.queryByText('In progress')).toBeNull();
    });

    const breathe = breatheDefinition(defaultBreatheSettings());

    it.each(['running', 'paused'] as const)('shows on the breathe tile while breathe is %s (BU1)', async (status) => {
      withState(live(breathe, status));
      await renderRouter(routes);
      expect(screen.getByText('In progress')).toBeOnTheScreen();
      expect(screen.getByRole('button', { name: /^Breathe, in progress/ })).toBeOnTheScreen();
    });

    it('does not show on the breathe tile for a routine session or when idle', async () => {
      withState(live(routine, 'running'));
      await renderRouter(routes);
      expect(screen.getByRole('button', { name: /^Breathe\./ })).toBeOnTheScreen();

      withState(null);
      await renderRouter(routes);
      expect(screen.queryByText('In progress')).toBeNull();
    });

    const taskTimer = taskTimerDefinition(defaultTaskSettings());

    it.each(['running', 'paused'] as const)(
      'TU1: shows on the task timer tile while task-timer is %s',
      async (status) => {
        withState(live(taskTimer, status));
        await renderRouter(routes);
        expect(screen.getByText('In progress')).toBeOnTheScreen();
        expect(screen.getByRole('button', { name: /^Task timer, in progress/ })).toBeOnTheScreen();
      },
    );

    it('TU1: does not show on the task timer tile for a routine session or when idle', async () => {
      withState(live(routine, 'running'));
      await renderRouter(routes);
      expect(screen.getByRole('button', { name: /^Task timer\./ })).toBeOnTheScreen();

      withState(null);
      await renderRouter(routes);
      expect(screen.queryByText('In progress')).toBeNull();
    });

    it('TU10: a recovered task session route is /task-timer and opening the tile shows the task screen', async () => {
      expect(modes.get(TASK_TIMER_MODE_ID)?.route).toBe('/task-timer');
      withState(live(taskTimer, 'paused'));
      const router = renderRouter(routes);
      await router;
      await fireEvent.press(screen.getByRole('button', { name: /^Task timer, in progress/ }));
      expect(router.getPathname()).toBe('/task-timer');
      expect(screen.getByText('Task timer screen')).toBeOnTheScreen();
    });
  });
});
