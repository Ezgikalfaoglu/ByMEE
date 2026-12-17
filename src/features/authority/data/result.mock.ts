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
import { findDoneTask } from '@/features/task-tools/data/doneTasks';
import { clone, run, type Result } from '@/services';
import type { Id, Lang } from '@/types/common';
import { bi, localize, type Raw } from '../lib/localize';
import { readLearned, saveLearned } from './learned.mock';
import type { TaskResult } from '../types';

/** The booking the sample task ends with (frame "44 · BM-058"). */
export const RESULT_BOOKING_ACTION = 'book-demo';

export const LEARNED_TEXT = bi(
  "Being near the sea matters more to you than price. I'll use that next time.",
  'Denize yakın olmak senin için fiyattan daha önemli. Bir dahakine bunu kullanacağım.',
);

/** The receipt texts of frame "44 · BM-058" in both languages. */
export const RESULT_SAMPLE = {
  kind: bi('Booking', 'Rezervasyon'),
  dates: bi('Jun 12–15 · 3 nights · 2 adults', '12–15 Haz · 3 gece · 2 yetişkin'),
  flight: bi('Flight', 'Uçuş'),
};

const completed = new Set<Id>();

/** True when the booking's executor record exists (done, with a transaction id). No side effects. */
export function isResultVerified(bookingActionId: Id = RESULT_BOOKING_ACTION): boolean {
  const proposal = readProposal(bookingActionId);
  return proposal?.status === 'done' && !!proposal.approval?.transactionId;
}

/**
 * A task under "Done" on 20 already finished: its result is its own ending (no Antalya
 * booking, no payment). The Antalya trip and "demo" still wait for the booking record.
 */
export function isTaskResultVerified(taskId: Id, bookingActionId: Id = RESULT_BOOKING_ACTION): boolean {
  return !!findDoneTask(taskId) || isResultVerified(bookingActionId);
}

function doneTaskResult(taskId: Id, lang: Lang): TaskResult | null {
  const task = findDoneTask(taskId);
  if (!task) return null;
  const result: Raw<TaskResult> = {
    taskId,
    title: task.title,
    verified: true,
    ending: 'done',
    booking: { kind: bi('Done', 'Tamamlandı'), name: task.title, dates: task.ending, status: 'confirmed' },
    paid: null,
    saved: null,
    items: [],
    timeSavedMin: task.timeSavedMin,
    learnedFact: null,
    receiptLogEntryId: null,
  };
  return localize<TaskResult>(result, lang);
}

export function resultOf(taskId: Id, bookingActionId: Id = RESULT_BOOKING_ACTION, lang: Lang = 'en'): TaskResult {
  const finished = doneTaskResult(taskId, lang);
  if (finished) return finished;
  const proposal = readProposal(bookingActionId);
  const verified = proposal?.status === 'done' && !!proposal.approval?.transactionId;
  const title = bi(readPlan(taskId, 'en')?.title ?? 'Antalya trip', readPlan(taskId, 'tr')?.title ?? 'Antalya gezisi');
  const source = bi(`Task ${title.en}`, `Görev: ${title.tr}`);
  const receipt = readLog().find((e) => e.actionId === bookingActionId && (e.status === 'approved' || e.status === 'auto') && e.transactionId);
  const index = readLearned('en').findIndex((f) => f.source === source.en);
  let learned = index >= 0 ? readLearned(lang)[index] : null;

  if (verified && !completed.has(taskId)) {
    completed.add(taskId);
    if (!learned) learned = saveLearned(LEARNED_TEXT, source, lang);
    appendLog({ taskId, title: `Task completed · ${title.en}`, actor: 'beemy', status: 'auto', dataShared: [], transactionId: proposal?.approval?.transactionId ?? undefined, result: 'completed · booking record verified' });
  }

  const result: Raw<TaskResult> = {
    taskId,
    title,
    verified,
    ending: 'booking',
    booking: { kind: RESULT_SAMPLE.kind, name: 'Lara Kervan Otel', dates: RESULT_SAMPLE.dates, status: 'confirmed' },
    paid: proposal?.action.amount ?? 8450,
    saved: 1150,
    items: [{ label: RESULT_SAMPLE.flight, value: 'TK 2412 · ₺2.340' }],
    timeSavedMin: 160,
    learnedFact: verified ? clone(learned) : null,
    receiptLogEntryId: receipt?.id ?? null,
  };
  return localize<TaskResult>(result, lang);
}

/** taskService.getResult(taskId) */
export function getResult(taskId: Id, bookingActionId: Id = RESULT_BOOKING_ACTION, lang: Lang = 'en'): Promise<Result<TaskResult>> {
  return run('tasks', () => resultOf(taskId, bookingActionId, lang));
}

/** Tests call this in beforeEach. */
export function resetResultMock() {
  completed.clear();
}
