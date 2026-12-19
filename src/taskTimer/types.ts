export type TaskSplit = 'every' | 'equal' | 'custom';

/** Stored task timer setting (FR-001). */
export type TaskTimerSettings = {
  name: string;
  totalSec: number;
  split: TaskSplit;
  intervalSec: number;
  chunkCount: number;
  warnFiveMin: boolean;
  vibrateOnly: boolean;
  /** Chunk lengths set by the user (Custom, FR-028); null until Custom is first chosen. */
  customChunksSec: number[] | null;
};

/** A copy of a setting recorded at Start (FR-007). */
export type RecentTask = TaskTimerSettings;

/** Stored value under `task-timer:v1`. */
export type TaskTimerValue = {
  version: 1;
  settings: TaskTimerSettings;
  recent: RecentTask[];
};

/** What the cue handler reads from `SessionDefinition.settings`. */
export type TaskVoice = {
  name: string;
  totalSec: number;
  split: TaskSplit;
  intervalSec: number;
  chunkCount: number;
  warnFiveMin: boolean;
  overtimeEverySec: number;
};
