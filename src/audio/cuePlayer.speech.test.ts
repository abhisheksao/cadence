import * as Speech from 'expo-speech';

import { FakeAudioFocus, FakeSpeechFiles } from '@/test-utils/fakes';

import { createCuePlayer } from './cuePlayer';

type MockStatus = { playing: boolean; didJustFinish?: boolean };
type MockPlayer = {
  source: unknown;
  play: jest.Mock;
  pause: jest.Mock;
  seekTo: jest.Mock;
  remove: jest.Mock;
  isLoaded: boolean;
  duration: number;
  emit: (status: MockStatus) => void;
};

const mockPlayers: MockPlayer[] = [];

jest.mock('expo-audio', () => ({
  setAudioModeAsync: jest.fn(() => Promise.resolve()),
  createAudioPlayer: jest.fn((source: unknown) => {
    let listeners: ((s: MockStatus) => void)[] = [];
    const player = {
      source,
      play: jest.fn(),
      pause: jest.fn(),
      seekTo: jest.fn(() => Promise.resolve()),
      remove: jest.fn(),
      isLoaded: true,
      duration: 2,
      addListener: jest.fn((_event: string, cb: (s: MockStatus) => void) => {
        listeners.push(cb);
        return {
          remove: () => {
            listeners = listeners.filter((other) => other !== cb);
          },
        };
      }),
      emit: (status: MockStatus) => [...listeners].forEach((cb) => cb(status)),
    };
    mockPlayers.push(player);
    return player;
  }),
}));

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
  getAvailableVoicesAsync: jest.fn(() => Promise.resolve([])),
}));

const speech = jest.mocked(Speech);
const SOUNDS = 4;

