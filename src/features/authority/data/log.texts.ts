/**
 * Texts of 45 Activity log (log.*) and 46 Log entry details (logEntry.*), BM-070, BM-071.
 * Every text comes from src/i18n/en.json and tr.json (BM-006); quoted English texts are
 * the exact UI text from the stories.
 */
import type { Translate } from '../types';

const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  tr: ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'],
};

/** "Jun 10" / "10 Haz" on the device clock. */
export const shortDate = (iso: string, lang: 'en' | 'tr') => {
  const d = new Date(iso);
  return lang === 'tr' ? `${d.getDate()} ${MONTHS.tr[d.getMonth()]}` : `${MONTHS.en[d.getMonth()]} ${d.getDate()}`;
};

/** "09:31" on the device clock. */
export const clockTime = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export const logTexts = (t: Translate) => ({
  eyebrow: t('log.eyebrow'),
  heading: (n: number) => (n === 1 ? t('log.headingOne') : t('log.heading', { n })),
  sub: t('log.sub'),
  filter: (f: 'all' | 'approved' | 'blocked' | 'auto') => t(`log.filter.${f}`),
  status: (s: 'approved' | 'blocked' | 'auto' | 'waiting') => t(`log.status.${s}`),
  today: t('log.today'),
  yesterday: t('log.yesterday'),
  emptyFilter: t('log.emptyFilter'),
  empty: t('log.empty'),
  loadingMore: t('log.loadingMore'),
  forTask: t('log.forTask'),
  showAll: t('log.showAll'),
  loading: t('log.loading'),
  loadError: t('log.loadError'),
  retry: t('log.retry'),
  entryA11y: (title: string, status: string, time: string) => t('log.entryA11y', { title, status, time }),
});

export const logEntryTexts = (t: Translate) => ({
  back: t('logEntry.back'),
  title: t('logEntry.title'),
  today: (time: string) => t('logEntry.today', { time }),
  yesterday: (time: string) => t('logEntry.yesterday', { time }),
  on: (date: string, time: string) => t('logEntry.on', { date, time }),
  doneBy: t('logEntry.doneBy'),
  approvedBy: t('logEntry.approvedBy'),
  amount: t('logEntry.amount'),
  dataShared: t('logEntry.dataShared'),
  none: t('logEntry.none'),
  ruleUsed: t('logEntry.ruleUsed'),
  said: t('logEntry.said'),
  play: t('logEntry.play'),
  undo: t('logEntry.undo'),
  undoUntil: (date: string) => t('logEntry.undoUntil', { date }),
  why: t('logEntry.why'),
  cancel: t('logEntry.cancel'),
  report: t('logEntry.report'),
  reportTitle: t('logEntry.reportTitle'),
  reportPlaceholder: t('logEntry.reportPlaceholder'),
  send: t('logEntry.send'),
  close: t('logEntry.close'),
  reported: t('logEntry.reported'),
  failed: t('logEntry.failed'),
  loading: t('logEntry.loading'),
  loadError: t('logEntry.loadError'),
  retry: t('logEntry.retry'),
  offline: t('logEntry.offline'),
});
