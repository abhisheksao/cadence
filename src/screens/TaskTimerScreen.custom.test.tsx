import { useSyncExternalStore } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { taskTimerDefinition } from '@/modes/taskTimer';
import { useSession } from '@/session/useSession';
import { defaultSettings } from '@/taskTimer/settings';
import { TaskTimerStore } from '@/taskTimer/store';
import type { TaskTimerSettings } from '@/taskTimer/types';
import { useTaskTimer } from '@/taskTimer/useTaskTimer';
import { MemoryStore } from '@/test-utils/fakes';

import TaskTimerScreen from './TaskTimerScreen';

jest.mock('@/session/useSession', () => ({ useSession: jest.fn() }));
jest.mock('@/session/useKeepScreenOn', () => ({ useKeepScreenOn: jest.fn() }));
jest.mock('@/taskTimer/useTaskTimer', () => ({ useTaskTimer: jest.fn() }));

const MIN = 60;
const custom = (minutes: number[], extra: Partial<TaskTimerSettings> = {}): TaskTimerSettings => ({
  ...defaultSettings(),
  split: 'custom',
  customChunksSec: minutes.map((m) => m * MIN),
  ...extra,
});
const minutes = () => store.get().settings.customChunksSec?.map((sec) => sec / MIN);

const controller = { start: jest.fn(() => Promise.resolve()) };
let store: TaskTimerStore;

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useSession).mockReturnValue({
    state: null,
    controller: controller as unknown as ReturnType<typeof useSession>['controller'],
  });
  store = new TaskTimerStore({ store: new MemoryStore() });
  jest.mocked(useTaskTimer).mockImplementation(() => {
    const value = useSyncExternalStore(
      (fn) => store.subscribe(fn),
      () => store.get(),
    );
    return { settings: value.settings, recent: value.recent, value, store };
  });
});

async function renderWith(settings: TaskTimerSettings) {
  await act(() => store.update((v) => ({ ...v, settings })));
  await render(<TaskTimerScreen />);
}

describe('TaskTimerScreen: custom chunks (US6)', () => {
  it('TU2: Custom shows the chunk rows and the total as text instead of the other steppers', async () => {
    await renderWith(defaultSettings());
    await fireEvent.press(screen.getByRole('button', { name: 'Custom' }));

    expect(store.get().settings.split).toBe('custom');
    expect(minutes()).toEqual([30, 30, 30, 30]);
    expect(screen.getByRole('button', { name: 'Custom', selected: true })).toBeOnTheScreen();
    expect(screen.getByText('Total 2 h')).toBeOnTheScreen();
    expect(screen.getByText('4 chunks, 2 h in all')).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Increase Total' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Increase Remind every' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Increase Split into' })).toBeNull();
    expect(screen.queryByRole('button', { name: '30 min' })).toBeNull();
  });

  it('TU12: sets up 10, 50, 20, 20, 20 with the row buttons, and the total follows', async () => {
    await renderWith(custom([30, 30, 30, 30]));
    const press = async (name: string, times = 1) => {
      for (let i = 0; i < times; i++) await fireEvent.press(screen.getByRole('button', { name }));
    };

    await press('Decrease Chunk 1', 4);
    await press('Increase Chunk 2', 4);
    await press('Decrease Chunk 3', 2);
    await press('Decrease Chunk 4', 2);
    await press('Add chunk');
    await press('Increase Chunk 5', 3);

    expect(minutes()).toEqual([10, 50, 20, 20, 20]);
    expect(screen.getByText('Total 2 h')).toBeOnTheScreen();
    expect(screen.getByText('5 chunks, 2 h in all')).toBeOnTheScreen();
    expect(screen.getAllByText('20 min')).toHaveLength(3);

    await press('Remove Chunk 2');
    expect(minutes()).toEqual([10, 20, 20, 20]);
    expect(screen.getByText('Total 1 h 10 min')).toBeOnTheScreen();
    expect(screen.queryByText('Chunk 5')).toBeNull();
  });

  it('TU12: disables the buttons at the limits', async () => {
    await renderWith(custom([5, 120]));
    expect(screen.getByRole('button', { name: 'Decrease Chunk 1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Increase Chunk 2' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Increase Chunk 1' })).toBeEnabled();

    await act(() => store.update((v) => ({ ...v, settings: custom([10]) })));
    expect(screen.getByRole('button', { name: 'Remove Chunk 1' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Decrease Chunk 1' })).toBeDisabled();
    expect(screen.getByText('1 chunk, 10 min')).toBeOnTheScreen();

    await act(() => store.update((v) => ({ ...v, settings: custom(Array.from({ length: 12 }, () => 10)) })));
    expect(screen.getByRole('button', { name: 'Add chunk' })).toBeDisabled();

    await act(() => store.update((v) => ({ ...v, settings: custom([120, 120, 120, 120]) })));
    expect(screen.getByRole('button', { name: 'Add chunk' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Increase Chunk 1' })).toBeDisabled();
  });

  it('TU4: Start runs the custom chunks', async () => {
    const s = custom([10, 50, 20, 20, 20], { name: 'Write report' });
    await renderWith(s);
    await fireEvent.press(screen.getByRole('button', { name: 'Start' }));
    expect(controller.start).toHaveBeenCalledWith(taskTimerDefinition(s));
  });

  it('TU5: recent rows show the custom lengths, or the count past 5 chunks, with the sum as the total', async () => {
    await renderWith(defaultSettings());
    await act(() => {
      store.recordStart(
        custom(
          Array.from({ length: 6 }, () => 10),
          { name: 'Chores', vibrateOnly: true },
        ),
      );
      store.recordStart(custom([10, 50, 20, 20, 20], { name: 'Write report', totalSec: 600 }));
    });

    expect(screen.getByRole('button', { name: 'Chores · 1 h · 6 custom chunks · vibrate' })).toBeOnTheScreen();
    const row = screen.getByRole('button', { name: 'Write report · 2 h · 10 + 50 + 20 + 20 + 20 min' });
    await fireEvent.press(row);
    expect(store.get().settings).toMatchObject({ name: 'Write report', split: 'custom' });
    expect(minutes()).toEqual([10, 50, 20, 20, 20]);
    expect(controller.start).not.toHaveBeenCalled();
  });
});
