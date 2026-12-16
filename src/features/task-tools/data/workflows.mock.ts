/**
 * Learned workflows (E9): workflowService for 47 Workflow discovery (BM-078), 48 Teach by showing (BM-079)
 * and 49 Learned workflows (BM-080). In memory, like the other prototype mocks.
 *
 * - Starts with the three workflows of Figma 49: Friday dinner, Coffee restock, Monthly bill check (paused).
 * - Creating and switching a workflow are logged (taskId "workflows").
 * - Off stops its trigger at once: triggerWorkflow does nothing for a paused workflow (v6.3 BM-080).
 * - Safety (BM-078 Must have 2): a workflow never gets its own authority rule. Its order reaches the
 *   executor as a payment with no task rule, so it asks — unless the user's global permissions (50) let
 *   small payments through (Payments on Ask, up to "Auto approve up to"). A workflow's own limit
 *   ("Under ₺700") blocks any order above it.
 */

import { appendLog, proposeNow, type Decision } from '@/execution';
import { bi, type Bi } from '@/features/authority/lib/localize';
import { clone, nowIso, run, type Result } from '@/services';
import type { Money } from '@/types/common';

export type WorkflowTrigger =
  | { kind: 'weekly'; weekday: number; at: string }
  | { kind: 'monthly'; day: number }
  | { kind: 'low_stock'; item: Bi }
  | { kind: 'manual' };

export type Workflow = {
  id: string;
  /** The routine it came from (47), if any. */
  routineId?: string;
  name: Bi;
  source: 'discovered' | 'taught';
  on: boolean;
  app: string;
  trigger: WorkflowTrigger;
  steps: Bi[];
  /** Whether it ends with an order (a payment). */
  pays: boolean;
  /** Orders above this are blocked ("Under ₺700"). */
  limit?: Money;
  spend?: { min: Money; max: Money };
  runs: number;
  createdAt: string;
};

export type WorkflowDraft = Omit<Workflow, 'id' | 'on' | 'createdAt' | 'runs'>;

/** The log's task id for workflow changes. */
export const WORKFLOWS_LOG_ID = 'workflows';

export const SEED_WORKFLOWS: Workflow[] = [
  {
    id: 'wf-friday-dinner',
    routineId: 'friday-dinner',
    name: bi('Friday dinner', 'Cuma akşam yemeği'),
    source: 'discovered',
    on: true,
    app: 'Yemeksepeti',
    trigger: { kind: 'weekly', weekday: 5, at: '18:45' },
    steps: [
      bi('Open Yemeksepeti around 19:00', 'Yemeksepeti uygulamasını saat 19:00 civarında aç'),
      bi('Pick Kadıköy Pide or Çiya', 'Kadıköy Pide ya da Çiya seç'),
      bi('Spend ₺350 to ₺450', '₺350 ile ₺450 arası harca'),
      bi('Add ayran', 'Ayran ekle'),
    ],
    pays: true,
    spend: { min: 350, max: 450 },
    runs: 6,
    createdAt: '2026-11-06T19:30:00+03:00',
  },
  {
    id: 'wf-coffee-restock',
    name: bi('Coffee restock', 'Kahve yenileme'),
    source: 'taught',
    on: true,
    app: 'Trendyol',
    trigger: { kind: 'low_stock', item: bi('the 1 kg bag', '1 kg paket') },
    steps: [
      bi('Opened Trendyol', 'Trendyol açıldı'),
      bi('Searched “filter coffee 1 kg”', '“filtre kahve 1 kg” arandı'),
      bi('Sorted by price', 'Fiyata göre sıralandı'),
      bi('Picked the cheapest with 4+ stars', '4+ yıldızlı en ucuzu seçildi'),
    ],
    pays: true,
    limit: 700,
    runs: 2,
    createdAt: '2026-10-20T10:00:00+03:00',
  },
  {
    id: 'wf-monthly-bills',
    name: bi('Monthly bill check', 'Aylık fatura kontrolü'),
    source: 'taught',
    on: false,
    app: 'Gmail',
    trigger: { kind: 'monthly', day: 1 },
    steps: [bi('Find this month’s bills in your inbox', 'Gelen kutunda bu ayın faturalarını bul'), bi('List them with due dates', 'Son ödeme tarihleriyle listele')],
    pays: false,
    runs: 0,
    createdAt: '2026-09-01T09:00:00+03:00',
  },
];

