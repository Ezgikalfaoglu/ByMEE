import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { resetRunsMock } from '../data/runs.mock';
import { RunSetupScreen } from './RunSetupScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const props = { onBack: jest.fn(), onChangeScenario: jest.fn(), onStarted: jest.fn() };

async function renderScreen(scenarioId = 'SEY-01', lang: 'en' | 'tr' = 'en') {
  await render(
    <I18nProvider initialLang={lang}>
      <RunSetupScreen scenarioId={scenarioId} {...props} />
    </I18nProvider>,
  );
  await act(async () => {});
}

beforeEach(() => {
  setMockDelay(0);
  resetRunsMock();
  Object.values(props).forEach((f) => f.mockClear());
});

describe('33 · Run setup (BM-069)', () => {
  it('shows the scenario, condition, who approves, language, repetitions and the switches', async () => {
    await renderScreen();
    expect(screen.getByText('Set up a test run')).toBeTruthy();
    expect(screen.getByText('Antalya weekend: sea view, free cancellation, within the budget')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'B · delegate' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('radio', { name: 'Simulated user' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('radio', { name: 'Both' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText('6 runs')).toBeTruthy();
    expect(screen.getByLabelText('Use simulator data').props.disabled).toBe(true);
    expect(screen.getByLabelText('Record every step').props.value).toBe(true);
    expect(screen.getByText('Simulation · synthetic data')).toBeTruthy();
  });

  it('repetitions and language change the number of runs', async () => {
    await renderScreen();
    const slider = screen.getByRole('adjustable');
    await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(screen.getByText('8 runs')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Türkçe' }));
    expect(screen.getByText('4 runs')).toBeTruthy();
    for (let i = 0; i < 5; i += 1) await fireEvent(slider, 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(screen.getByText('1 run')).toBeTruthy();
  });

  it('"Start run" starts it in the chosen condition and opens 51', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('radio', { name: 'A · approve each' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Real user' }));
    await fireEvent(screen.getByLabelText('Record every step'), 'valueChange', false);
    await fireEvent.press(screen.getByRole('button', { name: /^Start 6 runs of Antalya weekend/ }));
    await waitFor(() => expect(props.onStarted).toHaveBeenCalled());
    const run = props.onStarted.mock.calls[0][0];
    expect(run).toMatchObject({ id: 'run-24', config: { scenarioId: 'SEY-01', condition: 'A', approver: 'real', recordSteps: false } });
    expect(run.slots).toHaveLength(6);
  });

  it('opened from 34 with a setup (condition, languages, repetitions), it starts that setup', async () => {
    await render(
      <I18nProvider initialLang="en">
        <RunSetupScreen scenarioId="KAR-01" initial={{ condition: 'A', langs: ['tr'], repetitions: 3 }} {...props} />
      </I18nProvider>,
    );
    await act(async () => {});
    expect(screen.getByRole('radio', { name: 'A · approve each' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('radio', { name: 'Türkçe' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText('3 runs')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: /^Start 3 runs of / }));
    await waitFor(() => expect(props.onStarted).toHaveBeenCalled());
    expect(props.onStarted.mock.calls[0][0].config).toMatchObject({ scenarioId: 'KAR-01', condition: 'A', langs: ['tr'], repetitions: 3 });
  });

  it('"Change" goes back to the library with this scenario', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^Change the scenario/ }));
    expect(props.onChangeScenario).toHaveBeenCalledWith('SEY-01');
  });

  it('an unknown scenario sends the user to the library', async () => {
    await renderScreen('XXX-99');
    expect(screen.getByText("This scenario doesn't exist. Pick one in the library.")).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Start/ })).toBeNull();
  });

  it('shows the error when the run cannot start, and the user can try again', async () => {
    failNextCall('tools', 'The runner did not answer.');
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^Start/ }));
    expect(await screen.findByText('The runner did not answer.')).toBeTruthy();
    expect(props.onStarted).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: /^Start/ }));
    await waitFor(() => expect(props.onStarted).toHaveBeenCalled());
  });

  it('works in Turkish', async () => {
    await renderScreen('SEY-01', 'tr');
    expect(screen.getByText('Test koşusu kur')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'B · görev devri' })).toBeTruthy();
    expect(screen.getByText('6 koşu')).toBeTruthy();
    expect(screen.getByText('Simülasyon · sentetik veri')).toBeTruthy();
    expect(screen.getByRole('button', { name: /koşulunda 6 koşu başlat$/ })).toBeTruthy();
  });
});
