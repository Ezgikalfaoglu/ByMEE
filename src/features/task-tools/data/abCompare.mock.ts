/**
 * researchService.compare for 34 A/B comparison (BM-077, Eda): two finished runs of the same scenario
 * and setup (languages, repetitions), one in condition A and one in condition B.
 *
 * From 51 Run log ("Compare runs") the screen gets that run; the other run is the newest finished one
 * with the same scenario and setup in the other condition. Missing → the screen offers to start it on 33.
 */

import { run, type Result } from '@/services';
import type { Condition } from '@/types/common';
import { compare, type Comparison } from '../lib/abCompare';
import { listRuns, readRun, setDefaultCondition, type EvalRun, type RunConfig } from './runs.mock';

const sameSetup = (x: RunConfig, y: RunConfig) =>
  x.scenarioId === y.scenarioId && x.repetitions === y.repetitions && [...x.langs].sort().join() === [...y.langs].sort().join();

const done = (r: EvalRun) => r.status === 'done' && r.results.length === r.slots.length;

export type ComparisonView =
  | { state: 'ready'; comparison: Comparison; a: EvalRun; b: EvalRun }
  /** One of the two runs is missing: run it on 33 with this setup. */
  | { state: 'missing'; missing: Condition; setup: Pick<RunConfig, 'scenarioId' | 'langs' | 'repetitions'> }
  /** No finished run at all. */
  | { state: 'none' };

/** The newest finished run in a condition with the same setup as `base`. */
function newest(base: RunConfig, condition: Condition): EvalRun | null {
  return (
    listRuns()
      .filter((r) => done(r) && r.config.condition === condition && sameSetup(r.config, base))
      .sort((x, y) => y.number - x.number)[0] ?? null
  );
}

export function readComparison(runId?: string): ComparisonView {
  const base = (runId ? readRun(runId) : null) ?? listRuns().filter(done).sort((x, y) => y.number - x.number)[0] ?? null;
  if (!base || !done(base)) return { state: 'none' };
  const a = base.config.condition === 'A' ? base : newest(base.config, 'A');
  const b = base.config.condition === 'B' ? base : newest(base.config, 'B');
  const setup = { scenarioId: base.config.scenarioId, langs: base.config.langs, repetitions: base.config.repetitions };
  if (!a) return { state: 'missing', missing: 'A', setup };
  if (!b) return { state: 'missing', missing: 'B', setup };
  return { state: 'ready', comparison: compare(base.config.scenarioId, a.results, b.results), a, b };
}

export function getComparison(runId?: string): Promise<Result<ComparisonView>> {
  return run('tools', () => readComparison(runId));
}

/** "Use B": Run setup (33) starts with condition B from now on. */
export function makeBDefault() {
  setDefaultCondition('B');
}

/** The 33 Run setup address for a setup and a condition ("Run again", "Run A"). */
export function runSetupHref(setup: Pick<RunConfig, 'scenarioId' | 'langs' | 'repetitions'>, condition?: Condition): string {
  const q = [`scenario=${encodeURIComponent(setup.scenarioId)}`, `langs=${setup.langs.join(',')}`, `reps=${setup.repetitions}`];
  if (condition) q.push(`condition=${condition}`);
  return `/research/run/new?${q.join('&')}`;
}
