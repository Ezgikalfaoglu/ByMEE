/**
 * Texts of screen 19 Type mode (BM-024). i18n keys: chat.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { Translate } from '../types';

export const chatTexts = (t: Translate) => ({
  back: t('chat.back'),
  title: t('chat.title'),
  mic: t('chat.mic'),
  placeholder: t('chat.placeholder'),
  attach: t('chat.attach'),
  send: t('chat.send'),
  book: t('chat.book'),
  startTask: t('chat.startTask'),
  booked: t('chat.booked'),
  notSent: t('chat.notSent'),
  queued: t('chat.queued'),
  typing: t('chat.typing'),
  you: t('chat.you'),
  beemy: t('chat.beemy'),
  loading: t('chat.loading'),
  loadError: t('chat.loadError'),
  retry: t('chat.retry'),
  blocked: (reason: string) => t('chat.blocked', { reason }),
});

export type ChatTexts = ReturnType<typeof chatTexts>;
