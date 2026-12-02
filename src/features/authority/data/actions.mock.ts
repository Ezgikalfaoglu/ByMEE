/**
 * Mock executor for the approval screens (BM-021, Berfin).
 *
 * Same names as the doc's service table: get(actionId), approve(actionId,
 * channel), cancel(actionId), plus recheck(actionId) for the freshness rule.
 * Goes through `run('execution', …)` like every mock (BM-003). The sample
 * action is the one on frame "36 · BM-021 · Approval before action".
 * BM-029 (execution layer skeleton) grows the real executor out of this file.
 */

import { clone, nextId, nowIso, run, type Result } from '@/services';
import type { Id, IsoDateTime } from '@/types/common';
import type { ApprovalChannel, Approval, ProposedAction } from '../types';
import { appendAuthorityLog } from './authority.mock';

/** Elif applies for an internship: Beemy wants to send the application and CV to Acme Software. */
export const sampleAction: ProposedAction = {
  id: 'act-demo',
  taskId: 'demo',
  taskTitle: 'Internship application',
  step: { index: 3, total: 4 },
  kind: 'send',
  summary: 'Application to Acme Software',
  what: 'Application and CV',
  to: 'Acme Software · HR',
  file: 'CV_Elif_EN.pdf',
  lastCheckAt: nowIso(),
  lastCheckNote: 'posting still open',
  lastCheckOk: true,
  status: 'proposed',
};

const actions = new Map<Id, ProposedAction>();
const approvals: Approval[] = [];

function stored(actionId: Id): ProposedAction {
  const action = actions.get(actionId);
  if (action) return action;
  const fresh = { ...clone(sampleAction), id: actionId, lastCheckAt: nowIso() };
  actions.set(actionId, fresh);
  return fresh;
}

/** executor.get(actionId) */
export function getAction(actionId: Id): Promise<Result<ProposedAction>> {
  return run('execution', () => clone(stored(actionId)));
}

/** Re-check right before showing the sheet (BM-045): refreshes "Last check". */
export function recheckAction(actionId: Id): Promise<Result<ProposedAction>> {
  return run('execution', () => {
    const action = stored(actionId);
    action.lastCheckAt = nowIso();
    action.lastCheckOk = true;
    return clone(action);
  });
}

/**
 * executor.approve(actionId, channel): runs the action once. A second approve
 * of the same action returns the same transaction id instead of running again.
 */
export function approveAction(actionId: Id, channel: ApprovalChannel, transcript?: string): Promise<Result<Approval>> {
  return run('execution', () => {
    const action = stored(actionId);
    const existing = approvals.find((a) => a.actionId === actionId && a.decision === 'approved');
    if (existing) return clone(existing);
    const approval: Approval = {
      actionId,
      decision: 'approved',
      approvedBy: 'you',
      channel,
      transcript: channel === 'voice' ? transcript ?? '' : undefined,
      transactionId: nextId('tx'),
      at: nowIso(),
    };
    action.status = 'done';
    approvals.push(approval);
    appendAuthorityLog(action.taskId, `${action.summary} · approved by ${channel === 'voice' ? 'voice' : 'tap'} · ${approval.transactionId}`);
    return clone(approval);
  });
}

/** executor.cancel(actionId): nothing happens; the task step becomes blocked. */
export function cancelAction(actionId: Id): Promise<Result<Approval>> {
  return run('execution', () => {
    const action = stored(actionId);
    const approval: Approval = {
      actionId,
      decision: 'cancelled',
      approvedBy: 'you',
      channel: 'tap',
      transactionId: null,
      at: nowIso(),
    };
    action.status = 'blocked';
    action.blockedReason = 'You cancelled this.';
    approvals.push(approval);
    appendAuthorityLog(action.taskId, `${action.summary} · cancelled`);
    return clone(approval);
  });
}

/** Test helper: make an action's last check older, e.g. 10 minutes ago. */
export function setLastCheck(actionId: Id, at: IsoDateTime) {
  stored(actionId).lastCheckAt = at;
}

export function readAction(actionId: Id): ProposedAction | null {
  const action = actions.get(actionId);
  return action ? clone(action) : null;
}

export function readApprovals(): Approval[] {
  return clone(approvals);
}

/** Tests call this in beforeEach. */
export function resetActionsMock() {
  actions.clear();
  approvals.length = 0;
}
