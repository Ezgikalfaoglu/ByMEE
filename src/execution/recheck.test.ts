import { resetMockConfig, setMockDelay } from '@/services';
import { sampleBookingAction } from '@/features/authority/data/actions.mock';
import { resetAuthorityMock } from '@/features/authority/data/authority.mock';
import { advancePlan, readPlan, resetPlanMock } from '@/features/assistant/data/plan.mock';
import { PlanChangedError, approveNow, proposeNow, readProposal, resetExecutor } from './executor';
import { readLog, resetLog } from './log';
import { FRESH_FOR_MS, configureRecheck, describeDiff, isFresh, recheck, setLatestTerms } from './recheck';

/** BM-045: the latest terms are checked right before a binding action; a change pauses the task (41). */
beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetAuthorityMock();
  resetExecutor();
  resetLog();
  resetPlanMock();
});

describe('recheck()', () => {
  it('nothing counts as changed when no source knows the action', () => {
    const result = recheck(sampleBookingAction);
    expect(result).toMatchObject({ changed: false, diff: [], latest: null });
  });

  it('flags a price change with before and after', () => {
    setLatestTerms('book-demo', { amount: 9870 });
    const result = recheck(sampleBookingAction);
    expect(result.changed).toBe(true);
    expect(result.diff).toEqual([{ field: 'amount', before: 8450, after: 9870 }]);
    expect(describeDiff(result.diff)).toBe('price ₺8.450 → ₺9.870'.replace(/\./g, ''));
  });

  it('flags availability and terms, and only the fields the source reports', () => {
    setLatestTerms('book-demo', { available: false });
    expect(recheck(sampleBookingAction).diff).toEqual([{ field: 'available', before: true, after: false }]);

    setLatestTerms('book-demo', { amount: 8450, available: true });
    expect(recheck(sampleBookingAction).changed).toBe(false);

    const withTerms = { ...sampleBookingAction, payload: { terms: 'free cancellation' } };
    setLatestTerms('book-demo', { terms: 'non-refundable' });
    expect(describeDiff(recheck(withTerms).diff)).toBe('terms "free cancellation" → "non-refundable"');
  });

  it('a configured source (e.g. the simulator) replaces the default one', () => {
    configureRecheck({ getLatest: (action) => ({ amount: (action.amount ?? 0) + 100 }) });
    expect(recheck(sampleBookingAction).changed).toBe(true);
  });

  it('isFresh: a check older than 5 minutes is not fresh', () => {
    const now = new Date('2026-06-01T10:00:00.000Z');
    expect(isFresh('2026-06-01T09:56:00.000Z', now)).toBe(true);
    expect(isFresh(new Date(now.getTime() - FRESH_FOR_MS).toISOString(), now)).toBe(false);
    expect(isFresh(null, now)).toBe(false);
  });
});

describe('executor + recheck', () => {
  it('approve runs the action when nothing changed and gives it a transaction id', () => {
    expect(proposeNow(sampleBookingAction).result).toBe('needs_approval');
    const approval = approveNow('book-demo', 'tap');
    expect(approval.transactionId).toMatch(/^tx-/);
    expect(readProposal('book-demo')?.status).toBe('done');
  });

  it('a change right before running: nothing runs, the proposal keeps waiting, one log entry says why', () => {
    proposeNow(sampleBookingAction);
    setLatestTerms('book-demo', { amount: 9870 });
    expect(() => approveNow('book-demo', 'tap')).toThrow(PlanChangedError);
    const proposal = readProposal('book-demo');
    expect(proposal?.status).toBe('waiting');
    expect(proposal?.approval).toBeNull();
    expect(proposal?.recheck?.changed).toBe(true);
    const entry = readLog().find((e) => e.actionId === 'book-demo' && e.result?.startsWith('plan changed'));
    expect(entry?.result).toContain('price');
    expect(entry?.transactionId).toBeUndefined();
  });

  it('the plan pauses and 22 opens 41: advancePlan marks recheckFailed', () => {
    proposeNow(sampleBookingAction);
    advancePlan('demo'); // prices arrive
    advancePlan('demo'); // comparing hotels done → waiting for approval
    setLatestTerms('book-demo', { amount: 9870 });
    expect(() => approveNow('book-demo', 'tap')).toThrow(PlanChangedError);
    const plan = advancePlan('demo');
    expect(plan.recheckFailed).toBe(true);
    expect(plan.status).toBe('changed');
    expect(readPlan('demo')?.steps.find((s) => s.actionId === 'book-demo')?.detail).toContain('Changed');
  });

  it('once the price is back within the terms, approve runs once', () => {
    proposeNow(sampleBookingAction);
    setLatestTerms('book-demo', { amount: 9870 });
    expect(() => approveNow('book-demo', 'tap')).toThrow(PlanChangedError);
    setLatestTerms('book-demo', { amount: 8450 });
    const approval = approveNow('book-demo', 'tap');
    expect(approval.transactionId).toMatch(/^tx-/);
    expect(approveNow('book-demo', 'tap').transactionId).toBe(approval.transactionId);
  });
});
