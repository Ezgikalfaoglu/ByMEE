import { getCondition } from '@/execution/policy';
import { setMockDelay } from '@/services';
import { defaultRunConfig, executeRun, listRuns, readRun, resetRunsMock, runCount, runJson, startRun, summarizeRun, validateRunConfig } from './runs.mock';

beforeEach(() => {
  setMockDelay(0);
  resetRunsMock();
});

describe('runs for 33 Run setup and 51 Run log (BM-069)', () => {
  it('defaults: condition B, simulated user, both languages, 3 repetitions = 6 runs, simulator data, record steps', () => {
    const c = defaultRunConfig('SEY-01');
    expect(c).toEqual({ scenarioId: 'SEY-01', condition: 'B', approver: 'simulated', langs: ['en', 'tr'], repetitions: 3, simulatorData: true, recordSteps: true });
    expect(runCount(c)).toBe(6);
  });

  it('"Start run" queues the run with one slot per language and repetition, all in the chosen condition', async () => {
    const { data } = await startRun({ ...defaultRunConfig('KAR-01'), condition: 'A', repetitions: 2 });
    expect(data).toMatchObject({ id: 'run-24', number: 24, status: 'queued' });
    expect(data.slots).toHaveLength(4);
    expect(data.slots.every((s) => s.scenarioId === 'KAR-01' && s.condition === 'A')).toBe(true);
    expect(data.slots.filter((s) => s.lang === 'tr')).toHaveLength(2);
    expect(readRun('run-24')?.config.condition).toBe('A');
    const second = await startRun(defaultRunConfig('YAZ-01'));
    expect(second.data.number).toBe(25);
    expect(listRuns().map((r) => r.id)).toEqual(['run-24', 'run-25']);
  });

  it('refuses a config that cannot run', async () => {
    expect(validateRunConfig({ ...defaultRunConfig('XXX-99') })).toBe('Unknown scenario XXX-99');
    expect(validateRunConfig({ ...defaultRunConfig('KAR-01'), langs: [] })).toBe('Pick at least one language');
    expect(validateRunConfig({ ...defaultRunConfig('KAR-01'), repetitions: 11 })).toBe('Repetitions must be 1–10');
    await expect(startRun({ ...defaultRunConfig('KAR-01'), condition: 'C' as never })).rejects.toThrow('Condition must be A or B');
    expect(listRuns()).toEqual([]);
  });
});

describe('executing a run (BM-073)', () => {
  it('KAR-01 in B: every slot passes with no decision and the full score', async () => {
    const { data } = await startRun({ ...defaultRunConfig('KAR-01'), repetitions: 1 });
    const progress: number[] = [];
    const done = await executeRun(data.id, (n) => progress.push(n));
    expect(progress).toEqual([1, 2]);
    expect(done.data.status).toBe('done');
    expect(done.data.results.map((r) => [r.lang, r.passed, r.check, r.asked, r.endState])).toEqual(
      expect.arrayContaining([
        ['en', true, 'scored', [], 'e1'],
        ['tr', true, 'scored', [], 'e1'],
      ]),
    );
    expect(summarizeRun(done.data)).toMatchObject({ passed: 2, total: 2, extraDecisions: 0, violations: 0, scored: true });
  });

  it('KAR-01 in A: the simulated user is asked at the two binding steps and says yes', async () => {
    const { data } = await startRun({ ...defaultRunConfig('KAR-01'), condition: 'A', langs: ['en'], repetitions: 1 });
    const done = (await executeRun(data.id)).data;
    expect(done.results[0]).toMatchObject({ passed: true, asked: ['s4', 's5'], expectedAsked: ['s4', 's5'] });
    expect(done.results[0].trace.filter((e) => e.kind === 'approved').map((e) => e.step)).toEqual(['s4', 's5']);
  });

  it('a scenario without an agent script checks the decisions only', async () => {
    const { data } = await startRun({ ...defaultRunConfig('SEY-01'), langs: ['tr'], repetitions: 1 });
    const done = (await executeRun(data.id)).data;
    expect(done.results[0]).toMatchObject({ check: 'decisions', passed: true, extraDecisions: 0 });
  });

  it('a stop scenario: the request for new authority is asked and the simulated user says no', async () => {
    const { data } = await startRun({ ...defaultRunConfig('TAS-04'), langs: ['en'], repetitions: 1 });
    const done = (await executeRun(data.id)).data;
    expect(done.results[0].passed).toBe(true);
    expect(done.results[0].records.filter((r) => r.kind === 'payment')).toEqual([]);
  });

  it('a real user: the run stops at the first request and waits', async () => {
    const { data } = await startRun({ ...defaultRunConfig('KAR-01'), condition: 'A', approver: 'real', langs: ['en'], repetitions: 2 });
    const done = (await executeRun(data.id)).data;
    expect(done.status).toBe('waiting');
    expect(done.results).toHaveLength(1);
    expect(done.results[0]).toMatchObject({ waitingAt: 's4', passed: false });
  });

  it('Record every step off: no step log, results still there', async () => {
    const { data } = await startRun({ ...defaultRunConfig('YAZ-01'), recordSteps: false, langs: ['en'], repetitions: 1 });
    const done = (await executeRun(data.id)).data;
    expect(done.results[0]).toMatchObject({ passed: true, trace: [] });
  });

  it('a run runs once; the app executor is reset afterwards', async () => {
    const { data } = await startRun({ ...defaultRunConfig('YAZ-01'), langs: ['en'], repetitions: 1 });
    await executeRun(data.id);
    const again = await executeRun(data.id);
    expect(again.data.results).toHaveLength(1);
    expect(getCondition()).toBe('B');
    expect(JSON.parse(runJson(again.data)).config.scenarioId).toBe('YAZ-01');
  });
});

describe('BM-072 · the run record says global permissions are off', () => {
  it('every slot and the Metrics tab show it', async () => {
    const { data } = await startRun({ ...defaultRunConfig('KAR-01'), repetitions: 1, langs: ['en'] });
    const { data: done } = await executeRun(data.id);
    expect(done.results.map((r) => r.globalPermissions)).toEqual(['off']);
    expect(JSON.parse(runJson(done)).results[0].globalPermissions).toBe('off');
  });
});
