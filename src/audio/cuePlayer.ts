import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';

import { type Clock, systemClock } from '@/engine/clock';
import type { Cue } from '@/engine/types';
import {
  audioFocus,
  audioInterruptionMode,
  vibrate as platformVibrate,
  vibratePattern as platformVibratePattern,
  type AudioFocus,
} from '@/platform/audio';
import { speechFiles as platformSpeechFiles, type SpeechFiles } from '@/platform/speech';
import { timers } from '@/platform/timers';

import { BEEP_LATENCY_MS, TtsLatency, startDelay } from './latency';
import { createPhraseCache } from './phraseCache';
import { formatCueLog, formatSkipLog, formatSpeechLog, type SpeechSource } from './timingLog';
import type { CuePlayer } from './types';

type SoundCue = 'beep' | 'beepLast' | 'softBeep' | 'chime';
type SpeechRequest = { text: string; interrupt: boolean; planned: number; phase: number; phaseStart: boolean };

/** Below this, a timer isn't worth it: play now. */
const MIN_DELAY_MS = 5;
/** Keep ducking this long after a phrase or sound, so cues close together share one dip (FR-020). */
const HOLD_AFTER_CUE_MS = 1_000;
/** A prepared phrase counts as ended this long after its length if its end is never reported (AU8). */
const END_GRACE_MS = 1_000;

/**
 * Plays cues on time with expo-audio (sounds and prepared phrases) and expo-speech (phrases that
 * are not prepared). Cues arrive up to 1 s early with the moment they are due; each is started
 * early by its output latency so it is heard on the second.
 *
 * Generating speech takes the phone seconds, so phrases are made into files ahead of time and
 * played like sounds (AU4–AU9). Only one phrase is heard at a time, whichever way it is spoken.
 *
 * Requests transient ducking audio focus before each cue and abandons it 1 s after playback
 * completes (FR-020). When focus is refused (e.g. during a phone call), cues are skipped
 * and logged; phase start cues produce a short vibration (FR-021).
 */
