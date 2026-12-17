/**
 * The talk with sellers for 28 Offers and negotiation (BM-067, Eda). Synthetic data.
 *
 * - The sample is frame 28: a used iPad Air, limit ₺4.000, TeknoBazaar still talking, Ayşe K. accepted ₺3.950.
 * - Beemy's offers are `offer` actions: inside the limit and delegated by the task they run in condition B;
 *   above the limit the executor asks (BM-037). That is the note "I won't go above ₺4.000 without asking you."
 * - acceptOffer() is "Accept ₺3.950": it proposes paying that price to the executor (→ 37 Payment approval).
 * - stopNegotiation() is "Stop": nothing more is offered or accepted, and a payment waiting on 37 is cancelled.
 */

import { cancelNow, propose, readProposal } from '@/execution';
import { registerRequest } from '@/features/authority/data/actions.mock';
import { bi } from '@/features/authority/lib/localize';
import { clone, nowIso, run, type Result } from '@/services';
import { tools } from '@/tools/registry';
import type { Id, Lang } from '@/types/common';
import type { TaskDefinition } from '@/types/taskDefinition';
import { formatMoney } from '@/utils/formatMoney';
import { bestOffer, type Negotiation } from '../lib/offers';

const L = (lang: Lang, en: string, tr: string) => (lang === 'tr' ? tr : en);

export const DEMO_LIMIT = 4000;

/** The task behind frame 28: Beemy may search, compare and make offers up to the limit; paying always asks. */
export function negotiationTask(lang: Lang, id: Id = 'demo'): TaskDefinition {
  return {
    id,
    title: L(lang, 'Used iPad Air', 'İkinci el iPad Air'),
    goal: L(lang, 'Buy a used iPad Air for ₺4.000 at most', 'En fazla ₺4.000’ye ikinci el iPad Air al'),
    hardConstraints: [
      { id: 'hc-budget', field: 'total_price', operator: 'lte', value: DEMO_LIMIT, label: L(lang, 'Up to ₺4.000', 'En fazla ₺4.000') },
    ],
    softPreferences: [],
    allowedActions: ['search', 'compare', 'offer'],
    partiesInScope: [],
    shareableData: [],
    documents: [],
    amountCap: DEMO_LIMIT,
    validFor: 'task',
    validUntil: null,
    condition: 'B',
    requestLanguage: lang,
    documentLanguage: lang,
    createdAt: '2026-12-07T10:00:00+03:00',
  };
}

function demoNegotiation(taskId: Id): Negotiation {
  return {
    taskId,
    item: { en: 'Used iPad Air', tr: 'İkinci el iPad Air' },
    limit: DEMO_LIMIT,
    stopped: false,
    sellers: [
      {
        id: 'seller-teknobazaar',
        name: 'TeknoBazaar',
        status: 'waiting',
        history: [
          { kind: 'asked', amount: 4400 },
          { kind: 'offered', amount: 3700 },
          { kind: 'counter', amount: 4050 },
          { kind: 'offered', amount: 3900 },
        ],
      },
      {
        id: 'seller-ayse',
        name: 'Ayşe K.',
        status: 'accepted',
        history: [
          { kind: 'asked', amount: 4300 },
          { kind: 'offered', amount: 3950 },
          { kind: 'accepted', amount: 3950 },
        ],
      },
    ],
  };
}

const talks = new Map<Id, Negotiation>();

function stored(taskId: Id): Negotiation {
  let n = talks.get(taskId);
  if (!n) {
    n = demoNegotiation(taskId);
    talks.set(taskId, n);
  }
  return n;
}

/** For other code and tests: use this talk for a task. */
export function setNegotiation(n: Negotiation) {
  talks.set(n.taskId, clone(n));
}

export function resetOffersMock() {
  talks.clear();
}

export function readNegotiation(taskId: Id): Negotiation {
  return clone(stored(taskId));
}

export function getNegotiation(taskId: Id): Promise<Result<Negotiation>> {
  return run('tasks', () => readNegotiation(taskId));
}

const acceptId = (taskId: Id, sellerId: Id) => `pay-offer-${taskId}-${sellerId}`;

export type AcceptOutcome =
  | { kind: 'done'; actionId: Id }
  | { kind: 'approve'; actionId: Id; screen: 'approve-payment' }
  | { kind: 'blocked'; actionId: Id; reason: string };

/**
 * "Accept ₺3.950": proposes paying the best offer. Same task and seller → same action id, so pressing
 * again never pays twice. After Stop, or when the offer is not the best one any more, nothing is proposed.
 */
export async function acceptOffer(taskId: Id, sellerId: Id, lang: Lang): Promise<Result<AcceptOutcome>> {
  const n = stored(taskId);
  if (n.stopped) throw new Error(L(lang, 'You stopped this negotiation.', 'Bu pazarlığı durdurdun.'));
  const best = bestOffer(n);
  if (!best || best.seller.id !== sellerId) throw new Error(L(lang, 'This offer is not available any more.', 'Bu teklif artık geçerli değil.'));

  const task = negotiationTask(lang, taskId);
  const actionId = acceptId(taskId, sellerId);
  const purpose = bi(`${n.item.en} · ${best.seller.name}`, `${n.item.tr} · ${best.seller.name}`);
  const action = tools.action.pay!.propose(
    actionId,
    { title: textOf(purpose, lang), amount: best.amount, recipient: best.seller.name, payload: { sellerId, simulated: true } },
    { task, lang },
  );
  const { data: decision } = await propose(action);

  if (decision.result === 'needs_approval') {
    registerRequest(
      {
        id: actionId,
        taskId,
        taskTitle: bi(negotiationTask('en').title, negotiationTask('tr').title),
        step: { index: 3, total: 3 },
        kind: 'pay',
        summary: purpose,
        what: bi(n.item.en, n.item.tr),
        to: best.seller.name,
        file: null,
        lastCheckAt: nowIso(),
        lastCheckNote: bi(`${best.seller.name} still accepts ${formatMoney(best.amount)}`, `${best.seller.name} hâlâ ${formatMoney(best.amount)} kabul ediyor`),
        lastCheckOk: true,
        status: 'proposed',
        payment: {
          amount: best.amount,
          purpose,
          cardLast4: '4821',
          seat: '—',
          leaves: '—',
          refund: bi('Check it before paying', 'Ödemeden önce kontrol et'),
          autoLimit: 500,
        },
      },
      action,
    );
    return { data: { kind: 'approve', actionId, screen: 'approve-payment' }, simulated: true };
  }
  if (decision.result === 'blocked') return { data: { kind: 'blocked', actionId, reason: decision.reason }, simulated: true };
  return { data: { kind: 'done', actionId }, simulated: true };
}

/** "Stop": no more offers, nothing accepted; a payment still waiting for approval is cancelled. */
export function stopNegotiation(taskId: Id): Promise<Result<Negotiation>> {
  return run('tasks', () => {
    const n = stored(taskId);
    n.stopped = true;
    for (const s of n.sellers) {
      if (s.status === 'waiting') s.status = 'stopped';
      const waiting = readProposal(acceptId(taskId, s.id));
      if (waiting?.status === 'waiting') cancelNow(waiting.action.id);
    }
    return clone(n);
  });
}

const textOf = (value: { en: string; tr: string }, lang: Lang) => value[lang];

/** Paid: the accepted offer's payment ran (allowed, or approved on 37). 28 shows it when the user comes back. */
export const isOfferPaid = (taskId: Id, sellerId: Id) => readProposal(acceptId(taskId, sellerId))?.status === 'done';
