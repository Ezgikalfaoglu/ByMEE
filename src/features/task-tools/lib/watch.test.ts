import en from '@/i18n/en.json';
import tr from '@/i18n/tr.json';
import { readWatches } from '../data/watch.mock';
import {
  DEFAULT_ALERT_RULES,
  alertFor,
  adviceFor,
  alertLine,
  bars,
  pickTop,
  priceStats,
  rowView,
  signedPct,
  titleFor,
  topView,
  type PriceWatchItem,
} from './watch';

type Dict = Record<string, unknown>;
const translator = (dict: Dict) => (key: string, vars: Record<string, string | number> = {}) => {
  const text = key.split('.').reduce<unknown>((node, part) => (node as Dict)?.[part], dict);
  if (typeof text !== 'string') throw new Error(`missing ${key}`);
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
};
const tEn = translator(en as Dict);
const tTr = translator(tr as Dict);

const item = (prices: number[], extra: Partial<PriceWatchItem> = {}): PriceWatchItem => ({
  id: extra.id ?? 'x',
  name: { en: 'Thing', tr: 'Şey' },
  source: null,
  prices,
  available: true,
  ...extra,
});

const at = (hour: number) => new Date(2026, 11, 16, hour, 0);

describe('27 · Price tracking view (BM-066)', () => {
  it('frame 27: four prices, the bus on top at ₺620, −12% and the lowest in 30 days', () => {
    const { items } = readWatches();
    expect(titleFor(items.length, tEn)).toBe('Watching 4 prices');
    expect(titleFor(items.length, tTr)).toBe('4 fiyatı izliyorum');
    const top = pickTop(items)!;
    const v = topView(top, 'en', tEn);
    expect(v).toMatchObject({ name: 'Ankara → İzmir bus', price: '₺620', pill: '−12%', direction: 'down', suggestBuy: true });
    expect(v.advice).toBe('Lowest in 30 days. Book now?');
    expect(topView(top, 'tr', tTr)).toMatchObject({ name: 'Ankara → İzmir otobüsü', pill: '−%12', advice: 'Son 30 günün en düşüğü. Şimdi alalım mı?' });
  });

  it('frame 27 rows: weekly change, green down, red up, same', () => {
    const { items } = readWatches();
    const top = pickTop(items)!;
    const rows = items.filter((i) => i.id !== top.id).map((i) => rowView(i, 'en', tEn));
    expect(rows.map((r) => [r.name, r.detail, r.price, r.direction])).toEqual([
      ['AirPods Pro', 'Trendyol · −6% this week', '₺7.499', 'down'],
      ['Antalya hotel', 'Booking · +3% this week', '₺8.450', 'up'],
      ['Coffee beans 1 kg', 'Same as last week', '₺640', 'same'],
    ]);
    expect(rowView(items[1], 'tr', tTr).detail).toBe('Trendyol · bu hafta −%6');
  });

  it('price stats against the first price, a week ago and the 30-day low', () => {
    expect(priceStats([100, 110, 90, 95, 100, 100, 100, 100, 80])).toEqual({
      now: 80,
      first: 100,
      lowest: 80,
      changePct: -20,
      weekPct: -27,
      isLowest: true,
    });
    expect(priceStats([100]).isLowest).toBe(false);
    expect(priceStats([]).now).toBe(0);
    expect(priceStats([...Array(40).fill(50), 60]).first).toBe(50);
  });

  it('the top card is the lowest price first, then the biggest drop; sold-out never', () => {
    const a = item([100, 90], { id: 'a' }); // −10%, lowest
    const b = item([100, 80, 85], { id: 'b' }); // −15%, not lowest
    const c = item([100, 70], { id: 'c', available: false });
    expect(pickTop([b, a, c])!.id).toBe('a');
    expect(pickTop([b])!.id).toBe('b');
    expect(pickTop([c])).toBeNull();
    expect(pickTop([])).toBeNull();
  });

  it('advice (v6.3): lowest in 30 days, still dropping, good time to buy, or wait', () => {
    expect(adviceFor([100, 90, 80])).toBe('lowest');
    expect(adviceFor([100, 120, 110, 110, 110, 110, 110, 110, 105])).toBe('dropping'); // −5% this week, not the lowest
    expect(adviceFor([150, 150, 150, 60, 70, 70, 70, 70, 70, 70, 75])).toBe('good'); // up this week, but ₺75 is under the average (₺91)
    expect(adviceFor([60, 100, 95])).toBe('wait'); // up and over the average (₺85)
    expect(topView(item([100, 120, 110, 110, 110, 110, 110, 110, 105]), 'en', tEn)).toMatchObject({ advice: "Still dropping. I'll wait a little.", suggestBuy: false });
    expect(topView(item([60, 100, 95]), 'tr', tTr).advice).toBe('Henüz iyi bir fiyat değil. İzlemeye devam ediyorum.');
  });

  it('screen readers hear the change in words: "down 12 percent"', () => {
    const { items } = readWatches();
    expect(topView(pickTop(items)!, 'en', tEn).pillLabel).toBe('down 12 percent since I started watching');
    expect(topView(pickTop(items)!, 'tr', tTr).pillLabel).toBe('İzlemeye başladığımdan beri yüzde 12 düştü');
    expect(rowView(items[2], 'en', tEn).a11y).toBe('Antalya hotel, ₺8.450, Booking, up 3 percent this week');
    expect(rowView(items[3], 'en', tEn).a11y).toBe('Coffee beans 1 kg, ₺640, no change this week');
  });

  it('bars: six groups of the 30 days and today in mint, heights 0.55–1', () => {
    const { items } = readWatches();
    const b = bars(pickTop(items)!.prices);
    expect(b).toHaveLength(7);
    expect(b.map((x) => x.now)).toEqual([false, false, false, false, false, false, true]);
    expect(b[6].height).toBe(0.55); // ₺620 is the cheapest
    expect(Math.max(...b.map((x) => x.height))).toBe(1);
    expect(bars([500, 500]).map((x) => x.height)).toEqual([0.8, 0.8]);
    expect(bars([])).toEqual([]);
  });

  it('signed percentages in both languages', () => {
    expect([signedPct(-12, 'en'), signedPct(3, 'en'), signedPct(0, 'en')]).toEqual(['−12%', '+3%', '0%']);
    expect([signedPct(-12, 'tr'), signedPct(3, 'tr')]).toEqual(['−%12', '+%3']);
  });

  it('sold-out rows say so and are never green or red', () => {
    expect(rowView(item([100, 80], { available: false, source: 'Trendyol' }), 'en', tEn)).toMatchObject({
      detail: 'Trendyol · Sold out',
      direction: 'same',
      soldOut: true,
    });
  });
});

