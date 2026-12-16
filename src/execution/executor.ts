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
 * The decision itself is `check()` in checks.ts (BM-037) over the BM-013 rules.
 * Tools are simulated: running an action only records a transaction id.
 *
 * BM-045: right before a binding action runs, `recheck()` compares the latest
 * price, availability and terms with the proposal. A change means nothing runs:
 * the proposal keeps waiting with `recheck.changed`, the plan pauses and 22
 * opens 41. Transaction ids go through `withIdempotency`, so a repeated approve
 * never runs the tool twice.
 */

import { readRule } from '@/features/authority/data/authority.mock';
import type { AuthorityRule } from '@/features/authority/types';
import { clone, nowIso, run, type Result } from '@/services';
import type { Condition, Id } from '@/types/common';
import { HARD_CAP, check } from './checks';
import { applyGlobalPermissions, readGlobalPermissions } from './globalPermissions';
import { newTransactionId, resetIdempotency, withIdempotency } from './idempotency';
import { appendLog } from './log';
import { describeDiff, recheck, resetRecheck, type RecheckResult } from './recheck';
import type { ActionStatus, Approval, ApprovalChannel, Decision, ProposedAction } from './types';

export type ExecutorConfig = {
  /** Where rules come from; the authority store by default. */
  getRule: (taskId: Id) => AuthorityRule | null;
  /** Research condition: A asks before every binding action, B uses the rule. */
  condition: Condition;
  /** Dry run: decisions and logs as usual, but nothing is marked as executed. */
  dryRun: boolean;
  /** Above this amount nothing runs even with approval (BM-037). */
  hardCap: number;
  /** When set, recipients outside the list are blocked (BM-037). */
  allowedRecipients: string[] | null;
  /** BM-091: in live mode with Google connected, e-mail only to these addresses (else null). */
  emailAllowList: string[] | null;
  /**
   * BM-072: 'on' reads the user's global permissions (50) when an action is first proposed; nothing
   * changes while no source is connected. Research runs set 'off': the settings are never read.
   */
  globalPermissions: 'on' | 'off';
  now: () => Date;
};

const defaults: ExecutorConfig = {
  getRule: readRule,
  condition: 'B',
  dryRun: false,
  hardCap: HARD_CAP,
  allowedRecipients: null,
  emailAllowList: null,
  globalPermissions: 'on',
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
  /** Result of the last re-check before running (BM-045); set when it found a change. */
  recheck?: RecheckResult;
};

export class ExecutorError extends Error {
  constructor(message: string, readonly actionId: Id) {
    super(message);
    this.name = 'ExecutorError';
  }
}

/** The re-check found a change: nothing ran, the task should show 41 Plan changed. */
export class PlanChangedError extends ExecutorError {
  constructor(actionId: Id, readonly result: RecheckResult) {
    super(`Changed before running: ${describeDiff(result.diff)}`, actionId);
    this.name = 'PlanChangedError';
  }
}

const proposals = new Map<Id, Proposal>();
const approvals: Approval[] = [];

/** Pure decision for an action under a rule (null = no rule): the BM-037 checks with the executor's globals. */
export function decide(action: ProposedAction, rule: AuthorityRule | null, now: Date = config.now()): Decision {
  return check(action, rule, { hardCap: config.hardCap, allowedRecipients: config.allowedRecipients, emailAllowList: config.emailAllowList, condition: config.condition, now });
}

/** Synchronous propose for mocks and tests; `propose` wraps it with the mock delay. */
export function proposeNow(action: ProposedAction): Decision {
  const existing = proposals.get(action.id);
  if (existing) return clone(existing.decision);

  const byRule = decide(action, config.getRule(action.taskId));
  // BM-072: only here, for new actions. Waiting actions and the re-check before running keep their rules.
  const decision = config.globalPermissions === 'on' ? applyGlobalPermissions(byRule, action, readGlobalPermissions()) : byRule;
  const proposal: Proposal = { action: clone(action), decision, status: 'waiting', approval: null };

  if (decision.result === 'allowed') {
    proposal.status = config.dryRun ? 'waiting' : 'done';
    const transactionId = config.dryRun ? null : withIdempotency(action.id, newTransactionId);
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
export function approve(actionId: Id, channel: ApprovalChannel, transcript?: string, dataShared?: string[]): Promise<Result<Approval>> {
  return run('execution', () => approveNow(actionId, channel, transcript, dataShared));
}

/** `dataShared` narrows a share_data action to the items the user ticked (38); the log lists exactly those. */
export function approveNow(actionId: Id, channel: ApprovalChannel, transcript?: string, dataShared?: string[]): Approval {
  const proposal = proposalOf(actionId);
  if (proposal.approval?.decision === 'approved') return clone(proposal.approval);
  if (proposal.status === 'blocked') throw new ExecutorError(`Blocked: ${proposal.decision.reason}`, actionId);
  if (proposal.status === 'cancelled') throw new ExecutorError('This action was cancelled', actionId);
  if (dataShared && proposal.action.type === 'share_data') proposal.action.data = [...dataShared];

  // BM-045: the latest terms right before acting. A change pauses the task instead of running.
  const checked = recheck(proposal.action);
  if (checked.changed) {
    proposal.recheck = checked;
    proposal.status = 'waiting';
    appendLog({
      taskId: proposal.action.taskId,
      actionId,
      title: `${proposal.action.title} · changed before running`,
      actor: 'beemy',
      status: 'waiting',
      amount: proposal.action.amount,
      ruleId: proposal.decision.ruleId,
      result: `plan changed · ${describeDiff(checked.diff)}`,
    });
    throw new PlanChangedError(actionId, checked);
  }
  proposal.recheck = undefined;

  const transactionId = config.dryRun ? null : withIdempotency(actionId, newTransactionId);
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

/** Every proposal so far, e.g. to cancel the pending ones on 40 Emergency stop. */
export function readProposals(): Proposal[] {
  return clone([...proposals.values()]);
}

export function readApprovals(): Approval[] {
  return clone(approvals);
}

/** Tests call this in beforeEach. Keeps the config. */
export function resetExecutor() {
  proposals.clear();
  approvals.length = 0;
  config = { ...defaults };
  resetIdempotency();
  resetRecheck();
}
