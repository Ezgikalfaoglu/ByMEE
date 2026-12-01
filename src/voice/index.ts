export { useSpeech } from './useSpeech';
export type { UseSpeechOptions, UseSpeechResult } from './useSpeech';
export { speak, stopSpeaking, isSpeaking } from './speak';
export type { SpeakOptions } from './speak';
export { getMicPermission, requestMicPermission } from './permission';
export type { MicPermission } from './permission';
export { detectLanguage, speechLocale } from './language';
export { sampleTranscripts, getSampleTranscript } from './sampleTranscripts';
export type { SampleTranscript } from './sampleTranscripts';
export {
  getVoiceDevSettings,
  setVoiceDevSettings,
  resetVoiceDevSettings,
  useVoiceDevSettings,
} from './devSettings';
export type { VoiceDevSettings } from './devSettings';
export { SampleTranscriptSwitch } from './SampleTranscriptSwitch';
export { SimulatedSpeechEngine } from './simulatedEngine';
export { createSpeechEngine, NoSpeechEngineError } from './engine';
export type { SpeechEngine, SpeechEngineListeners, SpeechLanguage, SpeechResult, SpeechState } from './types';
