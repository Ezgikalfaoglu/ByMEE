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
import type { Id } from '@/types/common';
import { DEFAULT_LIMIT } from '../lib/authority';
import { registerRequest } from './actions.mock';
import { readRule } from './authority.mock';
import type { AcceptResult, PlanChange } from '../types';

/** Frame "41 · BM-056 · Plan changed": the airline cancelled the flight. */
export const sampleChange: PlanChange = {
  taskId: 'demo',
  title: 'Antalya trip',
  reason: 'Your airline cancelled TK 2412.',
  before: { label: 'TK 2412 · 08:40', amount: 2340 },
  after: { label: 'PC 2010 · 10:15', amount: 2460 },
  diff: 120,
  impacts: [
    { id: 'i1', title: 'Hotel check-in still fits', detail: '14:00 at Lara Kervan', status: 'done' },
    { id: 'i2', title: 'Transfer moved to 11:45', detail: 'No extra cost', status: 'done' },
    { id: 'i3', title: 'Price is ₺120 higher', detail: 'Needs your OK', status: 'waiting' },
  ],
};

const decided = new Set<Id>();

/** The change the re-check found on this task's waiting step, or the sample. */
function changeOf(taskId: Id): PlanChange {
  const plan = readPlan(taskId);
  const step = plan?.steps.find((s) => s.actionId && readProposal(s.actionId)?.recheck?.changed);
  const proposal = step?.actionId ? readProposal(step.actionId) : null;
  const price = proposal?.recheck?.diff.find((d) => d.field === 'amount');
  if (plan && proposal && price && typeof price.before === 'number' && typeof price.after === 'number') {
    const diff = price.after - price.before;
    return {
      taskId,
      title: plan.title,
      reason: `The price of ${proposal.action.title} changed right before booking.`,
      before: { label: proposal.action.title, amount: price.before },
      after: { label: proposal.action.title, amount: price.after },
      diff,
      impacts: [
        { id: 'i1', title: 'Dates and place still fit', detail: proposal.action.title, status: 'done' },
        { id: 'i2', title: `Price is ₺${diff} ${diff >= 0 ? 'higher' : 'lower'}`, detail: 'Needs your OK', status: 'waiting' },
      ],
    };
  }
  return { ...clone(sampleChange), taskId, title: plan?.title ?? sampleChange.title };
}

/** taskService.getChange(taskId) */
export function getChange(taskId: Id): Promise<Result<PlanChange>> {
  return run('tasks', () => changeOf(taskId));
}

/** "Accept the new plan": within the limit → the plan continues; over it → 37 with the new amount. */
export function acceptChange(taskId: Id): Promise<Result<AcceptResult>> {
  return run('execution', () => {
    const change = changeOf(taskId);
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
        taskTitle: change.title,
        step: { index: 1, total: 1 },
        kind: 'pay',
        summary: change.after.label,
        what: change.after.label,
        to: change.after.label.split(' · ')[0],
        file: null,
        lastCheckAt: nowIso(),
        lastCheckNote: 'new plan',
        lastCheckOk: true,
        status: 'proposed',
        payment: { amount: change.after.amount, purpose: change.after.label, cardLast4: '4821', seat: '—', leaves: change.after.label.split(' · ')[1] ?? '', refund: '—', autoLimit: limit },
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
