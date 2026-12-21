import { useSyncExternalStore } from 'react';
import { DEFAULT_SAMPLE_ID } from './sampleTranscripts';
import { webRecognitionAvailable } from './webRecognizer';

/**
 * Dev-only voice settings (BM-015). Shown by <SampleTranscriptSwitch /> and the
 * dev menu; never visible in release builds.
 *
 * - useSampleTranscript: replay a sample instead of using the microphone.
 *   On by default because Expo Go cannot run native speech-to-text.
 * - sampleId: which sample to replay.
 * - simulateDeniedPermission: lets QA see the “Microphone is off.” state.
 */
export type VoiceDevSettings = {
  useSampleTranscript: boolean;
  sampleId: string;
  simulateDeniedPermission: boolean;
};

const defaults: VoiceDevSettings = {
  // 22 Dec: in a browser that can listen, the real microphone is the default; samples stay a switch.
  useSampleTranscript: !webRecognitionAvailable(),
  sampleId: DEFAULT_SAMPLE_ID,
  simulateDeniedPermission: false,
};

let settings: VoiceDevSettings = { ...defaults };
const listeners = new Set<() => void>();

export function getVoiceDevSettings(): VoiceDevSettings {
  return settings;
}

export function setVoiceDevSettings(patch: Partial<VoiceDevSettings>) {
  settings = { ...settings, ...patch };
  listeners.forEach((fn) => fn());
}

export function resetVoiceDevSettings() {
  setVoiceDevSettings(defaults);
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** React hook: re-renders when a setting changes. */
export function useVoiceDevSettings(): VoiceDevSettings {
  return useSyncExternalStore(subscribe, getVoiceDevSettings, getVoiceDevSettings);
}
