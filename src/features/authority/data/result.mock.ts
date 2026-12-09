/**
 * Mock taskService for 44 Task completed (BM-058, Berfin): getResult(taskId).
 *
 * Honest results: the result is verified only when the booking's executor
 * record exists (status done with a transaction id). Unverified → the screen
 * is not shown and 22 says "Checking the booking…". On the first verified
 * read the learned fact is saved (source "Task {name}") and "Task completed"
 * is logged, once.
 */

import { appendLog, readLog, readProposal } from '@/execution';
import { readPlan } from '@/features/assistant/data/plan.mock';
import { clone, run, type Result } from '@/services';
import type { Id } from '@/types/common';
import { readLearned, saveLearned } from './learned.mock';
import type { TaskResult } from '../types';

/** The booking the sample task ends with (frame "44 · BM-058"). */
export const RESULT_BOOKING_ACTION = 'book-demo';

const LEARNED_TEXT = "Being near the sea matters more to you than price. I'll use that next time.";

const completed = new Set<Id>();

/** True when the booking's executor record exists (done, with a transaction id). No side effects. */
export function isResultVerified(bookingActionId: Id = RESULT_BOOKING_ACTION): boolean {
  const proposal = readProposal(bookingActionId);
  return proposal?.status === 'done' && !!proposal.approval?.transactionId;
}

export function resultOf(taskId: Id, bookingActionId: Id = RESULT_BOOKING_ACTION): TaskResult {
  const proposal = readProposal(bookingActionId);
  const verified = proposal?.status === 'done' && !!proposal.approval?.transactionId;
  const title = readPlan(taskId)?.title ?? 'Antalya trip';
  const receipt = readLog().find((e) => e.actionId === bookingActionId && (e.status === 'approved' || e.status === 'auto') && e.transactionId);
  let learned = readLearned().find((f) => f.source === `Task ${title}`) ?? null;

  if (verified && !completed.has(taskId)) {
    completed.add(taskId);
    if (!learned) learned = saveLearned(LEARNED_TEXT, `Task ${title}`);
    appendLog({ taskId, title: `Task completed · ${title}`, actor: 'beemy', status: 'auto', dataShared: [], transactionId: proposal?.approval?.transactionId ?? undefined, result: 'completed · booking record verified' });
  }

  return {
    taskId,
    title,
    verified,
    booking: { kind: 'Booking', name: 'Lara Kervan Otel', dates: 'Jun 12–15 · 3 nights · 2 adults', status: 'confirmed' },
    paid: proposal?.action.amount ?? 8450,
    saved: 1150,
    items: [{ label: 'Flight', value: 'TK 2412 · ₺2.340' }],
    timeSavedMin: 160,
    learnedFact: verified ? clone(learned) : null,
    receiptLogEntryId: receipt?.id ?? null,
  };
}

/** taskService.getResult(taskId) */
export function getResult(taskId: Id, bookingActionId: Id = RESULT_BOOKING_ACTION): Promise<Result<TaskResult>> {
  return run('tasks', () => resultOf(taskId, bookingActionId));
}

/** Tests call this in beforeEach. */
export function resetResultMock() {
  completed.clear();
}
