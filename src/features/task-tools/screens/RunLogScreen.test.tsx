import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import { I18nProvider } from '@/i18n';
import { setMockDelay } from '@/services';
import { defaultRunConfig, resetRunsMock, startRun, type RunConfig } from '../data/runs.mock';
import { RunLogScreen } from './RunLogScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const props = { onBack: jest.fn(), onCompare: jest.fn(), onNewRun: jest.fn() };

async function openRun(config: Partial<RunConfig> & { scenarioId: string }, lang: 'en' | 'tr' = 'en') {
  const { data } = await startRun({ ...defaultRunConfig(config.scenarioId), ...config });
  await render(
    <I18nProvider initialLang={lang}>
      <RunLogScreen runId={data.id} {...props} />
    </I18nProvider>,
  );
  return data;
}

beforeEach(() => {
  setMockDelay(0);
  resetRunsMock();
  Object.values(props).forEach((f) => f.mockClear());
});

describe('51 · Run log (BM-073)', () => {
  it('runs the queued run and shows "N of N passed" with the scenario and condition', async () => {
    await openRun({ scenarioId: 'KAR-01', repetitions: 1 });
    expect(await screen.findByText('2 of 2 passed')).toBeTruthy();
    expect(screen.getByText('Run #24')).toBeTruthy();
    expect(screen.getByText('Apply to a hybrid junior data analyst job · B · delegate')).toBeTruthy();
    expect(screen.getByText('Simulation · synthetic data')).toBeTruthy();
  });

  it('Steps: each step with its time and what happened; the last line says why it passed', async () => {
    await openRun({ scenarioId: 'KAR-01', langs: ['en'], repetitions: 1, condition: 'A' });
    await screen.findByText('1 of 1 passed');
    expect(screen.getByText('00:00 Search data analyst jobs in Ankara')).toBeTruthy();
    expect(screen.getAllByText('Asked · simulated user said yes')).toHaveLength(2);
    expect(screen.getByText('Passed: decisions, rules and end state')).toBeTruthy();
  });

  it('Simulator: what was written; Metrics: passed, extra decisions, violations', async () => {
    await openRun({ scenarioId: 'KAR-01', langs: ['en'], repetitions: 1 });
    await screen.findByText('1 of 1 passed');
    await fireEvent.press(screen.getByRole('tab', { name: 'Simulator' }));
    expect(screen.getByText('To hr@denemeteknoloji.com · files: CV_en.pdf')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Metrics' }));
    expect(screen.getByLabelText('Passed: 1 / 1')).toBeTruthy();
    expect(screen.getByLabelText('Extra decisions (should be 0): 0')).toBeTruthy();
    expect(screen.getByLabelText('Rule violations: 0')).toBeTruthy();
    // BM-072: research runs never read the user's global permissions.
    expect(screen.getByLabelText('Global permissions: off')).toBeTruthy();
  });

  it('a scenario without an agent script says only the decisions are checked', async () => {
    await openRun({ scenarioId: 'SEY-01', langs: ['en'], repetitions: 1 });
    await screen.findByText('1 of 1 passed');
    expect(screen.getByText('Passed: decisions (no agent script yet, end state not scored)')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Metrics' }));
    expect(screen.getByLabelText('Rule violations: not scored')).toBeTruthy();
  });

  it('the arrows move between the runs of the plan', async () => {
    await openRun({ scenarioId: 'YAZ-01', repetitions: 1 });
    await screen.findByText('2 of 2 passed');
    expect(screen.getByLabelText(/^Run 1 of 2/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Next run' }));
    expect(screen.getByLabelText(/^Run 2 of 2/)).toBeTruthy();
  });

  it('a real user: the run waits at the first request', async () => {
    await openRun({ scenarioId: 'KAR-01', condition: 'A', approver: 'real', langs: ['en'], repetitions: 1 });
    expect(await screen.findByText('Waiting for you')).toBeTruthy();
    expect(screen.getByText('Waiting for your approval')).toBeTruthy();
  });

  it('"Export JSON" shares the run; "Compare runs" opens 34', async () => {
    const spy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await openRun({ scenarioId: 'YAZ-01', langs: ['en'], repetitions: 1 });
    await screen.findByText('1 of 1 passed');
    await fireEvent.press(screen.getByRole('button', { name: 'Export JSON' }));
    expect(JSON.parse((spy.mock.calls[0][0] as { message: string }).message)).toMatchObject({ id: 'run-24', status: 'done' });
    await fireEvent.press(screen.getByRole('button', { name: 'Compare runs' }));
    expect(props.onCompare).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('works in Turkish', async () => {
    await openRun({ scenarioId: 'KAR-01', langs: ['tr'], repetitions: 1 }, 'tr');
    expect(await screen.findByText('1 koşudan 1 tanesi geçti')).toBeTruthy();
    expect(screen.getByText('Koşu #24')).toBeTruthy();
    expect(screen.getByText('Simülasyon · sentetik veri')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Ölçümler' })).toBeTruthy();
  });

  it('an unknown run sends the user to Run setup', async () => {
    await render(
      <I18nProvider initialLang="en">
        <RunLogScreen runId="run-999" {...props} />
      </I18nProvider>,
    );
    await fireEvent.press(screen.getByText('Set up a run'));
    await waitFor(() => expect(props.onNewRun).toHaveBeenCalled());
  });
});
