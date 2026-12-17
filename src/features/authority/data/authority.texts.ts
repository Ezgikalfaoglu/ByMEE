/**
 * Texts of screen 35 Authority setup (BM-013). i18n keys: authority.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { Translate } from '../types';

export const authorityTexts = (t: Translate) => ({
  back: t('authority.back'),
  heading: t('authority.heading'),
  limitLabel: t('authority.limitLabel'),
  drag: t('authority.drag'),
  limitZeroNote: t('authority.limitZeroNote'),
  autoBook: t('authority.autoBook'),
  shareContact: t('authority.shareContact'),
  shareContactHint: t('authority.shareContactHint'),
  shareContactHintTask: t('authority.shareContactHintTask'),
  payWithSavedCard: t('authority.payWithSavedCard'),
  payWithSavedCardHint: t('authority.payWithSavedCardHint'),
  validFor: t('authority.validFor'),
  thisTask: t('authority.thisTask'),
  sevenDays: t('authority.sevenDays'),
  always: t('authority.always'),
  save: t('authority.save'),
  loading: t('authority.loading'),
  loadError: t('authority.loadError'),
  retry: t('authority.retry'),
  actionFailed: t('authority.actionFailed'),
});

export type AuthorityTexts = ReturnType<typeof authorityTexts>;
