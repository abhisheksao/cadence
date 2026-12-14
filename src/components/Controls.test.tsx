import { fireEvent, render, screen } from '@testing-library/react-native';

import { Controls, type SessionControls } from './Controls';

function controls(): jest.Mocked<SessionControls> {
  return { pause: jest.fn(), resume: jest.fn(), skip: jest.fn(), back: jest.fn(), stop: jest.fn() };
}

describe('Controls', () => {
  it('shows Pause while running and each button calls its control', async () => {
    const c = controls();
    await render(<Controls status="running" controls={c} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Skip to next phase' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Stop' }));

    expect(c.pause).toHaveBeenCalledTimes(1);
    expect(c.skip).toHaveBeenCalledTimes(1);
    expect(c.back).toHaveBeenCalledTimes(1);
    expect(c.stop).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Resume' })).toBeNull();
  });

  it('shows Resume while paused', async () => {
    const c = controls();
    await render(<Controls status="paused" controls={c} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Resume' }));
    expect(c.resume).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Pause' })).toBeNull();
  });

  it('renders nothing when no session is active', async () => {
    await render(<Controls status="done" controls={controls()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('R12: hides Back and Skip when skipBack={false}, and shows Done calling onDone when provided', async () => {
    const c = controls();
    const onDone = jest.fn();
    await render(<Controls status="running" controls={c} skipBack={false} onDone={onDone} />);

    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Skip to next phase' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole('button', { name: 'Done' }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Mute|Unmute/ })).toBeNull();
  });

  it('shows Mute/Unmute when onMute is passed and calls onMute(!muted)', async () => {
    const c = controls();
    const onMute = jest.fn();
    const { rerender } = await render(<Controls status="running" controls={c} muted={false} onMute={onMute} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Mute' }));
    expect(onMute).toHaveBeenCalledWith(true);

    await rerender(<Controls status="running" controls={c} muted onMute={onMute} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Unmute' }));
    expect(onMute).toHaveBeenCalledWith(false);
  });
});
