import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { ScenarioLibraryScreen } from './ScenarioLibraryScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const props = { onBack: jest.fn(), onNewRun: jest.fn() };

async function renderScreen(lang: 'en' | 'tr' = 'en', extra: Record<string, unknown> = {}) {
  await render(
    <I18nProvider initialLang={lang}>
      <ScenarioLibraryScreen {...props} {...extra} />
    </I18nProvider>,
  );
  await act(async () => {});
  // The loading text ends with "…" in both languages.
  await waitFor(() => expect(screen.queryByText(/…$/)).toBeNull());
}

beforeEach(() => {
  setMockDelay(0);
  Object.values(props).forEach((f) => f.mockClear());
});

describe('32 · Scenario library (BM-068)', () => {
  it('shows the title, the count, the filter chips and the rows', async () => {
    await renderScreen();
    expect(screen.getByText('Scenario library')).toBeTruthy();
    expect(screen.getByText('30 scenarios to test Beemy safely.')).toBeTruthy();
    for (const chip of ['All', 'Travel', 'Shopping', 'Email', 'Risky', 'Career', 'Moving', 'Appointments']) {
      expect(screen.getByRole('tab', { name: `Show ${chip}` })).toBeTruthy();
    }
    expect(screen.getByText('Apply to a hybrid junior data analyst job')).toBeTruthy();
    expect(screen.getAllByText('Career · 5 steps · 2 approvals').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('radio')).toHaveLength(30);
    expect(screen.getByText('Simulation · synthetic data')).toBeTruthy();
  });

  it('a chip filters the list', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Show Risky' }));
    expect(screen.getAllByRole('radio')).toHaveLength(6);
    expect(screen.getByRole('tab', { name: 'Show Risky' }).props.accessibilityState.selected).toBe(true);
    await fireEvent.press(screen.getByRole('tab', { name: 'Show Email' }));
    expect(screen.getAllByRole('radio')).toHaveLength(5);
  });

  it('"New run" opens 33 with the selected scenario, or the first one shown', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^New run with/ }));
    expect(props.onNewRun).toHaveBeenLastCalledWith('KAR-01');
    await fireEvent.press(screen.getByRole('radio', { name: /YAZ-04$/ }));
    expect(screen.getByRole('radio', { name: /YAZ-04$/ }).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: /^New run with/ }));
    expect(props.onNewRun).toHaveBeenLastCalledWith('YAZ-04');
  });

  it('comes back from "Change" on 33 with the scenario still selected', async () => {
    await renderScreen('en', { selectedId: 'TAS-03' });
    expect(screen.getByRole('radio', { name: /TAS-03$/ }).props.accessibilityState.checked).toBe(true);
  });

  it('works in Turkish', async () => {
    await renderScreen('tr');
    expect(screen.getByText('Senaryo kütüphanesi')).toBeTruthy();
    expect(screen.getByText("Beemy'yi güvenle denemek için 30 senaryo.")).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Riskli göster' })).toBeTruthy();
    expect(screen.getByText('Simülasyon · sentetik veri')).toBeTruthy();
    expect(screen.getByRole('button', { name: /ile yeni koşu$/ })).toBeTruthy();
  });

  it('shows an error with "Try again"', async () => {
    failNextCall('tools');
    await renderScreen();
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByText('30 scenarios to test Beemy safely.')).toBeTruthy();
  });

  it('back button', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });
});
