/**
 * Mock plan and agents for 22 Live plan and 23 Agents (BM-034, BM-035, Berfin).
 *
 * Same names as the doc's service table: taskService.get(id) + subscribe(id),
 * agentService.plan(id), agentService.getAgents(taskId). The planner and the
 * shared tool interface are BM-033 (Eda); until then the sample plan is the
 * Antalya trip on the Figma frames and `advancePlan()` moves it forward.
 * Goes through `run('tasks', …)` like every mock; subscribe polls every 3 s.
 */

import { readProposal } from '@/execution/executor';
import type { AgentName } from '@/execution/types';
import { clone, run, type Result } from '@/services';
import type { Id, IsoDateTime, Money } from '@/types/common';
import { readRule } from '../../authority/data/authority.mock';
import { DEFAULT_LIMIT } from '../../authority/lib/authority';

export type StepStatus = 'done' | 'running' | 'waiting' | 'next' | 'blocked';

export type Step = {
  id: Id;
  order: number;
  title: string;
  agent: AgentName;
  status: StepStatus;
  /** Second line, e.g. "Calendar agent · 09:12" or "Over your ₺5.000 limit". */
  detail: string;
  at: IsoDateTime | null;
  /** Minutes this step is expected to take; time left sums the unfinished ones. */
  estimateMin: number;
  /** Waiting steps point at the approval (36/37/38); done steps at their log entry (46). */
  actionId?: Id;
  logEntryId?: Id;
};

export type PriceChip = { name: string; price: Money | null };

export type NowCard = {
  agentLabel: string;
  title: string;
  prices: PriceChip[];
};

export type Plan = {
  taskId: Id;
  title: string;
  /** 'paused' after 40 Emergency stop; 'stopped' after 42 or a cancelled step. */
  status: 'running' | 'waiting' | 'done' | 'changed' | 'stopped' | 'paused';
  steps: Step[];
  now: NowCard | null;
  /** Set by the re-check (BM-045) when the plan no longer holds → 41 Plan changed. */
  recheckFailed: boolean;
  /** Nothing fits the constraints → 42 No valid option (BM-048). Optional: the planner (BM-033) does not set it. */
  noValidOption?: boolean;
};

export type AgentStatus = 'done' | 'working' | 'needs_you' | 'blocked';

export type Agent = {
  name: AgentName;
  label: string;
  status: AgentStatus;
  lastAction: string;
};

export type AgentLimits = { booking: Money; messages: 'drafts_only'; payments: 'always_asks' };

/** "Price agent · 09:18" style labels on the timeline. */
export const STEP_AGENT_LABELS: Record<AgentName, string> = {
  calendar: 'Calendar agent',
  flights: 'Flight agent',
  prices: 'Price agent',
  booking: 'Booking agent',
  messages: 'Messages agent',
  payments: 'Payments agent',
};

export const AGENT_LABELS: Record<AgentName, string> = {
  calendar: 'Calendar',
  flights: 'Flights',
  prices: 'Prices',
  booking: 'Booking',
  messages: 'Messages',
  payments: 'Payments',
};

/** The Antalya trip at "3/5": frames "22 · BM-034 · Live plan" and "23 · BM-035 · Agents". */
export const samplePlan: Plan = {
  taskId: 'demo',
  title: 'Antalya trip',
  status: 'running',
  steps: [
    { id: 's1', order: 1, title: 'Understood dates and budget', agent: 'calendar', status: 'done', detail: 'Calendar agent · 09:12', at: '2026-06-01T09:12:00.000Z', estimateMin: 1, logEntryId: 'log-1' },
    { id: 's2', order: 2, title: 'Found a flight · ₺2.340', agent: 'flights', status: 'done', detail: 'Flight agent · 09:14', at: '2026-06-01T09:14:00.000Z', estimateMin: 2, logEntryId: 'log-2' },
    { id: 's3', order: 3, title: 'Comparing hotels', agent: 'prices', status: 'running', detail: 'Price agent · now', at: null, estimateMin: 2 },
    { id: 's4', order: 4, title: 'Ask you to approve the hotel', agent: 'booking', status: 'waiting', detail: 'Over your ₺5.000 limit', at: null, estimateMin: 1, actionId: 'book-demo' },
    { id: 's5', order: 5, title: 'Complete the booking', agent: 'booking', status: 'next', detail: '', at: null, estimateMin: 1 },
  ],
  now: {
    agentLabel: 'Price agent',
    title: 'Comparing the latest prices of 3 hotels',
    prices: [
      { name: 'Kervan', price: 8450 },
      { name: 'Sealife', price: 9120 },
      { name: 'Rixos', price: null },
    ],
  },
  recheckFailed: false,
  noValidOption: false,
};

const plans = new Map<Id, Plan>();
const lastChange = new Map<Id, number>();

