import type { MyTask, MyTaskGroup } from '../types';

/** BM-028: logic behind 20 · My tasks, kept apart from the screen so it can be unit tested. */

export const GROUPS: MyTaskGroup[] = ['needs_you', 'running', 'done'];

export type TaskCounts = Record<MyTaskGroup, number>;

export function countByGroup(tasks: MyTask[]): TaskCounts {
  const counts: TaskCounts = { needs_you: 0, running: 0, done: 0 };
  for (const task of tasks) counts[task.group] += 1;
  return counts;
}

/** Tasks of one tab, newest first. */
export function tasksInGroup(tasks: MyTask[], group: MyTaskGroup): MyTask[] {
  return tasks
    .filter((t) => t.group === group)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

/** The tab that opens first: "Needs you" when something waits for the user, otherwise "Running". */
export function initialGroup(counts: TaskCounts): MyTaskGroup {
  if (counts.needs_you > 0) return 'needs_you';
  if (counts.running > 0) return 'running';
  return 'done';
}

/**
 * Text key for the header line, e.g. "2 need you, 3 running".
 * English needs "needs" for one and "need" for more, so there are separate keys.
 */
export function summaryKey(counts: TaskCounts): string {
  if (counts.needs_you === 0 && counts.running === 0) return 'myTasks.summary.allDone';
  if (counts.needs_you === 0) return 'myTasks.summary.runningOnly';
  return counts.needs_you === 1 ? 'myTasks.summary.needsOne' : 'myTasks.summary.needsMany';
}

/** Where a card goes when tapped (routes from docs/screens.md). */
export function taskHref(task: MyTask): string {
  if (task.group === 'needs_you') {
    if (task.action === 'answer') return `/task/${task.id}/question`;
    // 36 needs the action, or it opens its sample (the Acme internship application).
    return task.actionId ? `/task/${task.id}/approve?actionId=${encodeURIComponent(task.actionId)}` : `/task/${task.id}/approve`;
  }
  if (task.group === 'running') return `/task/${task.id}`;
  return `/task/${task.id}/result`;
}

/** Text key and value for "2 min ago", "3 h ago", "Yesterday", "4 days ago". */
export function timeAgo(iso: string, now: Date = new Date()): { key: string; n?: number } {
  const minutes = Math.max(0, Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return { key: 'myTasks.time.now' };
  if (minutes < 60) return { key: 'myTasks.time.minutes', n: minutes };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { key: 'myTasks.time.hours', n: hours };
  const days = Math.floor(hours / 24);
  if (days === 1) return { key: 'myTasks.time.yesterday' };
  return { key: 'myTasks.time.days', n: days };
}
