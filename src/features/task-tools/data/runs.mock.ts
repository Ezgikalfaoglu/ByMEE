/**
 * Evaluation runs for 33 Run setup (BM-069) and 51 Run log (BM-073), Eda.
 *
 * A run is one scenario in one condition (A or B, BM-046), in one or both languages, repeated N times.
 * Its slots come from runPlan() (src/execution/policy.ts), the same plan as the 360 evaluation runs.
 * Who approves: a real user answers the approval sheets; a simulated user approves every request
 * (the evaluation runner, BM-061 flow driver). Runs always use simulator data in the prototype.
 */

import { runPlan, type RunSlot } from '@/execution/policy';
import { clone, nowIso, run, type Result } from '@/services';
import type { Condition, IsoDateTime, Lang } from '@/types/common';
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

export type RunStatus = 'queued' | 'running' | 'done';

export type EvalRun = {
  id: string;
  /** "Run #24". */
  number: number;
  config: RunConfig;
  slots: RunSlot[];
  status: RunStatus;
  createdAt: IsoDateTime;
};

export const REPETITIONS = { min: 1, max: 10, default: 3 } as const;

export const defaultRunConfig = (scenarioId: string): RunConfig => ({
  scenarioId,
  condition: 'B',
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
    };
    runs.push(r);
    return clone(r);
  });
}
