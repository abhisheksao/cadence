import type { SpeechFiles } from './speech';

/** No files on iOS yet (spec 009): every phrase is spoken live. */
export const speechFiles: SpeechFiles = {
  synthesize: () => Promise.resolve(null),
  cancel() {},
  remove(_uri: string) {},
  clear() {},
};
