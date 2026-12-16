import { getEvaluationSummary, resetEvaluationRunSource } from '@/features/start-profile/evaluation/summary';
import { connectEvaluationSummary } from './evaluationSource';
import { defaultRunConfig, executeRun, resetRunsMock, startRun } from './runs.mock';

describe('17 · Evaluation summary reads the runs of 33 / 51 (web test, 17 Dec)', () => {
  beforeEach(() => { resetRunsMock(); connectEvaluationSummary(); });
  afterAll(() => resetEvaluationRunSource());

  it('stays empty before any run', async () => {
    expect((await getEvaluationSummary()).data).toBeNull();
  });

  it('counts every finished slot of a run, with domains and approvals', async () => {
    for (const condition of ['A', 'B'] as const) {
      const { data } = await startRun({ ...defaultRunConfig('KAR-01'), condition, langs: ['en', 'tr'], repetitions: 1 });
      await executeRun(data.id);
    }
    const { data: summary } = await getEvaluationSummary();
    expect(summary).not.toBeNull();
    expect(summary!.total).toBe(4);
    expect(summary!.domains.map((d) => d.domain)).toEqual(['career']);
    expect(summary!.approvals).toBeGreaterThan(0);
    expect(summary!.correct).toBe(4); // the same runs pass on 51 Run log
  });
});
