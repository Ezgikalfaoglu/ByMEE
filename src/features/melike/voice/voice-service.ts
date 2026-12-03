export type VoiceAvailability = { available: false; reason: 'module-not-installed' };
/** Voice recording needs a native Expo audio module, which is not installed in this project. */
export function getVoiceAvailability(): VoiceAvailability {
  return { available: false, reason: 'module-not-installed' };
}
