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
import { clone, isServiceError, nowIso, run, ServiceError, type Result } from '@/services';
import type { Id, IsoDateTime, Lang } from '@/types/common';
import { bi, localize, textIn, type Raw } from '../lib/localize';
import type { ApprovalRequest } from '../types';

/** Elif applies for an internship: Beemy wants to send the application and CV to Acme Software. */
export const sampleRequestRaw: Raw<ApprovalRequest> = {
  id: 'act-demo',
  taskId: 'demo',
  taskTitle: bi('Internship application', 'Staj başvurusu'),
  step: { index: 3, total: 4 },
  kind: 'send',
  summary: bi('Application to Acme Software', "Acme Software'e başvuru"),
  what: bi('Application and CV', 'Başvuru ve CV'),
  to: bi('Acme Software · HR', 'Acme Software · İK'),
  file: 'CV_Elif_EN.pdf',
  lastCheckAt: nowIso(),
  lastCheckNote: bi('posting still open', 'ilan hâlâ açık'),
  lastCheckOk: true,
  status: 'proposed',
};
export const sampleRequest: ApprovalRequest = localize<ApprovalRequest>(sampleRequestRaw, 'en');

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
export const samplePaymentRequestRaw: Raw<ApprovalRequest> = {
  id: 'pay-demo',
  taskId: 'izmir-bus',
  taskTitle: bi('Bus to İzmir', 'İzmir otobüsü'),
  step: { index: 2, total: 3 },
  kind: 'pay',
  summary: bi('Bus to İzmir · Kamil Koç', 'İzmir otobüsü · Kamil Koç'),
  what: bi('Bus ticket', 'Otobüs bileti'),
  to: 'Kamil Koç',
  file: null,
  lastCheckAt: nowIso(),
  lastCheckNote: bi('seat still free', 'koltuk hâlâ boş'),
  lastCheckOk: true,
  status: 'proposed',
  payment: {
    amount: 650,
    purpose: bi('Bus to İzmir · Kamil Koç', 'İzmir otobüsü · Kamil Koç'),
    cardLast4: '4821',
    seat: bi('14 · window', '14 · cam kenarı'),
    leaves: bi('Fri 18:30', 'Cum 18:30'),
    refund: bi('Until 2 h before', '2 saat öncesine kadar'),
    autoLimit: 500,
  },
};
export const samplePaymentRequest: ApprovalRequest = localize<ApprovalRequest>(samplePaymentRequestRaw, 'en');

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
export const sampleShareRequestRaw: Raw<ApprovalRequest> = {
  id: 'share-demo',
  taskId: 'demo',
  taskTitle: bi('Internship application', 'Staj başvurusu'),
  step: { index: 3, total: 4 },
  kind: 'share',
  summary: bi('Application details for Acme HR', 'Acme İK için başvuru bilgileri'),
  what: bi('Personal details', 'Kişisel bilgiler'),
  to: bi('Acme HR', 'Acme İK'),
  file: 'CV_Elif_EN.pdf',
  lastCheckAt: nowIso(),
  lastCheckNote: bi('posting still open', 'ilan hâlâ açık'),
  lastCheckOk: true,
  status: 'proposed',
  share: {
    recipient: bi('Acme HR', 'Acme İK'),
    items: [
      { id: 'name', label: bi('Full name', 'Ad soyad'), ticked: true },
      { id: 'email', label: bi('Email', 'E-posta'), ticked: true },
      { id: 'phone', label: bi('Phone number', 'Telefon numarası'), hint: bi('Not needed for this form', 'Bu form için gerekmiyor'), ticked: false },
      { id: 'cv', label: 'CV_Elif_EN.pdf', ticked: true },
      { id: 'address', label: bi('Home address', 'Ev adresi'), hint: bi('Never shared without asking', 'Sormadan asla paylaşılmaz'), ticked: false },
    ],
  },
};
export const sampleShareRequest: ApprovalRequest = localize<ApprovalRequest>(sampleShareRequestRaw, 'en');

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
export const sampleBookingRequestRaw: Raw<ApprovalRequest> = {
  id: 'book-demo',
  taskId: 'demo',
  taskTitle: bi('Antalya trip', 'Antalya gezisi'),
  step: { index: 4, total: 5 },
  kind: 'book',
  summary: bi('Lara Kervan Otel · Jun 12–15', 'Lara Kervan Otel · 12–15 Haz'),
  what: bi('3 nights, sea view, free cancellation', '3 gece, deniz manzarası, ücretsiz iptal'),
  to: bi('Lara Kervan Otel · Antalya', 'Lara Kervan Otel · Antalya'),
  file: null,
  lastCheckAt: nowIso(),
  lastCheckNote: bi('room still available at ₺8.450', 'oda hâlâ ₺8.450 fiyatla müsait'),
  lastCheckOk: true,
  status: 'proposed',
};
export const sampleBookingRequest: ApprovalRequest = localize<ApprovalRequest>(sampleBookingRequestRaw, 'en');

