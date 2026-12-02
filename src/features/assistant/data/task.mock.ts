/**
 * Mock taskService for the task flow screens (BM-020, Berfin).
 *
 * Same names as the doc's service table: get(id), updateDefinition(id, patch),
 * start(id). Goes through `run('tasks', …)` like every mock (BM-003). The
 * sample task is the one on the Figma frame "21 · BM-020 · Task summary".
 * BM-004 (Eda) owns the real task service; the screens keep these names.
 */

import { clone, run, type Result } from '@/services';
import type { Id } from '@/types/common';
import { appendAuthorityLog } from '../../authority/data/authority.mock';
import type { TaskDraft } from '../lib/understoodFacts';
import { REQUIRED_FIELDS, type TaskDefinition, type TaskField, type TaskPatch } from '../types';

/** Elif's Antalya weekend, as on the Figma frame. Same id as the authority sample task. */
export const sampleTaskDefinition: TaskDefinition = {
  id: 'demo',
  title: 'Antalya trip',
  goal: 'Weekend in Antalya',
  when: 'Jun 12–15 · 3 nights',
  who: '2 adults',
  budget: 'Up to ₺12.000 total',
  mustHave: ['Sea view', 'free cancellation'],
  avoid: ['Flights before 08:00'],
  edited: [],
  status: 'draft',
  language: 'en',
  transcript: 'Weekend in Antalya, June 12 to 15, 2 adults, up to 12.000 lira, sea view and free cancellation, no flights before 8',
};

const tasks = new Map<Id, TaskDefinition>();
let created = 0;

function stored(id: Id): TaskDefinition {
  const task = tasks.get(id);
  if (task) return task;
  // Unknown ids answer with the sample task so every screen can be opened on its own.
  const fresh = { ...clone(sampleTaskDefinition), id };
  tasks.set(id, fresh);
  return fresh;
}

/** taskService.get(id) */
export function getTask(id: Id): Promise<Result<TaskDefinition>> {
  return run('tasks', () => clone(stored(id)));
}

/** taskService.updateDefinition(id, patch): a row edited on 21; the field shows "Edited". */
export function updateDefinition(id: Id, patch: TaskPatch): Promise<Result<TaskDefinition>> {
  return run('tasks', () => {
    const task = stored(id);
    const edited = new Set(task.edited);
    for (const key of Object.keys(patch) as TaskField[]) edited.add(key);
    Object.assign(task, patch, { edited: [...edited] });
    return clone(task);
  });
}

/** taskService.start(id): "Looks good, start". Logged for 45 Activity log. */
export function startTask(id: Id): Promise<Result<TaskDefinition>> {
  return run('tasks', () => {
    const task = stored(id);
    task.status = 'running';
    appendAuthorityLog(id, `Task started: ${task.title}`);
    return clone(task);
  });
}

/** taskService.createFromText: 18 Done → a draft task for 21. Synchronous, no delay. */
export function createTaskFromDraft(draft: TaskDraft): TaskDefinition {
  created += 1;
  const task: TaskDefinition = {
    id: `task-${created}`,
    title: draft.goal ? draft.goal.split(/[,.]/)[0].slice(0, 40) : 'New task',
    goal: draft.goal,
    when: draft.when,
    who: draft.who,
    budget: draft.budget,
    mustHave: [],
    avoid: [],
    edited: [],
    status: 'draft',
    language: draft.language,
    transcript: draft.transcript,
  };
  tasks.set(task.id, task);
  return clone(task);
}

/** Required fields that are still empty, in row order. */
export function missingFields(task: TaskDefinition): TaskField[] {
  return REQUIRED_FIELDS.filter((field) => !task[field]);
}

/** Synchronous read for tests and the execution layer. */
export function readTask(id: Id): TaskDefinition | null {
  const task = tasks.get(id);
  return task ? clone(task) : null;
}

/** Tests call this in beforeEach. */
export function resetTaskMock() {
  tasks.clear();
  created = 0;
}
