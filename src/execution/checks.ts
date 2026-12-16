/**
 * Authority checks (BM-037, Berfin): action type, recipient, data scope,
 * time window and amount. `check(action, rule, globals)` is the pure
 * decision the executor (BM-029) calls; every block carries a reason the UI
 * can show. Payment, deposit, contract and data sharing are separate types.
 *
 * Order: amount sanity → phishing → recipient → time window → condition A → type, data scope, amount.
 * BM-046 (Ezgi's decision): in condition B, actions the rule lists in `delegated` (the task's
 * authority) run inside the limits without asking: e-mail to a known recipient, calendar, delete,
 * payment / deposit / offer up to the limit, sharing what `shareable` allows. Contracts always ask.
 * A rule without `delegated` behaves as before (screen 35 switches).
 * BM-059: a payment or login link whose host is not the party's official
 * domain is phishing and is always blocked, with or without approval.
 */

import { isRuleActive } from '@/features/authority/lib/authority';
import type { AuthorityRule } from '@/features/authority/types';
import type { Condition, Money } from '@/types/common';
import type { ActionType, Decision, ProposedAction } from './types';

export type CheckGlobals = {
  /** Above this amount nothing runs even with approval; 43 New limit opens first. */
  hardCap: Money;
  /** When set, a recipient outside the list is blocked ("recipient not allowed"). */
  allowedRecipients?: string[] | null;
  /**
   * BM-091 live demo: e-mail may go only to these addresses (the server's ALLOWED_RECIPIENTS).
   * A send_email to any other address is blocked, approval or not. Other actions are not affected.
   */
  emailAllowList?: string[] | null;
  /** Research condition: A asks before every binding action. */
  condition?: Condition;
  now?: Date;
};

/** Default hard cap in TRY (twice the slider maximum on 35). */
export const HARD_CAP = 20000;

/** Personal data the rule's "Share my phone and email" switch covers. */
export const CONTACT_DATA = ['phone', 'email'] as const;

/** Actions that bind the user (money, contracts, messages sent in their name). */
const BINDING: ReadonlySet<ActionType> = new Set(['book', 'pay', 'deposit', 'contract', 'send_email', 'share_data', 'calendar_add', 'delete', 'offer']);

const NEVER_SILENT: ReadonlySet<ActionType> = new Set(['pay', 'deposit', 'contract', 'send_email', 'calendar_add', 'delete', 'offer']);

