import * as Speech from 'expo-speech';
import { detectLanguage, speechLocale } from './language';
import type { SpeechLanguage } from './types';

/**
 * Short spoken replies (BM-015). The screen always shows the same text, speech
 * is an addition, so a failing synthesiser must never break a flow: speak()
 * resolves when the reply ends or is interrupted and rejects only on an error
 * the caller may want to log.
 */
export type SpeakOptions = {
  /** Falls back to detectLanguage(text). */
  language?: SpeechLanguage;
  /** Voice identifier from expo-speech; the platform default when omitted. */
  voice?: string;
  rate?: number;
  pitch?: number;
};

export function speak(text: string, options: SpeakOptions = {}): Promise<void> {
  const trimmed = text.trim();
  if (!trimmed) return Promise.resolve();

  const language = options.language ?? detectLanguage(trimmed);

  return new Promise<void>((resolve, reject) => {
    Speech.speak(trimmed, {
      language: speechLocale(language),
      voice: options.voice,
      rate: options.rate,
      pitch: options.pitch,
      onDone: () => resolve(),
      onStopped: () => resolve(),
      onError: (error) => reject(error),
    });
  });
}

/** Interrupts the current reply, e.g. when the user starts talking. */
export async function stopSpeaking(): Promise<void> {
  await Speech.stop();
}

export function isSpeaking(): Promise<boolean> {
  return Speech.isSpeakingAsync();
}
