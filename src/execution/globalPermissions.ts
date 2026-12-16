/**
 * Global permissions from 50 Permissions and approval rules (BM-072, Eda; agreed with Ezgi on 16 Dec).
 *
 * The task's own rule (35, BM-013) decides first, as before. Then the user's global settings may only
 * make that decision more careful, with one agreed exception (small payments under Ask):
 *
 * 1. Blocked stays blocked.
 * 2. Never → blocked, approval or not.
 * 3. Over "Always ask over" (₺5.000 by default) → asks, whatever the row says.
 * 4. Payments on Ask → up to "Auto approve up to" (₺200) runs without asking; above it asks.
 * 5. Any other row on Ask → asks.
 * 6. Auto (and actions with no row: offer, contract) → the task's own decision.
 *
 * - No source connected (tests, and before the app connects one) → nothing changes.
 * - The executor applies this only when an action is first proposed: changing a setting never changes
 *   an action that is already waiting, and the re-check before running (BM-045) does not read it.
 * - Research runs set `globalPermissions: 'off'` on the executor, so the settings are never read there;
 *   the run record says "global permissions off" (eval/e2e/flow.ts).
 */

import type { Money } from '@/types/common';
import type { ActionType, Decision, ProposedAction } from './types';

export const PERMISSION_TYPES = ['payments', 'emails', 'calendar', 'share', 'delete'] as const;
export type PermissionType = (typeof PERMISSION_TYPES)[number];

export const PERMISSION_MODES = ['ask', 'auto', 'never'] as const;
export type PermissionMode = (typeof PERMISSION_MODES)[number];

export type GlobalPermissions = {
  /** Every action with a higher amount asks. */
  askOver: Money;
  /** Payments on Ask run without asking up to this amount. Lower than askOver. */
  autoUpTo: Money;
  byType: Record<PermissionType, PermissionMode>;
};

/** Which row of 50 an executor action belongs to. */
export const PERMISSION_TYPE_OF: Partial<Record<ActionType, PermissionType>> = {
  pay: 'payments',
  deposit: 'payments',
  book: 'payments',
  send_email: 'emails',
  calendar_add: 'calendar',
  share_data: 'share',
  delete: 'delete',
};

const ROW_NAME: Record<PermissionType, string> = {
  payments: 'Payments',
  emails: 'Send emails',
  calendar: 'Calendar',
  share: 'Share personal data',
  delete: 'Delete things',
};

let source: (() => GlobalPermissions | null) | null = null;

/** The app connects where the settings come from (50's store). Not part of the executor config, so resetExecutor keeps it. */
export function connectGlobalPermissions(read: () => GlobalPermissions | null) {
  source = read;
}

export function disconnectGlobalPermissions() {
  source = null;
}

/** The settings now, or null when no source is connected. */
export function readGlobalPermissions(): GlobalPermissions | null {
  return source ? source() : null;
}

/** The task's decision made more careful by the global settings (see the list above). Pure. */
export function applyGlobalPermissions(decision: Decision, action: ProposedAction, p: GlobalPermissions | null): Decision {
  if (!p || decision.result === 'blocked') return decision;
  const type = PERMISSION_TYPE_OF[action.type];
  const mode = type ? p.byType[type] : 'auto';
  const amount = action.amount;
  const as = (result: Decision['result'], reason: string): Decision => ({ ...decision, result, reason });

  if (type && mode === 'never') return as('blocked', `You set ${ROW_NAME[type]} to Never`);
  if (amount !== undefined && amount > p.askOver) return as('needs_approval', `Over your ₺${p.askOver} ask limit`);
  if (type && mode === 'ask') {
    if (type === 'payments' && amount !== undefined && amount <= p.autoUpTo) {
      return as('allowed', `Under your ₺${p.autoUpTo} auto approve limit`);
    }
    return as('needs_approval', `You set ${ROW_NAME[type]} to Ask`);
  }
  return decision;
}
