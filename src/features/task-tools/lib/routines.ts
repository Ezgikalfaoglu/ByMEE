/**
 * 47 · Workflow discovery (BM-078, Eda): finding routines in the user's past orders.
 *
 * v6.3 assumption: a routine is detected after 4 similar actions in 6 weeks. "Similar" = the same app,
 * the same weekday and the same meal (breakfast before 11:00, lunch before 16:00, dinner after).
 * Pure: the data file gives the orders and the time now.
 */

import type { Bi } from '@/features/authority/lib/localize';
import type { Lang, Money } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';

export const WINDOW_DAYS = 42;
export const MIN_TIMES = 4;
/** The suggestion comes this many minutes before the usual time (19:00 → 18:45). */
export const SUGGEST_BEFORE_MIN = 15;

export type Order = {
  id: string;
  /** Local time with offset, e.g. "2026-12-04T19:05:00+03:00". */
  at: string;
  app: string;
  restaurant: string;
  amount: Money;
  items: Bi[];
};

export type Meal = 'breakfast' | 'lunch' | 'dinner';

export type RoutineDraft = {
  /** e.g. "friday-dinner". */
  id: string;
  app: string;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  meal: Meal;
  /** Orders in the window. */
  times: number;
  /** Weeks in a row, counted back from the newest order. */
  streak: number;
  /** "19:00", the median rounded to half an hour. */
  usualTime: string;
  /** "18:45". */
  suggestAt: string;
  /** Most chosen first, at most two. */
  restaurants: string[];
  spend: { min: Money; max: Money };
  /** Items in every order that are not the main dish (e.g. ayran). */
  extras: Bi[];
  orderIds: string[];
};

const DAY_MS = 86_400_000;
const WEEKDAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const WEEKDAYS_TR = ['pazar', 'pazartesi', 'salı', 'çarşamba', 'perşembe', 'cuma', 'cumartesi'];

/** Local date and minutes of the day as written in the order (the user's own clock). */
function local(at: string) {
  const date = at.slice(0, 10);
  const [h, m] = at.slice(11, 16).split(':').map(Number);
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  return { date, minutes: h * 60 + m, weekday };
}

export function mealOf(minutes: number): Meal {
  if (minutes < 11 * 60) return 'breakfast';
  if (minutes < 16 * 60) return 'lunch';
  return 'dinner';
}

const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};

/** Weeks in a row ending at the newest date (dates as YYYY-MM-DD, same weekday). */
function weeksInARow(dates: string[]) {
  const days = [...new Set(dates)].map((d) => Date.parse(`${d}T00:00:00Z`) / DAY_MS).sort((a, b) => b - a);
  let streak = days.length ? 1 : 0;
  for (let i = 1; i < days.length && days[i - 1] - days[i] === 7; i++) streak++;
  return streak;
}

/** Routines in the last 6 weeks, most frequent first. */
export function detectRoutines(orders: Order[], now: Date): RoutineDraft[] {
  const from = now.getTime() - WINDOW_DAYS * DAY_MS;
  const groups = new Map<string, Order[]>();
  for (const o of orders) {
    const t = Date.parse(o.at);
    if (!(t >= from && t <= now.getTime())) continue;
    const l = local(o.at);
    const key = `${o.app}|${l.weekday}|${mealOf(l.minutes)}`;
    groups.set(key, [...(groups.get(key) ?? []), o]);
  }
  const drafts: RoutineDraft[] = [];
  for (const group of groups.values()) {
    if (group.length < MIN_TIMES) continue;
    const ls = group.map((o) => local(o.at));
    const { weekday } = ls[0];
    const meal = mealOf(ls[0].minutes);
    const usual = Math.round(median(ls.map((l) => l.minutes)) / 30) * 30;
    const counts = new Map<string, number>();
    group.forEach((o) => counts.set(o.restaurant, (counts.get(o.restaurant) ?? 0) + 1));
    const restaurants = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 2).map(([r]) => r);
    const amounts = group.map((o) => o.amount);
    const extras = group[0].items.filter((item) => group.every((o) => o.items.some((i) => i.en === item.en)));
    drafts.push({
      id: `${WEEKDAYS_EN[weekday].toLowerCase()}-${meal}`,
      app: group[0].app,
      weekday,
      meal,
      times: group.length,
      streak: weeksInARow(ls.map((l) => l.date)),
      usualTime: hhmm(usual),
      suggestAt: hhmm(usual - SUGGEST_BEFORE_MIN),
      restaurants,
      spend: { min: Math.floor(Math.min(...amounts) / 50) * 50, max: Math.ceil(Math.max(...amounts) / 50) * 50 },
      extras,
      orderIds: group.map((o) => o.id),
    });
  }
  return drafts.sort((a, b) => b.times - a.times || a.id.localeCompare(b.id));
}

type T = (key: string, vars?: Record<string, string | number>) => string;

export function weekdayName(weekday: number, lang: Lang) {
  return lang === 'tr' ? WEEKDAYS_TR[weekday] : WEEKDAYS_EN[weekday];
}

const capital = (s: string, lang: Lang) => s.charAt(0).toLocaleUpperCase(lang === 'tr' ? 'tr-TR' : 'en-US') + s.slice(1);

/**
 * Turkish locative after a clock time, read aloud: 18:45 → "18:45'te" (kırk beş), 19:00 → "19:00'da" (on dokuz),
 * 18:30 → "18:30'da" (otuz).
 */
export function trAt(time: string) {
  const [h, m] = time.split(':').map(Number);
  const n = m === 0 ? h : m;
  const units: Record<number, string> = { 1: 'de', 2: 'de', 3: 'te', 4: 'te', 5: 'te', 6: 'da', 7: 'de', 8: 'de', 9: 'da' };
  const tens: Record<number, string> = { 0: 'da', 1: 'da', 2: 'de', 3: 'da', 4: 'ta', 5: 'de' };
  return `${time}'${n % 10 ? units[n % 10] : tens[Math.floor(n / 10)]}`;
}

/** "Friday dinner" / "Cuma akşam yemeği". */
export function routineTitle(r: RoutineDraft, lang: Lang, t: T) {
  return t(`routines.meal.${r.meal}`, { day: capital(weekdayName(r.weekday, lang), lang) });
}

/** "You did this 6 Fridays in a row." (or "4 times in the last 6 weeks" when not every week). */
export function frequencyLine(r: RoutineDraft, lang: Lang, t: T) {
  if (r.streak >= MIN_TIMES) {
    const day = lang === 'tr' ? weekdayName(r.weekday, lang) : `${weekdayName(r.weekday, lang)}s`;
    return t('routines.inARow', { n: r.streak, day });
  }
  return t('routines.inWindow', { n: r.times, weeks: WINDOW_DAYS / 7 });
}

/** The routine's steps, as on the card. */
export function routineSteps(r: RoutineDraft, lang: Lang, t: T): string[] {
  const steps = [
    t('routines.step.open', { app: r.app, time: r.usualTime }),
    t('routines.step.pick', { options: r.restaurants.join(t('routines.or')) }),
    t('routines.step.spend', { min: formatMoney(r.spend.min), max: formatMoney(r.spend.max) }),
  ];
  for (const e of r.extras) steps.push(t('routines.step.add', { item: e[lang] }));
  return steps.map((s) => capital(s, lang));
}

/** "Every Friday at 18:45 I'll suggest your usual order. You confirm with one tap." */
export function automateLine(r: RoutineDraft, lang: Lang, t: T) {
  return t('routines.explain', { day: weekdayName(r.weekday, lang), time: lang === 'tr' ? trAt(r.suggestAt) : r.suggestAt });
}