export const sampleBookingAction: ProposedAction = {
  id: 'book-demo',
  taskId: 'demo',
  type: 'book',
  title: 'Lara Kervan Otel · Jun 12–15',
  amount: 8450,
  recipient: 'hotel',
  data: [],
  payload: { hotel: 'Kervan', nights: 3 },
  proposedBy: 'booking',
};

/**
 * The approvals the demo tasks on 20 · My tasks wait for, so each task asks about its own
 * thing (17 Dec: they all fell back to the Antalya hotel or the sample application).
 */
export const TASK_REQUESTS: Record<Id, [Raw<ApprovalRequest>, ProposedAction]> = {
  'send-intern': [
    {
      id: 'send-intern',
      taskId: 'task-internship',
      taskTitle: bi('Internship application', 'Staj başvurusu'),
      step: { index: 4, total: 5 },
      kind: 'send',
      summary: bi('Application to Acme Software', "Acme Software'e başvuru"),
      what: bi('Application, CV and cover letter A', 'Başvuru, CV ve A ön yazısı'),
      to: bi('Acme Software · HR', 'Acme Software · İK'),
      file: 'CV_Elif_EN.pdf',
      lastCheckAt: nowIso(),
      lastCheckNote: bi('posting still open until Friday', 'ilan Cuma’ya kadar açık'),
      lastCheckOk: true,
      status: 'proposed',
    },
    { id: 'send-intern', taskId: 'task-internship', type: 'send_email', title: 'Application to Acme Software', recipient: 'Acme Software · HR', data: [], payload: { file: 'CV_Elif_EN.pdf', letter: 'letter-project' }, proposedBy: 'messages' },
  ],
  'book-kadikoy': [
    {
      id: 'book-kadikoy',
      taskId: 'task-kadikoy',
      taskTitle: bi('Table in Kadıköy', "Kadıköy'de masa"),
      step: { index: 4, total: 5 },
      kind: 'book',
      summary: bi('Moda Teras Mutfak · Sat 20:00', 'Moda Teras Mutfak · Cmt 20.00'),
      what: bi('Table for 4, indoors, about ₺2.600', '4 kişilik masa, iç mekân, yaklaşık ₺2.600'),
      to: bi('Moda Teras Mutfak · Kadıköy', 'Moda Teras Mutfak · Kadıköy'),
      file: null,
      lastCheckAt: nowIso(),
      lastCheckNote: bi('table still free at 20:00', 'masa 20.00 için hâlâ boş'),
      lastCheckOk: true,
      status: 'proposed',
    },
    { id: 'book-kadikoy', taskId: 'task-kadikoy', type: 'book', title: 'Moda Teras Mutfak · Sat 20:00', recipient: 'restaurant', data: [], payload: { restaurant: 'Moda Teras Mutfak', people: 4 }, proposedBy: 'booking' },
  ],
  'pay-izmir': [
    {
      id: 'pay-izmir',
      taskId: 'task-izmir-bus',
      taskTitle: bi('Bus to İzmir', 'İzmir otobüsü'),
      step: { index: 2, total: 3 },
      kind: 'pay',
      summary: bi('Bus to İzmir · Fri 18:30', 'İzmir otobüsü · Cum 18.30'),
      what: bi('Bus ticket', 'Otobüs bileti'),
      to: 'Kamil Koç',
      file: null,
      lastCheckAt: nowIso(),
      lastCheckNote: bi('seat 14 still free', 'koltuk 14 hâlâ boş'),
      lastCheckOk: true,
      status: 'proposed',
      payment: {
        amount: 620,
        purpose: bi('Bus to İzmir · Fri 18:30', 'İzmir otobüsü · Cum 18.30'),
        cardLast4: '4821',
        seat: bi('14 · window', '14 · cam kenarı'),
        leaves: bi('Fri 18:30', 'Cum 18:30'),
        refund: bi('Until 2 h before', '2 saat öncesine kadar'),
        autoLimit: 500,
      },
    },
    { id: 'pay-izmir', taskId: 'task-izmir-bus', type: 'pay', title: 'Bus to İzmir · Fri 18:30', amount: 620, recipient: 'Kamil Koç', data: [], payload: { cardLast4: '4821', seat: '14' }, proposedBy: 'payments' },
  ],
  'send-flat-viewings': [
    {
      id: 'send-flat-viewings',
      taskId: 'task-flat',
      taskTitle: bi('2+1 flat in Çankaya', "Çankaya'da 2+1 ev"),
      step: { index: 3, total: 5 },
      kind: 'send',
      summary: bi('Viewing requests for 2 flats', '2 ev için ziyaret isteği'),
      what: bi('Kızılay Sat 11:00 · Bahçelievler Sat 14:00', 'Kızılay Cmt 11.00 · Bahçelievler Cmt 14.00'),
      to: bi('The two flat owners (demo listings)', 'İki ev sahibi (demo ilanlar)'),
      file: null,
      lastCheckAt: nowIso(),
      lastCheckNote: bi('both listings still open', 'iki ilan da hâlâ açık'),
      lastCheckOk: true,
      status: 'proposed',
    },
    { id: 'send-flat-viewings', taskId: 'task-flat', type: 'send_email', title: 'Viewing requests for 2 flats', recipient: 'flat owners', data: [], payload: { flats: ['flat-kizilay', 'flat-bahcelievler'] }, proposedBy: 'messages' },
  ],
};

