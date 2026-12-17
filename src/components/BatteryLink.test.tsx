import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { backgroundHost } from '@/platform/background';

import { BatteryLink } from './BatteryLink';

jest.mock('@/platform/background', () => ({
  backgroundHost: {
    canRequestBatteryExemption: true,
    isBatteryExempt: jest.fn(() => false),
    requestBatteryExemption: jest.fn(() => Promise.resolve()),
  },
}));

const host = backgroundHost as { canRequestBatteryExemption: boolean };

describe('BatteryLink', () => {
  afterEach(() => {
    host.canRequestBatteryExemption = true;
    jest.mocked(backgroundHost.isBatteryExempt).mockReturnValue(false);
    jest.restoreAllMocks();
  });

  it('TN7: renders nothing once the app may run in the background', async () => {
    jest.mocked(backgroundHost.isBatteryExempt).mockReturnValue(true);
    await render(<BatteryLink />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('TN7: follows the setting each time the user comes back to the app', async () => {
    let onChange: ((s: AppStateStatus) => void) | undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, fn) => {
      onChange = fn as (s: AppStateStatus) => void;
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    await render(<BatteryLink />);
    expect(screen.getByRole('link')).toBeOnTheScreen();

    jest.mocked(backgroundHost.isBatteryExempt).mockReturnValue(true);
    await act(async () => onChange?.('active'));
    expect(screen.queryByRole('link')).toBeNull();

    jest.mocked(backgroundHost.isBatteryExempt).mockReturnValue(false);
    await act(async () => onChange?.('active'));
    expect(screen.getByRole('link')).toBeOnTheScreen();
  });

  it('renders nothing where the platform has no battery exemption', async () => {
    host.canRequestBatteryExemption = false;
    await render(<BatteryLink />);
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('offers the battery exemption again and opens it on press', async () => {
    await render(<BatteryLink />);
    const link = screen.getByRole('link', {
      name: 'App stopping mid-session? Allow it to run in the background',
    });
    await fireEvent.press(link);
    expect(backgroundHost.requestBatteryExemption).toHaveBeenCalledTimes(1);
  });
});