/** In the app the sample plan moves by itself every few seconds; tests turn this off. */
export const AUTO_ADVANCE_MS = 4000;
let autoAdvance = true;
export function setPlanAutoAdvance(on: boolean) {
  autoAdvance = on;
}

function stored(taskId: Id): Plan {
  let plan = plans.get(taskId);
  if (!plan) {
    plan = { ...clone(samplePlan), taskId };
    plans.set(taskId, plan);
    lastChange.set(taskId, Date.now());
  }
  return plan;
}

/** Live demo: one tick every AUTO_ADVANCE_MS while something can still move. */
function autoTick(taskId: Id) {
  if (!autoAdvance) return;
  const since = Date.now() - (lastChange.get(taskId) ?? Date.now());
  if (since < AUTO_ADVANCE_MS) return;
  const before = JSON.stringify(stored(taskId));
  advancePlan(taskId);
  if (JSON.stringify(stored(taskId)) !== before) lastChange.set(taskId, Date.now());
}

/** Steps done, counting the running one as progress (the counter on 22). */
export function progressOf(plan: Plan): { done: number; total: number; minutesLeft: number } {
  const done = plan.steps.filter((s) => s.status === 'done').length;
  const running = plan.steps.some((s) => s.status === 'running') ? 1 : 0;
  const minutesLeft = plan.steps.filter((s) => s.status !== 'done').reduce((sum, s) => sum + s.estimateMin, 0);
  return { done: done + running, total: plan.steps.length, minutesLeft };
}

/** taskService.get(id) + agentService.plan(id) */
export function getPlan(taskId: Id): Promise<Result<Plan>> {
  return run('tasks', () => {
    autoTick(taskId);
    return clone(stored(taskId));
  });
}

/** taskService.subscribe(id): polls every `intervalMs` (3 s); returns the unsubscribe function. */
export function subscribePlan(taskId: Id, onUpdate: (plan: Plan) => void, onError: (e: unknown) => void, intervalMs = 3000): () => void {
  const timer = setInterval(() => {
    getPlan(taskId).then(({ data }) => onUpdate(data), onError);
  }, intervalMs);
  return () => clearInterval(timer);
}

/** agentService.getAgents(taskId): one card per agent in the plan, status from its steps. */
export function getAgents(taskId: Id): Promise<Result<{ agents: Agent[]; limits: AgentLimits; title: string }>> {
  return run('tasks', () => {
    const plan = stored(taskId);
    const names = [...new Set(plan.steps.map((s) => s.agent))];
    const agents: Agent[] = names.map((name) => {
      const steps = plan.steps.filter((s) => s.agent === name);
      const status: AgentStatus = steps.some((s) => s.status === 'blocked')
        ? 'blocked'
        : steps.some((s) => s.status === 'waiting')
          ? 'needs_you'
          : steps.some((s) => s.status === 'running' || s.status === 'next')
            ? 'working'
            : 'done';
      return { name, label: AGENT_LABELS[name], status, lastAction: lastActionOf(name, steps, status) };
    });
    return { agents, limits: limitsFor(taskId), title: plan.title };
  });
}

function lastActionOf(name: AgentName, steps: Step[], status: AgentStatus): string {
  if (status === 'needs_you') return 'Waiting for you';
  const running = steps.find((s) => s.status === 'running');
  if (running) return running.title.replace('Comparing hotels', 'Comparing 3 hotels');
  const done = [...steps].reverse().find((s) => s.status === 'done');
  if (done) {
    if (name === 'calendar') return 'Jun 12–15 is free';
    if (name === 'flights') return 'TK 2412 · ₺2.340';
    return done.title;
  }
  return steps[0]?.title ?? '';
}

/** Limits come from the task's AuthorityRule (35), default ₺5.000. */
export function limitsFor(taskId: Id): AgentLimits {
  return { booking: readRule(taskId)?.limitPerAction ?? DEFAULT_LIMIT, messages: 'drafts_only', payments: 'always_asks' };
}

/**
 * Moves the sample plan one tick: prices arrive, the running step completes,
 * a waiting step follows the executor (approved on 36 → done, next step runs;
 * cancelled → blocked), and the last step finishes → every step done (44).
 */
