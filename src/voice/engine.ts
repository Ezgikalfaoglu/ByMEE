import { getVoiceDevSettings } from './devSettings';
import { getSampleTranscript } from './sampleTranscripts';
import { SimulatedSpeechEngine } from './simulatedEngine';
import type { SpeechEngine, SpeechLanguage } from './types';
import { WebSpeechEngine } from './webEngine';
import { webRecognitionAvailable } from './webRecognizer';

/**
 * Picks the speech engine for useSpeech() (BM-015).
 *
 * Expo Go cannot run native speech-to-text, so there is no native engine in
 * the project yet. When one is added for a dev build it is returned here when
 * the dev switch “Use sample transcript” is off; the screens do not change.
 */
export function nativeEngineAvailable(): boolean {
  // 22 Dec: the browser's own speech recognition (web demo). The phone still needs a dev build (BM-101).
  return webRecognitionAvailable();
}

export class NoSpeechEngineError extends Error {
  constructor() {
    super('Speech recognition is not available on this device.');
    this.name = 'NoSpeechEngineError';
  }
}

/** `sampleText` lets a screen replay its own sentence in sample mode (e.g. 39 answers with an option). */
export function createSpeechEngine(appLanguage: SpeechLanguage = 'en', sampleText?: string): SpeechEngine {
  const settings = getVoiceDevSettings();
  if (settings.useSampleTranscript || !nativeEngineAvailable()) {
    if (!settings.useSampleTranscript) throw new NoSpeechEngineError();
    const sample = getSampleTranscript(settings.sampleId);
    return new SimulatedSpeechEngine({
      text: sampleText ?? sample.text,
      language: sampleText ? undefined : sample.language === 'mixed' ? undefined : sample.language,
      appLanguage,
    });
  }
  return new WebSpeechEngine(appLanguage);
}
