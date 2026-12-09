/**
 * Texts of screen 22 Live plan (BM-034). i18n keys: livePlan.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { Translate } from '../types';

export const livePlanTexts = (t: Translate) => ({
  back: t('livePlan.back'),
  live: t('livePlan.live'),
  now: t('livePlan.now'),
  plan: t('livePlan.plan'),
  approval: t('livePlan.approval'),
  changePlan: t('livePlan.changePlan'),
  stop: t('livePlan.stop'),
  reconnecting: t('livePlan.reconnecting'),
  checking: t('livePlan.checking'),
  offline: t('livePlan.offline'),
  loading: t('livePlan.loading'),
  loadError: t('livePlan.loadError'),
  retry: t('livePlan.retry'),
  timeLeft: (min: number) => t('livePlan.timeLeft', { min }),
  counterA11y: (done: number, total: number, min: number) => t('livePlan.counterA11y', { done, total, min }),
});

export type LivePlanTexts = ReturnType<typeof livePlanTexts>;