describe('cue player: prepared speech', () => {
  let log: jest.Mock;
  let focus: FakeAudioFocus;
  let vibrate: jest.Mock;
  let files: FakeSpeechFiles;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(10_000);
    jest.clearAllMocks();
    mockPlayers.length = 0;
    log = jest.fn();
    focus = new FakeAudioFocus();
    vibrate = jest.fn();
    files = new FakeSpeechFiles();
  });

  afterEach(() => jest.useRealTimers());

  /** A player with these phrases prepared; `phrase(i)` is the player of the i-th. */
  async function ready(...texts: string[]) {
    const player = createCuePlayer({ log, focus, vibrate, speechFiles: files });
    await player.init();
    player.prepare(texts);
    for (let i = 0; i < texts.length; i++) {
      files.finish();
      await Promise.resolve();
      await Promise.resolve();
    }
    return { player, phrase: (i: number) => mockPlayers[SOUNDS + i] };
  }

  const lastSpeech = () => speech.speak.mock.calls[speech.speak.mock.calls.length - 1][1] as Speech.SpeechOptions;

  it('AU5: starts a prepared phrase 120 ms before it is due, instead of speaking live', async () => {
    const { player, phrase } = await ready('Run');
    expect(phrase(0).source).toEqual({ uri: 'file:///speech/1.wav' });
    player.play({ type: 'say', text: 'Run' }, 11_000, 3);
    jest.advanceTimersByTime(879);
    expect(phrase(0).play).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(phrase(0).seekTo).toHaveBeenCalledWith(0);
    expect(phrase(0).play).toHaveBeenCalledTimes(1);
    expect(speech.speak).not.toHaveBeenCalled();
  });

  it('AU5: uses a phrase that becomes ready just before live speech would start', async () => {
    const { player, phrase } = await ready();
    player.prepare(['Run']);
    player.play({ type: 'say', text: 'Run' }, 11_000, 0);
    files.finish();
    await Promise.resolve();
    await Promise.resolve();
    jest.advanceTimersByTime(880);
    expect(phrase(0).play).toHaveBeenCalledTimes(1);
    expect(speech.speak).not.toHaveBeenCalled();
  });

  it('AU5: speaks live when the phrase is not ready', async () => {
    const { player } = await ready();
    player.play({ type: 'say', text: 'Run' }, 11_000, 0);
    jest.advanceTimersByTime(600);
    expect(speech.speak).toHaveBeenCalledWith('Run', expect.any(Object));
  });

  it('AU5, AU9: logs the cue when playback starts, once, and where the speech came from', async () => {
    const { player, phrase } = await ready('Run');
    player.play({ type: 'say', text: 'Run' }, 11_000, 3);
    jest.advanceTimersByTime(950);
    phrase(0).emit({ playing: true });
    phrase(0).emit({ playing: true });
    expect(log.mock.calls.map((c) => c[0])).toEqual([
      'CADENCE_CUE v=1 type=say planned=11000 actual=10950 err=-50 phase=3',
      'CADENCE_SPEECH v=1 planned=11000 source=prepared',
    ]);
  });

  it('AU9: logs live speech as live, or as late when there was time to prepare it', async () => {
    const { player } = await ready();
    player.play({ type: 'say', text: 'Start' }, 10_000, 0);
    lastSpeech().onStart?.();
    expect(log).toHaveBeenLastCalledWith('CADENCE_SPEECH v=1 planned=10000 source=live');
    lastSpeech().onDone?.();

    player.prepare(['Slow']);
    jest.advanceTimersByTime(20_000);
    player.play({ type: 'say', text: 'Slow' }, 30_000, 0);
    lastSpeech().onStart?.();
    expect(log).toHaveBeenLastCalledWith('CADENCE_SPEECH v=1 planned=30000 source=late');
  });

  it('AU5: holds focus until 1 s after the phrase ends', async () => {
    const { player, phrase } = await ready('Run');
    player.play({ type: 'say', text: 'Run' }, 10_000, 0);
    expect(focus.requestCalls).toBe(1);
    phrase(0).emit({ playing: true });
    jest.advanceTimersByTime(1_900);
    expect(focus.abandonCalls).toBe(0);
    phrase(0).emit({ playing: false, didJustFinish: true });
    jest.advanceTimersByTime(999);
    expect(focus.abandonCalls).toBe(0);
    jest.advanceTimersByTime(1);
    expect(focus.abandonCalls).toBe(1);
  });

  it('AU8: lets music come back even if the end of playback is never reported', async () => {
    const { player } = await ready('Run');
    player.play({ type: 'say', text: 'Run' }, 10_000, 0);
    jest.advanceTimersByTime(3_000);
    expect(focus.abandonCalls).toBe(0);
    jest.advanceTimersByTime(1_000);
    expect(focus.abandonCalls).toBe(1);
  });

  it('AU5: a refused focus skips the phrase and vibrates at a phase start', async () => {
    const { player, phrase } = await ready('Run');
    focus.shouldGrant = false;
    player.play({ type: 'say', text: 'Run' }, 10_000, 1, true);
    expect(phrase(0).play).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledWith('CADENCE_SKIP v=1 type=say planned=10000 reason=focus phase=1');
    expect(vibrate).toHaveBeenCalledWith(200);
  });

  it('AU5: losing focus cuts the phrase off, and the waiting ones with it', async () => {
    const { player, phrase } = await ready('One', 'Two');
    player.play({ type: 'say', text: 'One' }, 10_000, 0);
    player.play({ type: 'say', text: 'Two' }, 10_000, 0);
    focus.emitLoss();
    expect(phrase(0).pause).toHaveBeenCalled();
    jest.advanceTimersByTime(10_000);
    expect(phrase(1).play).not.toHaveBeenCalled();
  });

  it('AU5: silence() stops the phrase and cancels scheduled ones', async () => {
    const { player, phrase } = await ready('One', 'Two');
    player.play({ type: 'say', text: 'One' }, 10_000, 0);
    player.play({ type: 'say', text: 'Two' }, 11_000, 0);
    player.silence();
    expect(phrase(0).pause).toHaveBeenCalled();
    expect(focus.abandonCalls).toBe(1);
    jest.advanceTimersByTime(10_000);
    expect(phrase(1).play).not.toHaveBeenCalled();
    expect(speech.speak).not.toHaveBeenCalled();
  });

  it('AU6: a phrase waits for the one being spoken', async () => {
    const { player, phrase } = await ready('One', 'Two');
    player.play({ type: 'say', text: 'One' }, 10_000, 0);
    player.play({ type: 'say', text: 'Two' }, 10_000, 0);
    expect(phrase(1).play).not.toHaveBeenCalled();
    phrase(0).emit({ playing: false, didJustFinish: true });
    expect(phrase(1).play).toHaveBeenCalledTimes(1);
    expect(focus.abandonCalls).toBe(0);
  });

  it('AU6: live and prepared phrases wait for each other too', async () => {
    const { player, phrase } = await ready('Two');
    player.play({ type: 'say', text: 'One' }, 10_000, 0);
    player.play({ type: 'say', text: 'Two' }, 10_000, 0);
    player.play({ type: 'say', text: 'Three' }, 10_000, 0);
    expect(speech.speak).toHaveBeenCalledTimes(1);
    expect(phrase(0).play).not.toHaveBeenCalled();
    lastSpeech().onDone?.();
    expect(phrase(0).play).toHaveBeenCalledTimes(1);
    expect(speech.speak).toHaveBeenCalledTimes(1);
    phrase(0).emit({ playing: false, didJustFinish: true });
    expect(speech.speak).toHaveBeenLastCalledWith('Three', expect.any(Object));
  });

  it('AU6: interrupt stops both kinds of speech, and drops what was waiting', async () => {
    const { player, phrase } = await ready('One', 'Two', 'Now');
    player.play({ type: 'say', text: 'One' }, 10_000, 0);
    player.play({ type: 'say', text: 'Two' }, 10_000, 0);
    player.play({ type: 'say', text: 'Now', interrupt: true }, 10_000, 1);
    expect(phrase(0).pause).toHaveBeenCalled();
    expect(speech.stop).toHaveBeenCalled();
    expect(phrase(2).play).toHaveBeenCalledTimes(1);
    phrase(2).emit({ playing: false, didJustFinish: true });
    jest.advanceTimersByTime(5_000);
    expect(phrase(1).play).not.toHaveBeenCalled();
  });

  it('AU7: speaking live cancels file generation, which goes on once the voice has started', async () => {
    const { player } = await ready();
    player.prepare(['Later']);
    expect(files.requested).toEqual(['Later']);
    player.play({ type: 'say', text: 'Now' }, 10_000, 0);
    expect(files.cancelled).toBe(1);
    expect(files.cancelOrder[0]).toBeLessThan(speech.speak.mock.invocationCallOrder[0]);
    files.finish(false); // a cancelled request resolves null
    await Promise.resolve();
    await Promise.resolve();
    expect(files.requested).toEqual(['Later']);
    lastSpeech().onStart?.();
    expect(files.requested).toEqual(['Later', 'Later']);
  });

  it('AU8: release() deletes the phrases once the one being spoken has ended', async () => {
    const { player, phrase } = await ready('Bye', 'Other');
    player.play({ type: 'say', text: 'Bye' }, 10_000, 0);
    player.release();
    expect(phrase(1).remove).toHaveBeenCalledTimes(1);
    expect(phrase(0).remove).not.toHaveBeenCalled();
    phrase(0).emit({ playing: false, didJustFinish: true });
    expect(phrase(0).remove).toHaveBeenCalledTimes(1);
  });

  it('AU8: init deletes the files an earlier run left behind', async () => {
    await ready();
    expect(files.cleared).toBe(1);
  });
});
