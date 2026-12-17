import { FakeSpeechFiles } from '@/test-utils/fakes';

import { createPhraseCache } from './phraseCache';

type FakePlayer = { uri: string; isLoaded: boolean; pause: jest.Mock; remove: jest.Mock };

function setup({ loaded = true }: { loaded?: boolean } = {}) {
  const files = new FakeSpeechFiles();
  const players: FakePlayer[] = [];
  let now = 0;
  const cache = createPhraseCache<FakePlayer>({
    files,
    open: (uri) => {
      const player = { uri, isLoaded: loaded, pause: jest.fn(), remove: jest.fn() };
      players.push(player);
      return player;
    },
    now: () => now,
  });
  return { files, players, cache, setNow: (ms: number) => (now = ms) };
}

/** Finishes the generation in progress and lets the cache react. */
async function finish(files: FakeSpeechFiles, ok = true) {
  files.finish(ok);
  await Promise.resolve();
  await Promise.resolve();
}

const texts = (n: number, prefix = 'P') => Array.from({ length: n }, (_, i) => `${prefix}${i + 1}`);

describe('phrase cache: preparing (AU4)', () => {
  it('generates the phrases one at a time, in the given order', async () => {
    const { files, cache } = setup();
    cache.prepare(['A', 'B']);
    expect(files.requested).toEqual(['A']);
    await finish(files);
    expect(files.requested).toEqual(['A', 'B']);
    expect(cache.take('A')).not.toBeNull();
    expect(cache.take('B')).toBeNull();
    await finish(files);
    expect(cache.take('B')).not.toBeNull();
  });

  it('generates each text once, however often it is asked for', async () => {
    const { files, cache } = setup();
    cache.prepare(['A', 'A']);
    cache.prepare(['A']);
    await finish(files);
    cache.prepare(['A']);
    expect(files.requested).toEqual(['A']);
  });

  it('follows a new order for what is still to be done', async () => {
    const { files, cache } = setup();
    cache.prepare(['A', 'B', 'C']);
    cache.prepare(['A', 'C', 'B']);
    await finish(files);
    expect(files.requested).toEqual(['A', 'C']);
  });

  it('stops generating a phrase that is no longer needed, and nothing starts after an empty list', async () => {
    const { files, cache } = setup();
    cache.prepare(['A', 'B']);
    cache.prepare([]);
    expect(files.cancelled).toBe(1);
    await finish(files, false);
    expect(files.requested).toEqual(['A']);
  });

  it('is not ready until its player has loaded', async () => {
    const { files, players, cache } = setup({ loaded: false });
    cache.prepare(['A']);
    await finish(files);
    expect(cache.take('A')).toBeNull();
    players[0].isLoaded = true;
    expect(cache.take('A')).toBe(players[0]);
  });

  it('stays ready after it has been played: the player reports not loaded once it reaches the end', async () => {
    const { files, players, cache } = setup();
    cache.prepare(['A']);
    await finish(files);
    expect(cache.take('A')).toBe(players[0]);
    players[0].isLoaded = false;
    expect(cache.take('A')).toBe(players[0]);
  });

  it('tries a failed phrase again on the next request, three times in all, and goes on with the others', async () => {
    const { files, cache } = setup();
    cache.prepare(['A', 'B']);
    await finish(files, false);
    expect(files.requested).toEqual(['A', 'B']);
    await finish(files);
    for (let i = 0; i < 4; i++) {
      cache.prepare(['A', 'B']);
      await finish(files, false);
    }
    expect(files.requested.filter((t) => t === 'A')).toHaveLength(3);
  });

  it('gives up on a generation that never answers, and goes on', async () => {
    jest.useFakeTimers();
    try {
      const { files, cache } = setup();
      cache.prepare(['A', 'B']);
      await jest.advanceTimersByTimeAsync(60_000);
      expect(files.cancelled).toBe(1);
      expect(files.requested).toEqual(['A', 'B']);
    } finally {
      jest.useRealTimers();
    }
  });

  it('keeps at most 24, dropping the ones no longer needed first', async () => {
    const { files, players, cache } = setup();
    cache.prepare(texts(24));
    for (let i = 0; i < 24; i++) await finish(files);
    cache.prepare([...texts(24).slice(1), 'New']);
    await finish(files);
    expect(cache.take('P1')).toBeNull();
    expect(players[0].remove).toHaveBeenCalledTimes(1);
    expect(files.removed).toEqual([players[0].uri]);
    expect(cache.take('P2')).not.toBeNull();
    expect(cache.take('New')).not.toBeNull();
  });

  it('keeps a phrase that is in use', async () => {
    const { files, cache } = setup();
    cache.prepare(texts(24));
    for (let i = 0; i < 24; i++) await finish(files);
    cache.pin('P1');
    cache.prepare(texts(24, 'Q'));
    for (let i = 0; i < 24; i++) await finish(files);
    expect(cache.take('P1')).not.toBeNull();
    expect(cache.take('P2')).toBeNull();
  });
});

describe('phrase cache: giving way to live speech (AU7)', () => {
  it('cancels the generation in progress and starts it again afterwards, without counting a failure', async () => {
    const { files, cache } = setup();
    cache.prepare(['A']);
    for (let i = 0; i < 4; i++) {
      cache.suspend();
      expect(files.cancelled).toBe(i + 1);
      await finish(files, false);
      cache.prepare(['A']);
      expect(files.requested).toHaveLength(i + 1);
      cache.resume();
      expect(files.requested).toHaveLength(i + 2);
    }
    await finish(files);
    expect(cache.take('A')).not.toBeNull();
  });
});

describe('phrase cache: release (AU8)', () => {
  it('stops generating and deletes every file and player', async () => {
    const { files, players, cache } = setup();
    cache.prepare(['A', 'B', 'C']);
    await finish(files);
    await finish(files);
    cache.release();
    expect(files.cancelled).toBe(1);
    expect(players.map((p) => p.remove.mock.calls.length)).toEqual([1, 1]);
    expect(files.removed).toEqual(players.map((p) => p.uri));
    expect(cache.take('A')).toBeNull();
    await finish(files, false);
    expect(files.requested).toEqual(['A', 'B', 'C']);
  });

  it('deletes a file that was finished after the release', async () => {
    const { files, players, cache } = setup();
    cache.prepare(['A']);
    cache.release();
    await finish(files, true);
    expect(players).toHaveLength(0);
    expect(files.removed).toHaveLength(1);
  });

  it('keeps a phrase in use until it is unpinned', async () => {
    const { files, players, cache } = setup();
    cache.prepare(['A']);
    await finish(files);
    cache.pin('A');
    cache.release();
    expect(players[0].remove).not.toHaveBeenCalled();
    cache.unpin('A');
    expect(players[0].remove).toHaveBeenCalledTimes(1);
  });

  it('works again for the next session', async () => {
    const { files, cache } = setup();
    cache.prepare(['A']);
    await finish(files);
    cache.release();
    cache.prepare(['A']);
    await finish(files);
    expect(cache.take('A')).not.toBeNull();
  });
});

describe('phrase cache: was there time to prepare it (AU9)', () => {
  it('is overdue 20 s after it was first asked for', () => {
    const { cache, setNow } = setup();
    expect(cache.overdue('A')).toBe(false);
    cache.prepare(['A']);
    setNow(10_000);
    cache.prepare(['A']);
    setNow(19_999);
    expect(cache.overdue('A')).toBe(false);
    setNow(20_000);
    expect(cache.overdue('A')).toBe(true);
    cache.prepare([]);
    expect(cache.overdue('A')).toBe(false);
  });
});
