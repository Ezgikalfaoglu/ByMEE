import { setMockDelay } from '@/services';
import { defaultRunConfig, listRuns, readRun, resetRunsMock, runCount, startRun, validateRunConfig } from './runs.mock';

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
