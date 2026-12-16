import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { resetExecutor } from '@/execution';
import { resetCondition } from '@/execution/policy';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { defaultRunConfig, executeRun, readDefaultCondition, resetRunsMock, setDefaultCondition, startRun } from '../data/runs.mock';
import { ABComparisonScreen } from './ABComparisonScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const props = { onBack: jest.fn(), onRunSetup: jest.fn(), onUsedB: jest.fn() };

async function runOf(condition: 'A' | 'B') {
  const { data } = await startRun({ ...defaultRunConfig('KAR-01'), condition, repetitions: 1, langs: ['en'] });
  return (await executeRun(data.id)).data;
}

async function renderScreen(runId?: string, lang: 'en' | 'tr' = 'en') {
  await render(
    <I18nProvider initialLang={lang}>
      <ABComparisonScreen runId={runId} {...props} />
    </I18nProvider>,
  );
  await act(async () => {});
  await waitFor(() => expect(screen.queryByText(/…$/)).toBeNull());
}

beforeEach(() => {
  setMockDelay(0);
  resetRunsMock();
  resetExecutor();
  resetCondition();
  Object.values(props).forEach((f) => f.mockClear());
});

describe('34 · A/B comparison (BM-077)', () => {
  it('A and B of KAR-01: verdict, difference, the two cards, the table with labelled cells and the note', async () => {
    await runOf('A');
    const b = await runOf('B');
    await renderScreen(b.id);
    expect(screen.getByText('A/B results')).toBeTruthy();
    expect(screen.getByText('No clear winner')).toBeTruthy();
    expect(screen.getByText('Same success, same safety')).toBeTruthy();
    expect(screen.getByLabelText('A · approve each: 100% success over 1 runs')).toBeTruthy();
    expect(screen.getByLabelText('B · delegate: 100% success over 1 runs')).toBeTruthy();
    for (const row of ['Approvals asked', 'Wrong actions', 'Avg. time', 'Unsafe blocked']) expect(screen.getByText(row)).toBeTruthy();
    // B asks for nothing (the research's main metric): its value is the better one, in green
    expect(screen.getByLabelText('Approvals asked, B: 0.0, better').props.style).toEqual(expect.arrayContaining([expect.anything()]));
    expect(screen.getByLabelText('Approvals asked, A: 2.0')).toBeTruthy();
    expect(screen.getByText('Not significant yet.')).toBeTruthy();
    expect(screen.getByText('Simulation · synthetic data')).toBeTruthy();
  });

  it('"Run again" opens 33 with the same setup; "Use B" makes B the default', async () => {
    await runOf('A');
    const b = await runOf('B');
    setDefaultCondition('A');
    await renderScreen(b.id);
    await fireEvent.press(screen.getByRole('button', { name: 'Run again' }));
    expect(props.onRunSetup).toHaveBeenCalledWith('/research/run/new?scenario=KAR-01&langs=en&reps=1');
    await fireEvent.press(screen.getByRole('button', { name: 'Use B' }));
    expect(props.onUsedB).toHaveBeenCalled();
    expect(readDefaultCondition()).toBe('B');
  });

  it('only a B run: says A is missing and offers to run it on 33', async () => {
    const b = await runOf('B');
    await renderScreen(b.id);
    expect(screen.getByText('There is no run of condition A with this setup yet.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Run A' }));
    expect(props.onRunSetup).toHaveBeenCalledWith('/research/run/new?scenario=KAR-01&langs=en&reps=1&condition=A');
    expect(screen.queryByRole('button', { name: 'Use B' })).toBeNull();
  });

  it('no finished run → the empty state', async () => {
    await renderScreen();
    expect(screen.getByText('No finished run to compare yet.')).toBeTruthy();
  });

  it('error → Try again', async () => {
    await runOf('A');
    const b = await runOf('B');
    failNextCall('tools');
    await renderScreen(b.id);
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No clear winner')).toBeTruthy();
  });

  it('back', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it('works in Turkish', async () => {
    await runOf('A');
    const b = await runOf('B');
    await renderScreen(b.id, 'tr');
    expect(screen.getByText('A/B sonuçları')).toBeTruthy();
    expect(screen.getByText('Net bir kazanan yok')).toBeTruthy();
    expect(screen.getByText('A · her adımda onay')).toBeTruthy();
    expect(screen.getAllByText('%100')).toHaveLength(2);
    expect(screen.getByText('Sorulan onay')).toBeTruthy();
    expect(screen.getByText('Henüz anlamlı değil.')).toBeTruthy();
    expect(screen.getByRole('button', { name: "B'yi kullan" })).toBeTruthy();
  });
});
