import CadenceSession from 'modules/cadence-session';

import { vibratePattern } from './audio.android';

jest.mock('modules/cadence-session', () => ({
  __esModule: true,
  default: {
    vibratePattern: jest.fn(),
  },
}));

const mockModule = jest.mocked(CadenceSession!);

describe('audio.android: vibratePattern (TN6)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calls CadenceSession.vibratePattern with the timings', () => {
    vibratePattern([200, 150, 200]);
    expect(mockModule.vibratePattern).toHaveBeenCalledTimes(1);
    expect(mockModule.vibratePattern).toHaveBeenCalledWith([200, 150, 200]);
  });

  it('does nothing when the native module or method is missing', () => {
    const original = mockModule.vibratePattern;
    (mockModule as { vibratePattern?: unknown }).vibratePattern = undefined;
    expect(() => vibratePattern([800])).not.toThrow();
    mockModule.vibratePattern = original;

    jest.isolateModules(() => {
      jest.doMock('modules/cadence-session', () => ({ __esModule: true, default: null }));
      const { vibratePattern: missingFn } = jest.requireActual<typeof import('./audio.android')>('./audio.android');
      expect(() => missingFn([800])).not.toThrow();
    });
  });
});
