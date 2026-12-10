import en from '@/i18n/en.json';
import tr from '@/i18n/tr.json';
import { buildComparison, rankOptions } from '@/tools/compare';
import { demoHotels, demoTask, readOptions } from '../data/options.mock';
import { compareNote, compareView, joinNames, shortName } from './compare';

type Dict = Record<string, unknown>;
const translator = (dict: Dict) => (key: string, vars: Record<string, string | number> = {}) => {
  const text = key.split('.').reduce<unknown>((node, part) => (node as Dict)?.[part], dict);
  if (typeof text !== 'string') throw new Error(`missing ${key}`);
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
};
const tEn = translator(en as Dict);
const tTr = translator(tr as Dict);

describe('25 · Comparison table view (BM-044)', () => {
  it('one column per option, best match first and highlighted', () => {
    const view = compareView(readOptions('demo', 'en').comparison, tEn);
    expect(view.columns.map((c) => c.short)).toEqual(['Kervan', 'Sealife', 'Rixos']);
    expect(view.columns.map((c) => c.best)).toEqual([true, false, false]);
    expect(view.best?.name).toBe('Lara Kervan Otel');
  });

  it('has the six rows of frame 25 with the demo values', () => {
    const view = compareView(readOptions('demo', 'en').comparison, tEn);
    expect(view.rows.map((r) => r.label)).toEqual(['Price', 'Sea view', 'Rating', 'Free cancel', 'To beach', 'Match']);
    const row = (field: string) => view.rows.find((r) => r.field === field)!.cells.map((c) => c.text);
    expect(row('price')).toEqual(['₺8.450', '₺9.120', '₺11.800']);
    expect(row('rating')).toEqual(['4.6', '4.4', '4.7']);
    expect(row('free_cancel')).toEqual(['Yes', 'No', 'Yes']);
    expect(row('beach_minutes')).toEqual(['2 min', '8 min', '1 min']);
    expect(row('match')[0]).toMatch(/^\d+%$/);
  });

  it('marks values that break a rule in red: over budget and a missing wish', () => {
    const view = compareView(readOptions('demo', 'en').comparison, tEn);
    const bad = (field: string) => view.rows.find((r) => r.field === field)!.cells.map((c) => c.bad);
    expect(bad('price')).toEqual([false, false, true]);
    expect(bad('free_cancel')).toEqual([false, true, false]);
  });

  it('the note says why the best match wins and which option is over budget', () => {
    const { comparison } = readOptions('demo', 'en');
    expect(compareNote(comparison, tEn)).toBe(`Kervan wins on ${comparison.wins} of 6. Rixos is over your budget.`);
    expect(compareNote(readOptions('demo', 'tr').comparison, tTr)).toBe(
      `Kervan, 6 kriterin ${comparison.wins} tanesinde önde. Rixos bütçeni aşıyor.`,
    );
  });

  it('a row reads as one sentence for screen readers', () => {
    const view = compareView(readOptions('demo', 'en').comparison, tEn);
    expect(view.rows[0].a11y).toBe('Price: Kervan ₺8.450; Sealife ₺9.120; Rixos ₺11.800, not good');
  });

  it('nothing fits: no best column, no choose, the note says so', () => {
    const task = { ...demoTask('en'), hardConstraints: [{ id: 'hc', field: 'total_price', operator: 'lte' as const, value: 1000, label: 'Max ₺1.000' }] };
    const view = compareView(buildComparison(rankOptions(demoHotels, task), 'en'), tEn);
    expect(view.best).toBeNull();
    expect(view.columns.every((c) => !c.best)).toBe(true);
    expect(view.note).toBe('None of these keeps all your rules. Kervan, Sealife and Rixos are over your budget.');
  });

  it('sold out options are named', () => {
    const hotels = demoHotels.map((h) => (h.id === 'hotel-sealife' ? { ...h, available: false } : h));
    const view = compareView(buildComparison(rankOptions(hotels, demoTask('en')), 'en'), tEn);
    expect(view.note).toMatch(/Sealife is sold out\.$/);
  });

  it('short names and lists', () => {
    expect(shortName({ name: 'Blue Bay Hotel' })).toBe('Blue');
    expect(shortName({ name: 'Blue Bay Hotel', short: 'Blue Bay' })).toBe('Blue Bay');
    expect(joinNames(['A'], tEn)).toBe('A');
    expect(joinNames(['A', 'B', 'C'], tTr)).toBe('A, B ve C');
  });
});
