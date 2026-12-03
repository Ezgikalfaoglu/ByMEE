import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { getVoiceDevSettings } from './devSettings';

/**
 * Microphone permission (BM-015).
 *
 * 'denied' makes useSpeech() report state 'denied'; the screens then show
 * “Microphone is off.” with “Turn on” and “Type instead” (BM-016 §6).
 * The dev setting simulateDeniedPermission forces 'denied' for QA.
 */
export type MicPermission = 'granted' | 'denied' | 'undetermined';

type PermissionLike = { status: string; granted: boolean };

function toMicPermission(response: PermissionLike): MicPermission {
  if (response.granted || response.status === 'granted') return 'granted';
  return response.status === 'undetermined' ? 'undetermined' : 'denied';
}

export async function getMicPermission(): Promise<MicPermission> {
  if (getVoiceDevSettings().simulateDeniedPermission) return 'denied';
  return toMicPermission(await getRecordingPermissionsAsync());
}

export async function requestMicPermission(): Promise<MicPermission> {
  if (getVoiceDevSettings().simulateDeniedPermission) return 'denied';
  const current = await getRecordingPermissionsAsync();
  if (current.granted) return 'granted';
  return toMicPermission(await requestRecordingPermissionsAsync());
}
