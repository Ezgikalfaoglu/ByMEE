/**
 * Texts of screen 38 Data sharing approval (BM-038). i18n keys: shareData.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { Translate } from '../types';

export const shareDataTexts = (t: Translate) => ({
  back: t('shareData.back'),
  title: t('shareData.title'),
  note: t('shareData.note'),
  sharing: t('shareData.sharing'),
  cancel: t('shareData.cancel'),
  tick: t('shareData.tick'),
  offline: t('shareData.offline'),
  loading: t('shareData.loading'),
  loadError: t('shareData.loadError'),
  retry: t('shareData.retry'),
  actionFailed: t('shareData.actionFailed'),
  heading: (recipient: string) => t('shareData.heading', { recipient }),
  share: (n: number) => t('shareData.share', { n }),
});

export type ShareDataTexts = ReturnType<typeof shareDataTexts>;
