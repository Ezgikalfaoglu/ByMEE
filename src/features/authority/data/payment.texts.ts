/**
 * Texts of screen 37 Payment approval (BM-030). i18n keys: payment.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { Translate } from '../types';

export const paymentTexts = (t: Translate) => ({
  back: t('payment.back'),
  title: t('payment.title'),
  alwaysAsks: t('payment.alwaysAsks'),
  card: t('payment.card'),
  seat: t('payment.seat'),
  leaves: t('payment.leaves'),
  refund: t('payment.refund'),
  slideHint: t('payment.slideHint'),
  paying: t('payment.paying'),
  cancel: t('payment.cancel'),
  failed: t('payment.failed'),
  offline: t('payment.offline'),
  loading: t('payment.loading'),
  loadError: t('payment.loadError'),
  retry: t('payment.retry'),
  overLimit: (limit: string) => t('payment.overLimit', { limit }),
  slide: (amount: string) => t('payment.slide', { amount }),
  paid: (amount: string) => t('payment.paid', { amount }),
});

export type PaymentTexts = ReturnType<typeof paymentTexts>;
