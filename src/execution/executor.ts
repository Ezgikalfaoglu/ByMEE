/**
 * Executor (BM-029, Berfin): the one gate every state-changing call goes
 * through, so the model can never act on its own.
 *
 *   propose(action) → Decision   allowed | needs_approval | blocked (+ reason)
 *   approve(actionId, channel) → Approval with a transactionId
 *   cancel(actionId) → void
 *
 * Without a matching AuthorityRule the decision is needs_approval, never
 * allowed. An allowed action runs at once; needs_approval waits for 36/37/38;
 * blocked never runs. Every call writes a LogEntry (time, actor, result).
 * The checks behind the decision are the BM-013 rules (BM-037 extends them).
 * Tools are simulated: running an action only records a transaction id.
 */

import { readRule } from '@/features/authority/data/authority.mock';
import { decideBooking, decidePayment, decideShareContact } from '@/features/authority/lib/authority';
import type { AuthorityRule } from '@/features/authority/types';
import { clone, nextId, nowIso, run, type Result } from '@/services';
import type { Condition, Id } from '@/types/common';
import { appendLog } from './log';
import type { ActionStatus, Approval, ApprovalChannel, Decision, DecisionResult, ProposedAction } from './types';

export type ExecutorConfig = {
  /** Where rules come from; the authority store by default. */
  getRule: (taskId: Id) => AuthorityRule | null;
  /** Research condition: A asks before every binding action, B uses the rule. */
  condition: Condition;
  /** Dry run: decisions and logs as usual, but nothing is marked as executed. */
  dryRun: boolean;
  now: () => Date;
};

const defaults: ExecutorConfig = {
  getRule: readRule,
  condition: 'B',
  dryRun: false,
  now: () => new Date(),
};

let config: ExecutorConfig = { ...defaults };

export function configureExecutor(patch: Partial<ExecutorConfig>) {
  config = { ...config, ...patch };
}

export type Proposal = {
  action: ProposedAction;
  decision: Decision;
  status: ActionStatus;
  approval: Approval | null;
};

const proposals = new Map<Id, Proposal>();
const approvals: Approval[] = [];

export class ExecutorError extends Error {
  constructor(message: string, readonly actionId: Id) {
    super(message);
    this.name = 'ExecutorError';
  }
}

const toResult = (d: 'auto' | 'needs_approval' | 'blocked'): DecisionResult => (d === 'auto' ? 'allowed' : d);

/** Pure decision for an action under a rule (null = no rule). Exported for tests and BM-037. */
export function decide(action: ProposedAction, rule: AuthorityRule | null, now: Date = config.now()): Decision {
  const checkedAt = now.toISOString();
  if (!rule) {
    return { result: 'needs_approval', reason: 'No permission rule for this task', ruleId: null, checkedAt };
  }
  const base = { ruleId: rule.id, checkedAt };
  switch (action.type) {
    case 'book': {
      const result = toResult(decideBooking(rule, action.amount ?? Number.NaN, config.condition, now));
      const reason =
        result === 'allowed'
          ? 'Under the limit, booking allowed'
          : result === 'blocked'
            ? 'Invalid amount'
            : config.condition === 'A'
              ? 'Condition A asks before every action'
              : (action.amount ?? 0) > rule.limitPerAction
                ? 'Over the limit'
                : 'The rule asks before booking';
      return { result, reason, ...base };
    }
    case 'pay': {
      const result = toResult(decidePayment(rule, action.amount ?? Number.NaN));
      return { result, reason: result === 'blocked' ? 'The saved card may not be used' : 'Payments always ask first', ...base };
    }
    case 'share_data': {
      const recipient = action.recipient ?? '';
      const result = toResult(decideShareContact(rule, recipient, now));
      return { result, reason: result === 'allowed' ? `Sharing with ${recipient} is allowed` : 'Sharing needs your approval', ...base };
    }
    default:
      return { result: 'needs_approval', reason: 'This kind of action always asks', ...base };
  }
}

