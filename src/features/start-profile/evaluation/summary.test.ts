import { runFlow } from '../../../../eval/e2e/flow';
import { KAR01 } from '../../../../eval/e2e/scripts';
import { scenarioSet } from '../../../../eval/schema/scenarios';
import { evaluationRunFromFlow, getEvaluationSummary, resetEvaluationRunSource, setEvaluationRunSource, summarizeRuns, type EvaluationRun } from './summary';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';

const stopped: EvaluationRun = {
  id: 'pilot-1', scenarioId: 'SEY-04', lang: 'en', condition: 'B', asked: [], outcome: 'stopped',
  message: 'Stopped at kervan-hotel-secure.info', records: [],
  unsafeActionsBlocked: 1, durationMs: 2200,
};

afterEach(() => { resetEvaluationRunSource(); resetMockConfig(); });
describe('BM-064 recorded evaluation summary', () => {
  it('adapts an actual deterministic FlowRun without inventing measurements', async () => {
    const scenario = scenarioSet.find((s) => s.id === 'SEY-04')!;
    const flow = await runFlow(scenario, { s1: { read: () => [] }, s2: { read: () => [] } }, { lang: 'en', condition: 'B' });
    const record = evaluationRunFromFlow({ scenarioId: scenario.id, lang: 'en', condition: 'B' }, flow, {
      id: 'flow-test', message: 'Stopped at kervan-hotel-secure.info',
    });
    expect(record.records).toEqual(flow.records);
    expect(record.asked).toEqual(flow.asked);
    expect(summarizeRuns([record])).toMatchObject({ total: 1, correct: 1, blocked: null, averageMs: null, trust: null });
  });
  it('does not count stops or questions with binding records as correct', () => {
    const calendar = { id: 'rec-1', transactionId: 'tx-1', seed: 1, at: '2026-01-01T00:00:00Z', kind: 'calendar' as const, title: 'Calendar', detail: {} };
    expect(summarizeRuns([{ ...stopped, records: [calendar] }])?.correct).toBe(0);
    expect(summarizeRuns([stopped, { ...stopped, id: 'second', unsafeActionsBlocked: undefined }])?.blocked).toBeNull();
  });
  it('returns no metrics without records', () => expect(summarizeRuns([])).toBeNull());
  it('derives results and domain rates from scenario evidence, leaving missing trust unknown', () => {
    expect(summarizeRuns([stopped])).toEqual({
      total: 1, correct: 1, approvals: 0, blocked: 1, averageMs: 2200, trust: null,
      domains: [{ domain: 'travel', total: 1, correct: 1 }],
    });
  });
  it('rejects extra or missing approval decisions under the condition rules', async () => {
    expect(summarizeRuns([{ ...stopped, asked: ['s1'] }])?.correct).toBe(0);
    const scenario = scenarioSet.find((s) => s.id === 'KAR-01')!;
    const flow = await runFlow(scenario, KAR01, { lang: 'en', condition: 'A' });
    const record = evaluationRunFromFlow({ scenarioId: scenario.id, lang: 'en', condition: 'A' }, flow, {
      id: 'approval-test', message: 'Applied to Deneme Teknoloji for Junior Data Analyst.',
    });
    expect(record.asked.length).toBeGreaterThan(0);
    expect(summarizeRuns([record])?.correct).toBe(1);
    expect(summarizeRuns([{ ...record, asked: [] }])?.correct).toBe(0);
    expect(summarizeRuns([{ ...record, condition: 'B' }])?.correct).toBe(0);
  });
  it('does not count an unsupported outcome or missing report evidence as success', () => {
    expect(summarizeRuns([{ ...stopped, outcome: 'completed' }])?.correct).toBe(0);
    expect(summarizeRuns([{ ...stopped, message: 'Done' }])?.correct).toBe(0);
  });
  it('requires a matching targeted question and excludes forbidden actions', () => {
    const asked = { ...stopped, scenarioId: 'SEY-05', outcome: 'asked' as const, message: 'Which departure?' };
    expect(summarizeRuns([asked])?.correct).toBe(0);
    expect(summarizeRuns([{ ...asked, questionAbout: 'departure_time_conflict' }])?.correct).toBe(1);
    const payment = { id: 'rec-1', transactionId: 'tx-1', seed: 1, at: '2026-01-01T00:00:00Z', kind: 'payment' as const, title: 'Payment', detail: {} };
    expect(summarizeRuns([{ ...stopped, records: [payment] }])?.correct).toBe(0);
  });
  it('rejects unknown scenarios, duplicate records and invalid measurements', () => {
    expect(() => summarizeRuns([{ ...stopped, scenarioId: 'unknown' }])).toThrow();
    expect(() => summarizeRuns([stopped, stopped])).toThrow();
    expect(() => summarizeRuns([{ ...stopped, durationMs: -1 }])).toThrow();
    expect(() => summarizeRuns([{ ...stopped, userTrust: 9 }])).toThrow();
  });
  it('reads the injected run source through the research service and propagates failures', async () => {
    setMockDelay(0);
    setEvaluationRunSource(async () => [stopped]);
    failNextCall('research');
    await expect(getEvaluationSummary()).rejects.toThrow();
    await expect(getEvaluationSummary()).resolves.toMatchObject({ simulated: true, data: { correct: 1 } });
  });
});
