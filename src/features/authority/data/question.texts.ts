/**
 * Texts of screen 39 Voice question (BM-022). i18n keys: question.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { Translate } from '../types';

export const questionTexts = (t: Translate) => ({
  close: t('question.close'),
  pill: t('question.pill'),
  usual: t('question.usual'),
  mic: t('question.mic'),
  micHint: t('question.micHint'),
  listening: t('question.listening'),
  gotIt: t('question.gotIt'),
  rememberTitle: t('question.rememberTitle'),
  remember: t('question.remember'),
  notNow: t('question.notNow'),
  micOff: t('question.micOff'),
  loading: t('question.loading'),
  loadError: t('question.loadError'),
  retry: t('question.retry'),
  actionFailed: t('question.actionFailed'),
  offline: t('question.offline'),
});

export type QuestionTexts = ReturnType<typeof questionTexts>;
