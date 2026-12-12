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
import type { Id, Lang } from '@/types/common';
import { bi, localize, textIn, type Raw } from '../lib/localize';
import type { Suggestion, TaskBlockers } from '../types';

/** Frame "42 · BM-048 · No valid option": dinner in Kadıköy, nothing fits. */
export const sampleBlockersRaw: Raw<TaskBlockers> = {
  taskId: 'demo',
  title: bi('Dinner in Kadıköy', "Kadıköy'de akşam yemeği"),
  blockers: [
    { id: 'b1', constraint: bi('Saturday 20:00, 4 people', 'Cumartesi 20:00, 4 kişi'), reason: bi('All 12 places are full', '12 mekânın hepsi dolu'), status: 'blocked' },
    { id: 'b2', constraint: bi('Under ₺600 per person', "Kişi başı ₺600'ün altında"), reason: bi('Only 2 places, both full', 'Sadece 2 mekân var, ikisi de dolu'), status: 'blocked' },
    { id: 'b3', constraint: 'Kadıköy', reason: '', status: 'ok' },
  ],
  suggestions: [
    { id: 'c1', label: bi('Saturday 21:30', 'Cumartesi 21:30'), kind: 'time' },
    { id: 'c2', label: bi('Moda instead', 'Onun yerine Moda'), kind: 'place' },
    { id: 'c3', label: bi('Up to ₺700', "₺700'e kadar"), kind: 'budget', amount: 700 },
  ],
};
export const sampleBlockers: TaskBlockers = localize<TaskBlockers>(sampleBlockersRaw, 'en');

const blockersById = new Map<Id, Raw<TaskBlockers>>();
const applied = new Map<Id, Raw<Suggestion>[]>();

function stored(taskId: Id): Raw<TaskBlockers> {
  let item = blockersById.get(taskId);
  if (!item) {
    const fromPlan = readPlan(taskId)?.noValidOption ? bi(readPlan(taskId, 'en')!.title, readPlan(taskId, 'tr')!.title) : null;
    item = { ...clone(sampleBlockersRaw), taskId, title: fromPlan ?? sampleBlockersRaw.title };
    blockersById.set(taskId, item);
  }
  return item;
}

/** taskService.getBlockers(taskId): each constraint with its reason, plus the chips. */
export function getBlockers(taskId: Id, lang: Lang = 'en'): Promise<Result<TaskBlockers>> {
  return run('tasks', () => localize<TaskBlockers>(stored(taskId), lang));
}

/** taskService.updateDefinition + re-run: only the chips the user picked change the task. */
export function tryWithChanges(taskId: Id, suggestionIds: Id[], lang: Lang = 'en'): Promise<Result<{ applied: Suggestion[] }>> {
  return run('tasks', () => {
    const item = stored(taskId);
    const chosen = item.suggestions.filter((s) => suggestionIds.includes(textIn(s.id, 'en')));
    if (chosen.length === 0) throw new Error('Pick at least one change first.');
    applied.set(taskId, clone(chosen));
    appendLog({
      taskId,
      title: `Trying again with ${chosen.map((s) => textIn(s.label, 'en')).join(', ')}`,
      actor: 'beemy',
      status: 'auto',
      approvedBy: 'you',
      channel: 'tap',
      dataShared: [],
      result: `constraints relaxed by you · ${chosen.map((s) => s.kind).join(', ')}`,
    });
    restartPlan(taskId);
    return { applied: localize<Suggestion[]>(chosen, lang) };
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

export function readAppliedChanges(taskId: Id, lang: Lang = 'en'): Suggestion[] {
  return localize<Suggestion[]>(applied.get(taskId) ?? [], lang);
}

/** Tests call this in beforeEach. */
export function resetBlockersMock() {
  blockersById.clear();
  applied.clear();
}
