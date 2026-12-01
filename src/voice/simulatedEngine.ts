import { detectLanguage } from './language';
import type { SpeechEngine, SpeechEngineListeners, SpeechLanguage, SpeechResult } from './types';

/**
 * Speech engine that replays a transcript word by word (BM-015).
 *
 * Used in Expo Go, where native speech-to-text is not available, and in tests.
 * Every WORD_INTERVAL_MS it emits one more word: the last word is “unconfirmed”
 * (still changing), everything before it is confirmed. The level follows the
 * length of the word being spoken so the voice wave on 18 moves naturally.
 */
export const WORD_INTERVAL_MS = 250;

export type SimulatedEngineOptions = {
  text: string;
  /** Falls back to detectLanguage(text). */
  language?: SpeechLanguage;
  appLanguage?: SpeechLanguage;
  intervalMs?: number;
};

export class SimulatedSpeechEngine implements SpeechEngine {
  readonly name = 'simulated';

  private readonly words: string[];
  private readonly language: SpeechLanguage;
  private readonly intervalMs: number;
  private spoken = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private listeners: SpeechEngineListeners | null = null;

  constructor(options: SimulatedEngineOptions) {
    this.words = options.text.split(/\s+/).filter(Boolean);
    this.language = options.language ?? detectLanguage(options.text, options.appLanguage);
    this.intervalMs = options.intervalMs ?? WORD_INTERVAL_MS;
  }

  async start(listeners: SpeechEngineListeners) {
    this.listeners = listeners;
    this.spoken = 0;
    this.resume();
  }

  pause() {
    this.clearTimer();
    this.listeners?.onLevel(0);
  }

  resume() {
    if (this.timer || !this.listeners) return;
    this.timer = setInterval(() => this.tick(), this.intervalMs);
  }

  async stop(): Promise<SpeechResult> {
    this.clearTimer();
    this.listeners?.onLevel(0);
    const transcript = this.words.slice(0, this.spoken).join(' ');
    this.listeners = null;
    return { transcript, language: this.language };
  }

  cancel() {
    this.clearTimer();
    this.listeners = null;
    this.spoken = 0;
  }

  private tick() {
    const listeners = this.listeners;
    if (!listeners) return;

    if (this.spoken >= this.words.length) {
      // Sample finished: everything is confirmed, silence from here on.
      this.clearTimer();
      listeners.onPartial(this.words.join(' '), this.words.join(' '));
      listeners.onLevel(0);
      listeners.onEnd?.();
      return;
    }

    this.spoken += 1;
    const partial = this.words.slice(0, this.spoken).join(' ');
    const confirmed = this.words.slice(0, this.spoken - 1).join(' ');
    listeners.onPartial(partial, confirmed);
    listeners.onLevel(levelFor(this.words[this.spoken - 1]));
  }

  private clearTimer() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }
}

/** Longer words are “louder”: 0.35 for one letter, 0.9 for ten or more. */
export function levelFor(word: string): number {
  const length = Math.min(word.replace(/[^\p{L}\p{N}]/gu, '').length, 10);
  return Math.round((0.3 + (length / 10) * 0.6) * 100) / 100;
}