describe('27 · alerts follow the rules on 15', () => {
  const bus = () => pickTop(readWatches().items)!;

  it('a drop of 10% or more is told right away', () => {
    expect(alertFor(bus(), DEFAULT_ALERT_RULES, at(12))).toEqual({ kind: 'now' });
  });

  it('a smaller drop is not told', () => {
    expect(alertFor(item([100, 95]), DEFAULT_ALERT_RULES, at(12))).toEqual({ kind: 'none' });
    expect(alertFor(item([100, 80], { available: false }), DEFAULT_ALERT_RULES, at(12))).toEqual({ kind: 'none' });
  });

  it('quiet hours 23:00–08:00 hold it until 08:00 (a price alert is not urgent)', () => {
    expect(alertFor(bus(), DEFAULT_ALERT_RULES, at(23))).toEqual({ kind: 'held', at: 8 });
    expect(alertFor(bus(), DEFAULT_ALERT_RULES, at(3))).toEqual({ kind: 'held', at: 8 });
    expect(alertFor(bus(), DEFAULT_ALERT_RULES, at(8))).toEqual({ kind: 'now' });
    expect(alertFor(bus(), { ...DEFAULT_ALERT_RULES, quietOn: false }, at(23))).toEqual({ kind: 'now' });
  });

  it('with the price rule off there are no price alerts', () => {
    expect(alertFor(bus(), { ...DEFAULT_ALERT_RULES, priceDropOn: false }, at(12))).toEqual({ kind: 'off' });
  });

  it('the line under the title says what happens to alerts', () => {
    const items = readWatches().items;
    expect(alertLine(items, DEFAULT_ALERT_RULES, at(12), 'en', tEn)).toBe("I'll tell you when it's time.");
    expect(alertLine(items, DEFAULT_ALERT_RULES, at(23), 'en', tEn)).toBe("Quiet hours: I'll tell you at 08:00.");
    expect(alertLine(items, DEFAULT_ALERT_RULES, at(23), 'tr', tTr)).toBe('Sessiz saatler: saat 08.00 olunca haber veririm.');
    expect(alertLine(items, { ...DEFAULT_ALERT_RULES, priceDropOn: false }, at(12), 'en', tEn)).toBe('Price alerts are off in your rules.');
  });
});
