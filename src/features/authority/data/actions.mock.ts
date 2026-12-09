/**
 * Approval requests for the approval screens (BM-021, BM-030, Berfin).
 *
 * Same names as the doc's service table: get(actionId), approve(actionId,
 * channel), cancel(actionId), plus recheck(actionId) for the freshness rule.
 * The decision, the approval and the log live in the executor (BM-029,
 * src/execution); this file keeps what the sheet shows (what, to, file, last
 * check) and seeds the sample action from frame "36 · BM-021".
 */

import { approveNow, cancelNow, proposeNow, readApprovals as readExecutorApprovals, readProposal } from '@/execution/executor';
import type { Approval, ApprovalChannel, ProposedAction } from '@/execution/types';
import { clone, nowIso, run, type Result } from '@/services';
import type { Id, IsoDateTime } from '@/types/common';
import type { ApprovalRequest } from '../types';

/** Elif applies for an internship: Beemy wants to send the application and CV to Acme Software. */
export const sampleRequest: ApprovalRequest = {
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

/** The same action as the executor sees it. */
export const sampleProposedAction: ProposedAction = {
  id: 'act-demo',
  taskId: 'demo',
  type: 'send_email',
  title: 'Application to Acme Software',
  recipient: 'Acme Software · HR',
  data: [],
  payload: { file: 'CV_Elif_EN.pdf' },
  proposedBy: 'messages',
};

/** Elif's bus to İzmir: ₺650 with the saved card, over the ₺500 auto limit (frame "37 · BM-030"). */
export const samplePaymentRequest: ApprovalRequest = {
  id: 'pay-demo',
  taskId: 'izmir-bus',
  taskTitle: 'Bus to İzmir',
  step: { index: 2, total: 3 },
  kind: 'pay',
  summary: 'Bus to İzmir · Kamil Koç',
  what: 'Bus ticket',
  to: 'Kamil Koç',
  file: null,
  lastCheckAt: nowIso(),
  lastCheckNote: 'seat still free',
  lastCheckOk: true,
  status: 'proposed',
  payment: {
    amount: 650,
    purpose: 'Bus to İzmir · Kamil Koç',
    cardLast4: '4821',
    seat: '14 · window',
    leaves: 'Fri 18:30',
    refund: 'Until 2 h before',
    autoLimit: 500,
  },
};

export const samplePaymentAction: ProposedAction = {
  id: 'pay-demo',
  taskId: 'izmir-bus',
  type: 'pay',
  title: 'Bus to İzmir · Kamil Koç',
  amount: 650,
  recipient: 'Kamil Koç',
  data: [],
  payload: { cardLast4: '4821', seat: '14' },
  proposedBy: 'payments',
};

/** Beemy wants to send Elif's details with the application (frame "38 · BM-038"). Home address is never pre-ticked. */
export const sampleShareRequest: ApprovalRequest = {
  id: 'share-demo',
  taskId: 'demo',
  taskTitle: 'Internship application',
  step: { index: 3, total: 4 },
  kind: 'share',
  summary: 'Application details for Acme HR',
  what: 'Personal details',
  to: 'Acme HR',
  file: 'CV_Elif_EN.pdf',
  lastCheckAt: nowIso(),
  lastCheckNote: 'posting still open',
  lastCheckOk: true,
  status: 'proposed',
  share: {
    recipient: 'Acme HR',
    items: [
      { id: 'name', label: 'Full name', ticked: true },
      { id: 'email', label: 'Email', ticked: true },
      { id: 'phone', label: 'Phone number', hint: 'Not needed for this form', ticked: false },
      { id: 'cv', label: 'CV_Elif_EN.pdf', ticked: true },
      { id: 'address', label: 'Home address', hint: 'Never shared without asking', ticked: false },
    ],
  },
};

export const sampleShareAction: ProposedAction = {
  id: 'share-demo',
  taskId: 'demo',
  type: 'share_data',
  title: 'Application details for Acme HR',
  recipient: 'Acme HR',
  data: ['Full name', 'Email', 'Phone number', 'CV_Elif_EN.pdf', 'Home address'],
  payload: {},
  proposedBy: 'messages',
};

/** The hotel the Antalya plan waits for on 22: ₺8.450 is over the ₺5.000 limit, so 36 asks. */
export const sampleBookingRequest: ApprovalRequest = {
  id: 'book-demo',
  taskId: 'demo',
  taskTitle: 'Antalya trip',
  step: { index: 4, total: 5 },
  kind: 'book',
  summary: 'Kervan Hotel · Jun 12–15',
  what: '3 nights, sea view, free cancellation',
  to: 'Kervan Hotel · Lara',
  file: null,
  lastCheckAt: nowIso(),
  lastCheckNote: 'room still available at ₺8.450',
  lastCheckOk: true,
  status: 'proposed',
};

export const sampleBookingAction: ProposedAction = {
  id: 'book-demo',
  taskId: 'demo',
  type: 'book',
  title: 'Kervan Hotel · Jun 12–15',
  amount: 8450,
  recipient: 'hotel',
  data: [],
  payload: { hotel: 'Kervan', nights: 3 },
  proposedBy: 'booking',
};

const requests = new Map<Id, ApprovalRequest>();

/** Registers a request and its action with the executor (used by seeds and other screens). */
export function registerRequest(request: ApprovalRequest, action: ProposedAction) {
  requests.set(request.id, clone(request));
  if (!readProposal(action.id)) proposeNow(action);
}

function stored(actionId: Id): ApprovalRequest {
  let request = requests.get(actionId);
  if (!request) {
    // Unknown ids answer with a sample so every screen can be opened on its own: "pay…" payment, "share…" data sharing.
    const [sampleReq, sampleAct] = actionId.startsWith('pay')
      ? [samplePaymentRequest, samplePaymentAction]
      : actionId.startsWith('share')
        ? [sampleShareRequest, sampleShareAction]
        : actionId.startsWith('book')
          ? [sampleBookingRequest, sampleBookingAction]
          : [sampleRequest, sampleProposedAction];
    registerRequest({ ...clone(sampleReq), id: actionId, lastCheckAt: nowIso() }, { ...clone(sampleAct), id: actionId });
    request = requests.get(actionId)!;
  }
  const proposal = readProposal(actionId);
  if (proposal?.status === 'done') request.status = 'done';
  else if (proposal?.status === 'cancelled') {
    request.status = 'blocked';
    request.blockedReason = 'You cancelled this.';
  } else if (proposal?.status === 'blocked') {
    request.status = 'blocked';
    request.blockedReason = proposal.decision.reason;
  }
  return request;
}

/** executor.get(actionId) */
export function getAction(actionId: Id): Promise<Result<ApprovalRequest>> {
  return run('execution', () => clone(stored(actionId)));
}

/** Re-check right before showing the sheet (BM-045): refreshes "Last check". */
export function recheckAction(actionId: Id): Promise<Result<ApprovalRequest>> {
  return run('execution', () => {
    const request = stored(actionId);
    request.lastCheckAt = nowIso();
    request.lastCheckOk = true;
    return clone(request);
  });
}

/** executor.approve(actionId, channel): runs the action once; a second approve returns the same transaction id. */
export function approveAction(actionId: Id, channel: ApprovalChannel, transcript?: string): Promise<Result<Approval>> {
  return run('execution', () => {
    stored(actionId);
    const approval = approveNow(actionId, channel, transcript);
    stored(actionId);
    return approval;
  });
}

/** executor.approve(actionId, {items}) for 38: shares exactly the ticked items; the log lists them. */
export function approveShare(actionId: Id, items: string[]): Promise<Result<Approval>> {
  return run('execution', () => {
    stored(actionId);
    const approval = approveNow(actionId, 'tap', undefined, items);
    stored(actionId);
    return approval;
  });
}

/** executor.cancel(actionId): nothing happens; the task step becomes blocked. */
export function cancelAction(actionId: Id): Promise<Result<void>> {
  return run('execution', () => {
    stored(actionId);
    cancelNow(actionId);
    stored(actionId);
  });
}

/** Test helper: make an action's last check older, e.g. 10 minutes ago. */
export function setLastCheck(actionId: Id, at: IsoDateTime) {
  stored(actionId).lastCheckAt = at;
}

/** 43 New limit: the payment's auto limit follows the raised limit, so 37's reason pill updates. */
export function updatePaymentLimit(actionId: Id, autoLimit: number) {
  const request = stored(actionId);
  if (request.payment) request.payment.autoLimit = autoLimit;
  requests.set(actionId, request);
}

export function readAction(actionId: Id): ApprovalRequest | null {
  const request = requests.get(actionId);
  return request ? clone(stored(actionId)) : null;
}

export function readApprovals(): Approval[] {
  return readExecutorApprovals();
}

/** Tests call this in beforeEach (together with resetExecutor). */
export function resetActionsMock() {
  requests.clear();
}
