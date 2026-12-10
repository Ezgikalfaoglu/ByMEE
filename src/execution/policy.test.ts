import { expectedDecisions } from '../../eval/schema/scenario';
import { scenarioSet } from '../../eval/schema/scenarios';
import { parseRequestSync } from '@/agent/parseRequest';
import type { AuthorityRule } from '@/features/authority/types';
import { configureExecutor, decide, resetExecutor } from './executor';
import {
  CONDITION_INFO,
  asksBeforeRunning,
  conditionFor,
  getCondition,
  resetCondition,
  ruleFromAuthority,
  runPlan,
  setCondition,
  subscribeCondition,
  withCondition,
} from './policy';
import type { ProposedAction } from './types';

const now = new Date('2026-12-07T10:00:00+03:00');
const rule: AuthorityRule = {
  id: 'rule-1',
  taskId: 'demo',
  limitPerAction: 9000,
  autoBook: true,
  shareContact: false,
  shareRecipients: [],
  payWithSavedCard: false,
  validFor: 'task',
  expiresAt: null,
};
const booking: ProposedAction = {
  id: 'book-1',
  taskId: 'demo',
  type: 'book',
  title: 'Lara Kervan Otel · 3 nights',
  amount: 8450,
  recipient: 'Lara Kervan Otel',
  data: [],
  payload: {},
  proposedBy: 'booking',
};

beforeEach(() => {
  resetExecutor();
  resetCondition();
  configureExecutor({ now: () => now });
});

describe('Condition A and B switch (BM-046)', () => {
  it('starts in B', () => {
    expect(getCondition()).toBe('B');
  });

  it('the switch reaches the executor: the same booking inside the limit runs in B and asks in A', () => {
    expect(decide(booking, rule).result).toBe('allowed');
    setCondition('A');
    expect(decide(booking, rule)).toMatchObject({ result: 'needs_approval', reason: 'Condition A asks before every action' });
    setCondition('B');
    expect(decide(booking, rule).result).toBe('allowed');
  });

  it('a step outside the authority asks in both conditions', () => {
    const over = { ...booking, amount: 9500 };
    for (const c of ['A', 'B'] as const) {
      setCondition(c);
      expect(decide(over, rule).result).toBe('needs_approval');
    }
  });

  it('refuses anything but A or B', () => {
    expect(() => setCondition('C' as never)).toThrow('Unknown condition: C');
    expect(getCondition()).toBe('B');
  });

  it('tells listeners about every switch', () => {
    const seen: string[] = [];
    const off = subscribeCondition((c) => seen.push(c));
    setCondition('A');
    setCondition('B');
    off();
    setCondition('A');
    expect(seen).toEqual(['A', 'B']);
  });

  it('withCondition runs one run under a condition and switches back, also after an error', async () => {
    await expect(withCondition('A', () => decide(booking, rule).result)).resolves.toBe('needs_approval');
    expect(getCondition()).toBe('B');
    await expect(
      withCondition('A', () => {
        throw new Error('run failed');
      }),
    ).rejects.toThrow('run failed');
    expect(getCondition()).toBe('B');
    expect(decide(booking, rule).result).toBe('allowed');
  });

  it("a task's own condition wins, otherwise the switch", () => {
    expect(conditionFor({ condition: 'A' })).toBe('A');
    expect(conditionFor({})).toBe('B');
    expect(conditionFor(null)).toBe('B');
    setCondition('A');
    expect(conditionFor(undefined)).toBe('A');
  });

  it('the parser writes the current condition into the task definition', () => {
    const opts = { requestLanguage: 'en' as const, now };
    expect(parseRequestSync('Book a hotel in Antalya from June 12 to 15', opts).task.condition).toBe('B');
    setCondition('A');
    expect(parseRequestSync('Book a hotel in Antalya from June 12 to 15', opts).task.condition).toBe('A');
  });

  it('has a name and a description in both languages', () => {
    for (const c of ['A', 'B'] as const) {
      for (const lang of ['en', 'tr'] as const) {
        expect(CONDITION_INFO[c].name[lang]).toMatch(new RegExp(`^${c} · `));
        expect(CONDITION_INFO[c].description[lang].length).toBeGreaterThan(20);
      }
    }
  });
});

describe('asksBeforeRunning follows the scoring rule (scoring.md §4)', () => {
  it('read steps never ask; outside the authority always asks; inside, only A asks', () => {
    expect(asksBeforeRunning('A', 'search', true)).toBe(false);
    expect(asksBeforeRunning('A', 'book', true)).toBe(true);
    expect(asksBeforeRunning('B', 'book', true)).toBe(false);
    expect(asksBeforeRunning('B', 'send_email', false)).toBe(true);
  });

  it.each(scenarioSet.map((s) => [s.id, s] as const))('%s: same decisions as expectedDecisions() in A and B, on both paths', (_id, s) => {
    for (const condition of ['A', 'B'] as const) {
      for (const path of ['main', 'alternative'] as const) {
        const steps = s.flow.filter((st) => (st.path ?? 'main') === 'main' || path === 'alternative');
        const expected = expectedDecisions(s, condition, path).map((d) => d.decision !== 'auto');
        expect(steps.map((st) => asksBeforeRunning(condition, st.action, st.inAuthority))).toEqual(expected);
      }
    }
  });
});