/** Synchronous propose for mocks and tests; `propose` wraps it with the mock delay. */
export function proposeNow(action: ProposedAction): Decision {
  const existing = proposals.get(action.id);
  if (existing) return clone(existing.decision);

  const decision = decide(action, config.getRule(action.taskId));
  const proposal: Proposal = { action: clone(action), decision, status: 'waiting', approval: null };

  if (decision.result === 'allowed') {
    proposal.status = config.dryRun ? 'waiting' : 'done';
    const transactionId = config.dryRun ? null : nextId('tx');
    proposal.approval = transactionId
      ? { actionId: action.id, decision: 'approved', approvedBy: 'you', channel: 'tap', transactionId, at: nowIso() }
      : null;
    appendLog({
      taskId: action.taskId,
      actionId: action.id,
      title: `${action.title} · allowed`,
      actor: action.proposedBy,
      status: 'auto',
      amount: action.amount,
      dataShared: action.type === 'share_data' ? action.data : [],
      ruleId: decision.ruleId,
      transactionId: transactionId ?? undefined,
      result: `allowed · ${decision.reason}`,
    });
  } else if (decision.result === 'blocked') {
    proposal.status = 'blocked';
    appendLog({
      taskId: action.taskId,
      actionId: action.id,
      title: `${action.title} · blocked`,
      actor: action.proposedBy,
      status: 'blocked',
      amount: action.amount,
      ruleId: decision.ruleId,
      result: `blocked · ${decision.reason}`,
    });
  } else {
    appendLog({
      taskId: action.taskId,
      actionId: action.id,
      title: `${action.title} · needs your approval`,
      actor: action.proposedBy,
      status: 'waiting',
      amount: action.amount,
      ruleId: decision.ruleId,
      result: `needs_approval · ${decision.reason}`,
    });
  }

  proposals.set(action.id, proposal);
  return clone(decision);
}

/** executor.propose(action) → Decision. Nothing runs unless the decision is allowed. */
export function propose(action: ProposedAction): Promise<Result<Decision>> {
  return run('execution', () => proposeNow(action));
}

function proposalOf(actionId: Id): Proposal {
  const proposal = proposals.get(actionId);
  if (!proposal) throw new ExecutorError(`Unknown action ${actionId}`, actionId);
  return proposal;
}

/**
 * executor.approve(actionId, channel): runs the action once. Approving again
 * returns the same transaction id instead of running it again.
 */
export function approve(actionId: Id, channel: ApprovalChannel, transcript?: string): Promise<Result<Approval>> {
  return run('execution', () => approveNow(actionId, channel, transcript));
}

export function approveNow(actionId: Id, channel: ApprovalChannel, transcript?: string): Approval {
  const proposal = proposalOf(actionId);
  if (proposal.approval?.decision === 'approved') return clone(proposal.approval);
  if (proposal.status === 'blocked') throw new ExecutorError(`Blocked: ${proposal.decision.reason}`, actionId);
  if (proposal.status === 'cancelled') throw new ExecutorError('This action was cancelled', actionId);

  const transactionId = config.dryRun ? null : nextId('tx');
  const approval: Approval = {
    actionId,
    decision: 'approved',
    approvedBy: 'you',
    channel,
    transcript: channel === 'voice' ? transcript ?? '' : undefined,
    transactionId,
    at: nowIso(),
  };
  proposal.approval = approval;
  proposal.status = config.dryRun ? 'waiting' : 'done';
  approvals.push(approval);
  appendLog({
    taskId: proposal.action.taskId,
    actionId,
    title: `${proposal.action.title} · approved by ${channel}`,
    actor: 'beemy',
    status: 'approved',
    approvedBy: 'you',
    channel,
    amount: proposal.action.amount,
    dataShared: proposal.action.type === 'share_data' ? proposal.action.data : [],
    ruleId: proposal.decision.ruleId,
    transcript: approval.transcript,
    transactionId: transactionId ?? undefined,
    result: 'approved',
  });
  return clone(approval);
}

/** executor.cancel(actionId): nothing runs; the step is blocked with "You cancelled this." */
export function cancel(actionId: Id): Promise<Result<void>> {
  return run('execution', () => cancelNow(actionId));
}

export function cancelNow(actionId: Id): void {
  const proposal = proposalOf(actionId);
  if (proposal.status === 'done') throw new ExecutorError('This action already ran', actionId);
  if (proposal.status === 'cancelled') return;
  const approval: Approval = {
    actionId,
    decision: 'cancelled',
    approvedBy: 'you',
    channel: 'tap',
    transactionId: null,
    at: nowIso(),
  };
  proposal.approval = approval;
  proposal.status = 'cancelled';
  approvals.push(approval);
  appendLog({
    taskId: proposal.action.taskId,
    actionId,
    title: `${proposal.action.title} · cancelled`,
    actor: 'beemy',
    status: 'blocked',
    approvedBy: 'you',
    amount: proposal.action.amount,
    ruleId: proposal.decision.ruleId,
    result: 'cancelled · You cancelled this.',
  });
}

/** executor.get(actionId): the action with its decision, status and approval. */
export function getProposal(actionId: Id): Promise<Result<Proposal>> {
  return run('execution', () => clone(proposalOf(actionId)));
}

export function readProposal(actionId: Id): Proposal | null {
  const proposal = proposals.get(actionId);
  return proposal ? clone(proposal) : null;
}

export function readApprovals(): Approval[] {
  return clone(approvals);
}

/** Tests call this in beforeEach. Keeps the config. */
export function resetExecutor() {
  proposals.clear();
  approvals.length = 0;
  config = { ...defaults };
}
