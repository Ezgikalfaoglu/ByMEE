/**
 * BM-033 (Eda): planner.
 *
 *   planTask(task) → TaskPlan            ordered steps from the task definition (BM-004)
 *   runPlan(plan, task, deps) → PlanRun  read steps run their tool; binding steps go to the executor
 *   toLivePlan(plan, run, lang) → Plan   the shape 22 Live plan and 23 Agents show (Berfin, BM-034/035)
 *
 * Rules
 * - The planner only plans actions the task allows. Anything else never appears in the plan.
 * - A binding step never runs here: it becomes a ProposedAction and the executor decides.
 *   needs_approval stops the run at that step (36/37/38 open); blocked stops it for good.
 * - Read steps (search, compare, draft, track) run through the shared tool interface (src/tools).
 */

import type { Plan, Step, StepStatus } from '@/features/assistant/data/plan.mock';
import type { AgentName, Decision, ProposedAction } from '@/execution/types';
import type { Id, Lang } from '@/types/common';
import { isBindingAction, type ActionType, type BindingAction, type TaskDefinition } from '@/types/taskDefinition';
import { AGENT_FOR, tools as defaultTools } from '@/tools/registry';
import type { ActionDetails, ToolRegistry } from '@/tools/types';
import type { Bilingual } from './parseRequest';

export type PlanStepAction = ActionType | 'understand';

export type PlannedStep = {
  id: Id;
  order: number;
  action: PlanStepAction;
  kind: 'read' | 'binding';
  agent: AgentName;
  title: Bilingual;
  estimateMin: number;
};

export type TaskPlan = { taskId: Id; title: string; steps: PlannedStep[] };

/** Order in which allowed actions are planned: look first, then share, commit, pay, tell, record. */
const ORDER: ActionType[] = [
  'search',
  'compare',
  'track',
  'draft_document',
  'share_data',
  'offer',
  'book',
  'contract',
  'deposit',
  'pay',
  'send_email',
  'calendar_add',
  'delete',
];

const TITLES: Record<PlanStepAction, Bilingual> = {
  understand: { en: 'Understood the task', tr: 'Görevi anladım' },
  search: { en: 'Search the options', tr: 'Seçenekleri ara' },
  compare: { en: 'Compare the options', tr: 'Seçenekleri karşılaştır' },
  track: { en: 'Watch the price', tr: 'Fiyatı takip et' },
  draft_document: { en: 'Prepare the draft', tr: 'Taslağı hazırla' },
  share_data: { en: 'Share contact details', tr: 'İletişim bilgilerini paylaş' },
  offer: { en: 'Make an offer', tr: 'Teklif ver' },
  book: { en: 'Book it', tr: 'Ayırt' },
  contract: { en: 'Sign the contract', tr: 'Sözleşmeyi imzala' },
  deposit: { en: 'Pay the deposit', tr: 'Kaporayı öde' },
  pay: { en: 'Pay', tr: 'Öde' },
  send_email: { en: 'Send the email', tr: 'E-postayı gönder' },
  calendar_add: { en: 'Add to calendar', tr: 'Takvime ekle' },
  delete: { en: 'Remove the old entry', tr: 'Eski kaydı sil' },
};

/** Ordered steps for a task. Only allowed actions are planned. */
export function planTask(task: TaskDefinition): TaskPlan {
  const allowed = new Set(task.allowedActions);
  const actions = ORDER.filter((a) => allowed.has(a));
  const steps: PlannedStep[] = [
    { id: 'step-1', order: 1, action: 'understand', kind: 'read', agent: 'calendar', title: TITLES.understand, estimateMin: 1 },
    ...actions.map<PlannedStep>((action, i) => ({
      id: `step-${i + 2}`,
      order: i + 2,
      action,
      kind: isBindingAction(action) ? 'binding' : 'read',
      agent: AGENT_FOR[action],
      title: TITLES[action],
      estimateMin: isBindingAction(action) ? 1 : 2,
    })),
  ];
  return { taskId: task.id, title: task.title, steps };
}

export type StepRun = {
  stepId: Id;
  status: 'done' | 'waiting' | 'blocked' | 'next';
  actionId?: Id;
  decision?: Decision;
  /** Read tool output, e.g. the options found by search. */
  output?: unknown;
  error?: string;
};

