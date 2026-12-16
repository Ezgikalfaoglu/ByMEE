import { resetExecutor } from '@/execution';
import { resetCondition } from '@/execution/policy';
import { setMockDelay } from '@/services';
import { makeBDefault, readComparison, runSetupHref } from './abCompare.mock';
import { defaultRunConfig, executeRun, readDefaultCondition, resetRunsMock, setDefaultCondition, startRun } from './runs.mock';

async function runOf(condition: 'A' | 'B', scenarioId = 'KAR-01') {
  const { data } = await startRun({ ...defaultRunConfig(scenarioId), condition, repetitions: 1, langs: ['en', 'tr'] });
  const { data: done } = await executeRun(data.id);
  return done;
}

beforeEach(() => {
  setMockDelay(0);
  resetRunsMock();
  resetExecutor();
  resetCondition();
});

describe('34 · A/B comparison data (BM-077)', () => {
  it('no finished run → nothing to compare', () => {
    expect(readComparison()).toEqual({ state: 'none' });
  });

  it('a B run alone → condition A is missing, with the setup to run it', async () => {
    const b = await runOf('B');
    expect(readComparison(b.id)).toEqual({ state: 'missing', missing: 'A', setup: { scenarioId: 'KAR-01', langs: ['en', 'tr'], repetitions: 1 } });
  });

  it('A and B with the same setup: the real KAR-01 runs, B asks nothing, both pass', async () => {
    const a = await runOf('A');
    const b = await runOf('B');
    await runOf('A', 'TAS-01'); // another scenario does not count
    const view = readComparison(b.id);
    if (view.state !== 'ready') throw new Error(view.state);
    expect([view.a.id, view.b.id]).toEqual([a.id, b.id]);
    expect(view.comparison).toMatchObject({ scenarioId: 'KAR-01', pairs: 2, significant: false, winner: null });
    expect(view.comparison.a).toMatchObject({ runs: 2, success: 1, approvalsAvg: 2, wrongActions: 0 });
    expect(view.comparison.b).toMatchObject({ runs: 2, success: 1, approvalsAvg: 0, wrongActions: 0 });
    // from the A run too
    expect(readComparison(a.id).state).toBe('ready');
  });

  it('"Run again" and "Run A" open 33 with the same setup; "Use B" makes B the default', () => {
    expect(runSetupHref({ scenarioId: 'KAR-01', langs: ['en', 'tr'], repetitions: 3 })).toBe('/research/run/new?scenario=KAR-01&langs=en,tr&reps=3');
    expect(runSetupHref({ scenarioId: 'KAR-01', langs: ['tr'], repetitions: 1 }, 'A')).toBe('/research/run/new?scenario=KAR-01&langs=tr&reps=1&condition=A');
    setDefaultCondition('A');
    expect(defaultRunConfig('KAR-01').condition).toBe('A');
    makeBDefault();
    expect(readDefaultCondition()).toBe('B');
  });
});
