/**
 * Texts of screen 18 Voice assistant (BM-016). i18n keys: voice.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { Translate } from '../types';

export const voiceTexts = (t: Translate) => ({
  close: t('voice.close'),
  keyboard: t('voice.keyboard'),
  listening: t('voice.listening'),
  paused: t('voice.paused'),
  thinking: t('voice.thinking'),
  pause: t('voice.pause'),
  resume: t('voice.resume'),
  done: t('voice.done'),
  doneHint: t('voice.doneHint'),
  attach: t('voice.attach'),
  noGoal: t('voice.noGoal'),
  discardTitle: t('voice.discardTitle'),
  discard: t('voice.discard'),
  keepTalking: t('voice.keepTalking'),
  micOff: t('voice.micOff'),
  turnOn: t('voice.turnOn'),
  typeInstead: t('voice.typeInstead'),
  actionFailed: t('voice.actionFailed'),
  retry: t('voice.retry'),
});

export type VoiceTexts = ReturnType<typeof voiceTexts>;