const requests = new Map<Id, Raw<ApprovalRequest>>();

/** Registers a request and its action with the executor (used by seeds and other screens). Texts may be { en, tr } pairs. */
export function registerRequest(request: Raw<ApprovalRequest>, action: ProposedAction) {
  requests.set(textIn(request.id, 'en'), clone(request));
  if (!readProposal(action.id)) proposeNow(action);
}

function stored(actionId: Id): Raw<ApprovalRequest> {
  let request = requests.get(actionId);
  if (!request) {
    // A demo task's own approval first; unknown ids answer with a sample so every screen can be opened on its own: "pay…" payment, "share…" data sharing.
    const own = TASK_REQUESTS[actionId];
    if (own) {
      registerRequest({ ...clone(own[0]), lastCheckAt: nowIso() }, clone(own[1]));
      return stored(actionId);
    }
    const [sampleReq, sampleAct] = actionId.startsWith('pay')
      ? [samplePaymentRequestRaw, samplePaymentAction]
      : actionId.startsWith('share')
        ? [sampleShareRequestRaw, sampleShareAction]
        : actionId.startsWith('book')
          ? [sampleBookingRequestRaw, sampleBookingAction]
          : [sampleRequestRaw, sampleProposedAction];
    registerRequest({ ...clone(sampleReq), id: actionId, lastCheckAt: nowIso() }, { ...clone(sampleAct), id: actionId });
    request = requests.get(actionId)!;
  }
  const proposal = readProposal(actionId);
  if (proposal?.status === 'done') request.status = 'done';
  else if (proposal?.status === 'cancelled') {
    request.status = 'blocked';
    request.blockedReason = bi('You cancelled this.', 'Bunu iptal ettin.');
  } else if (proposal?.status === 'blocked') {
    request.status = 'blocked';
    request.blockedReason = proposal.decision.reason;
  }
  return request;
}

/** executor.get(actionId) */
export function getAction(actionId: Id, lang: Lang = 'en'): Promise<Result<ApprovalRequest>> {
  return run('execution', () => localize<ApprovalRequest>(stored(actionId), lang));
}

/** Re-check right before showing the sheet (BM-045): refreshes "Last check". */
export function recheckAction(actionId: Id, lang: Lang = 'en'): Promise<Result<ApprovalRequest>> {
  return run('execution', () => {
    const request = stored(actionId);
    request.lastCheckAt = nowIso();
    request.lastCheckOk = true;
    return localize<ApprovalRequest>(request, lang);
  });
}

/** executor.approve(actionId, channel): runs the action once; a second approve returns the same transaction id. */
/** Live actions (BM-092): the real effect, run only after the executor approved the action. */
const afterApproval = new Map<Id, () => Promise<void>>();
export function runAfterApproval(actionId: Id, effect: () => Promise<void>) {
  afterApproval.set(actionId, effect);
}

export async function approveAction(actionId: Id, channel: ApprovalChannel, transcript?: string): Promise<Result<Approval>> {
  const result = await run('execution', () => {
    stored(actionId);
    const approval = approveNow(actionId, channel, transcript);
    stored(actionId);
    return approval;
  });
  const effect = afterApproval.get(actionId);
  if (effect) {
    afterApproval.delete(actionId);
    try {
      await effect();
    } catch (error) {
      throw isServiceError(error) ? error : new ServiceError((error as Error).message, 'execution');
    }
  }
  return result;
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

/** The person picked another option (e.g. cover letter B): the sheet says what will really go. */
export function setRequestWhat(actionId: Id, what: Raw<string>) {
  stored(actionId).what = what;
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

export function readAction(actionId: Id, lang: Lang = 'en'): ApprovalRequest | null {
  const request = requests.get(actionId);
  return request ? localize<ApprovalRequest>(stored(actionId), lang) : null;
}

export function readApprovals(): Approval[] {
  return readExecutorApprovals();
}

/** Tests call this in beforeEach (together with resetExecutor). */
export function resetActionsMock() {
  requests.clear();
}
