import type { Cue } from '@/engine/types';

/** Plays cues on time. */
export interface CuePlayer {
  /** Load sounds, set the audio mode (duckOthers), warm up TTS. Idempotent. */
  init(): Promise<void>;
  /**
   * Play `cue` so it is heard at wall time `at` (latency-compensated). Speech is skipped, not
   * queued, while another app holds full audio focus, e.g. during a phone call. `phase` is the
   * phase index, for the timing log.
   */
  play(cue: Cue, at: number, phase?: number, phaseStart?: boolean): void;
  /**
   * The phrases coming up, soonest first, so they can be generated ahead and played on time.
   * Replaces the previous list; cheap to repeat. A phrase that is not ready is spoken live.
   */
  prepare(texts: string[]): void;
  /** The session is over: delete the prepared phrases, after the one being spoken has ended. */
  release(): void;
  /** Cancel scheduled cues and stop current speech and sounds immediately. */
  silence(): void;
}
