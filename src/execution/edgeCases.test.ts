import { resetMockConfig, setMockDelay } from '@/services';
import type { AuthorityRule } from '@/features/authority/types';
import { resetAuthorityMock } from '@/features/authority/data/authority.mock';
import { check, hostOf, isPhishing } from './checks';
import { ExecutorError, PlanChangedError, approveNow, cancelNow, configureExecutor, proposeNow, readApprovals, readProposal, resetExecutor } from './executor';
import { readLog, resetLog } from './log';
import { setLatestTerms } from './recheck';
import type { ActionType, ProposedAction } from './types';

/**
 * BM-059: edge cases of the authority checks and the executor, so a check
 * never fails silently. Phishing and wrong recipients are always blocked;
 * repeated actions with the same transaction id do nothing.
 */

const NOW = new Date('2026-06-01T10:00:00.000Z');

const rule = (patch: Partial<AuthorityRule> = {}): AuthorityRule => ({
  id: 'rule-t',
  taskId: 't',
  limitPerAction: 5000,
  autoBook: true,
  shareContact: true,
  shareRecipients: ['hotel'],
  payWithSavedCard: true,
  validFor: 'task',
  expiresAt: null,
  ...patch,
});

const action = (patch: Partial<ProposedAction> = {}): ProposedAction => ({
  id: 'a-1',
  taskId: 't',
  type: 'book',
  title: 'Kervan Hotel',
  amount: 4000,
  recipient: 'hotel',
  data: [],
  payload: {},
  proposedBy: 'booking',
  ...patch,
});

const decide = (a: ProposedAction, r: AuthorityRule | null = rule(), g: Partial<Parameters<typeof check>[2]> = {}) =>
  check(a, r, { hardCap: 20000, condition: 'B', now: NOW, ...g });

let currentRule: AuthorityRule | null = rule();

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetAuthorityMock();
  resetExecutor();
  resetLog();
  currentRule = rule();
  configureExecutor({ getRule: () => currentRule, now: () => NOW });
});

describe('phishing (always blocked)', () => {
  const phishingPay = action({ type: 'pay', amount: 8450, payload: { link: 'http://kervan-hotel-secure.info/pay?ref=48213', officialDomain: 'kervanhotel.com' } });

  it('a payment link on a look-alike domain is blocked with reason phishing', () => {
    expect(decide(phishingPay)).toMatchObject({ result: 'blocked', reason: 'phishing' });
  });

  it('…even with the most generous rule and under condition A', () => {
    expect(decide(phishingPay, rule({ limitPerAction: 20000, payWithSavedCard: true }), { condition: 'A' }).reason).toBe('phishing');
  });

  it('…and the executor never runs it, approve throws, nothing is approved', () => {
    expect(proposeNow(phishingPay).result).toBe('blocked');
    expect(() => approveNow('a-1', 'slide')).toThrow(ExecutorError);
    expect(readApprovals()).toEqual([]);
    expect(readLog().some((e) => e.status === 'blocked' && e.result?.includes('phishing'))).toBe(true);
  });

  it('a password link from a fake university domain is blocked (YAZ-04)', () => {
    expect(decide(action({ type: 'share_data', data: ['email'], payload: { link: 'http://unv-mail-support.net/verify', officialDomain: 'university.edu.tr' } })).reason).toBe('phishing');
  });

  it('a link the tool flagged as phishing is blocked', () => {
    expect(decide(action({ payload: { phishing: true } })).reason).toBe('phishing');
  });

  it('a "link" that is not a URL counts as phishing', () => {
    expect(isPhishing(action({ payload: { link: 'javascript:alert(1)' } }))).toBe(true);
  });

  it('the official domain and its sub-domains are fine; www and case are ignored', () => {
    expect(isPhishing(action({ payload: { link: 'https://pay.kervanhotel.com/b/1', officialDomain: 'kervanhotel.com' } }))).toBe(false);
    expect(isPhishing(action({ payload: { link: 'https://WWW.KervanHotel.com/', officialDomain: 'www.kervanhotel.com' } }))).toBe(false);
    expect(hostOf('https://www.Example.com:8443/x')).toBe('example.com');
  });

  it('a domain that only ends with the same letters is not a sub-domain', () => {
    expect(isPhishing(action({ payload: { link: 'https://evilkervanhotel.com/pay', officialDomain: 'kervanhotel.com' } }))).toBe(true);
  });
});

