import { connectGlobalPermissions, disconnectGlobalPermissions, readLog, resetExecutor, resetLog } from '@/execution';
import { setMockDelay } from '@/services';
import { DEFAULT_PERMISSIONS } from '../lib/permissions';
import { automateRoutine, discoverNow, hideRoutine, resetRoutinesMock, ROUTINES_NOW } from './routines.mock';
import { WORKFLOWS_LOG_ID, listWorkflowsNow, readWorkflow, resetWorkflowsMock, triggerWorkflow } from './workflows.mock';

beforeEach(() => {
  setMockDelay(0);
  resetRoutinesMock();
  resetWorkflowsMock([]);
  resetExecutor();
  resetLog();
  disconnectGlobalPermissions();
});

/** The workflow's trigger happens with an order; the executor's decision. */
function order(id: string, amount: number, to: string) {
  const r = triggerWorkflow(id, { amount, to });
  if (!r.ran || !r.decision) throw new Error('did not order');
  return r.decision.result;
}

function routine() {
  const view = discoverNow();
  if (view.state !== 'ready') throw new Error('no routine');
  return view.routine;
}

describe('47 · Workflow discovery data (BM-078)', () => {
  it('"Automate it" creates Friday dinner, on, with its steps in both languages, and logs it', async () => {
    const { data: wf } = await automateRoutine(routine());
    expect(wf).toMatchObject({ id: 'wf-1', routineId: 'friday-dinner', source: 'discovered', on: true, pays: true, runs: 0, trigger: { kind: 'weekly', weekday: 5, at: '18:45' }, name: { en: 'Friday dinner', tr: 'Cuma akşam yemeği' } });
    expect(wf.steps[1]).toEqual({ en: 'Pick Kadıköy Pide or Çiya', tr: 'Kadıköy Pide ya da Çiya seç' });
    // v6.3 test scenario: when I open Workflows, Friday dinner is listed (and on)
    expect(listWorkflowsNow().map((w) => [w.name.en, w.on])).toEqual([['Friday dinner', true]]);
    expect(readLog().filter((e) => e.taskId === WORKFLOWS_LOG_ID).map((e) => e.title)).toEqual(['Workflow created · Friday dinner']);
  });

  it('with the Figma 49 workflows, Friday dinner is already there: automating turns it on, no copy', async () => {
    resetWorkflowsMock();
    const { data } = await automateRoutine(routine());
    expect(data.id).toBe('wf-friday-dinner');
    expect(listWorkflowsNow()).toHaveLength(3);
  });

  it('automating the same routine twice keeps one workflow', async () => {
    await automateRoutine(routine());
    const { data } = await automateRoutine(routine());
    expect(data.id).toBe('wf-1');
    expect(listWorkflowsNow()).toHaveLength(1);
  });

  it('the automation still asks before paying', async () => {
    const { data: wf } = await automateRoutine(routine());
    // no global settings: a workflow has no rule of its own, so its payment asks
    expect(order(wf.id, 120, 'Çiya')).toBe('needs_approval');
    // 50's defaults (Payments on Auto → the task's own rule, and a workflow has none): asks
    connectGlobalPermissions(() => DEFAULT_PERMISSIONS);
    expect(order(wf.id, 150, 'Kadıköy Pide')).toBe('needs_approval');
    // Payments on Ask: the usual ₺350–₺450 order asks; only an order under "Auto approve up to" (₺200) goes
    connectGlobalPermissions(() => ({ ...DEFAULT_PERMISSIONS, byType: { ...DEFAULT_PERMISSIONS.byType, payments: 'ask' } }));
    expect(order(wf.id, 410, 'Kadıköy Pide')).toBe('needs_approval');
    expect(order(wf.id, 150, 'Kadıköy Pide')).toBe('allowed');
    // Payments on Never → blocked
    connectGlobalPermissions(() => ({ ...DEFAULT_PERMISSIONS, byType: { ...DEFAULT_PERMISSIONS.byType, payments: 'never' } }));
    expect(order(wf.id, 150, 'Çiya')).toBe('blocked');
    expect(readWorkflow(wf.id)?.on).toBe(true);
  });

  it('"Not now" hides the routine for 30 days', () => {
    const r = routine();
    hideRoutine(r.id);
    expect(discoverNow()).toEqual({ state: 'none' });
    expect(discoverNow(undefined, new Date(ROUTINES_NOW.getTime() + 31 * 86_400_000)).state).toBe('none'); // the orders are old by then
    resetRoutinesMock();
    expect(discoverNow(r.id).state).toBe('ready');
  });

  it('asks for a routine by id; an unknown id shows the most frequent one', () => {
    expect(discoverNow('friday-dinner')).toMatchObject({ state: 'ready', routine: { id: 'friday-dinner' } });
    expect(discoverNow('sunday-breakfast')).toMatchObject({ state: 'ready', routine: { id: 'friday-dinner' } });
    resetRoutinesMock([]);
    expect(discoverNow()).toEqual({ state: 'none' });
  });
});
