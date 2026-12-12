/**
 * Mock taskService for 41 Plan changed (BM-056, Berfin): getChange(taskId), acceptChange(taskId).
 *
 * Opened when the re-check (BM-045) finds a change. The task stays paused
 * (plan.recheckFailed) until the user accepts. Accept: if the extra cost is
 * within the task's limit the plan runs again; otherwise the extra cost goes
 * through 37 Payment approval. Change and decision are logged.
 */

import { appendLog, readProposal } from '@/execution';
import { acceptChangedPlan, readPlan } from '@/features/assistant/data/plan.mock';
import { clone, nowIso, run, type Result } from '@/services';
import type { Id, Lang } from '@/types/common';
import { DEFAULT_LIMIT } from '../lib/authority';
import { bi, localize, type Raw } from '../lib/localize';
import { readAction, registerRequest } from './actions.mock';
import { readRule } from './authority.mock';
import type { AcceptResult, PlanChange } from '../types';

/** Frame "41 · BM-056 · Plan changed": the airline cancelled the flight. */
export const sampleChangeRaw: Raw<PlanChange> = {
  taskId: 'demo',
  title: bi('Antalya trip', 'Antalya gezisi'),
  reason: bi('Your airline cancelled TK 2412.', 'Havayolun TK 2412 uçuşunu iptal etti.'),
  before: { label: 'TK 2412 · 08:40', amount: 2340 },
  after: { label: 'PC 2010 · 10:15', amount: 2460 },
  diff: 120,
  impacts: [
    { id: 'i1', title: bi('Hotel check-in still fits', 'Otel girişi hâlâ uyuyor'), detail: bi('14:00 at Lara Kervan', "Lara Kervan'da 14:00"), status: 'done' },
    { id: 'i2', title: bi('Transfer moved to 11:45', "Transfer 11:45'e alındı"), detail: bi('No extra cost', 'Ek ücret yok'), status: 'done' },
    { id: 'i3', title: bi('Price is ₺120 higher', 'Fiyat ₺120 daha yüksek'), detail: bi('Needs your OK', 'Onayın gerekiyor'), status: 'waiting' },
  ],
};
export const sampleChange: PlanChange = localize<PlanChange>(sampleChangeRaw, 'en');

const decided = new Set<Id>();

/** The change the re-check found on this task's waiting step, or the sample. */
function changeOf(taskId: Id): Raw<PlanChange> {
  const plan = readPlan(taskId);
  const title = plan ? bi(plan.title, readPlan(taskId, 'tr')!.title) : sampleChangeRaw.title;
  const step = plan?.steps.find((s) => s.actionId && readProposal(s.actionId)?.recheck?.changed);
  const proposal = step?.actionId ? readProposal(step.actionId) : null;
  const price = proposal?.recheck?.diff.find((d) => d.field === 'amount');
  if (plan && proposal && price && typeof price.before === 'number' && typeof price.after === 'number') {
    const diff = price.after - price.before;
    const request = readAction(proposal.action.id);
    const what = request ? bi(request.summary, readAction(proposal.action.id, 'tr')!.summary) : proposal.action.title;
    const en = typeof what === 'string' ? what : what.en;
    const tr = typeof what === 'string' ? what : what.tr;
    return {
      taskId,
      title,
      reason: bi(`The price of ${en} changed right before booking.`, `${tr} fiyatı rezervasyondan hemen önce değişti.`),
      before: { label: what, amount: price.before },
      after: { label: what, amount: price.after },
      diff,
      impacts: [
        { id: 'i1', title: bi('Dates and place still fit', 'Tarihler ve yer hâlâ uyuyor'), detail: what, status: 'done' },
        {
          id: 'i2',
          title: bi(`Price is ₺${Math.abs(diff)} ${diff >= 0 ? 'higher' : 'lower'}`, `Fiyat ₺${Math.abs(diff)} daha ${diff >= 0 ? 'yüksek' : 'düşük'}`),
          detail: bi('Needs your OK', 'Onayın gerekiyor'),
          status: 'waiting',
        },
      ],
    };
  }
  return { ...clone(sampleChangeRaw), taskId, title };
}

/** taskService.getChange(taskId) */
export function getChange(taskId: Id, lang: Lang = 'en'): Promise<Result<PlanChange>> {
  return run('tasks', () => localize<PlanChange>(changeOf(taskId), lang));
}

/** "Accept the new plan": within the limit → the plan continues; over it → 37 with the new amount. */
export function acceptChange(taskId: Id): Promise<Result<AcceptResult>> {
  return run('execution', () => {
    const raw = changeOf(taskId);
    const change = localize<PlanChange>(raw, 'en');
    const limit = readRule(taskId)?.limitPerAction ?? DEFAULT_LIMIT;
    decided.add(taskId);
    if (change.diff <= limit) {
      acceptChangedPlan(taskId);
      appendLog({
        taskId,
        title: `New plan accepted · ${change.after.label}`,
        actor: 'beemy',
        status: 'approved',
        approvedBy: 'you',
        channel: 'tap',
        amount: change.diff,
        dataShared: [],
        result: `plan changed · ${change.reason} · +₺${change.diff} within the ₺${limit} limit`,
      });
      return { next: 'plan' } as AcceptResult;
    }
    const actionId = `replan-${taskId}`;
    registerRequest(
      {
        id: actionId,
        taskId,
        taskTitle: raw.title,
        step: { index: 1, total: 1 },
        kind: 'pay',
        summary: raw.after.label,
        what: raw.after.label,
        to: change.after.label.split(' · ')[0],
        file: null,
        lastCheckAt: nowIso(),
        lastCheckNote: bi('new plan', 'yeni plan'),
        lastCheckOk: true,
        status: 'proposed',
        payment: { amount: change.after.amount, purpose: raw.after.label, cardLast4: '4821', seat: '—', leaves: change.after.label.split(' · ')[1] ?? '', refund: '—', autoLimit: limit },
      },
      { id: actionId, taskId, type: 'pay', title: change.after.label, amount: change.after.amount, recipient: change.after.label.split(' · ')[0], data: [], payload: {}, proposedBy: 'payments' },
    );
    appendLog({ taskId, title: `New plan needs a payment · ${change.after.label}`, actor: 'beemy', status: 'waiting', amount: change.after.amount, dataShared: [], result: `plan changed · +₺${change.diff} over the ₺${limit} limit` });
    return { next: 'payment', actionId } as AcceptResult;
  });
}

export function wasDecided(taskId: Id): boolean {
  return decided.has(taskId);
}

/** Tests call this in beforeEach. */
export function resetReplanMock() {
  decided.clear();
}