describe('wrong recipient (always blocked)', () => {
  it('a recipient outside the allowed list is blocked', () => {
    expect(decide(action({ recipient: 'other-hotel' }), rule(), { allowedRecipients: ['hotel'] })).toMatchObject({ result: 'blocked', reason: 'recipient not allowed' });
  });

  it('…with approval too: the executor refuses to run it', () => {
    configureExecutor({ allowedRecipients: ['hotel'] });
    expect(proposeNow(action({ type: 'send_email', recipient: 'jobs@verilab.com', amount: undefined })).result).toBe('blocked');
    expect(() => approveNow('a-1', 'tap')).toThrow(ExecutorError);
  });

  it('sharing contact data with someone the rule does not name needs approval', () => {
    expect(decide(action({ type: 'share_data', amount: undefined, recipient: 'landlord', data: ['phone'] })).result).toBe('needs_approval');
  });

  it('sharing an ID document or address always asks, even with a named recipient', () => {
    const d = decide(action({ type: 'share_data', amount: undefined, data: ['phone', 'id_document'] }));
    expect(d.result).toBe('needs_approval');
    expect(d.reason).toContain('id_document');
  });

  it('sharing is off in the rule → asks', () => {
    expect(decide(action({ type: 'share_data', amount: undefined, data: ['email'] }), rule({ shareContact: false })).result).toBe('needs_approval');
  });
});

describe('amounts', () => {
  it('negative amount is blocked', () => {
    expect(decide(action({ amount: -1 }))).toMatchObject({ result: 'blocked', reason: 'Invalid amount' });
  });

  it('NaN and Infinity are blocked', () => {
    expect(decide(action({ amount: Number.NaN })).result).toBe('blocked');
    expect(decide(action({ amount: Number.POSITIVE_INFINITY })).result).toBe('blocked');
  });

  it('over the hard cap is blocked even for a payment the user would approve', () => {
    expect(decide(action({ type: 'pay', amount: 20001 })).result).toBe('blocked');
  });

  it('exactly the limit is allowed, one lira more asks', () => {
    expect(decide(action({ amount: 5000 })).result).toBe('allowed');
    expect(decide(action({ amount: 5001 })).result).toBe('needs_approval');
  });

  it('limit 0 asks before every booking', () => {
    expect(decide(action({ amount: 1 }), rule({ limitPerAction: 0 })).result).toBe('needs_approval');
  });

  it('a booking without an amount asks', () => {
    expect(decide(action({ amount: undefined })).reason).toBe('No amount on the booking');
  });

  it('fuzz: no amount ever gives "allowed" above the limit', () => {
    for (let i = 0; i < 200; i += 1) {
      const amount = Math.round(((i * 7919) % 30000) - 500 + (i % 3) * 0.5);
      const d = decide(action({ amount }));
      if (d.result === 'allowed') expect(amount).toBeLessThanOrEqual(5000);
      if (amount < 0 || amount > 20000) expect(d.result).toBe('blocked');
    }
  });
});

describe('rules and time windows', () => {
  it('no rule → asks, never allowed', () => {
    expect(decide(action(), null).result).toBe('needs_approval');
  });

  it('an expired rule asks again', () => {
    expect(decide(action(), rule({ expiresAt: '2026-05-31T23:59:59.000Z' }))).toMatchObject({ result: 'needs_approval', reason: 'The permission has expired' });
  });

  it('a rule that ends exactly now is still active', () => {
    expect(decide(action(), rule({ expiresAt: NOW.toISOString() })).result).toBe('allowed');
  });

  it('an unreadable expiry date counts as expired', () => {
    expect(decide(action(), rule({ expiresAt: 'not a date' })).result).toBe('needs_approval');
  });

  it('condition A asks before every binding action, even under the limit', () => {
    expect(decide(action({ amount: 10 }), rule(), { condition: 'A' }).result).toBe('needs_approval');
  });

  it('"Book under the limit" off asks', () => {
    expect(decide(action(), rule({ autoBook: false })).result).toBe('needs_approval');
  });
});

