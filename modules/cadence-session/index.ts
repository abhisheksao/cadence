import { requireOptionalNativeModule } from 'expo';
import type { EventSubscription } from 'expo-modules-core';

export type NotificationTimer =
  { kind: 'countdown'; remainingMs: number } | { kind: 'elapsed'; elapsedMs: number } | null;

export type NotificationPayload = {
  title: string;
  text: string;
  timer: NotificationTimer;
  paused: boolean;
  action: 'skip' | 'done';
  muted: boolean | null;
};

export type SessionActionEvent = {
  sessionId: string;
  action: 'pause' | 'resume' | 'skip' | 'done' | 'mute' | 'unmute';
};

export type TaskRemovedEvent = {
  sessionId: string;
};

export type FocusLostEvent = Record<string, never>;

export type TimerEvent = {
  id: number;
};

export type CadenceSessionModuleEvents = {
  onAction: (event: SessionActionEvent) => void;
  onTaskRemoved: (event: TaskRemovedEvent) => void;
  onFocusLost: (event: FocusLostEvent) => void;
  onTimer: (event: TimerEvent) => void;
};

export interface CadenceSessionModule {
  // Clock (sync, JSI)
  elapsedRealtime(): number;
  bootCount(): number | null;

  // Service
  startService(args: NotificationPayload & { sessionId: string; route: string }): Promise<boolean>;
  updateNotification(p: NotificationPayload): void;
  heartbeat(): void;
  stopService(): Promise<void>;
  /** Whether the app is exempt from battery optimisation (sync). */
  isBatteryExempt(): boolean;

  // Timers that run in the background (sync, spec 007 TN9). Each call sends onTimer.
  startTimer(id: number, ms: number, repeat: boolean): void;
  cancelTimer(id: number): void;

  // Focus and vibration (sync)
  requestFocus(): boolean;
  abandonFocus(): void;
  vibrate(ms: number): void;
  vibratePattern(timings: number[]): void;

  // Phrases as sound files (spec 007 TN8)
  synthesizeSpeech(text: string): Promise<string | null>;
  cancelSpeechSynthesis(): void;
  deleteSpeechFile(uri: string): void;
  clearSpeechFiles(): void;

  // Events
  addListener<EventName extends keyof CadenceSessionModuleEvents>(
    eventName: EventName,
    listener: CadenceSessionModuleEvents[EventName],
  ): EventSubscription;
}

export default requireOptionalNativeModule<CadenceSessionModule>('CadenceSession');
