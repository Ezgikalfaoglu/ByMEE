/**
 * 49 · Learned workflows (BM-080, Eda): the texts of a workflow card. Pure.
 *
 * Trigger line: "Fridays 18:45 · suggests your order", "When the 1 kg bag is almost empty",
 * "1st of each month", "When you ask". Tags: "Ran 6 times" and the payment limit ("Asks before paying"
 * or "Under ₺700"); a paused workflow shows only "Paused".
 */

import type { Lang } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';
import type { Workflow } from '../data/workflows.mock';

type T = (key: string, vars?: Record<string, string | number>) => string;

const WEEKDAYS_EN = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'];
const WEEKDAYS_TR = ['Pazarları', 'Pazartesileri', 'Salıları', 'Çarşambaları', 'Perşembeleri', 'Cumaları', 'Cumartesileri'];

/** 1st, 2nd, 3rd, 4th, 11th, 21st… */
export function ordinalEn(n: number) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
  return `${n}${s}`;
}

/** Turkish possessive after a day number: 1'i, 2'si, 3'ü, 6'sı, 9'u, 10'u, 20'si, 30'u. */
export function dayTr(n: number) {
  const units: Record<number, string> = { 1: 'i', 2: 'si', 3: 'ü', 4: 'ü', 5: 'i', 6: 'sı', 7: 'si', 8: 'i', 9: 'u' };
  const tens: Record<number, string> = { 1: 'u', 2: 'si', 3: 'u' };
  return `${n}'${n % 10 ? units[n % 10] : tens[Math.floor(n / 10)]}`;
}

export function triggerLine(w: Workflow, lang: Lang, t: T) {
  const tr = w.trigger;
  switch (tr.kind) {
    case 'weekly': {
      const when = `${(lang === 'tr' ? WEEKDAYS_TR : WEEKDAYS_EN)[tr.weekday]} ${tr.at}`;
      return w.pays ? t('workflows.trigger.weeklyOrder', { when }) : when;
    }
    case 'monthly':
      return t('workflows.trigger.monthly', { day: lang === 'tr' ? dayTr(tr.day) : ordinalEn(tr.day) });
    case 'low_stock':
      return t('workflows.trigger.lowStock', { item: tr.item[lang] });
    default:
      return t('workflows.trigger.manual');
  }
}

export function workflowTags(w: Workflow, t: T): string[] {
  if (!w.on) return [t('workflows.tag.paused')];
  const tags = [w.runs === 0 ? t('workflows.tag.notRun') : w.runs === 1 ? t('workflows.tag.ranOnce') : t('workflows.tag.ran', { n: w.runs })];
  if (w.pays) tags.push(w.limit !== undefined ? t('workflows.tag.under', { amount: formatMoney(w.limit) }) : t('workflows.tag.asks'));
  return tags;
}
