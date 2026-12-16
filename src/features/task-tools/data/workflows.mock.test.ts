import { connectGlobalPermissions, disconnectGlobalPermissions, readLog, resetExecutor, resetLog } from '@/execution';
import { DEFAULT_PERMISSIONS } from '../lib/permissions';
import { WORKFLOWS_LOG_ID, listWorkflowsNow, readWorkflow, resetWorkflowsMock, toggleWorkflowNow, triggerWorkflow } from './workflows.mock';

beforeEach(() => {
  resetWorkflowsMock();
  resetExecutor();
  resetLog();
  disconnectGlobalPermissions();
});

describe('Workflows store (BM-080)', () => {
  it('starts with the three workflows of Figma 49, on ones first', () => {
    expect(listWorkflowsNow().map((w) => [w.name.en, w.on])).toEqual([
      ['Friday dinner', true],
      ['Coffee restock', true],
      ['Monthly bill check', false],
    ]);
  });

  it('switching off Coffee restock: its trigger does not run (v6.3 test scenario); on again: it runs', () => {
    toggleWorkflowNow('wf-coffee-restock', false);
    expect(triggerWorkflow('wf-coffee-restock', { amount: 450, to: 'Trendyol' })).toEqual({ ran: false });
    expect(readWorkflow('wf-coffee-restock')?.runs).toBe(2);
    toggleWorkflowNow('wf-coffee-restock', true);
    const r = triggerWorkflow('wf-coffee-restock', { amount: 450, to: 'Trendyol' });
    expect(r).toMatchObject({ ran: true, decision: { result: 'needs_approval' } });
    expect(readWorkflow('wf-coffee-restock')?.runs).toBe(3);
  });

  it('switching is logged; switching to the same state is not', () => {
    toggleWorkflowNow('wf-coffee-restock', false);
    toggleWorkflowNow('wf-coffee-restock', false);
    toggleWorkflowNow('wf-monthly-bills', true);
    expect(readLog().filter((e) => e.taskId === WORKFLOWS_LOG_ID).map((e) => e.title)).toEqual([
      'Workflow paused · Coffee restock',
      'Workflow on · Monthly bill check',
    ]);
  });

  it("a workflow's own limit blocks a bigger order; under it, it still asks (or follows 50's Ask limit)", () => {
    expect(triggerWorkflow('wf-coffee-restock', { amount: 850, to: 'Trendyol' })).toMatchObject({ ran: true, decision: { result: 'blocked' } });
    expect(readLog().some((e) => e.status === 'blocked' && e.amount === 850)).toBe(true);
    expect(triggerWorkflow('wf-coffee-restock', { amount: 450, to: 'Trendyol' })).toMatchObject({ decision: { result: 'needs_approval' } });
    connectGlobalPermissions(() => ({ ...DEFAULT_PERMISSIONS, byType: { ...DEFAULT_PERMISSIONS.byType, payments: 'ask' } }));
    expect(triggerWorkflow('wf-coffee-restock', { amount: 180, to: 'Trendyol' })).toMatchObject({ decision: { result: 'allowed' } });
  });

  it('a workflow that does not pay just runs', () => {
    toggleWorkflowNow('wf-monthly-bills', true);
    expect(triggerWorkflow('wf-monthly-bills')).toEqual({ ran: true, decision: null });
  });
});
