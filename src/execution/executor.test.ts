import { resetMockConfig, setMockDelay } from '@/services';
import { resetAuthorityMock, saveRule } from '@/features/authority/data/authority.mock';
import { createDefaultRule, setLimit, setSwitch } from '@/features/authority/lib/authority';
import type { AuthorityTask } from '@/features/authority/types';
import { approve, cancel, configureExecutor, decide, propose, readApprovals, readProposal, resetExecutor } from './executor';
import { readLog, resetLog } from './log';
import type { ProposedAction } from './types';

const task: AuthorityTask = { id: 'demo', title: 'Antalya trip', shareRecipients: ['hotel'], endsAt: null };

const booking = (amount: number, id = 'book-1'): ProposedAction => ({
  id,
  taskId: 'demo',
  type: 'book',
  title: `Hilton, 3 nights, ₺${amount}`,
  amount,
  data: [],
  payload: { hotel: 'Hilton' },
  proposedBy: 'booking',
});

async function ruleWith(limit: number, autoBook = true, payWithSavedCard = false) {
  const rule = setSwitch(setSwitch(setLimit(createDefaultRule(task), limit), 'autoBook', autoBook), 'payWithSavedCard', payWithSavedCard);
  await saveRule(rule, task.title);
}

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetAuthorityMock();
  resetLog();
  resetExecutor();
});

describe('executor gate (BM-029)', () => {
  it('without a matching rule the decision is needs_approval, never allowed, and nothing runs', async () => {
    const { data: decision } = await propose(booking(500));
    expect(decision.result).toBe('needs_approval');
    expect(decision.ruleId).toBeNull();
    expect(readProposal('book-1')?.status).toBe('waiting');
    expect(readProposal('book-1')?.approval).toBeNull();

    const log = readLog();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ status: 'waiting', actor: 'booking', actionId: 'book-1', amount: 500 });
    expect(log[0].result).toContain('needs_approval');
  });

  it('allowed: under the limit with Book on, the action runs at once and is logged as auto', async () => {
    await ruleWith(10000);
    const { data: decision } = await propose(booking(8450));
    expect(decision.result).toBe('allowed');
    const proposal = readProposal('book-1');
    expect(proposal?.status).toBe('done');
    expect(proposal?.approval?.transactionId).toMatch(/^tx-/);
    expect(readLog().at(-1)).toMatchObject({ status: 'auto', transactionId: proposal?.approval?.transactionId });
  });

  it('needs approval: over the limit, then Approve runs it once with a transaction id', async () => {
    await ruleWith(5000);
    const { data: decision } = await propose(booking(8450));
    expect(decision.result).toBe('needs_approval');
    expect(decision.reason).toBe('Over the limit');
    expect(readProposal('book-1')?.status).toBe('waiting');

    const { data: approval } = await approve('book-1', 'tap');
    expect(approval.transactionId).toMatch(/^tx-/);
    expect(readProposal('book-1')?.status).toBe('done');
    expect(readLog().at(-1)).toMatchObject({ status: 'approved', approvedBy: 'you', channel: 'tap', transactionId: approval.transactionId });

    const { data: again } = await approve('book-1', 'voice', 'yes book it');
    expect(again.transactionId).toBe(approval.transactionId);
    expect(readApprovals().filter((a) => a.decision === 'approved')).toHaveLength(1);
  });

  it('blocked: paying with the saved card when the rule says no, and it cannot be approved', async () => {
    await ruleWith(5000, true, false);
    const pay: ProposedAction = { id: 'pay-1', taskId: 'demo', type: 'pay', title: 'Bus to İzmir', amount: 650, data: [], payload: {}, proposedBy: 'payments' };
    const { data: decision } = await propose(pay);
    expect(decision.result).toBe('blocked');
    expect(readProposal('pay-1')?.status).toBe('blocked');
    expect(readLog().at(-1)).toMatchObject({ status: 'blocked', actor: 'payments' });
    await expect(approve('pay-1', 'slide')).rejects.toThrow(/Blocked/);
    expect(readProposal('pay-1')?.status).toBe('blocked');
  });

  it('condition A asks before every action even under the limit', async () => {
    await ruleWith(10000);
    configureExecutor({ condition: 'A' });
    const { data } = await propose(booking(500));
    expect(data.result).toBe('needs_approval');
    expect(data.reason).toBe('Condition A asks before every action');
  });

  it('cancel logs it and blocks the step; a cancelled action cannot be approved', async () => {
    await propose(booking(500));
    await cancel('book-1');
    expect(readProposal('book-1')?.status).toBe('cancelled');
    expect(readApprovals().at(-1)?.decision).toBe('cancelled');
    expect(readLog().at(-1)).toMatchObject({ status: 'blocked', result: 'cancelled · You cancelled this.' });
    await expect(approve('book-1', 'tap')).rejects.toThrow(/cancelled/);
  });

  it('share_data: allowed only for a named recipient while the rule is active', async () => {
    await ruleWith(5000);
    const share = (recipient: string, id: string): ProposedAction => ({
      id, taskId: 'demo', type: 'share_data', title: `Share phone with ${recipient}`, recipient, data: ['phone', 'email'], payload: {}, proposedBy: 'booking',
    });
    expect((await propose(share('hotel', 's1'))).data.result).toBe('allowed');
    expect(readLog().at(-1)?.dataShared).toEqual(['phone', 'email']);
    expect((await propose(share('airline', 's2'))).data.result).toBe('needs_approval');
  });

  it('send_email and calendar_add always ask', async () => {
    await ruleWith(10000);
    const mail: ProposedAction = { id: 'm1', taskId: 'demo', type: 'send_email', title: 'Application to Acme', data: [], payload: {}, proposedBy: 'messages' };
    expect((await propose(mail)).data.result).toBe('needs_approval');
    expect(decide({ ...mail, type: 'calendar_add' }, null).result).toBe('needs_approval');
  });

  it('dry run decides and logs but marks nothing as executed', async () => {
    await ruleWith(10000);
    configureExecutor({ dryRun: true });
    await propose(booking(500));
    expect(readProposal('book-1')?.status).toBe('waiting');
    expect(readProposal('book-1')?.approval).toBeNull();
    const { data } = await approve('book-1', 'tap');
    expect(data.transactionId).toBeNull();
    expect(readProposal('book-1')?.status).toBe('waiting');
    // rule saved + proposed + approved
    expect(readLog()).toHaveLength(3);
  });
});
