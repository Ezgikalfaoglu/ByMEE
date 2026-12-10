/**
 * What 26 Travel plan (BM-053) shows. Pure functions: the screen passes `t` from useI18n.
 * Days and times are Istanbul time; the trip data keeps ISO in UTC.
 */

import { dayKey, localTime } from '@/tools/calendar';
import type { Lang } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';
import { tripTotal, type Trip } from '../data/travel.mock';

type T = (key: string, vars?: Record<string, string | number>) => string;

const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const weekday = (day: string) => WEEKDAYS[new Date(`${day}T12:00:00.000Z`).getUTCDay()];

export type DayTab = { day: string; label: string; a11y: string };
export type TimelineItem = { id: string; time: string; title: string; detail: string; done: boolean; a11y: string };

export type TravelView = {
  title: string;
  subtitle: string;
  tabs: DayTab[];
  total: string;
  /** Under (or at) budget: mint card "Under budget by"; over: red "Over budget by". */
  budget: { label: string; amount: string; over: boolean };
};

export function dayLabel(day: string, t: T): string {
  return t('travel.dayTab', { weekday: t(`travel.weekday.${weekday(day)}`), day: Number(day.slice(8, 10)) });
}

export function travelView(trip: Trip, t: T): TravelView {
  const first = trip.days[0];
  const last = trip.days[trip.days.length - 1];
  const sameMonth = first.slice(5, 7) === last.slice(5, 7);
  const month = (d: string) => t(`inbox.month.${Number(d.slice(5, 7))}`);
  const range = sameMonth
    ? t('travel.range', { month: month(first), from: Number(first.slice(8, 10)), to: Number(last.slice(8, 10)) })
    : `${t('inbox.when.date', { day: Number(first.slice(8, 10)), month: month(first) })} – ${t('inbox.when.date', { day: Number(last.slice(8, 10)), month: month(last) })}`;
  const total = tripTotal(trip);
  const diff = trip.budget - total;
  return {
    title: t(trip.nights === 1 ? 'travel.title.one' : 'travel.title.many', { place: trip.place, n: trip.nights }),
    subtitle: t('travel.subtitle', { range, adults: trip.adults }),
    tabs: trip.days.map((day) => ({
      day,
      label: dayLabel(day, t),
      a11y: t('travel.dayA11y', { label: dayLabel(day, t), n: trip.items.filter((i) => dayKey(i.start) === day).length }),
    })),
    total: formatMoney(total),
    budget: { label: diff >= 0 ? t('travel.under') : t('travel.over'), amount: formatMoney(Math.abs(diff)), over: diff < 0 },
  };
}

/** The timeline of one day, in time order. */
export function timeline(trip: Trip, day: string, lang: Lang, t: T): TimelineItem[] {
  return trip.items
    .filter((i) => dayKey(i.start) === day)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
    .map((i) => {
      const time = localTime(i.start);
      const title = i.title[lang];
      const detail = i.detail[lang];
      return {
        id: i.id,
        time,
        title,
        detail,
        done: i.booked,
        a11y: t('travel.itemA11y', { time, title, detail, status: t(i.booked ? 'travel.booked' : 'travel.planned') }),
      };
    });
}

/** Plain text of the whole plan for "Share". */
export function shareText(trip: Trip, lang: Lang, t: T): string {
  const v = travelView(trip, t);
  const lines = [v.title, v.subtitle, ''];
  for (const day of trip.days) {
    lines.push(dayLabel(day, t));
    for (const item of timeline(trip, day, lang, t)) lines.push(`${item.done ? '✓' : '·'} ${item.time} ${item.title} – ${item.detail}`);
    lines.push('');
  }
  lines.push(`${t('travel.total')}: ${v.total} · ${v.budget.label} ${v.budget.amount}`);
  return lines.join('\n');
}
