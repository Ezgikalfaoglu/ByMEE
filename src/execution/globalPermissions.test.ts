/**
 * BM-072 · Global permissions (50) in the executor. Agreed with Ezgi on 16 Dec:
 * Never → blocked, Ask → asks (payments up to ₺200 run), Auto → the task's own rule, over ₺5.000 always asks.
 * Only new actions; no source connected → the executor behaves exactly as before.
 */

import { resetMockConfig, setMockDelay } from '@/services';
import { readRule, resetAuthorityMock, saveRule } from '@/features/authority/data/authority.mock';
import { createDefaultRule, setLimit, setSwitch } from '@/features/authority/lib/authority';
import type { AuthorityTask } from '@/features/authority/types';
import { approveNow, configureExecutor, decide, proposeNow, readProposal, resetExecutor } from './executor';
import {
  applyGlobalPermissions,
  connectGlobalPermissions,
  disconnectGlobalPermissions,
  readGlobalPermissions,
  type GlobalPermissions,
} from './globalPermissions';
import { readLog, resetLog } from './log';
import type { ActionType, Decision, ProposedAction } from './types';

const task: AuthorityTask = { id: 'demo', title: 'Antalya trip', shareRecipients: ['hotel'], endsAt: null };

const act = (type: ActionType, amount?: number, id = `${type}-${amount ?? 0}`): ProposedAction => ({
  id,
  taskId: 'demo',
  type,
  title: `${type} ${amount ?? ''}`.trim(),
  amount,
  data: [],
  payload: {},
  proposedBy: 'booking',
});

/** Ezgi's defaults: Delete Never, every other row Auto. */
const settings = (byType: Partial<GlobalPermissions['byType']> = {}, patch: Partial<GlobalPermissions> = {}): GlobalPermissions => ({
  askOver: 5000,
  autoUpTo: 200,
  byType: { payments: 'auto', emails: 'auto', calendar: 'auto', share: 'auto', delete: 'never', ...byType },
  ...patch,
});

const allowed: Decision = { result: 'allowed', reason: 'Inside the rule', ruleId: 'r1', checkedAt: '2026-12-16T10:00:00.000Z' };
const asks: Decision = { ...allowed, result: 'needs_approval', reason: 'No permission rule for this task' };
const blocked: Decision = { ...allowed, result: 'blocked', reason: 'recipient not allowed' };

async function taskRule() {
  // Book and pay with the saved card delegated up to ₺8.000 (so the task alone would allow them).
  const rule = setSwitch(setSwitch(setLimit(createDefaultRule(task), 8000), 'autoBook', true), 'payWithSavedCard', true);
  await saveRule(rule, task.title);
}

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetAuthorityMock();
  resetExecutor();
  resetLog();
  disconnectGlobalPermissions();
  configureExecutor({ condition: 'B', now: () => new Date('2026-12-16T13:00:00+03:00') });
});

afterAll(() => disconnectGlobalPermissions());

