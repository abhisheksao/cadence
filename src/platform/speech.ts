/** Turns phrases into sound files ahead of time, so they can be played on time (TN8). */
export interface SpeechFiles {
  /** The file's URI, or null if it could not be made or was cancelled: speak live instead. */
  synthesize(text: string): Promise<string | null>;
  /** Ends unfinished requests, which then resolve null. */
  cancel(): void;
  remove(uri: string): void;
  /** Deletes every file, including those of an earlier run. */
  clear(): void;
}

// Metro loads speech.android.ts or speech.ios.ts instead of this file. This export is for the type
// checker and other platforms (web), which get the iOS fallback.
export { speechFiles } from './speech.ios';