export function createCuePlayer({
  log = (line: string) => console.info(line),
  clock = systemClock,
  focus = audioFocus,
  vibrate = platformVibrate,
  vibratePattern = platformVibratePattern,
  interruptionMode = audioInterruptionMode,
  speechFiles = platformSpeechFiles,
}: {
  log?: (line: string) => void;
  clock?: Clock;
  focus?: AudioFocus;
  vibrate?: (ms: number) => void;
  vibratePattern?: (timings: number[]) => void;
  interruptionMode?: 'duckOthers' | 'mixWithOthers';
  speechFiles?: SpeechFiles;
} = {}): CuePlayer {
  const sounds = new Map<SoundCue, AudioPlayer>();
  /** Per sound, the cue waiting for its playback-start event, for the timing log. */
  const awaitingStart = new Map<SoundCue, { planned: number; phase: number }>();
  /** Cancels a cue that is scheduled but not yet started. */
  const pending = new Set<() => void>();
  const tts = new TtsLatency();
  const phrases = createPhraseCache({
    files: speechFiles,
    open: (uri) => createAudioPlayer({ uri }),
    now: () => clock.now(),
  });
  let ready: Promise<void> | null = null;
  /** Phrases scheduled, waiting or playing from a file, each pinned in the cache. */
  const pinned = new Set<SpeechRequest>();
  /** Phrases that are due but have to wait for the one being spoken (AU6). */
  let waiting: SpeechRequest[] = [];
  /** The prepared phrase being played. */
  let current: { stop: () => void } | null = null;
  /** Live utterances sent and not yet finished. */
  let queued = 0;
  /** Bumped when speech is flushed, so callbacks from flushed utterances are ignored. */
  let generation = 0;

  let focusHeld = false;
  /** Cancels the release of focus that is due after the last cue. */
  let cancelHold: (() => void) | null = null;

  focus.onLoss(() => {
    // Abandon even after a transient loss, or the request stays in the system's focus stack and
    // regains focus when the call ends, leaving music ducked or paused (Principle II).
    releaseFocus();
    stopSpeech();
    sounds.forEach((player) => player.pause());
    awaitingStart.clear();
  });

  function acquireFocus(cueType: Cue['type'], planned: number, phase: number, phaseStart: boolean): boolean {
    cancelHold?.();
    cancelHold = null;
    if (focusHeld) return true;

    const granted = focus.request();
    if (granted) {
      focusHeld = true;
      return true;
    }

    log(formatSkipLog({ type: cueType, planned, reason: 'focus', phase }));
    if (phaseStart) {
      vibrate(200);
    }
    return false;
  }

  function releaseFocus() {
    cancelHold?.();
    cancelHold = null;
    if (focusHeld) {
      focusHeld = false;
      focus.abandon();
    }
  }

  function releaseFocusSoon() {
    cancelHold?.();
    cancelHold = timers.after(HOLD_AFTER_CUE_MS, () => {
      if (!speaking()) releaseFocus();
    });
  }

  function schedule(at: number, latencyMs: number, fn: () => void) {
    const delay = startDelay(at, clock.now(), latencyMs);
    if (delay <= MIN_DELAY_MS) return fn();
    const cancel = timers.after(delay, () => {
      pending.delete(cancel);
      fn();
    });
    pending.add(cancel);
  }

  function playSound(type: SoundCue, planned: number, phase: number, phaseStart: boolean) {
    if (!acquireFocus(type, planned, phase, phaseStart)) return;
    const player = sounds.get(type);
    if (!player) return;
    awaitingStart.set(type, { planned, phase });
    player.seekTo(0);
    player.play();
    releaseFocusSoon();
  }

  const speaking = () => queued > 0 || current !== null;

  function unpin(request: SpeechRequest) {
    if (pinned.delete(request)) phrases.unpin(request.text);
  }

  /** Cuts off live and prepared speech and drops what was waiting for it. */
  function stopSpeech() {
    Speech.stop();
    queued = 0;
    generation += 1;
    current?.stop();
    current = null;
    waiting.forEach(unpin);
    waiting = [];
  }

  function scheduleSpeech(request: SpeechRequest) {
    pinned.add(request);
    phrases.pin(request.text);
    const asSound = () => schedule(request.planned, BEEP_LATENCY_MS, () => speak(request));
    if (phrases.take(request.text)) return asSound();
    // Live speech has to start earlier than a file. By then the file may have become ready.
    schedule(request.planned, tts.value, () => (phrases.take(request.text) ? asSound() : speak(request)));
  }

  function speak(request: SpeechRequest) {
    const { text, interrupt, planned, phase, phaseStart } = request;
    if (!acquireFocus('say', planned, phase, phaseStart)) return unpin(request);
    if (interrupt) stopSpeech();
    // Live phrases queue up in the voice engine by themselves; any other pair has to wait here.
    if (current || waiting.length > 0 || (queued > 0 && phrases.take(text))) {
      waiting.push(request);
      return;
    }
    start(request);
  }

  function start(request: SpeechRequest) {
    const player = phrases.take(request.text);
    if (player) startPrepared(request, player);
    else startLive(request);
  }

  /** After a phrase ends: the next one, or let other audio come back soon. */
  function afterPhrase() {
    if (speaking()) return;
    const next = waiting.shift();
    if (next) start(next);
    else releaseFocusSoon();
  }

  function logSpeech({ planned, phase }: SpeechRequest, source: SpeechSource) {
    log(formatCueLog({ type: 'say', planned, actual: clock.now(), phase }));
    log(formatSpeechLog({ planned, source }));
  }

  function startPrepared(request: SpeechRequest, player: AudioPlayer) {
    let started = false;
    const end = () => {
      if (current !== playing) return;
      close();
      current = null;
      afterPhrase();
    };
    const subscription = player.addListener('playbackStatusUpdate', (status) => {
      if (status.playing && !started) {
        started = true;
        logSpeech(request, 'prepared');
      }
      if (status.didJustFinish) end();
    });
    const cancelEnd = timers.after(player.duration * 1_000 + END_GRACE_MS, end);
    const close = () => {
      cancelEnd();
      subscription.remove();
      unpin(request);
    };
    const playing = {
      stop: () => {
        player.pause();
        close();
      },
    };
    current = playing;
    player.seekTo(0);
    player.play();
  }

  function startLive(request: SpeechRequest) {
    const { text } = request;
    const source = phrases.overdue(text) ? 'late' : 'live';
    unpin(request);
    phrases.suspend();
    const wasQueued = queued > 0;
    const sentAt = clock.now();
    const gen = generation;
    const settle = () => {
      phrases.resume();
      if (gen !== generation) return;
      queued = Math.max(0, queued - 1);
      afterPhrase();
    };
    queued += 1;
    Speech.speak(text, {
      language: 'en-US',
      rate: 1.05,
      onStart: () => {
        tts.sample(clock.now() - sentAt, wasQueued);
        logSpeech(request, source);
        phrases.resume();
      },
      onDone: settle,
      onStopped: settle,
      onError: settle,
    });
  }

  return {
    init() {
      ready ??= (async () => {
        await setAudioModeAsync({
          interruptionMode,
          shouldPlayInBackground: true,
          playsInSilentMode: true,
        });
        const sources: [SoundCue, number][] = [
          ['beep', require('../../assets/sounds/beep.wav')],
          ['beepLast', require('../../assets/sounds/beep-last.wav')],
          ['softBeep', require('../../assets/sounds/beep-soft.wav')],
          ['chime', require('../../assets/sounds/chime.wav')],
        ];
        for (const [type, source] of sources) {
          const player = createAudioPlayer(source);
          player.addListener('playbackStatusUpdate', (status) => {
            const waiting = awaitingStart.get(type);
            if (!status.playing || !waiting) return;
            awaitingStart.delete(type);
            log(formatCueLog({ type, planned: waiting.planned, actual: clock.now(), phase: waiting.phase }));
          });
          sounds.set(type, player);
        }
        speechFiles.clear();
        // Binds the TTS engine up front so the first cue of a session isn't dropped.
        await Speech.getAvailableVoicesAsync().catch(() => []);
      })();
      return ready;
    },

    play(cue: Cue, at: number, phase = -1, phaseStart = false) {
      if (cue.type === 'say') {
        scheduleSpeech({ text: cue.text, interrupt: cue.interrupt ?? false, planned: at, phase, phaseStart });
      } else if (cue.type === 'vibrate') {
        schedule(at, 0, () => {
          vibratePattern(cue.pattern);
          log(formatCueLog({ type: 'vibrate', planned: at, actual: clock.now(), phase }));
        });
      } else {
        const type = cue.type;
        schedule(at, BEEP_LATENCY_MS, () => playSound(type, at, phase, phaseStart));
      }
    },

    prepare(texts: string[]) {
      phrases.prepare(texts);
    },

    release() {
      phrases.release();
    },

    silence() {
      pending.forEach((cancel) => cancel());
      pending.clear();
      awaitingStart.clear();
      stopSpeech();
      pinned.forEach(unpin);
      sounds.forEach((player) => player.pause());
      releaseFocus();
    },
  };
}
