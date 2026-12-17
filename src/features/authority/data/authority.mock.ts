/**
 * Mock authorityService and in-memory store (BM-013, Berfin).
 *
 * Same names as the doc's service table: getRule(taskId), saveRule(rule).
 * Goes through `run('execution', …)` like every mock (BM-003): 600 ms delay,
 * `failNextCall('execution')` for the error state, `simulated: true` on every result.
 *
 * The sample task is the one on the Figma frame ("Antalya trip"). When BM-004
 * (task definition) lands, `getAuthoritySetup` reads the title, the people in
 * scope and the end date from the real task.
 * The doc places the real service in src/execution/authority.ts (shared folder);
 * it moves there with Ezgi's OK, the screen keeps calling the same functions.
 */

import { appendLog, readLog, resetLog } from '@/execution/log';
import type { LogEntry } from '@/execution/types';
import { clone, nowIso, run, type Result } from '@/services';
import type { Id, Lang } from '@/types/common';
import { bi, localize, type Raw } from '../lib/localize';
import type { AuthorityRule, AuthorityTask } from '../types';

/** Elif Yılmaz plans a trip to Antalya: the example on frame "35 · BM-013 · Authority setup · Berfin". */
export const sampleTaskRaw: Raw<AuthorityTask> = {
  id: 'demo',
  title: bi('Antalya trip', 'Antalya gezisi'),
  shareRecipients: ['hotel'],
  endsAt: null,
};

/** The sample in English (older code and tests use this name). */
export const sampleTask: AuthorityTask = localize<AuthorityTask>(sampleTaskRaw, 'en');

/** Log lines go to the shared activity log (src/execution/log); 45 Activity log reads one list. */
export type AuthorityLogEntry = LogEntry;

/** Rules are stored with the task (keyed by task id), never in the profile. */
const rules = new Map<Id, AuthorityRule>();

/**
 * Each task's own header on 35: its title and who contact details may go to.
 * The task screens register their tasks here, so a new task ("Kadıköy'de masa")
 * is not called "Antalya trip" (phone test, 17 Dec). Unknown ids keep the sample.
 */
const taskInfo = new Map<Id, Pick<Raw<AuthorityTask>, 'title' | 'shareRecipients'>>();

export function registerAuthorityTask(taskId: Id, title: Raw<string>, shareRecipients: string[] = ['task']) {
  taskInfo.set(taskId, { title, shareRecipients: [...shareRecipients] });
}

/** Task info for the header plus the rule saved earlier, if any. */
export function getAuthoritySetup(taskId: Id, lang: Lang = 'en'): Promise<Result<{ task: AuthorityTask; rule: AuthorityRule | null }>> {
  return run('execution', () => {
    const own = taskInfo.get(taskId);
    const raw: Raw<AuthorityTask> = own ? { ...sampleTaskRaw, ...own, id: taskId } : { ...sampleTaskRaw, id: taskId };
    return { task: localize<AuthorityTask>(raw, lang), rule: readRule(taskId) };
  });
}

/** authorityService.getRule(taskId): the saved rule or null. */
export function getRule(taskId: Id): Promise<Result<AuthorityRule | null>> {
  return run('execution', () => readRule(taskId));
}

/** authorityService.saveRule(rule): "Save permissions". Stores the rule with the task and writes the log line. */
export function saveRule(rule: AuthorityRule, taskTitle: string): Promise<Result<AuthorityRule>> {
  return run('execution', () => {
    const stored: AuthorityRule = { ...clone(rule), savedAt: nowIso() };
    const key = stored.taskId ?? 'global';
    rules.set(key, stored);
    appendLog({
      taskId: key,
      title: `Permissions set for ${taskTitle}`,
      actor: 'beemy',
      status: 'auto',
      ruleId: stored.id,
      at: stored.savedAt ?? nowIso(),
    });
    return clone(stored);
  });
}

/** Other task screens write their log lines here too (e.g. "Task started"), so 45 Activity log has one list. */
export function appendAuthorityLog(taskId: Id, title: string): AuthorityLogEntry {
  return appendLog({ taskId, title, actor: 'beemy', status: 'auto' });
}

/** Synchronous read for the execution layer (BM-029, BM-037) and tests. */
export function readRule(taskId: Id): AuthorityRule | null {
  const stored = rules.get(taskId);
  return stored ? clone(stored) : null;
}

/** Log lines written by this mock, for 45 Activity log (BM-070) and tests. */
export function readAuthorityLog(): AuthorityLogEntry[] {
  return readLog();
}

/** Tests call this in beforeEach. */
export function resetAuthorityMock() {
  rules.clear();
  resetLog();
}
