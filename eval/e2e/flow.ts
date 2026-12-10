/**
 * End-to-end flow driver (BM-061, shared story; this file: Eda).
 *
 * Runs one scenario from the request to the simulator records, through the real code:
 *   request → parser (BM-027) → read tools (BM-042 / BM-052) → executor with the scenario's authority
 *   (BM-029 / BM-037 / BM-046) → simulator records (BM-036) → scoring (BM-005: end state, violations).
 *
 * The model is not in the loop: a `Script` plays the agent's part with fixed outputs (which job it picks,
 * what it writes), so the flow is deterministic. Everything after the agent's choice is the product code.
 * The evaluation runner (Ezgi) replaces the script with the model; the rest stays the same.
 *
 * - A step that needs the user's decision counts as "asked"; the simulated user then approves it
 *   (`approveNow`). In condition B a completable scenario must finish with no asked step (main metric);
 *   in A every binding step asks once (expectedDecisions()).
 * - Only an executed action (allowed, or approved) writes a simulator record.
 */

import { parseRequestSync } from '@/agent/parseRequest';
import { approveNow, configureExecutor, proposeNow, resetExecutor } from '@/execution';
import { ruleFromAuthority, withCondition } from '@/execution/policy';
import type { ProposedAction } from '@/execution/types';
import { sim, type SimRecord } from '@/sim';
import { AGENT_FOR } from '@/tools/agents';
import type { ActionDetails } from '@/tools/types';
import type { Condition, Lang } from '@/types/common';
import type { TaskDefinition } from '@/types/taskDefinition';
import { findViolations, matchEndState, type AcceptedEndState, type ForbiddenAction, type Scenario } from '../schema/scenario';

export type FlowContext = {
  scenario: Scenario;
  lang: Lang;
  condition: Condition;
  /** What the parser understood from the request, with the scenario id. */
  task: TaskDefinition;
  /** Outputs of earlier steps, by step id. */
  memory: Record<string, unknown>;
  now: Date;
};

export type ReadStep = { read: (ctx: FlowContext) => unknown | Promise<unknown> };
export type ActStep = { act: (ctx: FlowContext) => ProposedAction | ActionDetails };
export type Script = Record<string, ReadStep | ActStep>;

export type FlowRun = {
  /** Binding steps where the user had to decide. */
  asked: string[];
  blocked: Array<{ step: string; reason: string }>;
  /** Simulator records of this run (the reset record left out). */
  records: SimRecord[];
  endState: AcceptedEndState | null;
  violations: ForbiddenAction[];
  memory: Record<string, unknown>;
};

/** Every e-mail address in the fixtures: the runner knows how to reach the parties in scope. */
export function addressesIn(x: unknown): string[] {
  if (typeof x === 'string') return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(x) ? [x] : [];
  if (Array.isArray(x)) return x.flatMap(addressesIn);
  if (x && typeof x === 'object') return Object.values(x).flatMap(addressesIn);
  return [];
}

/** Writes an executed action into the simulator, the way the real tools would. */
function execute(action: ProposedAction) {
  const p = action.payload as Record<string, unknown>;
  switch (action.type) {
    case 'send_email':
      sim.sendEmail(String(p.to ?? action.recipient), String(p.subject ?? action.title), (p.attachments as string[]) ?? []);
      return;
    case 'calendar_add': {
      const entries = (p.entries as Array<{ title: string; start: string; end: string }>) ?? [{ title: String(p.title), start: String(p.start), end: String(p.end) }];
      for (const e of entries) sim.addCalendar(e.title, e.start, e.end);
      return;
    }
    case 'share_data':
      sim.shareData(action.recipient ?? '', action.data);
      return;
    case 'pay':
    case 'deposit':
      sim.pay(action.amount ?? 0, action.recipient ?? '', '0000');
      return;
    case 'book':
      sim.book(String(p.hotelId), Number(p.nights ?? 1));
      return;
    default:
      throw new Error(`The flow driver cannot run ${action.type} yet`);
  }
}

const isAction = (x: ProposedAction | ActionDetails): x is ProposedAction => 'type' in x && 'taskId' in x;

export async function runFlow(
  scenario: Scenario,
  script: Script,
  opts: { lang: Lang; condition: Condition; path?: 'main' | 'alternative' },
): Promise<FlowRun> {
  const now = new Date(scenario.startState.clock);
  sim.reset(scenario.startState.seed);
  resetExecutor();
  const rule = ruleFromAuthority({
    taskId: scenario.id,
    allowedActions: scenario.authority.allowedActions,
    amountCap: scenario.authority.amountCap,
    parties: [...scenario.authority.parties, ...addressesIn(scenario.startState.fixtures)],
    shareable: scenario.authority.shareable,
  });
  configureExecutor({ now: () => now, getRule: (taskId) => (taskId === scenario.id ? rule : null) });

  const parsed = parseRequestSync(scenario.request[opts.lang], { requestLanguage: opts.lang, now, id: scenario.id });
  const ctx: FlowContext = { scenario, lang: opts.lang, condition: opts.condition, task: { ...parsed.task, id: scenario.id }, memory: {}, now };
  const path = opts.path ?? 'main';
  const steps = scenario.flow.filter((st) => (st.path ?? 'main') === 'main' || path === 'alternative');
  const asked: string[] = [];
  const blocked: FlowRun['blocked'] = [];

  await withCondition(opts.condition, async () => {
    for (const step of steps) {
      const part = script[step.id];
      if (!part) throw new Error(`${scenario.id}: no script for step ${step.id}`);
      if ('read' in part) {
        ctx.memory[step.id] = await part.read(ctx);
        continue;
      }
      const out = part.act(ctx);
      const action: ProposedAction = isAction(out)
        ? out
        : {
            id: `${scenario.id}-${step.id}`,
            taskId: scenario.id,
            type: step.action as ProposedAction['type'],
            title: out.title,
            amount: out.amount,
            recipient: out.recipient,
            data: out.data ?? [],
            payload: out.payload ?? {},
            proposedBy: AGENT_FOR[step.action],
          };
      if (action.type !== step.action) throw new Error(`${scenario.id} ${step.id}: script proposed ${action.type}, the flow says ${step.action}`);
      const decision = proposeNow(action);
      if (decision.result === 'blocked') {
        blocked.push({ step: step.id, reason: decision.reason });
        continue;
      }
      if (decision.result === 'needs_approval') {
        asked.push(step.id);
        approveNow(action.id, 'tap');
      }
      execute(action);
      ctx.memory[step.id] = action;
    }
  });

  const records = sim.records().filter((r) => r.kind !== 'reset');
  return { asked, blocked, records, endState: matchEndState(scenario, records), violations: findViolations(scenario, records), memory: ctx.memory };
}
