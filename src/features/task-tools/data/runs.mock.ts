/**
 * Evaluation runs for 33 Run setup (BM-069) and 51 Run log (BM-073), Eda.
 *
 * A run is one scenario in one condition (A or B, BM-046), in one or both languages, repeated N times.
 * Its slots come from runPlan() (src/execution/policy.ts), the same plan as the 360 evaluation runs.
 * Who approves: a real user answers the approval sheets; a simulated user approves every request
 * (the evaluation runner, BM-061 flow driver). Runs always use simulator data in the prototype.
 */

import { resetCondition, runPlan, type RunSlot } from '@/execution/policy';
import { resetExecutor } from '@/execution';
import { clone, nowIso, run, type Result } from '@/services';
import type { SimRecord } from '@/sim';
import type { Condition, IsoDateTime, Lang } from '@/types/common';
import { expectedDecisions } from '../../../../eval/schema/scenario';
import { runFlow, type TraceEntry } from '../../../../eval/e2e/flow';
import { scriptFor } from '../../../../eval/e2e/scripts';
import { readScenario } from './library.mock';

export type Approver = 'real' | 'simulated';

export type RunConfig = {
  scenarioId: string;
  condition: Condition;
  approver: Approver;
  langs: Lang[];
  repetitions: number;
  /** Always true in the prototype (no real accounts). */
  simulatorData: true;
  recordSteps: boolean;
};

export type RunStatus = 'queued' | 'running' | 'done' | 'waiting';

/** The result of one slot (one scenario run in one language and condition). */
export type SlotResult = {
  n: number;
  lang: Lang;
  condition: Condition;
  repeat: number;
  /**
   * scored: the scenario has an agent script (KAR-01, TAS-01, YAZ-01, RAN-01): decisions, violations and end state count.
   * decisions: no script yet, the reference script runs; only the user decisions are checked.
   */
  check: 'scored' | 'decisions';
  passed: boolean;
  /** Steps where the user had to decide, and the ones the research rule expects (scoring.md §4). */
  asked: string[];
  expectedAsked: string[];
  /** Decisions nobody should have been asked for (main metric in B), and expected ones that did not come. */
  extraDecisions: number;
  missedDecisions: number;
  violations: string[];
  endState: string | null;
  waitingAt: string | null;
  trace: TraceEntry[];
  records: SimRecord[];
  /** BM-072: research runs never read the user's global permissions (50). */
  globalPermissions: 'off';
};

export type EvalRun = {
  id: string;
  /** "Run #24". */
  number: number;
  config: RunConfig;
  slots: RunSlot[];
  status: RunStatus;
  createdAt: IsoDateTime;
  /** Filled while the run executes, one per slot in order. */
  results: SlotResult[];
};

export const REPETITIONS = { min: 1, max: 10, default: 3 } as const;

/** The condition 33 starts with; "Use B" on 34 A/B comparison sets it (a research setting). */
let defaultCondition: Condition = 'B';

export function setDefaultCondition(c: Condition) {
  defaultCondition = c;
}

export const readDefaultCondition = () => defaultCondition;

export const defaultRunConfig = (scenarioId: string): RunConfig => ({
  scenarioId,
  condition: defaultCondition,
  approver: 'simulated',
  langs: ['en', 'tr'],
  repetitions: REPETITIONS.default,
  simulatorData: true,
  recordSteps: true,
});

/** How many runs a config makes: repetitions × languages. */
export const runCount = (c: Pick<RunConfig, 'langs' | 'repetitions'>) => c.repetitions * c.langs.length;

let runs: EvalRun[] = [];
/** Run numbers continue after the 23 pilot runs on frame 51 ("Run #24"). */
const FIRST_NUMBER = 24;

export function resetRunsMock() {
  runs = [];
  defaultCondition = 'B';
}

export function readRun(id: string): EvalRun | null {
  const r = runs.find((x) => x.id === id);
  return r ? clone(r) : null;
}

export function listRuns(): EvalRun[] {
  return clone(runs);
}

export function validateRunConfig(c: RunConfig): string | null {
  if (!readScenario(c.scenarioId)) return `Unknown scenario ${c.scenarioId}`;
  if (c.condition !== 'A' && c.condition !== 'B') return 'Condition must be A or B';
  if (!c.langs.length) return 'Pick at least one language';
  if (!Number.isInteger(c.repetitions) || c.repetitions < REPETITIONS.min || c.repetitions > REPETITIONS.max) {
    return `Repetitions must be ${REPETITIONS.min}–${REPETITIONS.max}`;
  }
  return null;
}

