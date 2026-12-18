import type { SpeechFiles } from '@/platform/speech';
import { timers } from '@/platform/timers';

/** Enough for every phrase of the next minute in any mode; that many loaded players work. */
const MAX_PHRASES = 24;
/** After this many failures a phrase is left to live speech. */
const MAX_FAILURES = 3;
/** Give up on a generation that has not answered by then. The slowest seen took 16 s. */
const GENERATION_TIMEOUT_MS = 60_000;
/** A phrase asked for at least this long ago should have been ready (AU9). */
const PREPARE_ALLOWANCE_MS = 20_000;

/** The part of an audio player the cache needs. */
type LoadedPlayer = { readonly isLoaded: boolean; pause(): void; remove(): void };

/**
 * Keeps the phrases that are coming up as loaded sound files (AU4, AU7, AU8). They are generated
 * one at a time, because the phone's voice engine handles one request at a time.
 */
export function createPhraseCache<P extends LoadedPlayer>({
  files,
  open,
  now,
}: {
  files: SpeechFiles;
  open: (uri: string) => P;
  now: () => number;
}) {
  /** Least recently needed first. */
  const entries = new Map<string, { uri: string; player: P; loaded: boolean }>();
  /** What is needed, soonest first, with the time each was first asked for. */
  let wanted = new Map<string, number>();
  const failures = new Map<string, number>();
  const pins = new Map<string, number>();
  let generating: { text: string; cancelled: boolean } | null = null;
  let suspended = false;
  /** Between release() and the next prepare(): phrases go as soon as they are no longer in use. */
  let released = false;

  function cancelGeneration() {
    if (!generating || generating.cancelled) return;
    generating.cancelled = true;
    files.cancel();
  }

  function evict(text: string) {
    const entry = entries.get(text);
    if (!entry) return;
    entries.delete(text);
    entry.player.pause();
    entry.player.remove();
    files.remove(entry.uri);
  }

  function trim() {
    for (const text of [...entries.keys()]) {
      if (entries.size <= MAX_PHRASES) return;
      if (!wanted.has(text) && !pins.has(text)) evict(text);
    }
  }

  async function generate(text: string) {
    const job = { text, cancelled: false };
    generating = job;
    let cancelTimer = () => {};
    const timeout = new Promise<null>((resolve) => {
      cancelTimer = timers.after(GENERATION_TIMEOUT_MS, () => {
        files.cancel();
        resolve(null);
      });
    });
    const uri = await Promise.race([files.synthesize(text), timeout]);
    cancelTimer();
    generating = null;
    if (uri !== null && !job.cancelled) {
      entries.set(text, { uri, player: open(uri), loaded: false });
      failures.delete(text);
      trim();
    } else if (uri !== null) {
      files.remove(uri);
    } else if (!job.cancelled) {
      failures.set(text, (failures.get(text) ?? 0) + 1);
    }
    // After a failure go on with the others; this one is tried again at the next prepare().
    generateNext(uri === null && !job.cancelled ? text : undefined);
  }

  function generateNext(except?: string) {
    if (generating || suspended) return;
    for (const text of wanted.keys()) {
      if (text === except || entries.has(text) || (failures.get(text) ?? 0) >= MAX_FAILURES) continue;
      void generate(text);
      return;
    }
  }

  return {
    /** The phrases needed next, soonest first. Replaces the previous list. */
    prepare(texts: string[]) {
      released = false;
      const time = now();
      const next = new Map<string, number>();
      for (const text of texts) {
        if (next.size < MAX_PHRASES && !next.has(text)) next.set(text, wanted.get(text) ?? time);
      }
      wanted = next;
      for (const text of wanted.keys()) {
        const entry = entries.get(text);
        if (!entry) continue;
        entries.delete(text);
        entries.set(text, entry);
      }
      if (generating && !wanted.has(generating.text)) cancelGeneration();
      generateNext();
    },

    /** The phrase's player if it can start right away. */
    take(text: string): P | null {
      const entry = entries.get(text);
      if (!entry) return null;
      // Android reports a player that has reached its end as not loaded, but it can play again.
      entry.loaded ||= entry.player.isLoaded;
      return entry.loaded ? entry.player : null;
    },

    /** Whether there was time to prepare this phrase. */
    overdue(text: string) {
      const since = wanted.get(text);
      return since !== undefined && now() - since >= PREPARE_ALLOWANCE_MS;
    },

    /** Keeps the phrase while it is scheduled or playing. Each pin needs its own unpin. */
    pin(text: string) {
      pins.set(text, (pins.get(text) ?? 0) + 1);
    },

    unpin(text: string) {
      const count = (pins.get(text) ?? 0) - 1;
      if (count > 0) {
        pins.set(text, count);
        return;
      }
      pins.delete(text);
      if (released) evict(text);
      else trim();
    },

    /** Makes way for live speech, which would otherwise wait for the file to be finished. */
    suspend() {
      suspended = true;
      cancelGeneration();
    },

    resume() {
      suspended = false;
      generateNext();
    },

    /** The session is over: deletes everything not in use, and the rest once it is unpinned. */
    release() {
      released = true;
      wanted = new Map();
      failures.clear();
      suspended = false;
      cancelGeneration();
      for (const text of [...entries.keys()]) {
        if (!pins.has(text)) evict(text);
      }
    },
  };
}