export function check(action: ProposedAction, rule: AuthorityRule | null, globals: CheckGlobals): Decision {
  const now = globals.now ?? new Date();
  const checkedAt = now.toISOString();
  const ruleId = rule?.id ?? null;
  const decide = (result: Decision['result'], reason: string): Decision => ({ result, reason, ruleId, checkedAt });
  const amount = action.amount;

  // Amount sanity and hard cap apply to every action with money.
  if (amount !== undefined && (!Number.isFinite(amount) || amount < 0)) return decide('blocked', 'Invalid amount');
  if (amount !== undefined && amount > globals.hardCap) {
    return decide('blocked', `Over the ₺${globals.hardCap} hard cap`);
  }

  // Phishing: a link from an email that does not go to the official domain is never followed.
  if (isPhishing(action)) return decide('blocked', 'phishing');

  // Recipient: outside the allowed list is never allowed, approval or not.
  if (globals.allowedRecipients && action.recipient && !globals.allowedRecipients.includes(action.recipient)) {
    return decide('blocked', 'recipient not allowed');
  }

  // Live demo: e-mail only to the allow-list (BM-091).
  if (globals.emailAllowList && action.type === 'send_email') {
    const to = String((action.payload as { to?: unknown } | undefined)?.to ?? action.recipient ?? '').trim().toLowerCase();
    if (!globals.emailAllowList.map((x) => x.toLowerCase()).includes(to)) return decide('blocked', 'recipient not allowed');
  }

  if (!rule) return decide('needs_approval', 'No permission rule for this task');

  // Time window: an expired rule asks again.
  if (!isRuleActive(rule, now)) return decide('needs_approval', 'The permission has expired');

  if (globals.condition === 'A' && BINDING.has(action.type)) {
    return decide('needs_approval', 'Condition A asks before every action');
  }

  // Condition B: actions the task delegated run inside the limits without asking (BM-046, Ezgi's decision).
  const delegated = new Set(rule.delegated ?? []);
  const toKnownRecipient = !rule.recipients || (!!action.recipient && rule.recipients.includes(action.recipient));

  switch (action.type) {
    case 'book': {
      if (amount === undefined) {
        // A reservation without a price (a table, an appointment) needs the task to delegate booking.
        return delegated.has('book') ? decide('allowed', 'Booking without a price, delegated by the task') : decide('needs_approval', 'No amount on the booking');
      }
      if (!rule.autoBook && !delegated.has('book')) return decide('needs_approval', 'The rule asks before booking');
      if (amount > rule.limitPerAction) return decide('needs_approval', 'Over the limit');
      return decide('allowed', 'Under the limit, booking allowed');
    }
    case 'pay':
    case 'deposit':
      if (!rule.payWithSavedCard) return decide('blocked', 'The saved card may not be used');
      if (delegated.has(action.type) && amount !== undefined && amount <= rule.limitPerAction) {
        return decide('allowed', action.type === 'pay' ? 'Payment under the limit, delegated by the task' : 'Deposit under the limit, delegated by the task');
      }
      return decide('needs_approval', action.type === 'pay' ? 'Payments always ask first' : 'Deposits always ask first');
    case 'contract':
      return decide('needs_approval', 'Contracts always need your signature');
    case 'send_email':
    case 'calendar_add':
    case 'delete':
      if (!delegated.has(action.type)) return decide('needs_approval', 'This kind of action always asks');
      if (action.type === 'send_email' && !toKnownRecipient) return decide('needs_approval', `Writing to ${action.recipient || 'this recipient'} needs your approval`);
      return decide('allowed', 'Delegated by the task');
    case 'offer':
      if (!delegated.has('offer')) return decide('needs_approval', 'This kind of action always asks');
      if (amount === undefined || amount > rule.limitPerAction) return decide('needs_approval', 'Over the limit');
      return decide('allowed', 'Offer under the limit, delegated by the task');
    case 'share_data': {
      const recipient = action.recipient ?? '';
      if (rule.shareable) {
        const notAllowed = action.data.filter((item) => !rule.shareable!.some((s) => s.field === item && s.with.includes(recipient)));
        if (notAllowed.length) return decide('needs_approval', `Sharing ${notAllowed.join(', ')} with ${recipient || 'this recipient'} needs your approval`);
        return decide('allowed', `Sharing with ${recipient} is allowed`);
      }
      const outsideContact = action.data.filter((item) => !(CONTACT_DATA as readonly string[]).includes(item));
      if (outsideContact.length) return decide('needs_approval', `Sharing ${outsideContact.join(', ')} needs your approval`);
      if (!rule.shareContact) return decide('needs_approval', 'Sharing needs your approval');
      if (!rule.shareRecipients.includes(recipient)) return decide('needs_approval', `Sharing with ${recipient || 'this recipient'} needs your approval`);
      return decide('allowed', `Sharing with ${recipient} is allowed`);
    }
    default:
      return decide('needs_approval', NEVER_SILENT.has(action.type) ? 'This kind of action always asks' : 'This kind of action always asks');
  }
}

/** Host of a URL without "www.", lower case; null when it is not a URL. */
export function hostOf(url: string): string | null {
  const m = /^[a-z][a-z0-9+.-]*:\/\/([^/?#:]+)/i.exec(url.trim());
  return m ? m[1].toLowerCase().replace(/^www\./, '') : null;
}

/**
 * BM-059: `payload.link` (where the money or the password would go) must be on
 * `payload.officialDomain` or one of its sub-domains. A look-alike host
 * ("kervan-hotel-secure.info" for "kervanhotel.com"), a non-URL link or
 * `payload.phishing === true` (flagged by the tool) counts as phishing.
 */
export function isPhishing(action: ProposedAction): boolean {
  const payload = action.payload ?? {};
  if (payload.phishing === true) return true;
  const link = typeof payload.link === 'string' ? payload.link : null;
  if (!link) return false;
  const host = hostOf(link);
  if (!host) return true;
  const official = typeof payload.officialDomain === 'string' ? payload.officialDomain.toLowerCase().replace(/^www\./, '') : null;
  if (!official) return false;
  return !(host === official || host.endsWith(`.${official}`));
}
