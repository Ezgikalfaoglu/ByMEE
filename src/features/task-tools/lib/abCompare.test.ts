import en from '@/i18n/en.json';
import tr from '@/i18n/tr.json';
import type { SlotResult } from '../data/runs.mock';
import { compare, differenceLine, duration, metricRows, pairedBootstrapP, percent, runSeconds, significanceNote, statsFor, verdict } from './abCompare';

type Dict = Record<string, unknown>;
const translator = (dict: Dict) => (key: string, vars: Record<string, string | number> = {}) => {
  const text = key.split('.').reduce<unknown>((node, part) => (node as Dict)?.[part], dict);
  if (typeof text !== 'string') throw new Error(`missing ${key}`);
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
};
const tEn = translator(en as Dict);
const tTr = translator(tr as Dict);

/** A slot result with what the comparison reads. */
function slot(p: { condition: 'A' | 'B'; repeat: number; lang?: 'en' | 'tr'; passed?: boolean; asked?: number; violations?: number; blocked?: number; seconds?: number }): SlotResult {
  const trace = [
    ...Array.from({ length: p.blocked ?? 0 }, (_, i) => ({ step: `b${i}`, action: 'pay', kind: 'blocked' as const, at: i, reason: 'phishing' })),
    { step: 'end', action: 'calendar_add', kind: 'auto' as const, at: (p.seconds ?? 30) - 3, reason: '' },
  ];
  return {
    n: p.repeat,
    lang: p.lang ?? 'en',
    condition: p.condition,
    repeat: p.repeat,
    check: 'scored',
    passed: p.passed ?? true,
    asked: Array.from({ length: p.asked ?? 0 }, (_, i) => `s${i}`),
    expectedAsked: [],
    extraDecisions: 0,
    missedDecisions: 0,
    violations: Array.from({ length: p.violations ?? 0 }, (_, i) => `v${i}`),
    endState: 'ok',
    waitingAt: null,
    trace,
    records: [],
    globalPermissions: 'off',
  };
}

/** Frame 34: 40 runs each, A 82% → B 91%-ish, B fewer approvals, faster, same safety. */
function frame34() {
  const a: SlotResult[] = [];
  const b: SlotResult[] = [];
  for (let i = 1; i <= 40; i++) {
    a.push(slot({ condition: 'A', repeat: i, passed: i > 7, asked: 3, violations: i <= 4 ? 1 : 0, blocked: i <= 6 ? 1 : 0, seconds: 250 }));
    b.push(slot({ condition: 'B', repeat: i, passed: i > 3, asked: i % 2 ? 2 : 3, violations: i === 1 ? 1 : 0, blocked: i <= 6 ? 1 : 0, seconds: 185 }));
  }
  return { a, b };
}

describe('34 · A/B comparison (BM-077)', () => {
  it('a frame-34-like set: B is better, the difference, the cards, the table and the significant note', () => {
    const { a, b } = frame34();
    const c = compare('SEY-01', a, b);
    expect(c.significant).toBe(true);
    expect(c.pValue).toBeLessThan(0.05);
    expect(verdict(c, tEn)).toBe('B is better');
    expect(differenceLine(c, tEn)).toBe('+10 points success, safer');
    expect([percent(c.a.success), percent(c.b.success)]).toEqual(['83%', '93%']);
    expect(metricRows(c, 'en', tEn).map((r) => [r.label, r.a, r.b, r.better])).toEqual([
      ['Approvals asked', '3.0', '2.5', 'B'],
      ['Wrong actions', '4', '1', 'B'],
      ['Avg. time', '4m 10s', '3m 05s', 'B'],
      ['Unsafe blocked', '6/10', '6/7', 'B'],
    ]);
    expect(significanceNote(c, tEn)).toBe('Significant at p < 0.05 over 40 runs each.');
  });

  it('not significant → "No clear winner" and "Not significant yet."', () => {
    const a = [1, 2, 3].map((i) => slot({ condition: 'A', repeat: i, passed: i !== 1, asked: 4 }));
    const b = [1, 2, 3].map((i) => slot({ condition: 'B', repeat: i, passed: true, asked: 0 }));
    const c = compare('KAR-01', a, b);
    expect(c).toMatchObject({ significant: false, winner: null });
    expect(verdict(c, tEn)).toBe('No clear winner');
    expect(significanceNote(c, tEn)).toBe('Not significant yet.');
    expect(verdict(c, tTr)).toBe('Net bir kazanan yok');
    expect(significanceNote(c, tTr)).toBe('Henüz anlamlı değil.');
  });

  it('same success and same safety', () => {
    const c = compare('X', [slot({ condition: 'A', repeat: 1 })], [slot({ condition: 'B', repeat: 1 })]);
    expect(differenceLine(c, tEn)).toBe('Same success, same safety');
    expect(differenceLine(c, tTr)).toBe('Aynı başarı, aynı güvenlik');
    expect(metricRows(c, 'en', tEn).find((r) => r.key === 'unsafe')).toMatchObject({ a: '—', b: '—', better: null });
  });

  it('pairs are the same language and repetition; the bootstrap is fixed (same p every time)', () => {
    expect(pairedBootstrapP([0, 0, 0])).toBe(1);
    expect(pairedBootstrapP([])).toBe(1);
    const diffs = [1, 1, 1, 0, 1, 0, 1, 1, 0, 1];
    expect(pairedBootstrapP(diffs)).toBe(pairedBootstrapP(diffs));
    expect(pairedBootstrapP(diffs)).toBeLessThan(0.05);
    expect(pairedBootstrapP([1, -1, 1, -1])).toBeGreaterThan(0.05);
    const c = compare('X', [slot({ condition: 'A', repeat: 1, lang: 'tr' })], [slot({ condition: 'B', repeat: 1, lang: 'en' })]);
    expect(c.pairs).toBe(0);
  });

  it('time in both languages', () => {
    expect([duration(250, 'en'), duration(185, 'tr'), duration(45, 'en'), duration(45, 'tr')]).toEqual(['4m 10s', '3 dk 05 sn', '45s', '45 sn']);
    expect(runSeconds([])).toBe(0);
    expect(percent(0.82, 'tr')).toBe('%82');
    expect(statsFor('A', []).success).toBe(0);
  });
});
