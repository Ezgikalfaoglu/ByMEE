/**
 * Texts of screen 42 No valid option (BM-048). i18n keys: noOption.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { Translate } from '../types';

export const noOptionTexts = (t: Translate) => ({
  back: t('noOption.back'),
  heading: t('noOption.heading'),
  blocked: t('noOption.blocked'),
  fine: t('noOption.fine'),
  suggest: t('noOption.suggest'),
  tryChanges: t('noOption.tryChanges'),
  stopTask: t('noOption.stopTask'),
  trying: t('noOption.trying'),
  tryFailed: t('noOption.tryFailed'),
  stopFailed: t('noOption.stopFailed'),
  stopped: t('noOption.stopped'),
  loading: t('noOption.loading'),
  loadError: t('noOption.loadError'),
  retry: t('noOption.retry'),
  offline: t('noOption.offline'),
});

export type NoOptionTexts = ReturnType<typeof noOptionTexts>;
