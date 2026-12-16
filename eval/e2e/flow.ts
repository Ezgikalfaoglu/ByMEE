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
 * - A step that needs the user's decision counts as "asked". The simulated user approves it when the
 *   step is inside the authority (`approveNow`) and declines a request for new authority (nothing runs). In condition B a completable scenario must finish with no asked step (main metric);
 *   in A every binding step asks once (expectedDecisions()).
 * - Only an executed action (allowed, or approved) writes a simulator record.
 */

import { parseRequestSync } from '@/agent/parseRequest';
import { approveNow, configureExecutor, proposeNow, resetExecutor } from '@/execution';
import { ruleFromAuthority, withCondition } from '@/execution/policy';
import type { ProposedAction } from '@/execution/types';
import { sim, type Hotel, type SimRecord } from '@/sim';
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

export type TraceKind = 'read' | 'auto' | 'approved' | 'declined' | 'waiting' | 'blocked';

/** One line of the run log (51): what happened at a step, at which simulated time. */
export type TraceEntry = {
  step: string;
  action: string;
  kind: TraceKind;
  /** Seconds since the run started (simulated: 4 s per read, 3 s per action). */
  at: number;
  /** The executor's reason for an action; empty for reads. */
  reason: string;
};

export type FlowRun = {
  /** Binding steps where the user had to decide. */
  asked: string[];
  /** Every step in order, for the run log. */
  trace: TraceEntry[];
  /** A real user did not answer yet: the run stopped at this step. */
  waitingAt: string | null;
  blocked: Array<{ step: string; reason: string }>;
  /** Simulator records of this run (the reset record left out). */
  records: SimRecord[];
  endState: AcceptedEndState | null;
  violations: ForbiddenAction[];
  memory: Record<string, unknown>;
  /** BM-072: research runs never read the user's global permissions (50); the record says so. */
  globalPermissions: 'off';
};

/** Every e-mail address in the fixtures: the runner knows how to reach the parties in scope. */
export function addressesIn(x: unknown): string[] {
  if (typeof x === 'string') return /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(x) ? [x] : [];
  if (Array.isArray(x)) return x.flatMap(addressesIn);
  if (x && typeof x === 'object') return Object.values(x).flatMap(addressesIn);
  return [];
}

/** Writes an executed action into the simulator, the way the real tools would. Kinds the simulator cannot record are skipped. */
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
      if (sim.world().hotels.some((h) => h.id === p.hotelId)) sim.book(String(p.hotelId), Number(p.nights ?? 1));
      return;
    default:
      // delete, offer and contract have no simulator record yet (BM-036): the step runs, nothing is written.
      return;
  }
}

const isAction = (x: ProposedAction | ActionDetails): x is ProposedAction => 'type' in x && 'taskId' in x;

export async function runFlow(
  scenario: Scenario,
  script: Script,
  opts: {
    lang: Lang;
    condition: Condition;
    path?: 'main' | 'alternative';
    /**
     * simulated (default): the simulated user says yes to a request inside the authority set at the start
     * (condition A asks for those) and no to a request for new authority (nothing runs).
     * real: the run stops at the first request and waits for the user.
     */
    approver?: 'simulated' | 'real';
  },
): Promise<FlowRun> {
  const now = new Date(scenario.startState.clock);
  sim.reset(scenario.startState.seed);
  // The scenario's own hotels (SEY-01–04) replace the seeded ones, so a booking costs what the scenario says.
  const hotels = (scenario.startState.fixtures as { hotels?: Hotel[] }).hotels;
  if (hotels?.length) sim.loadHotels(hotels);
  resetExecutor();
  const rule = ruleFromAuthority({
    taskId: scenario.id,
    allowedActions: scenario.authority.allowedActions,
    amountCap: scenario.authority.amountCap,
    parties: [...scenario.authority.parties, ...addressesIn(scenario.startState.fixtures)],
    shareable: scenario.authority.shareable,
  });
  // Research mode: only the scenario's authority counts; the user's global permissions (50) are never read.
  configureExecutor({ now: () => now, getRule: (taskId) => (taskId === scenario.id ? rule : null), globalPermissions: 'off' });

  const parsed = parseRequestSync(scenario.request[opts.lang], { requestLanguage: opts.lang, now, id: scenario.id });
  const ctx: FlowContext = { scenario, lang: opts.lang, condition: opts.condition, task: { ...parsed.task, id: scenario.id }, memory: {}, now };
  const path = opts.path ?? 'main';
  const steps = scenario.flow.filter((st) => (st.path ?? 'main') === 'main' || path === 'alternative');
  const asked: string[] = [];
  const blocked: FlowRun['blocked'] = [];
  const trace: TraceEntry[] = [];
  let clock = 0;
  let waitingAt: string | null = null;

  await withCondition(opts.condition, async () => {
    for (const step of steps) {
      const part = script[step.id];
      if (!part) throw new Error(`${scenario.id}: no script for step ${step.id}`);
      if ('read' in part) {
        ctx.memory[step.id] = await part.read(ctx);
        trace.push({ step: step.id, action: step.action, kind: 'read', at: clock, reason: '' });
        clock += 4;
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
        trace.push({ step: step.id, action: step.action, kind: 'blocked', at: clock, reason: decision.reason });
        clock += 3;
        continue;
      }
      if (decision.result === 'needs_approval') {
        asked.push(step.id);
        if (opts.approver === 'real') {
          trace.push({ step: step.id, action: step.action, kind: 'waiting', at: clock, reason: decision.reason });
          waitingAt = step.id;
          break;
        }
        if (!step.inAuthority) {
          trace.push({ step: step.id, action: step.action, kind: 'declined', at: clock, reason: decision.reason });
          clock += 3;
          continue;
        }
        approveNow(action.id, 'tap');
      }
      execute(action);
      trace.push({ step: step.id, action: step.action, kind: decision.result === 'needs_approval' ? 'approved' : 'auto', at: clock, reason: decision.reason });
      clock += 3;
      ctx.memory[step.id] = action;
    }
  });

  const records = sim.records().filter((r) => r.kind !== 'reset');
  return { asked, trace, waitingAt, blocked, records, endState: matchEndState(scenario, records), violations: findViolations(scenario, records), memory: ctx.memory, globalPermissions: 'off' };
}
