import type { SessionDefinition } from './types';
import { validateDefinition } from './validate';

const known = (id: string) => id === 'sample';

const valid = (): SessionDefinition => ({
  modeId: 'sample',
  title: 'Sample',
  phases: [
    { kind: 'step', title: 'Get ready', durationSec: 10 },
    { kind: 'step', title: 'Tap Skip when ready', durationSec: null },
  ],
  settings: {},
  keepScreenOn: true,
});

describe('validateDefinition', () => {
  it('accepts a valid definition', () => {
    expect(validateDefinition(valid(), known)).toEqual([]);
  });

  it('rejects an empty phase list', () => {
    expect(validateDefinition({ ...valid(), phases: [] }, known)).toContain('phases: must not be empty');
  });

  it('rejects a blank title', () => {
    expect(validateDefinition({ ...valid(), title: '  ' }, known)).toContain('title: must not be blank');
  });

  it('rejects a blank phase title', () => {
    const def = valid();
    def.phases[0] = { ...def.phases[0], title: '' };
    expect(validateDefinition(def, known)).toContain('phases[0].title: must not be blank');
  });

  it.each([0, -5, 1.5, Number.NaN])('rejects a phase duration of %p', (durationSec) => {
    const def = valid();
    def.phases[0] = { ...def.phases[0], durationSec };
    expect(validateDefinition(def, known)).toContain(
      'phases[0].durationSec: must be a whole number of seconds ≥ 1, or null',
    );
  });

  it('rejects an unknown mode', () => {
    expect(validateDefinition({ ...valid(), modeId: 'nope' }, known)).toContain('modeId: unknown mode "nope"');
  });

  it('reports every problem at once', () => {
    expect(validateDefinition({ ...valid(), title: '', phases: [], modeId: 'nope' }, known)).toHaveLength(3);
  });

  describe('EX11: maxSec, pauseLimitSec, notificationAction, muted', () => {
    it('accepts valid optional fields', () => {
      const def: SessionDefinition = {
        ...valid(),
        phases: [
          { kind: 'chunk', title: 'Chunk 1', durationSec: 300 },
          { kind: 'overtime', title: 'Task', durationSec: null, maxSec: 7200 },
        ],
        pauseLimitSec: 7200,
        notificationAction: 'done',
        muted: false,
      };
      expect(validateDefinition(def, known)).toEqual([]);
    });

    it('rejects maxSec on a timed phase', () => {
      const def = valid();
      def.phases[0] = { ...def.phases[0], maxSec: 60 };
      expect(validateDefinition(def, known).length).toBeGreaterThan(0);
    });

    it.each([0, -1, 1.5, Number.NaN])('rejects invalid maxSec %p on an untimed phase', (maxSec) => {
      const def = valid();
      def.phases[1] = { ...def.phases[1], maxSec };
      expect(validateDefinition(def, known).length).toBeGreaterThan(0);
    });

    it.each([0, -1, 1.5, Number.NaN])('rejects invalid pauseLimitSec %p', (pauseLimitSec) => {
      expect(validateDefinition({ ...valid(), pauseLimitSec }, known).length).toBeGreaterThan(0);
    });

    it('rejects invalid notificationAction', () => {
      expect(
        validateDefinition({ ...valid(), notificationAction: 'stop' as unknown as 'skip' }, known).length,
      ).toBeGreaterThan(0);
    });

    it('rejects non-boolean muted when present', () => {
      expect(
        validateDefinition({ ...valid(), muted: 'yes' as unknown as boolean }, known).length,
      ).toBeGreaterThan(0);
    });
  });
});
