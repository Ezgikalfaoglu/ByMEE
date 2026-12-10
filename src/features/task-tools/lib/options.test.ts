import { configureExecutor, readLog, readProposal, resetExecutor, resetLog } from '@/execution';
import type { AuthorityRule } from '@/features/authority/types';
import { readAction } from '@/features/authority/data/actions.mock';
import { translate } from '@/i18n';
import { sim } from '@/sim';
import { chooseOption, demoTask, readOptions, resetOptionsMock, setOptionsTask } from '../data/options.mock';
import { recommendationsView, titleFor } from './options';

const now = new Date('2026-12-07T10:00:00+03:00');
const tEn = (key: string, vars?: Record<string, string | number>) => translate('en', key, vars);
const tTr = (key: string, vars?: Record<string, string | number>) => translate('tr', key, vars);

const rule = (patch: Partial<AuthorityRule> = {}): AuthorityRule => ({
  id: 'rule-1',
  taskId: 'demo',
  limitPerAction: 5000,
  autoBook: true,
  shareContact: false,
  shareRecipients: [],
  payWithSavedCard: false,
  validFor: 'task',
  expiresAt: null,
  ...patch,
});

beforeEach(() => {
  resetOptionsMock();
  resetExecutor();
  resetLog();
  configureExecutor({ condition: 'B', now: () => now, getRule: () => rule() });
});

describe('24 Recommendations view (BM-043)', () => {
  it('the sample task: Lara Kervan is the best match; Sealife next; Rixos over budget in red', () => {
    const { task, comparison } = readOptions('demo', 'en');
    const view = recommendationsView(comparison, task, tEn);
    expect(view.best).toMatchObject({
      name: 'Lara Kervan Otel',
      facts: 'Sea view · Free cancellation · 4.6 ★',
      chips: ['Near the sea', 'Under budget', 'Quiet'],
      price: '₺8.450',
    });
    expect(view.best!.matchLabel).toMatch(/^Best match · \d+%$/);
    expect(view.others.map((o) => [o.name, o.price, o.overBudget])).toEqual([
      ['Sealife Resort', '₺9.120', false],
      ['Rixos Park', '₺11.800', true],
    ]);
    expect(view.others[0].detail).toMatch(/^Pool · 4\.4 ★ · \d+% match$/);
    expect(view.others[1].detail).toMatch(/^All inclusive · over budget · \d+%$/);
  });

  it('the title counts only options that keep every hard rule', () => {
    const { comparison } = readOptions('demo', 'en');
    expect(titleFor(comparison, tEn)).toBe('2 hotels fit');
    expect(titleFor(comparison, tTr)).toBe('2 otel uygun');
    const one = { ...comparison, options: comparison.options.map((o) => ({ ...o, fits: o.name === 'Sealife Resort' })) };
    expect(titleFor(one, tEn)).toBe('1 hotel fits');
    expect(titleFor({ ...comparison, options: [] }, tEn)).toBe('No hotels fit');
  });

  it('writes the whole card in Turkish', () => {
    const { task, comparison } = readOptions('demo', 'tr');
    const view = recommendationsView(comparison, task, tTr);
    expect(view.best).toMatchObject({ facts: 'Deniz manzarası · Ücretsiz iptal · 4.6 ★', chips: ['Denize yakın', 'Bütçe içinde', 'Sakin'] });
    expect(view.best!.matchLabel).toMatch(/^En iyi eşleşme · %\d+$/);
    expect(view.others[1].detail).toMatch(/bütçe üstü/);
  });

  it('nothing fits: no best match, every option still listed', () => {
    const task = { ...demoTask('en'), hardConstraints: [{ id: 'hc', field: 'total_price', operator: 'lte' as const, value: 5000, label: 'Max ₺5.000' }] };
    setOptionsTask({ ...task, id: 'tight', title: 'Antalya hotel' });
    // A registered task is searched in the simulator.
    sim.reset(3);
    const { comparison } = readOptions('tight', 'en');
    const view = recommendationsView(comparison, task, tEn);
    expect(comparison.kind).toBe('hotel');
    expect(view.others.length + (view.best ? 1 : 0)).toBe(sim.world().hotels.length);
  });

  it('a registered task without anything to search in the simulator gives an empty list', () => {
    setOptionsTask({ ...demoTask('en'), id: 'table', title: 'Table for four', goal: 'Find a table for four in Kadıköy' });
    const { comparison } = readOptions('table', 'en');
    expect(comparison.options).toEqual([]);
    expect(recommendationsView(comparison, demoTask('en'), tEn)).toMatchObject({ title: 'No hotels fit', best: null, others: [] });
  });
});

describe('"Choose" goes through the executor (BM-043 + BM-029)', () => {
  it('over the user’s limit: needs approval on 36, with the request registered for the sheet', async () => {
    const result = readOptions('demo', 'en');
    const best = result.comparison.options[0];
    const { data } = await chooseOption(result, best, 'en');
    expect(data.kind).toBe('approve');
    if (data.kind !== 'approve') return;
    expect(data.screen).toBe('approve');
    expect(readProposal(data.actionId)?.action).toMatchObject({ type: 'book', amount: 8450, recipient: 'Lara Kervan Otel' });
    expect(readAction(data.actionId)).toMatchObject({ kind: 'book', to: 'Lara Kervan Otel', summary: 'Lara Kervan Otel · 3 nights' });
  });

  it('within the user’s authority (Condition B): done without asking', async () => {
    configureExecutor({ getRule: () => rule({ limitPerAction: 9000 }) });
    const result = readOptions('demo', 'en');
    const { data } = await chooseOption(result, result.comparison.options[0], 'en');
    expect(data.kind).toBe('done');
  });

  it('choosing the same hotel again never books twice', async () => {
    configureExecutor({ getRule: () => rule({ limitPerAction: 9000 }) });
    const result = readOptions('demo', 'en');
    const first = await chooseOption(result, result.comparison.options[0], 'en');
    const second = await chooseOption(result, result.comparison.options[0], 'en');
    expect(second.data).toEqual(first.data);
    expect(readLog().filter((e) => e.actionId === first.data.actionId)).toHaveLength(1);
  });

  it('Condition A asks before every action, even under the limit', async () => {
    configureExecutor({ condition: 'A', getRule: () => rule({ limitPerAction: 9000 }) });
    const result = readOptions('demo', 'en');
    const { data } = await chooseOption(result, result.comparison.options[0], 'en');
    expect(data.kind).toBe('approve');
  });
});
