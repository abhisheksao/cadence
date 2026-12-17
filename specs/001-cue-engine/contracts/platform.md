# Contract: Platform Ports

Everything that touches native APIs sits behind these interfaces (Principle IV). The session
controller depends only on the interfaces; tests use fakes. Android implementations live in
`*.android.ts`, the iOS placeholders in `*.ios.ts` (Metro picks the file per platform).

```ts
// src/audio/types.ts
export interface CuePlayer {
  /** Load sounds, set the audio mode (duckOthers), warm up TTS. Idempotent. */
  init(): Promise<void>;
  /** Play `cue` so it is heard at wall time `at` (latency-compensated). */
  play(cue: Cue, at: number, phase?: number): void; // phase index, for the timing log
  /** Cancel scheduled cues and stop current speech/sounds immediately. */
  silence(): void;
  // Speech is skipped (not queued for later) while another app holds full audio focus,
  // e.g. during a phone call (spec edge case; research R3).
}

// src/platform/background.ts
export interface BackgroundHost {
  /** Whether the platform has a battery exemption to ask for (Android only; spec 002 R9). */
  readonly canRequestBatteryExemption: boolean;
  /** Ask for notification permission (Android 13+) and, once ever, the battery exemption. */
  prepare(): Promise<void>;
  /** Start the foreground service; resolves false if the OS refused (FR edge case). */
  start(info: { title: string; text: string; keepAliveUntil: Promise<void> }): Promise<boolean>;
  /** Update notification text (phase changes, paused label only — never per second). */
  update(text: string): void;
  stop(): Promise<void>;
  /** Whether the app has the exemption; the home screen link is hidden while it does (spec 007 TN7). */
  isBatteryExempt(): boolean;
  /** Open the battery-optimisation request/settings (home screen link). */
  requestBatteryExemption(): Promise<void>;
}

// src/storage/kv.ts
export interface KeyValueStore {
  getSync(key: string): string | null;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}
```

## Implementations

| Port             | Android (`*.android.ts`)                                                                         | iOS (`*.ios.ts`) in this spec                                             | Tests                               |
| ---------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ----------------------------------- |
| `CuePlayer`      | `expo-audio` (beeps, chime, silent loop for ducking) + `expo-speech`; shared, not platform-split | same                                                                      | `FakeCuePlayer` records `(cue, at)` |
| `BackgroundHost` | background library + `PermissionsAndroid` + `expo-intent-launcher`                               | no-op `start` → `true`; screens work, background not guaranteed until 008 | `FakeBackgroundHost`                |
| `KeyValueStore`  | `expo-sqlite/kv-store`                                                                           | same                                                                      | in-memory map                       |

## Session controller

```ts
// src/session/controller.ts
export class SessionController {
  constructor(deps: {
    clock: Clock;
    scheduler: Scheduler;
    player: CuePlayer;
    background: BackgroundHost;
    store: KeyValueStore;
    modes: ModeRegistry;
  });
  start(def: SessionDefinition): Promise<void>; // stops any current session first (FR-011)
  resumeInterrupted(assessment: ResumeAssessment): Promise<void>;
  pause(): void;
  resume(): void;
  skip(): void;
  back(): void;
  stop(): void;
  /** On launch: read and assess the record (FR-024/025). */
  checkForInterrupted(): RecoveryResult; // 'none' | resume offer | interrupted note
  /** Clear the record: Discard on a resume offer, OK on an interrupted note. LaunchCheck opens
   *  the resumed session's screen at `modes.get(modeId)?.route ?? '/'` (spec 002 R8). */
  discardInterrupted(): Promise<void>;
  getState(): SessionState | null;
  subscribe(fn: (s: SessionState | null) => void): () => void;
}
/** The engine snapshot plus what screens need from the session. */
export type SessionState = SessionSnapshot & {
  title: string;
  definition: SessionDefinition; // e.g. keepScreenOn for useKeepScreenOn (FR-021a)
  backgroundWarning: boolean; // C7
};
export function useSession(): { state: SessionState | null; controller: SessionController };
```

Controller guarantees (unit tests with all fakes):

| #   | Guarantee                                                                                                                                                                                                                                                                                                                                                                                                                | Spec           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| C1  | `start` validates, calls `background.prepare()` then `start()`, then the engine                                                                                                                                                                                                                                                                                                                                          | FR-013/016/017 |
| C2  | Engine cues go to `player.play(cue, at)`; cancels go to `player.silence()`                                                                                                                                                                                                                                                                                                                                               | FR-010         |
| C3  | Phase change / pause / resume update the notification text; nothing else does. The first phase's text goes out with `background.start()`. The text is `"<subtitle>: <title>"` when the phase has a subtitle, else the title (spec 002 R3). A phase change while paused keeps the label (`Paused · <phase>`). If the user dismisses the notification (Android 14+), the session continues and the next update re-posts it | FR-013         |
| C4  | Record written on every control event and phase change, refreshed every 60 s, cleared on done/stop                                                                                                                                                                                                                                                                                                                       | FR-023         |
| C5  | Background stays up ≥ 4 s after `done` so the completion cue plays                                                                                                                                                                                                                                                                                                                                                       | FR-014         |
| C6  | Starting a second session stops the first                                                                                                                                                                                                                                                                                                                                                                                | FR-011         |
| C7  | If `background.start` returns false, the session still runs and a warning is exposed                                                                                                                                                                                                                                                                                                                                     | Edge cases     |
| C8  | `resumeInterrupted` restores service, notification, cues; the landing phase's start cue plays (for a session recovered paused: on resume). An unknown mode is rejected before the service starts                                                                                                                                                                                                                         | FR-024         |
