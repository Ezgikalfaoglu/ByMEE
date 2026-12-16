/**
 * Learned workflows (E9): the store 47 Workflow discovery writes to and 49 Learned workflows (BM-080) lists.
 * In memory, like the other prototype mocks. Creating a workflow is logged (v6.3 BM-078 "Workflow creation logged").
 *
 * Safety (BM-078 Must have 2): a workflow never gets its own authority rule. When it runs and orders, the
 * order goes to the executor as a payment with no task rule, so it asks for approval — unless the user's
 * global permissions (50) let small payments through (Payments on Ask, up to "Auto approve up to").
 */

import { appendLog, proposeNow, type Decision } from '@/execution';
import type { Bi } from '@/features/authority/lib/localize';
import { clone, nowIso, run, type Result } from '@/services';
import type { Money } from '@/types/common';

export type Workflow = {
  id: string;
  /** The routine it came from (47), if any. */
  routineId?: string;
  name: Bi;
  source: 'discovered' | 'taught';
  on: boolean;
  app: string;
  /** 0 = Sunday … 6 = Saturday. */
  weekday: number;
  /** When Beemy suggests it, e.g. "18:45". */
  at: string;
  steps: Bi[];
  spend: { min: Money; max: Money };
  createdAt: string;
};

export type WorkflowDraft = Omit<Workflow, 'id' | 'on' | 'createdAt'>;

/** The log's task id for workflow changes. */
export const WORKFLOWS_LOG_ID = 'workflows';

let workflows: Workflow[] = [];
let orders = 0;

export function resetWorkflowsMock() {
  workflows = [];
  orders = 0;
}

/** Creates and turns on a workflow. The same routine twice gives the same workflow, not a second one. */
export function createWorkflowNow(draft: WorkflowDraft): Workflow {
  const existing = draft.routineId ? workflows.find((w) => w.routineId === draft.routineId) : undefined;
  if (existing) {
    existing.on = true;
    return clone(existing);
  }
  const workflow: Workflow = { ...clone(draft), id: `wf-${workflows.length + 1}`, on: true, createdAt: nowIso() };
  workflows.push(workflow);
  appendLog({
    taskId: WORKFLOWS_LOG_ID,
    title: `Workflow created · ${workflow.name.en}`,
    actor: 'beemy',
    status: 'approved',
    approvedBy: 'you',
    channel: 'tap',
    result: `workflow · ${workflow.id} · ${workflow.source}`,
  });
  return clone(workflow);
}

export function createWorkflow(draft: WorkflowDraft): Promise<Result<Workflow>> {
  return run('tools', () => createWorkflowNow(draft));
}

export function listWorkflowsNow(): Workflow[] {
  return clone(workflows);
}

export function listWorkflows(): Promise<Result<Workflow[]>> {
  return run('tools', () => listWorkflowsNow());
}

export function readWorkflow(id: string): Workflow | null {
  const w = workflows.find((x) => x.id === id);
  return w ? clone(w) : null;
}

/**
 * What happens when the workflow orders (run by BM-080): a payment proposed to the executor with no task
 * rule. Returns the executor's decision.
 */
export function proposeWorkflowOrder(workflowId: string, amount: Money, restaurant: string): Decision {
  const w = workflows.find((x) => x.id === workflowId);
  if (!w) throw new Error(`Unknown workflow ${workflowId}`);
  return proposeNow({
    id: `${w.id}-order-${++orders}`,
    taskId: `workflow-${w.id}`,
    type: 'pay',
    title: `${w.name.en} · ${restaurant}`,
    amount,
    recipient: restaurant,
    data: [],
    payload: { workflowId: w.id, app: w.app },
    proposedBy: 'payments',
  });
}
