import CadenceSession from 'modules/cadence-session';

import { speechFiles } from './speech.android';
import { speechFiles as iosSpeechFiles } from './speech.ios';

jest.mock('modules/cadence-session', () => ({
  __esModule: true,
  default: {
    synthesizeSpeech: jest.fn(() => Promise.resolve('file:///speech/a.wav')),
    cancelSpeechSynthesis: jest.fn(),
    deleteSpeechFile: jest.fn(),
    clearSpeechFiles: jest.fn(),
  },
}));

const native = jest.mocked(CadenceSession!);

describe('speech files (TN8)', () => {
  beforeEach(() => jest.clearAllMocks());

  it('passes each call to the native module', async () => {
    await expect(speechFiles.synthesize('Run')).resolves.toBe('file:///speech/a.wav');
    expect(native.synthesizeSpeech).toHaveBeenCalledWith('Run');
    speechFiles.cancel();
    expect(native.cancelSpeechSynthesis).toHaveBeenCalledTimes(1);
    speechFiles.remove('file:///speech/a.wav');
    expect(native.deleteSpeechFile).toHaveBeenCalledWith('file:///speech/a.wav');
    speechFiles.clear();
    expect(native.clearSpeechFiles).toHaveBeenCalledTimes(1);
  });

  it('gives null, meaning speak live, when the native side fails', async () => {
    native.synthesizeSpeech.mockRejectedValueOnce(new Error('no engine'));
    await expect(speechFiles.synthesize('Run')).resolves.toBeNull();
    for (const fn of [native.cancelSpeechSynthesis, native.deleteSpeechFile, native.clearSpeechFiles]) {
      jest.mocked(fn as () => void).mockImplementationOnce(() => {
        throw new Error('gone');
      });
    }
    expect(() => {
      speechFiles.cancel();
      speechFiles.remove('x');
      speechFiles.clear();
    }).not.toThrow();
  });

  it('iOS always speaks live', async () => {
    await expect(iosSpeechFiles.synthesize('Run')).resolves.toBeNull();
  });
});
