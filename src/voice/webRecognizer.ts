import { Platform } from 'react-native';
import { speechLocale } from './language';
import type { SpeechLanguage } from './types';

/**
 * Real speech recognition in the browser (22 Dec, Ezgi: "gerçekten dinlesin"). Chrome, Edge and
 * Safari have the Web Speech API: it listens on the microphone and returns the words while you
 * speak. The phone app still needs a development build for this (BM-101), so on the phone the
 * sample transcripts stay.
 */

type Alternative = { transcript: string };
type ResultItem = { isFinal: boolean; 0: Alternative; length: number };
type ResultEvent = { resultIndex: number; results: { length: number; [i: number]: ResultItem } };
type ErrorEvent = { error: string };
export type BrowserRecognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((e: ResultEvent) => void) | null;
  onerror: ((e: ErrorEvent) => void) | null;
  onend: (() => void) | null;
  onspeechstart?: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionCtor = new () => BrowserRecognition;

function ctor(): RecognitionCtor | undefined {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

/** True where the browser can listen (the web demo in Chrome, Edge or Safari). */
export function webRecognitionAvailable(): boolean {
  return !!ctor();
}

export type RecognizerEvents = {
  /** The words so far in this stretch of speech (still changing). */
  onInterim: (text: string) => void;
  /** A finished piece of speech. */
  onFinal: (text: string) => void;
  /** The microphone stopped for good (permission refused, no microphone, the browser gave up). */
  onFail?: (reason: 'denied' | 'no_mic' | 'unsupported' | 'error') => void;
};

export type Recognizer = { start: () => void; stop: () => void; readonly running: boolean };

/**
 * A recogniser that keeps listening until stop(): browsers end a session after a silence, so it
 * starts a new one by itself while it should still listen.
 */
export function createRecognizer(language: SpeechLanguage, events: RecognizerEvents, make: (() => BrowserRecognition | undefined) = () => {
  const C = ctor();
  return C ? new C() : undefined;
}): Recognizer {
  let rec: BrowserRecognition | undefined;
  let wanted = false;
  let failures = 0;

  const open = () => {
    rec = make();
    if (!rec) {
      wanted = false;
      events.onFail?.('unsupported');
      return;
    }
    rec.lang = speechLocale(language);
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      failures = 0;
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const text = r[0]?.transcript ?? '';
        if (r.isFinal) events.onFinal(text.trim());
        else interim += text;
      }
      if (interim.trim()) events.onInterim(interim.trim());
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        wanted = false;
        events.onFail?.('denied');
      } else if (e.error === 'audio-capture') {
        wanted = false;
        events.onFail?.('no_mic');
      } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
        failures += 1;
      }
    };
    rec.onend = () => {
      if (!wanted) return;
      if (failures > 3) {
        wanted = false;
        events.onFail?.('error');
        return;
      }
      // The browser ended the session after a silence: listen again.
      try {
        rec?.start();
      } catch {
        open();
      }
    };
    try {
      rec.start();
    } catch {
      wanted = false;
      events.onFail?.('error');
    }
  };

  return {
    get running() {
      return wanted;
    },
    start() {
      if (wanted) return;
      wanted = true;
      failures = 0;
      open();
    },
    stop() {
      wanted = false;
      try {
        rec?.abort();
      } catch {
        // already stopped
      }
      rec = undefined;
    },
  };
}
