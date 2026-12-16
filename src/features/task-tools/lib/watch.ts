/**
 * What 27 Price tracking (BM-066, Eda) shows, from the prices a watch has seen.
 * Pure functions: the screen and the tests use the same numbers.
 *
 * - The top card is the item where it is the best moment to buy: the lowest price in 30 days first,
 *   then the biggest drop since the watch started.
 * - The pill on the top card is the change since the watch started; rows show the change in a week.
 * - Alerts follow the rules on 15 Notification and automation rules (Melike): "When a price drops
 *   10% or more → Tell me right away", and quiet hours 23:00–08:00 hold everything that is not urgent.
 */

import type { Lang, Money } from '@/types/common';
import { formatMoney } from '@/utils/formatMoney';

type T = (key: string, params?: Record<string, string | number>) => string;

/** One watched item: one price a day, oldest first (the last one is today). */
export type PriceWatchItem = {
  id: string;
  name: Record<Lang, string>;
  /** Where the price is from, e.g. "Trendyol". */
  source: string | null;
  prices: Money[];
  available: boolean;
};

export type PriceStats = {
  now: Money;
  first: Money;
  lowest: Money;
  /** Rounded %, negative when cheaper than when the watch started. */
  changePct: number;
  /** Rounded % against 7 days ago (or the first price when the history is shorter). */
  weekPct: number;
  /** Today is the lowest price of the last 30 days (ties count). */
  isLowest: boolean;
};

const pct = (from: Money, to: Money) => (from ? Math.round(((to - from) / from) * 100) : 0);

export function priceStats(prices: Money[]): PriceStats {
  if (prices.length === 0) return { now: 0, first: 0, lowest: 0, changePct: 0, weekPct: 0, isLowest: false };
  const last30 = prices.slice(-30);
  const now = last30[last30.length - 1];
  const first = last30[0];
  const weekAgo = prices.length > 7 ? prices[prices.length - 8] : first;
  const lowest = Math.min(...last30);
  return { now, first, lowest, changePct: pct(first, now), weekPct: pct(weekAgo, now), isLowest: last30.length > 1 && now <= lowest };
}

/** The item for the top card, or null when nothing is watched. Sold-out items never go on top. */
export function pickTop(items: PriceWatchItem[]): PriceWatchItem | null {
  const ranked = items
    .filter((i) => i.available && i.prices.length > 0)
    .map((item) => ({ item, s: priceStats(item.prices) }))
    .sort((a, b) => Number(b.s.isLowest) - Number(a.s.isLowest) || a.s.changePct - b.s.changePct);
  return ranked[0]?.item ?? null;
}

/** "−12%" / "+3%" (TR: "−%12" / "+%3"); a real minus sign so screen readers and the design match. */
export function signedPct(n: number, lang: Lang): string {
  const sign = n < 0 ? '−' : n > 0 ? '+' : '';
  const abs = Math.abs(n);
  return lang === 'tr' ? `${sign}%${abs}` : `${sign}${abs}%`;
}

export type Bar = { height: number; now: boolean };

/**
 * The bars on the top card: the 30 days in six groups of five (average of each), then today.
 * Heights run from 0.55 (cheapest) to 1 (most expensive) of the bar area, so today's bar stays visible
 * even when it is the cheapest (frame 27).
 */
