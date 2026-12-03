/**
 * Texts of screen 36 Approval before action (BM-021). i18n keys: approve.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { ActionKind } from '../types';
import type { Translate } from '../types';

export const approveTexts = (t: Translate) => ({
  back: t('approve.back'),
  what: t('approve.what'),
  to: t('approve.to'),
  file: t('approve.file'),
  lastCheck: t('approve.lastCheck'),
  checking: t('approve.checking'),
  scope: t('approve.scope'),
  change: t('approve.change'),
  cancel: t('approve.cancel'),
  offline: t('approve.offline'),
  cancelledNote: t('approve.cancelledNote'),
  loading: t('approve.loading'),
  loadError: t('approve.loadError'),
  retry: t('approve.retry'),
  question: (kind: ActionKind) => t(`approve.question.${kind}`),
  approve: (kind: ActionKind) => t(`approve.button.${kind}`),
  approveFailed: (kind: ActionKind) => t(`approve.failed.${kind}`),
});

export type ApproveTexts = ReturnType<typeof approveTexts>;
