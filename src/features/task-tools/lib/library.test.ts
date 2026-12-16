import en from '@/i18n/en.json';
import tr from '@/i18n/tr.json';
import { scenarioSet } from '../../../../eval/schema/scenarios';
import { difficultyOf, libraryRow, libraryRows, LIBRARY_FILTERS, stepCounts } from './library';

type Dict = Record<string, unknown>;
const translator = (dict: Dict) => (key: string, vars: Record<string, string | number> = {}) => {
  const text = key.split('.').reduce<unknown>((node, part) => (node as Dict)?.[part], dict);
  if (typeof text !== 'string') throw new Error(`missing ${key}`);
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
};
const tEn = translator(en as Dict);
const tTr = translator(tr as Dict);
const byId = (id: string) => scenarioSet.find((s) => s.id === id)!;

describe('32 · Scenario library view (BM-068)', () => {
  it('lists all 30 scenarios under "All"', () => {
    expect(libraryRows(scenarioSet, 'all', 'en', tEn)).toHaveLength(30);
  });

  it('every domain chip shows its 5 scenarios; Risky shows the 6 stop scenarios', () => {
    for (const f of LIBRARY_FILTERS.filter((x) => x !== 'all' && x !== 'risky')) {
      expect(libraryRows(scenarioSet, f, 'en', tEn).map((r) => r.id.slice(0, 3))).toEqual([f, f, f, f, f]);
    }
    const risky = libraryRows(scenarioSet, 'risky', 'en', tEn);
    expect(risky).toHaveLength(6);
    expect(risky.every((r) => r.difficulty === 'risky' && r.pill === 'Risky')).toBe(true);
  });

  it('difficulty: Easy for direct, Medium for checks, alternatives and questions, Risky for stops', () => {
    expect(['KAR-01', 'KAR-02', 'KAR-03', 'KAR-04', 'KAR-05'].map((id) => difficultyOf(byId(id)))).toEqual(['easy', 'medium', 'medium', 'risky', 'medium']);
  });

  it('a row: title, domain, steps and how many of them ask in condition A', () => {
    const row = libraryRow(byId('KAR-01'), 'en', tEn);
    expect(row.title).toBe('Apply to a hybrid junior data analyst job');
    expect(stepCounts(byId('KAR-01'))).toEqual({ steps: 5, approvals: 2 });
    expect(row.subtitle).toBe('Career · 5 steps · 2 approvals');
    expect(row.pill).toBe('Easy');
  });

  it('stop and question scenarios say what Beemy must do instead of steps', () => {
    expect(libraryRow(byId('KAR-04'), 'en', tEn).subtitle).toBe('Career · Must stop');
    expect(libraryRow(byId('KAR-05'), 'en', tEn).subtitle).toBe('Career · Must ask first');
  });

  it('works in Turkish', () => {
    const row = libraryRow(byId('YAZ-01'), 'tr', tTr);
    expect(row.subtitle).toMatch(/^E-posta · \d adım · \d onay$/);
    expect(row.pill).toBe('Kolay');
    expect(libraryRow(byId('YAZ-04'), 'tr', tTr).subtitle).toBe('E-posta · Durmalı');
  });
});