export type PlanRun = {
  status: 'done' | 'waiting' | 'blocked';
  steps: StepRun[];
};

export type RunDeps = {
  /** executor.proposeNow, or a fake in tests. */
  propose: (action: ProposedAction) => Decision;
  registry?: ToolRegistry;
  /** Title, amount, recipient and data for a binding step (filled from the options found). */
  details?: (step: PlannedStep, task: TaskDefinition) => ActionDetails;
  lang?: Lang;
};

/**
 * Runs the plan from the start until it finishes, waits for the user or is blocked.
 * Proposing the same action id twice is safe: the executor returns the first decision.
 */
export async function runPlan(plan: TaskPlan, task: TaskDefinition, deps: RunDeps): Promise<PlanRun> {
  const registry = deps.registry ?? defaultTools;
  const lang = deps.lang ?? task.requestLanguage;
  const runs: StepRun[] = plan.steps.map((s) => ({ stepId: s.id, status: 'next' }));
  // Each read step gets the previous read step's output (search → compare → draft).
  let previous: unknown = undefined;

  for (const [i, step] of plan.steps.entries()) {
    const run = runs[i];
    if (step.action === 'understand') {
      run.status = 'done';
      continue;
    }
    if (step.kind === 'read') {
      const tool = registry.read[step.action as Exclude<ActionType, BindingAction>];
      const result = tool ? await tool.run({ previous }, { task, lang }) : { ok: true as const, data: null, simulated: true };
      if (!result.ok) {
        run.status = 'blocked';
        run.error = result.error;
        return { status: 'blocked', steps: runs };
      }
      run.status = 'done';
      run.output = result.data;
      previous = result.data;
      continue;
    }

    const actionName = step.action as BindingAction;
    const tool = registry.action[actionName];
    if (!tool) {
      run.status = 'blocked';
      run.error = `No tool for ${actionName}`;
      return { status: 'blocked', steps: runs };
    }
    const details = deps.details?.(step, task) ?? { title: `${step.title[lang]} · ${task.title}` };
    const action = tool.propose(`${task.id}-${step.id}`, details, { task, lang });
    const decision = deps.propose(action);
    run.actionId = action.id;
    run.decision = decision;
    if (decision.result === 'allowed') {
      run.status = 'done';
    } else if (decision.result === 'needs_approval') {
      run.status = 'waiting';
      return { status: 'waiting', steps: runs };
    } else {
      run.status = 'blocked';
      return { status: 'blocked', steps: runs };
    }
  }
  return { status: 'done', steps: runs };
}

const AGENT_LABEL: Record<AgentName, Bilingual> = {
  calendar: { en: 'Calendar agent', tr: 'Takvim ajanı' },
  flights: { en: 'Flight agent', tr: 'Uçuş ajanı' },
  prices: { en: 'Price agent', tr: 'Fiyat ajanı' },
  booking: { en: 'Booking agent', tr: 'Rezervasyon ajanı' },
  messages: { en: 'Messages agent', tr: 'Mesaj ajanı' },
  payments: { en: 'Payments agent', tr: 'Ödeme ajanı' },
};

/** The shape 22 Live plan and 23 Agents read (Berfin's Plan). Steps not reached yet are "next". */
export function toLivePlan(plan: TaskPlan, run: PlanRun | null, lang: Lang): Plan {
  const steps: Step[] = plan.steps.map((s, i) => {
    const r = run?.steps[i];
    const status: StepStatus = r ? r.status : i === 0 ? 'running' : 'next';
    const reason = r?.decision && r.status !== 'done' ? r.decision.reason : '';
    return {
      id: s.id,
      order: s.order,
      title: s.title[lang],
      agent: s.agent,
      status,
      detail: reason || (status === 'next' ? '' : AGENT_LABEL[s.agent][lang]),
      at: null,
      estimateMin: s.estimateMin,
      actionId: r?.actionId,
    };
  });
  const status: Plan['status'] = !run ? 'running' : run.status === 'done' ? 'done' : run.status === 'waiting' ? 'waiting' : 'stopped';
  return { taskId: plan.taskId, title: plan.title, status, steps, now: null, recheckFailed: false };
}