let workflows: Workflow[] = clone(SEED_WORKFLOWS);
let created = 0;
let orders = 0;

export function resetWorkflowsMock(seed: Workflow[] = SEED_WORKFLOWS) {
  workflows = clone(seed);
  created = 0;
  orders = 0;
}

function find(id: string) {
  const w = workflows.find((x) => x.id === id);
  if (!w) throw new Error(`Unknown workflow ${id}`);
  return w;
}

/** Creates and turns on a workflow. The same routine twice gives the same workflow (turned on), not a second one. */
export function createWorkflowNow(draft: WorkflowDraft): Workflow {
  const existing = draft.routineId ? workflows.find((w) => w.routineId === draft.routineId) : undefined;
  if (existing) {
    existing.on = true;
    return clone(existing);
  }
  const workflow: Workflow = { ...clone(draft), id: `wf-${++created}`, on: true, runs: 0, createdAt: nowIso() };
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

/** On first, then newest first. */
export function listWorkflowsNow(): Workflow[] {
  return clone([...workflows].sort((a, b) => Number(b.on) - Number(a.on) || b.createdAt.localeCompare(a.createdAt)));
}

/** workflowService.list() */
export function listWorkflows(): Promise<Result<Workflow[]>> {
  return run('tools', () => listWorkflowsNow());
}

export function readWorkflow(id: string): Workflow | null {
  const w = workflows.find((x) => x.id === id);
  return w ? clone(w) : null;
}

/** workflowService.toggle(id): on ↔ paused, logged. */
export function toggleWorkflowNow(id: string, on: boolean): Workflow {
  const w = find(id);
  if (w.on !== on) {
    w.on = on;
    appendLog({
      taskId: WORKFLOWS_LOG_ID,
      title: `${on ? 'Workflow on' : 'Workflow paused'} · ${w.name.en}`,
      actor: 'beemy',
      status: 'approved',
      approvedBy: 'you',
      channel: 'tap',
      result: `workflow · ${w.id} · ${on ? 'on' : 'paused'}`,
    });
  }
  return clone(w);
}

export function toggleWorkflow(id: string, on: boolean): Promise<Result<Workflow>> {
  return run('tools', () => toggleWorkflowNow(id, on));
}

export type TriggerResult = { ran: false } | { ran: true; decision: Decision | null };

/**
 * The workflow's trigger happens (Friday 18:45, the bag almost empty, the 1st of the month).
 * Paused → nothing runs. On → it runs; an order is proposed to the executor as a payment with no rule.
 */
export function triggerWorkflow(id: string, order?: { amount: Money; to: string }): TriggerResult {
  const w = find(id);
  if (!w.on) return { ran: false };
  w.runs += 1;
  if (!w.pays || !order) return { ran: true, decision: null };
  const action = {
    id: `${w.id}-order-${++orders}`,
    taskId: `workflow-${w.id}`,
    type: 'pay' as const,
    title: `${w.name.en} · ${order.to}`,
    amount: order.amount,
    recipient: order.to,
    data: [],
    payload: { workflowId: w.id, app: w.app },
    proposedBy: 'payments' as const,
  };
  if (w.limit !== undefined && order.amount > w.limit) {
    appendLog({
      taskId: action.taskId,
      actionId: action.id,
      title: `${action.title} · blocked`,
      actor: 'payments',
      status: 'blocked',
      amount: order.amount,
      result: `blocked · over the workflow's ₺${w.limit} limit`,
    });
    return { ran: true, decision: { result: 'blocked', reason: `Over the workflow's ₺${w.limit} limit`, ruleId: null, checkedAt: nowIso() } };
  }
  return { ran: true, decision: proposeNow(action) };
}
