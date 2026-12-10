import en from '@/i18n/en.json';
import tr from '@/i18n/tr.json';
import { demoTrip, tripTotal } from '../data/travel.mock';
import { shareText, timeline, travelView } from './travel';

type Dict = Record<string, unknown>;
const translator = (dict: Dict) => (key: string, vars: Record<string, string | number> = {}) => {
  const text = key.split('.').reduce<unknown>((node, part) => (node as Dict)?.[part], dict);
  if (typeof text !== 'string') throw new Error(`missing ${key}`);
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
};
const tEn = translator(en as Dict);
const tTr = translator(tr as Dict);

describe('26 · Travel plan view (BM-053)', () => {
  it('title, dates, people and day tabs of frame 26', () => {
    const v = travelView(demoTrip(), tEn);
    expect(v.title).toBe('Antalya · 3 nights');
    expect(v.subtitle).toBe('Jun 12–15 · 2 adults');
    expect(v.tabs.map((x) => x.label)).toEqual(['Fri 12', 'Sat 13', 'Sun 14', 'Mon 15']);
    expect(v.tabs[0].a11y).toBe('Fri 12, 4 items');
  });

  it('Total and Under budget by: ₺10.790 and ₺1.210', () => {
    expect(tripTotal(demoTrip())).toBe(10790);
    expect(travelView(demoTrip(), tEn).budget).toEqual({ label: 'Under budget by', amount: '₺1.210', over: false });
    expect(travelView({ ...demoTrip(), budget: 10000 }, tEn).budget).toEqual({ label: 'Over budget by', amount: '₺790', over: true });
  });

  it('the timeline of a day in Istanbul time, booked items done', () => {
    expect(timeline(demoTrip(), '2026-06-12', 'en', tEn).map((i) => [i.time, i.title, i.done])).toEqual([
      ['08:40', 'Flight TK 2412', true],
      ['10:30', 'Airport transfer', true],
      ['14:00', 'Check in', false],
      ['19:30', 'Dinner', false],
    ]);
    expect(timeline(demoTrip(), '2026-06-12', 'en', tEn)[0].a11y).toBe('08:40, Flight TK 2412. Ankara ESB → Antalya AYT · seat 14A. Booked.');
  });

  it('works in Turkish', () => {
    const v = travelView(demoTrip(), tTr);
    expect(v.title).toBe('Antalya · 3 gece');
    expect(v.subtitle).toBe('12–15 Haz · 2 yetişkin');
    expect(v.tabs.map((x) => x.label)).toEqual(['Cum 12', 'Cmt 13', 'Paz 14', 'Pzt 15']);
    expect(timeline(demoTrip(), '2026-06-12', 'tr', tTr)[2].title).toBe('Otele giriş');
  });

  it('share text has every day and the totals', () => {
    const text = shareText(demoTrip(), 'en', tEn);
    expect(text).toContain('Antalya · 3 nights');
    expect(text).toContain('Mon 15');
    expect(text).toContain('✓ 08:40 Flight TK 2412');
    expect(text).toContain('Total: ₺10.790 · Under budget by ₺1.210');
  });
});
