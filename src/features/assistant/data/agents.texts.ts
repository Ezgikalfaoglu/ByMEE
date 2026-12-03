/**
 * Texts of screen 23 Agents (BM-035). i18n keys: agents.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { Translate } from '../types';

export const agentsTexts = (t: Translate) => ({
  back: t('agents.back'),
  title: t('agents.title'),
  done: t('agents.done'),
  working: t('agents.working'),
  needsYou: t('agents.needsYou'),
  blocked: t('agents.blocked'),
  limitsTitle: t('agents.limitsTitle'),
  booking: t('agents.booking'),
  messages: t('agents.messages'),
  payments: t('agents.payments'),
  draftsOnly: t('agents.draftsOnly'),
  alwaysAsks: t('agents.alwaysAsks'),
  loading: t('agents.loading'),
  loadError: t('agents.loadError'),
  retry: t('agents.retry'),
  heading: (n: number, task: string) => t('agents.heading', { n, task }),
  upTo: (limit: string) => t('agents.upTo', { limit }),
});

export type AgentsTexts = ReturnType<typeof agentsTexts>;
