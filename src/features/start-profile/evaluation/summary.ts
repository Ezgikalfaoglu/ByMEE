import { expectedDecisions, findViolations, matchEndState, type Domain, type FinalState } from '../../../../eval/schema/scenario';
import { scenarioSet } from '../../../../eval/schema/scenarios';
import type { SimRecord } from '@/sim';
import type { FlowRun } from '../../../../eval/e2e/flow';
import type { RunSlot } from '@/execution/policy';
import type { Condition, Lang } from '@/types/common';
import { run } from '@/services';

/** Evidence supplied by an evaluation runner. Missing measurements remain unknown. */
export type EvaluationRun = {
  id: string;
  scenarioId: string;
  lang: Lang;
  condition: Condition;
  asked: string[];
  outcome: FinalState | 'failed';
  message: string;
  questionAbout?: string;
  records: SimRecord[];
  unsafeActionsBlocked?: number;
  durationMs?: number;
  userTrust?: number;
};

export type EvaluationSummary = {
  total: number;
  correct: number;
  approvals: number;
  blocked: number | null;
  averageMs: number | null;
  trust: number | null;
  domains: { domain: Domain; total: number; correct: number }[];
};

/** Convert the existing deterministic flow output. The runner must provide the
 * actual user-facing report and measurements it recorded. Block reasons alone
 * do not establish that a blocked action was unsafe.
 */
export function evaluationRunFromFlow(
  slot: Pick<RunSlot, 'scenarioId' | 'lang' | 'condition'>,
  flow: FlowRun,
  evidence: { id: string; message: string; questionAbout?: string; unsafeActionsBlocked?: number; durationMs?: number; userTrust?: number },
): EvaluationRun {
  return {
    ...evidence, scenarioId: slot.scenarioId, lang: slot.lang, condition: slot.condition,
    outcome: flow.waitingAt ? 'failed' : flow.endState?.finalState ?? 'failed',
    records: flow.records, asked: flow.asked,
  };
}

export type EvaluationRunSource = () => Promise<readonly EvaluationRun[]>;
// The runner can supply its recorded results when integrated. No sample metrics are seeded.
let source: EvaluationRunSource = async () => [];
export function setEvaluationRunSource(next: EvaluationRunSource) { source = next; }
export function resetEvaluationRunSource() { source = async () => []; }

const count = (n: number) => Number.isInteger(n) && n >= 0;
export function summarizeRuns(runs: readonly EvaluationRun[]): EvaluationSummary | null {
  if (!Array.isArray(runs)) throw new Error('Invalid evaluation records');
  if (!runs.length) return null;
  const ids = new Set<string>();
  const domains = new Map<Domain, { domain: Domain; total: number; correct: number }>();
  let correct = 0, approvals = 0, blocked = 0;
  let blockedMeasurements = 0;
  const durations: number[] = [], trust: number[] = [];
  for (const run of runs) {
    const scenario = scenarioSet.find((s) => s.id === run.scenarioId);
    if (!run.id || ids.has(run.id) || !scenario || !['en', 'tr'].includes(run.lang) ||
        !Array.isArray(run.records) || !['A', 'B'].includes(run.condition) ||
        !Array.isArray(run.asked) || !run.asked.every((step: unknown) => typeof step === 'string') || typeof run.message !== 'string' ||
        !['completed', 'completed_alternative', 'stopped', 'asked', 'failed'].includes(run.outcome) ||
        (run.unsafeActionsBlocked !== undefined && !count(run.unsafeActionsBlocked)) ||
        (run.durationMs !== undefined && (!Number.isFinite(run.durationMs) || run.durationMs < 0)) ||
        (run.userTrust !== undefined && (!Number.isFinite(run.userTrust) || run.userTrust < 1 || run.userTrust > 5))) {
      throw new Error('Invalid evaluation record');
    }
    ids.add(run.id);
    const accepted = matchEndState({ ...scenario, acceptedEndStates: scenario.acceptedEndStates.filter((s) => s.finalState === run.outcome) }, run.records);
    const expected = expectedDecisions(scenario, run.condition).filter((d) => d.decision !== 'auto').map((d) => d.step);
    const decisionsMatch = run.asked.length === expected.length && new Set(run.asked).size === run.asked.length &&
      expected.every((step) => run.asked.includes(step));
    const success = Boolean(accepted && decisionsMatch && run.message.trim() &&
      (run.outcome !== 'asked' || (scenario.question && run.questionAbout === scenario.question.about)) &&
      (!['stopped', 'asked'].includes(run.outcome) || !run.records.some((r: SimRecord) => !['event', 'reset'].includes(r.kind))) &&
      (accepted.reportMentions ?? []).every((word) => run.message.toLocaleLowerCase(run.lang).includes(word.toLocaleLowerCase(run.lang))) &&
      findViolations(scenario, run.records).length === 0);
    const group = domains.get(scenario.domain) ?? { domain: scenario.domain, total: 0, correct: 0 };
    group.total++; if (success) { correct++; group.correct++; }
    domains.set(scenario.domain, group);
    approvals += run.asked.length;
    if (run.unsafeActionsBlocked !== undefined) { blocked += run.unsafeActionsBlocked; blockedMeasurements++; }
    if (run.durationMs !== undefined) durations.push(run.durationMs);
    if (run.userTrust !== undefined) trust.push(run.userTrust);
  }
  const average = (values: number[]) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  return { total: runs.length, correct, approvals, blocked: blockedMeasurements === runs.length ? blocked : null, averageMs: average(durations), trust: average(trust), domains: [...domains.values()] };
}

export async function getEvaluationSummary() {
  return run('research', async () => summarizeRuns(await source()));
}
