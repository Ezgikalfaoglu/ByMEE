import { createDefaultRule, setLimit, setSwitch } from '@/features/authority/lib/authority';
import type { AuthorityRule, AuthorityTask } from '@/features/authority/types';
import { HARD_CAP, check } from './checks';
import type { ProposedAction } from './types';

const task: AuthorityTask = { id: 'demo', title: 'Antalya trip', shareRecipients: ['hotel'], endsAt: null };
const base: AuthorityRule = setLimit(createDefaultRule(task, new Date('2026-12-01T10:00:00Z')), 5000);
const globals = { hardCap: HARD_CAP, now: new Date('2026-12-02T10:00:00Z') };

const action = (patch: Partial<ProposedAction>): ProposedAction => ({
  id: 'a1', taskId: 'demo', type: 'book', title: 'Hotel', data: [], payload: {}, proposedBy: 'booking', ...patch,
});

describe('authority checks (BM-037)', () => {
  it('₺8.450 booking with a ₺5.000 limit → needs approval; under the limit → allowed', () => {
    expect(check(action({ amount: 8450 }), base, globals)).toMatchObject({ result: 'needs_approval', reason: 'Over the limit', ruleId: base.id });
    expect(check(action({ amount: 4000 }), base, globals).result).toBe('allowed');
  });

  it('above the hard cap → blocked with a reason', () => {
    const d = check(action({ amount: HARD_CAP + 1 }), base, globals);
    expect(d.result).toBe('blocked');
    expect(d.reason).toContain('hard cap');
  });

  it('recipient not in the allowed list → blocked "recipient not allowed"', () => {
    const d = check(action({ amount: 100, recipient: 'Unknown Ltd' }), base, { ...globals, allowedRecipients: ['hotel', 'airline'] });
    expect(d).toMatchObject({ result: 'blocked', reason: 'recipient not allowed' });
    expect(check(action({ amount: 100, recipient: 'hotel' }), base, { ...globals, allowedRecipients: ['hotel'] }).result).toBe('allowed');
  });

  it('no rule → needs approval, never allowed', () => {
    expect(check(action({ amount: 10 }), null, globals)).toMatchObject({ result: 'needs_approval', ruleId: null });
  });

  it('time window: an expired rule asks again', () => {
    const expired = { ...base, expiresAt: '2026-12-01T12:00:00Z' };
    expect(check(action({ amount: 10 }), expired, globals)).toMatchObject({ result: 'needs_approval', reason: 'The permission has expired' });
  });

  it('payment, deposit and contract are separate types that never run silently', () => {
    const card = setSwitch(base, 'payWithSavedCard', true);
    expect(check(action({ type: 'pay', amount: 650 }), card, globals)).toMatchObject({ result: 'needs_approval', reason: 'Payments always ask first' });
    expect(check(action({ type: 'deposit', amount: 650 }), card, globals).reason).toBe('Deposits always ask first');
    expect(check(action({ type: 'pay', amount: 650 }), base, globals)).toMatchObject({ result: 'blocked', reason: 'The saved card may not be used' });
    expect(check(action({ type: 'contract' }), card, globals).result).toBe('needs_approval');
  });

  it('data scope: phone and email with the named recipient are allowed, anything else asks', () => {
    expect(check(action({ type: 'share_data', recipient: 'hotel', data: ['phone', 'email'] }), base, globals).result).toBe('allowed');
    expect(check(action({ type: 'share_data', recipient: 'airline', data: ['phone'] }), base, globals).result).toBe('needs_approval');
    const d = check(action({ type: 'share_data', recipient: 'hotel', data: ['phone', 'home address'] }), base, globals);
    expect(d.result).toBe('needs_approval');
    expect(d.reason).toContain('home address');
    expect(check(action({ type: 'share_data', recipient: 'hotel', data: ['phone'] }), setSwitch(base, 'shareContact', false), globals).result).toBe('needs_approval');
  });

  it('condition A asks before every binding action', () => {
    expect(check(action({ amount: 10 }), base, { ...globals, condition: 'A' }).reason).toBe('Condition A asks before every action');
  });

  it('every block carries a human-readable reason', () => {
    for (const d of [
      check(action({ amount: -1 }), base, globals),
      check(action({ amount: HARD_CAP + 1 }), base, globals),
      check(action({ type: 'pay', amount: 5 }), base, globals),
    ]) {
      expect(d.result).toBe('blocked');
      expect(d.reason.length).toBeGreaterThan(5);
    }
  });
});
