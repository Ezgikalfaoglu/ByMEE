/**
 * Voice layer types (BM-015, Berfin).
 *
 * The screens (18 Voice assistant, 39 Voice question) only use useSpeech() and
 * speak(); the engine behind them is swappable. Expo Go cannot run native
 * speech-to-text, so the default engine replays a sample transcript
 * (dev switch "Use sample transcript"). A native engine plugs into
 * createSpeechEngine() in engine.ts without changing the screens.
 */

/** Languages Beemy listens and speaks. Mixed sentences resolve to the dominant one. */
export type SpeechLanguage = 'en' | 'tr';

/**
 * - idle: not recording
 * - listening: recording, partial text updates
 * - paused: recording paused, text kept
 * - thinking: stop() was called, the final transcript is being prepared
 * - denied: microphone permission is off; the UI shows “Type instead”
 */
export type SpeechState = 'idle' | 'listening' | 'paused' | 'thinking' | 'denied';

export type SpeechResult = {
  transcript: string;
  language: SpeechLanguage;
};

export type SpeechEngineListeners = {
  /** Live text. `confirmed` is the stable prefix, `partial` the whole text so far. */
  onPartial: (partial: string, confirmed: string) => void;
  /** Input level 0..1 for the voice wave. 0 while paused or silent. */
  onLevel: (level: number) => void;
  /** The engine ran out of speech on its own (sample finished, max length reached). */
  onEnd?: () => void;
};

export interface SpeechEngine {
  readonly name: string;
  start: (listeners: SpeechEngineListeners) => Promise<void>;
  pause: () => void;
  resume: () => void;
  /** Stops recording and returns what was heard so far with its language. */
  stop: () => Promise<SpeechResult>;
  /** Stops and discards everything. */
  cancel: () => void;
}