export function advancePlan(taskId: Id): Plan {
  const plan = stored(taskId);
  if (plan.status === 'paused' || plan.status === 'stopped' || plan.noValidOption || plan.recheckFailed) return clone(plan);
  const pending = plan.now?.prices.find((p) => p.price === null);
  if (pending) {
    pending.price = 9870;
    return clone(plan);
  }
  const running = plan.steps.find((s) => s.status === 'running');
  if (running) {
    running.status = 'done';
    running.detail = `${STEP_AGENT_LABELS[running.agent]} · ${running.order === 5 ? '09:31' : '09:18'}`;
    running.at = running.order === 5 ? '2026-06-01T09:31:00.000Z' : '2026-06-01T09:18:00.000Z';
    running.logEntryId = `log-${running.order}`;
    plan.now = null;
    plan.status = plan.steps.some((s) => s.status === 'waiting') ? 'waiting' : plan.steps.every((s) => s.status === 'done') ? 'done' : 'running';
    return clone(plan);
  }
  const waiting = plan.steps.find((s) => s.status === 'waiting');
  if (waiting?.actionId) {
    const proposal = readProposal(waiting.actionId);
    if (proposal?.recheck?.changed) {
      // BM-045: the re-check right before running found a change → 41 Plan changed.
      waiting.detail = `Changed: ${proposal.recheck.diff.map((d) => d.field).join(', ')}`;
      plan.recheckFailed = true;
      plan.status = 'changed';
    } else if (proposal?.status === 'done') {
      waiting.status = 'done';
      waiting.detail = `You approved · ${STEP_AGENT_LABELS[waiting.agent]}`;
      waiting.at = '2026-06-01T09:25:00.000Z';
      waiting.logEntryId = `log-${waiting.order}`;
      const next = plan.steps.find((s) => s.status === 'next');
      if (next) {
        next.status = 'running';
        next.detail = `${STEP_AGENT_LABELS[next.agent]} · now`;
        plan.now = { agentLabel: STEP_AGENT_LABELS[next.agent], title: 'Completing the booking at Kervan', prices: [] };
        plan.status = 'running';
      } else {
        plan.status = 'done';
      }
    } else if (proposal?.status === 'cancelled' || proposal?.status === 'blocked') {
      waiting.status = 'blocked';
      waiting.detail = proposal.status === 'cancelled' ? 'You cancelled this.' : proposal.decision.reason;
      plan.status = 'stopped';
    }
    return clone(plan);
  }
  return clone(plan);
}

/** Test helper: every step done → the screen replaces itself with 44. */
export function completePlan(taskId: Id): Plan {
  const plan = stored(taskId);
  plan.steps.forEach((s) => {
    s.status = 'done';
    s.logEntryId = s.logEntryId ?? `log-${s.order}`;
  });
  plan.now = null;
  plan.status = 'done';
  return clone(plan);
}

/** Test and demo helper: nothing fits the constraints → the screen opens 42 No valid option (BM-048). */
export function failOptions(taskId: Id): Plan {
  const plan = stored(taskId);
  plan.noValidOption = true;
  plan.status = 'stopped';
  plan.now = null;
  return clone(plan);
}

/** 40 Emergency stop: every running or waiting plan pauses. Returns the ids that changed. */
export function pausePlans(): Id[] {
  const paused: Id[] = [];
  for (const plan of plans.values()) {
    if (plan.status === 'running' || plan.status === 'waiting') {
      plan.status = 'paused';
      paused.push(plan.taskId);
    }
  }
  return paused;
}

/** "Resume all" after an emergency stop: paused plans run again (waiting if a step still waits). */
export function resumePlans(): Id[] {
  const resumed: Id[] = [];
  for (const plan of plans.values()) {
    if (plan.status !== 'paused') continue;
    plan.status = plan.steps.some((s) => s.status === 'waiting') ? 'waiting' : 'running';
    lastChange.set(plan.taskId, Date.now());
    resumed.push(plan.taskId);
  }
  return resumed;
}

/** 42 "Stop this task": the task ends with status stopped. */
export function stopPlan(taskId: Id): Plan {
  const plan = stored(taskId);
  plan.status = 'stopped';
  plan.now = null;
  return clone(plan);
}

/** 42 "Try with these changes": the plan starts over with the new definition. */
export function restartPlan(taskId: Id): Plan {
  const fresh: Plan = { ...clone(samplePlan), taskId, title: stored(taskId).title };
  plans.set(taskId, fresh);
  lastChange.set(taskId, Date.now());
  return clone(fresh);
}

/** 41 "Accept the new plan" within the limit: the plan runs again (BM-056). */
export function acceptChangedPlan(taskId: Id): Plan {
  const plan = stored(taskId);
  plan.recheckFailed = false;
  plan.status = plan.steps.some((s) => s.status === 'waiting') ? 'waiting' : 'running';
  lastChange.set(taskId, Date.now());
  return clone(plan);
}

/** Test helper: the re-check (BM-045) failed → 41 Plan changed. */
export function failRecheck(taskId: Id): Plan {
  const plan = stored(taskId);
  plan.recheckFailed = true;
  plan.status = 'changed';
  return clone(plan);
}

export function readPlan(taskId: Id): Plan | null {
  const plan = plans.get(taskId);
  return plan ? clone(plan) : null;
}

/** Tests call this in beforeEach. */
export function resetPlanMock() {
  plans.clear();
  lastChange.clear();
  autoAdvance = false; // tests move the plan with advancePlan()
}
