/**
 * Mock taskService for 40 Emergency stop (BM-047, Berfin):
 * getStoppable(taskId), stopAll(), resumeAll().
 *
 * stopAll pauses every running or waiting plan (22), cancels the pending
 * executor actions (36/37/38 would never run them) and writes ONE log entry
 * "Emergency stop" with the list. Undoing a tool's own work (e.g. a free
 * cancellation) is out of scope here; the entry says what was paused.
 */

import { appendLog, cancelNow, readProposals } from '@/execution';
import { pausePlans, readPlan, resumePlans, samplePlan } from '@/features/assistant/data/plan.mock';
import { clone, nowIso, run, type Result } from '@/services';
import type { Id, Lang } from '@/types/common';
import { bi, localize, type Raw } from '../lib/localize';
import type { StopResult, StoppableTask } from '../types';

/** The other tasks of the sample account (frame "40 · BM-047"): a payment waiting for you and a price watch. */
export const otherTasks: Raw<StoppableTask>[] = [
  { id: 'bus-izmir', title: bi('Bus to İzmir', 'İzmir otobüsü'), kind: 'payment', status: 'waiting' },
  { id: 'price-watch', title: bi('Price watch', 'Fiyat takibi'), kind: 'watch', count: 4, status: 'running' },
];

let stoppedAt: string | null = null;
let lastResult: StopResult | null = null;

/** The task that opened 40 first (its live plan), then the other running or waiting tasks. */
export function listStoppable(taskId: Id = 'demo', lang: Lang = 'en'): StoppableTask[] {
  const plan = readPlan(taskId, lang) ?? { ...samplePlan, taskId, title: lang === 'tr' ? 'Antalya gezisi' : samplePlan.title };
  const first: StoppableTask = {
    id: taskId,
    title: plan.title,
    kind: 'booking',
    status: plan.status === 'waiting' ? 'waiting' : 'running',
  };
  return [first, ...localize<StoppableTask[]>(otherTasks, lang)];
}

/** taskService.getStoppable(taskId): what the stop would pause. */
export function getStoppable(taskId: Id = 'demo', lang: Lang = 'en'): Promise<Result<StoppableTask[]>> {
  return run('tasks', () => listStoppable(taskId, lang));
}

/** Synchronous stop for mocks and tests; `stopAll` wraps it with the mock delay and failure injection. */
export function stopAllNow(taskId: Id = 'demo', lang: Lang = 'en'): StopResult {
  const logged = listStoppable(taskId, 'en');
  const tasks = listStoppable(taskId, lang);
  pausePlans();
  const cancelledActions: Id[] = [];
  for (const proposal of readProposals()) {
    if (proposal.status === 'waiting' && !proposal.approval) {
      cancelNow(proposal.action.id);
      cancelledActions.push(proposal.action.id);
    }
  }
  const entry = appendLog({
    taskId,
    title: 'Emergency stop',
    actor: 'beemy',
    status: 'blocked',
    approvedBy: 'you',
    channel: 'tap',
    dataShared: [],
    result: `paused · ${logged.map((t) => t.title).join(', ')}${cancelledActions.length ? ` · cancelled ${cancelledActions.length} pending action(s)` : ''}`,
  });
  stoppedAt = nowIso();
  lastResult = { stopped: tasks, failed: [], cancelledActions, logEntryId: entry.id };
  return clone(lastResult);
}

/** taskService.stopAll(): pauses all tasks, cancels pending actions, one log entry. */
export function stopAll(taskId: Id = 'demo', lang: Lang = 'en'): Promise<Result<StopResult>> {
  return run('execution', () => stopAllNow(taskId, lang));
}

/** "Resume all" on the result state: paused plans run again. */
export function resumeAll(): Promise<Result<Id[]>> {
  return run('tasks', () => {
    stoppedAt = null;
    return resumePlans();
  });
}

export function readStopState(): { stoppedAt: string | null; lastResult: StopResult | null } {
  return { stoppedAt, lastResult: lastResult ? clone(lastResult) : null };
}

/** Tests call this in beforeEach. */
export function resetStopMock() {
  stoppedAt = null;
  lastResult = null;
}