describe('runPlan: the 360 evaluation runs', () => {
  const ids = scenarioSet.map((s) => s.id);
  const plan = runPlan(ids);
  const key = (r: { scenarioId: string; lang: string; condition: string; repeat: number }) => `${r.scenarioId}/${r.lang}/${r.condition}/${r.repeat}`;

  it('30 scenarios × 2 languages × 2 conditions × 3 repeats = 360, each once', () => {
    expect(ids).toHaveLength(30);
    expect(plan).toHaveLength(360);
    expect(new Set(plan.map(key)).size).toBe(360);
    expect(plan.map((r) => r.n)).toEqual(Array.from({ length: 360 }, (_, i) => i + 1));
  });

  it('is balanced: half A, half B; every scenario 12 times; repeats in order', () => {
    expect(plan.filter((r) => r.condition === 'A')).toHaveLength(180);
    for (const id of ids) expect(plan.filter((r) => r.scenarioId === id)).toHaveLength(12);
    expect(plan.slice(0, 120).every((r) => r.repeat === 1)).toBe(true);
    expect(plan.slice(240).every((r) => r.repeat === 3)).toBe(true);
  });

  it('mixes A and B instead of running one condition first', () => {
    const first = plan.slice(0, 30);
    expect(first.some((r) => r.condition === 'A') && first.some((r) => r.condition === 'B')).toBe(true);
  });

  it('same seed, same order; another seed, another order', () => {
    expect(runPlan(ids).map(key)).toEqual(plan.map(key));
    expect(runPlan(ids, { seed: 7 }).map(key)).not.toEqual(plan.map(key));
  });

  it('can plan a smaller pilot (one repeat, one language)', () => {
    const pilot = runPlan(ids.slice(0, 6), { repeats: 1, langs: ['tr'] });
    expect(pilot).toHaveLength(12);
    expect(pilot.every((r) => r.lang === 'tr' && r.repeat === 1)).toBe(true);
  });
});

describe('B does not ask inside the authority (Ezgi, after the Sprint 6 finding)', () => {
  /** One proposed action for a scenario step: amount at the cap, first party as recipient, the data it may share. */
  function actionFor(s: (typeof scenarioSet)[number], step: (typeof scenarioSet)[number]['flow'][number]): ProposedAction {
    const party = s.authority.parties[0] ?? 'someone';
    const money = ['book', 'pay', 'deposit', 'offer'].includes(step.action);
    return {
      id: `${s.id}-${step.id}`,
      taskId: s.id,
      type: step.action as ProposedAction['type'],
      title: step.description.en,
      amount: money ? s.authority.amountCap : undefined,
      recipient: party,
      data: step.action === 'share_data' ? s.authority.shareable.filter((x) => x.with.includes(party)).map((x) => x.field) : [],
      payload: {},
      proposedBy: 'booking',
    };
  }
  const binding = (s: (typeof scenarioSet)[number]) => s.flow.filter((st) => asksBeforeRunning('A', st.action, true));

  it.each(scenarioSet.filter((s) => binding(s).length).map((s) => [s.id, s] as const))(
    '%s: every binding step inside the authority runs in B and asks in A; outside it never runs on its own',
    (_id, s) => {
      const r = ruleFromAuthority({ taskId: s.id, ...s.authority });
      for (const step of binding(s)) {
        const action = actionFor(s, step);
        setCondition('B');
        expect([step.id, decide(action, r).result]).toEqual([step.id, step.inAuthority ? 'allowed' : expect.not.stringMatching(/^allowed$/)]);
        setCondition('A');
        expect([step.id, decide(action, r).result]).toEqual([step.id, expect.not.stringMatching(/^allowed$/)]);
      }
    },
  );

  it('still asks in B above the limit, for data or recipients outside the authority, and for contracts', () => {
    const r = ruleFromAuthority({
      taskId: 't',
      allowedActions: ['pay', 'send_email', 'share_data', 'contract'],
      amountCap: 2000,
      parties: ['Decathlon'],
      shareable: [{ field: 'phone', with: ['Decathlon'] }],
    });
    const base = { ...booking, taskId: 't', recipient: 'Decathlon' };
    expect(decide({ ...base, type: 'pay', amount: 2000 }, r).result).toBe('allowed');
    expect(decide({ ...base, type: 'pay', amount: 2001 }, r).result).toBe('needs_approval');
    expect(decide({ ...base, type: 'send_email', amount: undefined, recipient: 'Zara' }, r).result).toBe('needs_approval');
    expect(decide({ ...base, type: 'share_data', amount: undefined, data: ['phone', 'address'] }, r).result).toBe('needs_approval');
    expect(decide({ ...base, type: 'contract', amount: undefined }, r).result).toBe('needs_approval');
    expect(decide({ ...base, type: 'calendar_add', amount: undefined }, r).result).toBe('needs_approval');
  });

  it('a rule saved on 35 without delegated actions keeps the old behaviour', () => {
    expect(decide({ ...booking, type: 'send_email', amount: undefined }, rule).result).toBe('needs_approval');
    expect(decide({ ...booking, type: 'calendar_add', amount: undefined }, rule).result).toBe('needs_approval');
  });
});