describe('applyGlobalPermissions: the order Never → Ask → Auto, and over ₺5.000 always asks', () => {
  it('story test (v6.3): Delete things is Never → a delete is blocked, whatever the task allows', () => {
    expect(applyGlobalPermissions(allowed, act('delete'), settings())).toMatchObject({ result: 'blocked', reason: 'You set Delete things to Never' });
    expect(applyGlobalPermissions(asks, act('delete'), settings()).result).toBe('blocked');
  });

  it('Never blocks every row that is set to Never', () => {
    expect(applyGlobalPermissions(allowed, act('send_email'), settings({ emails: 'never' })).result).toBe('blocked');
    expect(applyGlobalPermissions(allowed, act('pay', 100), settings({ payments: 'never' })).result).toBe('blocked');
  });

  it('Ask asks, even when the task delegated the action', () => {
    expect(applyGlobalPermissions(allowed, act('send_email'), settings({ emails: 'ask' }))).toMatchObject({
      result: 'needs_approval',
      reason: 'You set Send emails to Ask',
    });
    expect(applyGlobalPermissions(allowed, act('calendar_add'), settings({ calendar: 'ask' })).result).toBe('needs_approval');
    expect(applyGlobalPermissions(allowed, act('share_data'), settings({ share: 'ask' })).result).toBe('needs_approval');
  });

  it('Payments on Ask: up to ₺200 runs without asking, above it asks', () => {
    const ask = settings({ payments: 'ask' });
    expect(applyGlobalPermissions(asks, act('pay', 200), ask)).toMatchObject({ result: 'allowed', reason: 'Under your ₺200 auto approve limit' });
    expect(applyGlobalPermissions(allowed, act('pay', 150), ask).result).toBe('allowed');
    expect(applyGlobalPermissions(allowed, act('pay', 201), ask)).toMatchObject({ result: 'needs_approval', reason: 'You set Payments to Ask' });
    expect(applyGlobalPermissions(allowed, act('book', 620), ask).result).toBe('needs_approval');
  });

  it('Auto leaves the decision to the task rule, but over ₺5.000 always asks', () => {
    const auto = settings({ payments: 'auto' });
    expect(applyGlobalPermissions(allowed, act('pay', 4000), auto)).toBe(allowed);
    expect(applyGlobalPermissions(asks, act('pay', 4000), auto)).toBe(asks);
    expect(applyGlobalPermissions(allowed, act('pay', 5001), auto)).toMatchObject({ result: 'needs_approval', reason: 'Over your ₺5000 ask limit' });
    // Also for actions with no row (offers) and for payments on Ask.
    expect(applyGlobalPermissions(allowed, act('offer', 6000), auto).result).toBe('needs_approval');
    expect(applyGlobalPermissions(allowed, act('pay', 6000), settings({ payments: 'ask' }, { autoUpTo: 200 })).result).toBe('needs_approval');
  });

  it('a blocked decision stays blocked; nothing is ever loosened except small payments on Ask', () => {
    expect(applyGlobalPermissions(blocked, act('pay', 100), settings({ payments: 'ask' }))).toBe(blocked);
    expect(applyGlobalPermissions(blocked, act('delete'), settings())).toBe(blocked);
  });

  it('actions with no row (offer, contract) under the ask limit keep the task decision', () => {
    expect(applyGlobalPermissions(allowed, act('offer', 3000), settings())).toBe(allowed);
    expect(applyGlobalPermissions(asks, act('contract', 100), settings())).toBe(asks);
  });

  it('no settings → the decision is returned unchanged', () => {
    expect(applyGlobalPermissions(allowed, act('delete'), null)).toBe(allowed);
  });
});

describe('the executor with global permissions (BM-072)', () => {
  it('with no source connected the executor decides exactly as before (Berfin\'s rules only)', async () => {
    await taskRule();
    for (const a of [act('book', 620), act('pay', 150), act('delete'), act('send_email'), act('pay', 9000), act('offer', 3000)]) {
      expect(proposeNow(a)).toEqual(decide(a, readRule('demo')));
    }
    expect(readGlobalPermissions()).toBeNull();
  });

  it('story test through the executor: Delete Never → the proposed delete is blocked and logged', () => {
    connectGlobalPermissions(() => settings());
    const d = proposeNow(act('delete', undefined, 'del-1'));
    expect(d).toMatchObject({ result: 'blocked', reason: 'You set Delete things to Never' });
    expect(readProposal('del-1')?.status).toBe('blocked');
    expect(readLog().some((e) => e.actionId === 'del-1' && e.status === 'blocked')).toBe(true);
  });

  it('Auto (the default rows) keeps the task rule: a delegated booking still runs in B', async () => {
    await taskRule();
    connectGlobalPermissions(() => settings());
    expect(proposeNow(act('book', 620, 'book-1')).result).toBe('allowed');
  });

  it('a change applies to new actions only: a waiting action keeps its decision and can still be approved', async () => {
    let current = settings({ payments: 'ask' });
    connectGlobalPermissions(() => current);
    const first = proposeNow(act('pay', 900, 'pay-1'));
    expect(first.result).toBe('needs_approval');
    current = settings({ payments: 'never' });
    expect(proposeNow(act('pay', 900, 'pay-1'))).toEqual(first); // same action: same decision
    expect(approveNow('pay-1', 'tap').decision).toBe('approved'); // the re-check does not read the settings
    expect(proposeNow(act('pay', 900, 'pay-2')).result).toBe('blocked'); // a new action follows the new setting
  });

  it("'off' (research mode) never reads the settings", () => {
    const read = jest.fn(() => settings({ payments: 'never' }));
    connectGlobalPermissions(read);
    configureExecutor({ globalPermissions: 'off' });
    expect(proposeNow(act('delete', undefined, 'del-2')).reason).not.toBe('You set Delete things to Never');
    proposeNow(act('pay', 100, 'pay-3'));
    expect(read).not.toHaveBeenCalled();
  });

  it('resetExecutor turns the setting back on and keeps the app\'s source', () => {
    const read = jest.fn(() => settings());
    connectGlobalPermissions(read);
    configureExecutor({ globalPermissions: 'off' });
    resetExecutor();
    proposeNow(act('delete', undefined, 'del-3'));
    expect(read).toHaveBeenCalled();
  });
});
