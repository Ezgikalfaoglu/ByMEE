/**
 * Mock taskService for 42 No valid option (BM-048, Berfin):
 * getBlockers(taskId), tryWithChanges(taskId, suggestionIds), stopTask(taskId).
 *
 * Beemy never relaxes a constraint by itself: the only way a constraint changes
 * is the user picking a chip and pressing "Try with these changes". That call
 * records the change, writes a log entry and restarts the plan (22).
 */

import { appendLog } from '@/execution';
import { readPlan, restartPlan, stopPlan } from '@/features/assistant/data/plan.mock';
import { clone, run, type Result } from '@/services';
import type { Id } from '@/types/common';
import type { Suggestion, TaskBlockers } from '../types';

/** Frame "42 · BM-048 · No valid option": dinner in Kadıköy, nothing fits. */
export const sampleBlockers: TaskBlockers = {
  taskId: 'demo',
  title: 'Dinner in Kadıköy',
  blockers: [
    { id: 'b1', constraint: 'Saturday 20:00, 4 people', reason: 'All 12 places are full', status: 'blocked' },
    { id: 'b2', constraint: 'Under ₺600 per person', reason: 'Only 2 places, both full', status: 'blocked' },
    { id: 'b3', constraint: 'Kadıköy', reason: '', status: 'ok' },
  ],
  suggestions: [
    { id: 'c1', label: 'Saturday 21:30', kind: 'time' },
    { id: 'c2', label: 'Moda instead', kind: 'place' },
    { id: 'c3', label: 'Up to ₺700', kind: 'budget', amount: 700 },
  ],
};

const blockersById = new Map<Id, TaskBlockers>();
const applied = new Map<Id, Suggestion[]>();

function stored(taskId: Id): TaskBlockers {
  let item = blockersById.get(taskId);
  if (!item) {
    item = { ...clone(sampleBlockers), taskId, title: readPlan(taskId)?.noValidOption ? readPlan(taskId)!.title : sampleBlockers.title };
    blockersById.set(taskId, item);
  }
  return item;
}

/** taskService.getBlockers(taskId): each constraint with its reason, plus the chips. */
export function getBlockers(taskId: Id): Promise<Result<TaskBlockers>> {
  return run('tasks', () => clone(stored(taskId)));
}

/** taskService.updateDefinition + re-run: only the chips the user picked change the task. */
export function tryWithChanges(taskId: Id, suggestionIds: Id[]): Promise<Result<{ applied: Suggestion[] }>> {
  return run('tasks', () => {
    const item = stored(taskId);
    const chosen = item.suggestions.filter((s) => suggestionIds.includes(s.id));
    if (chosen.length === 0) throw new Error('Pick at least one change first.');
    applied.set(taskId, clone(chosen));
    appendLog({
      taskId,
      title: `Trying again with ${chosen.map((s) => s.label).join(', ')}`,
      actor: 'beemy',
      status: 'auto',
      approvedBy: 'you',
      channel: 'tap',
      dataShared: [],
      result: `constraints relaxed by you · ${chosen.map((s) => s.kind).join(', ')}`,
    });
    restartPlan(taskId);
    return { applied: clone(chosen) };
  });
}

/** taskService.stop(taskId): the task ends with status stopped; nothing else happens. */
export function stopTask(taskId: Id): Promise<Result<void>> {
  return run('tasks', () => {
    stopPlan(taskId);
    appendLog({
      taskId,
      title: 'Task stopped · no valid option',
      actor: 'beemy',
      status: 'blocked',
      approvedBy: 'you',
      channel: 'tap',
      dataShared: [],
      result: 'stopped · you ended the task',
    });
  });
}

export function readAppliedChanges(taskId: Id): Suggestion[] {
  return clone(applied.get(taskId) ?? []);
}

/** Tests call this in beforeEach. */
export function resetBlockersMock() {
  blockersById.clear();
  applied.clear();
}
