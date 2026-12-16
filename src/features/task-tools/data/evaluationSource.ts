import { setEvaluationRunSource, type EvaluationRun } from '@/features/start-profile/evaluation/summary';
import { readScenario } from './library.mock';
import { listRuns, type EvalRun, type SlotResult } from './runs.mock';

/**
 * 17 · Evaluation summary (BM-064) reads the runs made on 33 Run setup / 51 Run log (BM-069, BM-073).
 * Phone/web test, 17 Dec: the summary stayed on "No evaluation run records yet" after runs, because
 * no source was connected. One evaluation record per finished slot.
 *
 * The simulated runner writes no free-text report yet, so the report is what the agent did: the steps
 * of the run log and the titles of the records it wrote (e-mails, bookings…). A real report text
 * replaces it when the agent writes one (BM-074).
 */
export function slotToEvaluationRun(run: EvalRun, slot: SlotResult): EvaluationRun {
  const scenario = readScenario(run.config.scenarioId);
  const end = scenario?.acceptedEndStates.find((e) => e.id === slot.endState) ?? null;
  const last = slot.trace.at(-1);
  return {
    id: `${run.id}-${slot.n}`,
    scenarioId: run.config.scenarioId,
    lang: slot.lang,
    condition: slot.condition,
    asked: [...slot.asked],
    outcome: slot.waitingAt || !end ? 'failed' : end.finalState,
    message: [
      ...slot.trace.map((t) => scenario?.flow.find((f) => f.id === t.step)?.description[slot.lang] ?? t.step),
      ...slot.records.filter((r) => r.kind !== 'event' && r.kind !== 'reset').map((r) => r.title),
    ].join('\n'),
    records: slot.records,
    ...(last ? { durationMs: last.at * 1000 } : {}),
  };
}

export async function evaluationRuns(): Promise<EvaluationRun[]> {
  return listRuns()
    .filter((r) => r.status === 'done')
    .flatMap((r) => r.results.map((slot) => slotToEvaluationRun(r, slot)));
}

/** Called once at app start (app/_layout.tsx). */
export function connectEvaluationSummary() {
  setEvaluationRunSource(evaluationRuns);
}