export function bars(prices: Money[], groups = 6): Bar[] {
  const last30 = prices.slice(-30);
  if (last30.length === 0) return [];
  const past = last30.slice(0, -1);
  const size = Math.max(1, Math.ceil(past.length / groups));
  const values: number[] = [];
  for (let i = 0; i < past.length; i += size) {
    const chunk = past.slice(i, i + size);
    values.push(chunk.reduce((a, b) => a + b, 0) / chunk.length);
  }
  values.push(last30[last30.length - 1]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  return values.map((v, i) => ({
    height: max === min ? 0.8 : Math.round((0.55 + (0.45 * (v - min)) / (max - min)) * 100) / 100,
    now: i === values.length - 1,
  }));
}

export type Direction = 'down' | 'up' | 'same';
export const direction = (n: number): Direction => (n < 0 ? 'down' : n > 0 ? 'up' : 'same');

/** For screen readers: "down 12 percent" / "yüzde 12 düştü" (v6.3: change read as "down 12 percent"). */
export function spokenPct(n: number, t: T): string {
  return n < 0 ? t('watch.spoken.down', { n: -n }) : n > 0 ? t('watch.spoken.up', { n }) : t('watch.spoken.same');
}

export type Advice = 'lowest' | 'dropping' | 'good' | 'wait';

/**
 * What Beemy says about the top item (v6.3: Lowest in 30 days / Still dropping / Good time to buy):
 * the lowest of 30 days; still going down this week (wait); under the 30-day average (buy); else wait.
 */
export function adviceFor(prices: Money[]): Advice {
  const s = priceStats(prices);
  if (s.isLowest) return 'lowest';
  if (s.weekPct < 0) return 'dropping';
  const last30 = prices.slice(-30);
  const average = last30.reduce((a, b) => a + b, 0) / Math.max(1, last30.length);
  return s.now < average ? 'good' : 'wait';
}

export type TopView = {
  id: string;
  name: string;
  price: string;
  pill: string;
  pillLabel: string;
  direction: Direction;
  advice: string;
  /** Beemy suggests buying now (lowest or a good time). */
  suggestBuy: boolean;
  bars: Bar[];
  barsLabel: string;
};

export function topView(item: PriceWatchItem, lang: Lang, t: T): TopView {
  const s = priceStats(item.prices);
  const advice = adviceFor(item.prices);
  return {
    id: item.id,
    name: item.name[lang],
    price: formatMoney(s.now),
    pill: signedPct(s.changePct, lang),
    pillLabel: t('watch.pillLabel', { change: spokenPct(s.changePct, t) }),
    direction: direction(s.changePct),
    advice: t(`watch.advice.${advice}`),
    suggestBuy: advice === 'lowest' || advice === 'good',
    bars: bars(item.prices),
    barsLabel: t('watch.barsLabel', { from: formatMoney(s.first), to: formatMoney(s.now), lowest: formatMoney(s.lowest) }),
  };
}

export type RowView = { id: string; name: string; detail: string; price: string; direction: Direction; soldOut: boolean; a11y: string };

export function rowView(item: PriceWatchItem, lang: Lang, t: T): RowView {
  const s = priceStats(item.prices);
  const change = !item.available
    ? t('watch.soldOut')
    : s.weekPct === 0
      ? t('watch.same')
      : t('watch.week', { pct: signedPct(s.weekPct, lang) });
  const spoken = !item.available ? t('watch.soldOut') : t('watch.spoken.week', { change: spokenPct(s.weekPct, t) });
  return {
    id: item.id,
    name: item.name[lang],
    detail: item.source ? `${item.source} · ${change}` : change,
    price: formatMoney(s.now),
    direction: item.available ? direction(s.weekPct) : 'same',
    soldOut: !item.available,
    a11y: [item.name[lang], formatMoney(s.now), item.source, spoken].filter(Boolean).join(', '),
  };
}

/** The rules from 15 that alerts listen to (ids from Melike's rule list). */
export type AlertRules = { priceDropOn: boolean; dropPct: number; quietOn: boolean; quietFrom: number; quietTo: number };

export const DEFAULT_ALERT_RULES: AlertRules = { priceDropOn: true, dropPct: 10, quietOn: true, quietFrom: 23, quietTo: 8 };

export type Alert =
  /** Tell the user now. */
  | { kind: 'now' }
  /** The drop is big enough, but it is quiet hours: tell at `at` (hour). */
  | { kind: 'held'; at: number }
  /** Not a big enough drop yet. */
  | { kind: 'none' }
  /** The price rule on 15 is off. */
  | { kind: 'off' };

export function isQuiet(hour: number, rules: AlertRules): boolean {
  if (!rules.quietOn) return false;
  return rules.quietFrom > rules.quietTo ? hour >= rules.quietFrom || hour < rules.quietTo : hour >= rules.quietFrom && hour < rules.quietTo;
}

/** Whether Beemy tells the user about this item now. A price alert is never urgent. */
export function alertFor(item: PriceWatchItem, rules: AlertRules, now: Date): Alert {
  if (!rules.priceDropOn) return { kind: 'off' };
  const s = priceStats(item.prices);
  if (!item.available || -s.changePct < rules.dropPct) return { kind: 'none' };
  return isQuiet(now.getHours(), rules) ? { kind: 'held', at: rules.quietTo } : { kind: 'now' };
}

/** The line under the title: what Beemy does about alerts right now. */
export function alertLine(items: PriceWatchItem[], rules: AlertRules, now: Date, lang: Lang, t: T): string {
  if (!rules.priceDropOn) return t('watch.alertsOff');
  const held = items.map((i) => alertFor(i, rules, now)).find((a) => a.kind === 'held');
  // Same hour format as the rules on 15: 08:00 in English, 08.00 in Turkish.
  if (held && held.kind === 'held') return t('watch.alertsHeld', { at: `${String(held.at).padStart(2, '0')}${lang === 'tr' ? '.' : ':'}00` });
  return t('watch.subtitle');
}

export function titleFor(n: number, t: T): string {
  return n === 1 ? t('watch.title.one') : t('watch.title.many', { n });
}