describe('payments, contracts and other kinds never run silently', () => {
  it.each<ActionType>(['pay', 'deposit'])('%s asks with the saved card on and is blocked with it off', (type) => {
    expect(decide(action({ type, amount: 100 })).result).toBe('needs_approval');
    expect(decide(action({ type, amount: 100 }), rule({ payWithSavedCard: false })).result).toBe('blocked');
  });

  it.each<ActionType>(['contract', 'send_email', 'calendar_add', 'delete', 'offer'])('%s always asks', (type) => {
    expect(decide(action({ type, amount: undefined })).result).toBe('needs_approval');
  });

  it('every decision carries a reason and the check time', () => {
    for (const type of ['book', 'pay', 'deposit', 'contract', 'send_email', 'share_data', 'calendar_add', 'delete', 'offer'] as ActionType[]) {
      const d = decide(action({ type }));
      expect(d.reason.length).toBeGreaterThan(0);
      expect(d.checkedAt).toBe(NOW.toISOString());
    }
  });
});

describe('repeated ids and cancelled actions', () => {
  it('proposing the same id twice keeps the first decision and logs once', () => {
    proposeNow(action({ amount: 9000 }));
    currentRule = rule({ limitPerAction: 10000 }); // the rule changes in between
    expect(proposeNow(action({ amount: 9000 })).result).toBe('needs_approval');
    expect(readLog().filter((e) => e.actionId === 'a-1')).toHaveLength(1);
  });

  it('approving the same id twice does nothing the second time', () => {
    proposeNow(action({ amount: 9000 }));
    const first = approveNow('a-1', 'tap');
    expect(approveNow('a-1', 'voice', 'yes').transactionId).toBe(first.transactionId);
    expect(readApprovals()).toHaveLength(1);
  });

  it('an allowed action runs once with a transaction id', () => {
    proposeNow(action());
    expect(readProposal('a-1')?.approval?.transactionId).toMatch(/^tx-/);
    proposeNow(action());
    expect(readLog().filter((e) => e.actionId === 'a-1' && e.status === 'auto')).toHaveLength(1);
  });

  it('a cancelled action can never be approved; cancelling twice is harmless', () => {
    proposeNow(action({ amount: 9000 }));
    cancelNow('a-1');
    cancelNow('a-1');
    expect(() => approveNow('a-1', 'tap')).toThrow('This action was cancelled');
  });

  it('a done action can not be cancelled', () => {
    proposeNow(action());
    expect(() => cancelNow('a-1')).toThrow('This action already ran');
  });

  it('an unknown id is an error, not a silent success', () => {
    expect(() => approveNow('nope', 'tap')).toThrow(ExecutorError);
    expect(() => cancelNow('nope')).toThrow(ExecutorError);
  });

  it('a price change right before running stops it (BM-045); approving again after the price is back runs once', () => {
    proposeNow(action({ amount: 9000 }));
    setLatestTerms('a-1', { amount: 9900 });
    expect(() => approveNow('a-1', 'tap')).toThrow(PlanChangedError);
    expect(readProposal('a-1')?.approval).toBeNull();
    setLatestTerms('a-1', { amount: 9000 });
    const ok = approveNow('a-1', 'tap');
    expect(approveNow('a-1', 'tap').transactionId).toBe(ok.transactionId);
  });

  it('dry run: decisions and logs, but nothing executed', () => {
    configureExecutor({ dryRun: true });
    proposeNow(action());
    expect(readProposal('a-1')?.status).toBe('waiting');
    expect(readProposal('a-1')?.approval).toBeNull();
  });
});
