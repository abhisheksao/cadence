import CadenceSession from 'modules/cadence-session';

import type { SpeechFiles } from './speech';

/** Speech files are an improvement only, so a failure must never reach a session. */
function attempt(fn: () => void) {
  try {
    fn();
  } catch {
    // Ignore
  }
}

export const speechFiles: SpeechFiles = {
  async synthesize(text) {
    try {
      return (await CadenceSession?.synthesizeSpeech(text)) ?? null;
    } catch {
      return null;
    }
  },
  cancel() {
    attempt(() => CadenceSession?.cancelSpeechSynthesis());
  },
  remove(uri) {
    attempt(() => CadenceSession?.deleteSpeechFile(uri));
  },
  clear() {
    attempt(() => CadenceSession?.clearSpeechFiles());
  },
};
