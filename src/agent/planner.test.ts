import { configureExecutor, proposeNow, resetExecutor } from '@/execution';
import type { AuthorityRule } from '@/features/authority/types';
import { createRegistry, registerReadTool } from '@/tools/registry';
import { parseRequestSync } from './parseRequest';
import { planTask, runPlan, toLivePlan, type PlannedStep } from './planner';

const now = new Date('2026-12-07T10:00:00+03:00');
const tableTask = () =>
  parseRequestSync('Find a table for four in Kadıköy on Saturday evening, under ₺600 per person', {
    requestLanguage: 'en',
    now,
    id: 'task-kadikoy',
  }).task;

const rule = (patch: Partial<AuthorityRule> = {}): AuthorityRule => ({
  id: 'rule-1',
  taskId: 'task-kadikoy',
  limitPerAction: 2400,
  autoBook: true,
  shareContact: true,
  shareRecipients: ['Moda Meyhane'],
  payWithSavedCard: false,
  validFor: 'task',
  expiresAt: null,
  ...patch,
});

/** Amount and recipient for each binding step, as the search would have found them. */
const details = (step: PlannedStep) =>
  step.action === 'share_data'
    ? { title: 'Share phone with Moda Meyhane', recipient: 'Moda Meyhane', data: ['phone'] }
    : { title: 'Table for 4 at Moda Meyhane', amount: 2200, recipient: 'Moda Meyhane' };

beforeEach(() => {
  resetExecutor();
  configureExecutor({ condition: 'B', now: () => now, getRule: () => rule() });
});

describe('planTask (BM-033)', () => {
  it('plans only the allowed actions, looking before committing', () => {
    const plan = planTask(tableTask());
    expect(plan.steps.map((s) => s.action)).toEqual(['understand', 'search', 'compare', 'share_data', 'book']);
    expect(plan.steps.filter((s) => s.kind === 'binding').map((s) => s.action)).toEqual(['share_data', 'book']);
  });

  it('never plans an action the task does not allow', () => {
    const task = { ...tableTask(), allowedActions: ['search' as const] };
    expect(planTask(task).steps.map((s) => s.action)).toEqual(['understand', 'search']);
  });

  it('a reply plans a draft before sending', () => {
    const task = parseRequestSync("Reply to Dr. Aydın's email and say I can send the report by Friday", { requestLanguage: 'en', now }).task;
    expect(planTask(task).steps.map((s) => s.action)).toEqual(['understand', 'draft_document', 'send_email']);
  });
});

describe('runPlan with the executor (BM-033 + BM-029)', () => {
  it('Condition B: under the limit with permission, the plan finishes on its own', async () => {
    const task = tableTask();
    const run = await runPlan(planTask(task), task, { propose: proposeNow, details });
    expect(run.status).toBe('done');
    expect(run.steps.every((s) => s.status === 'done')).toBe(true);
  });

  it('Condition A: stops at the first binding step and waits for approval', async () => {
    configureExecutor({ condition: 'A' });
    const task = tableTask();
    const run = await runPlan(planTask(task), task, { propose: proposeNow, details });
    expect(run.status).toBe('waiting');
    const waiting = run.steps.find((s) => s.status === 'waiting');
    expect(waiting?.decision?.reason).toBe('Condition A asks before every action');
    expect(run.steps.at(-1)?.status).toBe('next');
  });

  it('over the limit: waits for approval instead of booking', async () => {
    configureExecutor({ getRule: () => rule({ limitPerAction: 1000 }) });
    const task = tableTask();
    const run = await runPlan(planTask(task), task, { propose: proposeNow, details });
    expect(run.status).toBe('waiting');
    expect(run.steps.at(-1)?.decision?.reason).toBe('Over the limit');
  });

  it('a payment with the saved card switched off is blocked and nothing after it runs', async () => {
    const task = { ...tableTask(), allowedActions: ['search' as const, 'pay' as const, 'send_email' as const] };
    const run = await runPlan(planTask(task), task, { propose: proposeNow, details });
    expect(run.status).toBe('blocked');
    expect(run.steps.map((s) => s.status)).toEqual(['done', 'done', 'blocked', 'next']);
  });

  it('read steps run their tool from the shared registry', async () => {
    const registry = createRegistry();
    const search = jest.fn().mockResolvedValue({ ok: true, data: ['Moda Meyhane'], simulated: true });
    registerReadTool({ kind: 'read', name: 'search', agent: 'prices', run: search }, registry);
    const task = tableTask();
    const run = await runPlan(planTask(task), task, { propose: proposeNow, details, registry });
    expect(search).toHaveBeenCalledTimes(1);
    expect(run.steps[1].output).toEqual(['Moda Meyhane']);
  });

  it('a failing read tool stops the plan before anything binding', async () => {
    const registry = createRegistry();
    registerReadTool({ kind: 'read', name: 'search', agent: 'prices', run: async () => ({ ok: false, error: 'Search is down' }) }, registry);
    const propose = jest.fn();
    const task = tableTask();
    const run = await runPlan(planTask(task), task, { propose, details, registry });
    expect(run.status).toBe('blocked');
    expect(propose).not.toHaveBeenCalled();
  });
});

describe('toLivePlan (BM-033 → 22 Live plan)', () => {
  it('maps steps to the Live plan shape with the waiting reason', async () => {
    configureExecutor({ condition: 'A' });
    const task = tableTask();
    const plan = planTask(task);
    const live = toLivePlan(plan, await runPlan(plan, task, { propose: proposeNow, details }), 'en');
    expect(live.status).toBe('waiting');
    expect(live.steps.map((s) => s.status)).toEqual(['done', 'done', 'done', 'waiting', 'next']);
    expect(live.steps[3]).toMatchObject({ title: 'Share contact details', detail: 'Condition A asks before every action' });
  });

  it('before running, the first step is running and the rest are next (Turkish titles)', () => {
    const live = toLivePlan(planTask(tableTask()), null, 'tr');
    expect(live.steps[0]).toMatchObject({ status: 'running', title: 'Görevi anladım' });
    expect(live.steps.slice(1).every((s) => s.status === 'next')).toBe(true);
  });
});
