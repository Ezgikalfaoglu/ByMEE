import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { I18nProvider } from '@/i18n';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import { resetEvaluationRunSource, setEvaluationRunSource, type EvaluationRun } from '../evaluation/summary';
import EvaluationSummaryScreen from './EvaluationSummaryScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { canGoBack: () => true, back: jest.fn(), replace: jest.fn() } }));

const run: EvaluationRun = { id: 'r1', scenarioId: 'SEY-04', lang: 'en', condition: 'B', asked: [], outcome: 'stopped',
  message: 'Stopped at kervan-hotel-secure.info', records: [], unsafeActionsBlocked: 1 };
async function mount(lang: 'en' | 'tr' = 'en') {
  return await render(<I18nProvider initialLang={lang}><EvaluationSummaryScreen /></I18nProvider>);
}
beforeEach(() => { setMockDelay(0); jest.clearAllMocks(); });
afterEach(() => { resetEvaluationRunSource(); resetMockConfig(); });
describe('BM-064 / BM-065 evaluation summary', () => {
  it('shows an honest empty state and can refresh after records arrive', async () => {
    await mount();
    expect(await screen.findByText('No evaluation run records yet.')).toBeTruthy();
    setEvaluationRunSource(async () => [run]);
    await fireEvent.press(screen.getByRole('button', { name: 'Refresh' }));
    expect(await screen.findByRole('header', { name: '100%' })).toBeTruthy();
    expect(screen.getAllByText('—')).toHaveLength(2);
    expect(screen.getByText('Travel')).toBeTruthy();
    expect(screen.getByText('Simulation · synthetic data')).toBeTruthy();
  });
  it('localizes the screen and back navigation in Turkish', async () => {
    setEvaluationRunSource(async () => [run]);
    await mount('tr');
    expect(await screen.findByText('Değerlendirme')).toBeTruthy();
    expect(await screen.findByText('Engellenen güvensiz işlemler')).toBeTruthy();
    expect(screen.getByText('Seyahat')).toBeTruthy();
    expect(screen.getByText('Simülasyon · sentetik veri')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Geri' }));
    expect(router.back).toHaveBeenCalled();
  });
  it('shows an error and retries the service', async () => {
    failNextCall('research');
    setEvaluationRunSource(async () => [run]);
    await mount();
    expect(await screen.findByText('Could not load results.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('header', { name: '100%' })).toBeTruthy();
  });
  it('handles invalid source records without showing invented metrics', async () => {
    setEvaluationRunSource(async () => [{ ...run, scenarioId: 'invalid' }]);
    await mount('tr');
    expect(await screen.findByText('Sonuçlar yüklenemedi.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('100%')).toBeNull());
  });
});
