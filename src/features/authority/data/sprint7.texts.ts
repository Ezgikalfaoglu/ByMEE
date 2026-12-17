/**
 * Texts of screens 41 Plan changed (replan.*), 43 New limit (newLimit.*) and
 * 44 Task completed (result.*). Every text comes from src/i18n/en.json and
 * tr.json (BM-006); quoted English texts are the exact UI text from the stories.
 */
import type { Translate } from '../types';

export const replanTexts = (t: Translate) => ({
  back: t('replan.back'),
  heading: t('replan.heading'),
  before: t('replan.before'),
  beforeA11y: (value: string) => t('replan.beforeA11y', { value }),
  now: t('replan.now'),
  changes: t('replan.changes'),
  accept: t('replan.accept'),
  others: t('replan.others'),
  accepting: t('replan.accepting'),
  failed: t('replan.failed'),
  loading: t('replan.loading'),
  loadError: t('replan.loadError'),
  retry: t('replan.retry'),
  offline: t('replan.offline'),
});

export const newLimitTexts = (t: Translate) => ({
  back: t('newLimit.back'),
  heading: t('newLimit.heading'),
  now: t('newLimit.now'),
  new: t('newLimit.new'),
  label: t('newLimit.label'),
  onlyThisTask: t('newLimit.onlyThisTask'),
  expires: t('newLimit.expires'),
  globalWarning: t('newLimit.globalWarning'),
  note: (amount: string) => t('newLimit.note', { amount }),
  set: (amount: string) => t('newLimit.set', { amount }),
  keep: (amount: string) => t('newLimit.keep', { amount }),
  failed: t('newLimit.failed'),
  loading: t('newLimit.loading'),
  loadError: t('newLimit.loadError'),
  retry: t('newLimit.retry'),
  offline: t('newLimit.offline'),
});

export const resultTexts = (t: Translate) => ({
  done: t('result.done'),
  summary: (title: string, h: number, m: number) => t('result.summary', { title, h, m }),
  summaryDone: (title: string, m: number) => t('result.summaryDone', { title, m }),
  confirmed: t('result.confirmed'),
  paid: t('result.paid'),
  saved: t('result.saved'),
  learned: t('result.learned'),
  seeLog: t('result.seeLog'),
  home: t('result.home'),
  checking: t('result.checking'),
  loading: t('result.loading'),
  loadError: t('result.loadError'),
  retry: t('result.retry'),
});