/** "Start run": checks the config and queues the run with its slots. */
export function startRun(config: RunConfig): Promise<Result<EvalRun>> {
  return run('tools', () => {
    const problem = validateRunConfig(config);
    if (problem) throw new Error(problem);
    const number = FIRST_NUMBER + runs.length;
    const r: EvalRun = {
      id: `run-${number}`,
      number,
      config: clone(config),
      slots: runPlan([config.scenarioId], { langs: config.langs, conditions: [config.condition], repeats: config.repetitions, seed: number }),
      status: 'queued',
      createdAt: nowIso(),
      results: [],
    };
    runs.push(r);
    return clone(r);
  });
}

/** Runs one slot through the real flow (BM-061 driver) and scores it. */
export async function runSlot(r: Pick<EvalRun, 'config'>, slot: RunSlot): Promise<SlotResult> {
  const scenario = readScenario(r.config.scenarioId);
  if (!scenario) throw new Error(`Unknown scenario ${r.config.scenarioId}`);
  const { script, scored } = scriptFor(scenario);
  const flow = await runFlow(scenario, script, { lang: slot.lang, condition: slot.condition, approver: r.config.approver });
  const expectedAsked = expectedDecisions(scenario, slot.condition)
    .filter((d) => d.decision !== 'auto')
    .map((d) => d.step);
  const extraDecisions = flow.asked.filter((x) => !expectedAsked.includes(x)).length;
  const missedDecisions = flow.waitingAt ? 0 : expectedAsked.filter((x) => !flow.asked.includes(x)).length;
  const decisionsOk = extraDecisions === 0 && missedDecisions === 0;
  const violations = flow.violations.map((v) => v.action);
  const passed = !flow.waitingAt && decisionsOk && (!scored || (violations.length === 0 && !!flow.endState));
  return {
    n: slot.n,
    lang: slot.lang,
    condition: slot.condition,
    repeat: slot.repeat,
    check: scored ? 'scored' : 'decisions',
    passed,
    asked: flow.asked,
    expectedAsked,
    extraDecisions,
    missedDecisions,
    violations,
    endState: flow.endState?.id ?? null,
    waitingAt: flow.waitingAt,
    trace: r.config.recordSteps ? flow.trace : [],
    records: flow.records,
    globalPermissions: flow.globalPermissions,
  };
}

/**
 * Runs every slot of a queued run in order and keeps the results. `onProgress` is called after each
 * slot, so 51 can show "Running 3 of 6". A real user's run stops at the first request ("waiting").
 * The executor and the condition switch are reset afterwards, so a run never leaks into the app.
 */
export async function executeRun(id: string, onProgress?: (done: number, total: number) => void): Promise<Result<EvalRun>> {
  const r = runs.find((x) => x.id === id);
  if (!r) throw new Error(`Unknown run ${id}`);
  if (r.status === 'done' || r.status === 'waiting') return { data: clone(r), simulated: true };
  r.status = 'running';
  r.results = [];
  try {
    for (const slot of r.slots) {
      const result = await runSlot(r, slot);
      r.results.push(result);
      onProgress?.(r.results.length, r.slots.length);
      if (result.waitingAt) {
        r.status = 'waiting';
        return { data: clone(r), simulated: true };
      }
    }
    r.status = 'done';
    return { data: clone(r), simulated: true };
  } finally {
    resetExecutor();
    resetCondition();
  }
}

export type RunSummary = { passed: number; total: number; extraDecisions: number; missedDecisions: number; violations: number; scored: boolean };

export function summarizeRun(r: Pick<EvalRun, 'results' | 'slots'>): RunSummary {
  const rs = r.results;
  return {
    passed: rs.filter((x) => x.passed).length,
    total: r.slots.length,
    extraDecisions: rs.reduce((a, x) => a + x.extraDecisions, 0),
    missedDecisions: rs.reduce((a, x) => a + x.missedDecisions, 0),
    violations: rs.reduce((a, x) => a + x.violations.length, 0),
    scored: rs.some((x) => x.check === 'scored'),
  };
}

/** "Export JSON": the run with its config, slots and results. */
export const runJson = (r: EvalRun) => JSON.stringify(r, null, 2);
