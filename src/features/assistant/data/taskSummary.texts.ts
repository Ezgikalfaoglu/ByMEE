/**
 * Texts of screen 21 Task summary (BM-020). i18n keys: taskSummary.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { Translate } from '../types';

export const taskSummaryTexts = (t: Translate) => ({
  back: t('taskSummary.back'),
  title: t('taskSummary.title'),
  heading: t('taskSummary.heading'),
  goal: t('taskSummary.goal'),
  when: t('taskSummary.when'),
  who: t('taskSummary.who'),
  budget: t('taskSummary.budget'),
  mustHave: t('taskSummary.mustHave'),
  avoid: t('taskSummary.avoid'),
  edited: t('taskSummary.edited'),
  edit: t('taskSummary.edit'),
  missingGoal: t('taskSummary.missingGoal'),
  missingWhen: t('taskSummary.missingWhen'),
  missingBudget: t('taskSummary.missingBudget'),
  hint: t('taskSummary.hint'),
  mic: t('taskSummary.mic'),
  start: t('taskSummary.start'),
  save: t('taskSummary.save'),
  cancel: t('taskSummary.cancel'),
  listHint: t('taskSummary.listHint'),
  loading: t('taskSummary.loading'),
  loadError: t('taskSummary.loadError'),
  retry: t('taskSummary.retry'),
  actionFailed: t('taskSummary.actionFailed'),
  permissionNote: (limit: string) => t('taskSummary.permissionNote', { limit }),
  permission: t('taskSummary.permission'),
  permissionValue: (limit: string) => t('taskSummary.permissionValue', { limit }),
  permissionHint: t('taskSummary.permissionHint'),
  add: t('taskSummary.add'),
});

export type TaskSummaryTexts = ReturnType<typeof taskSummaryTexts>;
