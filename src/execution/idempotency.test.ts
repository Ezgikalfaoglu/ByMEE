import { resetMockConfig, setMockDelay } from '@/services';
import { sampleBookingAction } from '@/features/authority/data/actions.mock';
import { resetAuthorityMock, saveRule } from '@/features/authority/data/authority.mock';
import { approveNow, proposeNow, readApprovals, resetExecutor } from './executor';
import { hasRun, newTransactionId, resetIdempotency, withIdempotency } from './idempotency';
import { readLog, resetLog } from './log';

/** BM-045: every binding action has a unique transaction id; repeats are ignored. */
beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetAuthorityMock();
  resetExecutor();
  resetLog();
  resetIdempotency();
});

describe('withIdempotency()', () => {
  it('runs the function once per action id and returns the first result afterwards', () => {
    const fn = jest.fn(() => newTransactionId());
    const first = withIdempotency('a-1', fn);
    const second = withIdempotency('a-1', fn);
    expect(second).toBe(first);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(hasRun('a-1')).toBe(true);
    expect(hasRun('a-2')).toBe(false);
  });

  it('different actions get different transaction ids', () => {
    const a = withIdempotency('a-1', newTransactionId);
    const b = withIdempotency('a-2', newTransactionId);
    expect(a).not.toBe(b);
    expect(a).toMatch(/^tx-/);
  });
});

describe('executor transaction ids', () => {
  it('approving twice does nothing the second time: same transaction id, one approval, one approved log line', () => {
    proposeNow(sampleBookingAction);
    const first = approveNow('book-demo', 'tap');
    const second = approveNow('book-demo', 'tap');
    expect(second.transactionId).toBe(first.transactionId);
    expect(readApprovals()).toHaveLength(1);
    expect(readLog().filter((e) => e.actionId === 'book-demo' && e.status === 'approved')).toHaveLength(1);
  });

  it('an action allowed by the rule runs once even if proposed again', async () => {
    await saveRule(
      { id: 'rule-demo', taskId: 'demo', limitPerAction: 10000, autoBook: true, shareContact: true, shareRecipients: ['hotel'], payWithSavedCard: false, validFor: 'task', expiresAt: null },
      'Antalya trip',
    );
    expect(proposeNow(sampleBookingAction).result).toBe('allowed');
    expect(proposeNow(sampleBookingAction).result).toBe('allowed');
    const auto = readLog().filter((e) => e.actionId === 'book-demo' && e.status === 'auto');
    expect(auto).toHaveLength(1);
    expect(auto[0].transactionId).toMatch(/^tx-/);
  });
});
