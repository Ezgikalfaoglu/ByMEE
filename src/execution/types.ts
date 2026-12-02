/**
 * Execution layer models (BM-029, Berfin), from the User Stories doc "1.4 Data
 * models": ProposedAction, Decision, Approval and LogEntry. Every
 * state-changing call goes through the executor and writes a LogEntry; the
 * screens never call tools directly.
 */

import type { Id, IsoDateTime, Money } from '@/types/common';

export type AgentName = 'calendar' | 'flights' | 'prices' | 'booking' | 'messages' | 'payments';

/** Payment, deposit, contract and data sharing are separate types (BM-037). */
export type ActionType =
  | 'book'
  | 'pay'
  | 'deposit'
  | 'contract'
  | 'send_email'
  | 'share_data'
  | 'calendar_add'
  | 'delete'
  | 'offer';

export type ProposedAction = {
  id: Id;
  taskId: Id;
  type: ActionType;
  /** Short line for the log, e.g. "Application to Acme Software". */
  title: string;
  amount?: Money;
  recipient?: string;
  /** Personal data the action would share, e.g. ['phone', 'email']. */
  data: string[];
  /** Whatever the tool needs; the executor does not look inside. */
  payload: Record<string, unknown>;
  proposedBy: AgentName;
};

export type DecisionResult = 'allowed' | 'needs_approval' | 'blocked';

export type Decision = {
  result: DecisionResult;
  reason: string;
  ruleId: Id | null;
  checkedAt: IsoDateTime;
};

/** 'tap' = button, 'voice' = "yes, send it", 'slide' = slide to pay. */
export type ApprovalChannel = 'tap' | 'voice' | 'slide';

export type Approval = {
  actionId: Id;
  decision: 'approved' | 'changed' | 'cancelled';
  approvedBy: 'you';
  channel: ApprovalChannel;
  transcript?: string;
  /** Set once the action ran; the same action never runs twice. */
  transactionId: Id | null;
  at: IsoDateTime;
};

export type ActionStatus = 'proposed' | 'waiting' | 'done' | 'blocked' | 'cancelled';

export type LogStatus = 'approved' | 'blocked' | 'auto' | 'waiting';

export type LogEntry = {
  id: Id;
  at: IsoDateTime;
  title: string;
  actor: AgentName | 'beemy';
  status: LogStatus;
  taskId: Id;
  actionId?: Id;
  approvedBy?: 'you';
  channel?: ApprovalChannel;
  amount?: Money;
  dataShared: string[];
  ruleId?: Id | null;
  transcript?: string;
  transactionId?: Id;
  /** Decision result or reason, e.g. "needs_approval · over the limit". */
  result?: string;
};
