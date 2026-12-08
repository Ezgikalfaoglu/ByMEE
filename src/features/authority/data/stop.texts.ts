/**
 * Texts of screen 40 Emergency stop (BM-047). i18n keys: stop.*
 *
 * Every text comes from src/i18n/en.json and tr.json (BM-006). Quoted English
 * texts are the exact UI text from the story. The screen builds this object
 * from useI18n().t so the app language applies at once.
 */
import type { StoppableTask, Translate } from '../types';

export const stopTexts = (t: Translate) => ({
  back: t('stop.back'),
  title: t('stop.title'),
  question: t('stop.question'),
  explanation: t('stop.explanation'),
  hold: t('stop.hold'),
  holdA11y: t('stop.holdA11y'),
  willStop: t('stop.willStop'),
  kind: (task: StoppableTask) => (task.kind === 'watch' ? t('stop.kind.watch', { n: task.count ?? 0 }) : t(`stop.kind.${task.kind}`)),
  status: (status: StoppableTask['status'] | 'paused') => t(`stop.status.${status}`),
  cancel: t('stop.cancel'),
  stopping: t('stop.stopping'),
  paused: t('stop.paused'),
  pausedNote: t('stop.pausedNote'),
  resumeAll: t('stop.resumeAll'),
  done: t('stop.done'),
  error: t('stop.error'),
  loading: t('stop.loading'),
  loadError: t('stop.loadError'),
  retry: t('stop.retry'),
  offline: t('stop.offline'),
});

export type StopTexts = ReturnType<typeof stopTexts>;
