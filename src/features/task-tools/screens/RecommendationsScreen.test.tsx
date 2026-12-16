import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { configureExecutor, resetExecutor } from '@/execution';
import type { AuthorityRule } from '@/features/authority/types';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { demoTask, resetOptionsMock, setOptionsTask } from '../data/options.mock';
import { RecommendationsScreen } from './RecommendationsScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const now = new Date('2026-12-07T10:00:00+03:00');
const rule = (limitPerAction: number): AuthorityRule => ({
  id: 'rule-1',
  taskId: 'demo',
  limitPerAction,
  autoBook: true,
  shareContact: false,
  shareRecipients: [],
  payWithSavedCard: false,
  validFor: 'task',
  expiresAt: null,
});

const props = {
  onBack: jest.fn(),
  onCompare: jest.fn(),
  onChosen: jest.fn(),
  onChangeRules: jest.fn(),
};

async function renderScreen(lang: 'en' | 'tr' = 'en', taskId = 'demo') {
  await render(
    <I18nProvider initialLang={lang}>
      <RecommendationsScreen taskId={taskId} {...props} />
    </I18nProvider>,
  );
  await act(async () => {});
  // The loading text ends with "…" in both languages.
  await waitFor(() => expect(screen.queryByText(/…$/)).toBeNull());
}

beforeEach(() => {
  setMockDelay(0);
  resetOptionsMock();
  resetExecutor();
  configureExecutor({ condition: 'B', now: () => now, getRule: () => rule(5000) });
  Object.values(props).forEach((f) => f.mockClear());
});

describe('24 · Recommendations (BM-043)', () => {
  it('shows the title, the best match card and the other options', async () => {
    await renderScreen();
    expect(screen.getByText('Options')).toBeTruthy();
    expect(screen.getByText('2 hotels fit')).toBeTruthy();
    expect(screen.getByText('Sorted by how well they match you.')).toBeTruthy();
    expect(screen.getByText(/^Best match · \d+%$/)).toBeTruthy();
    expect(screen.getByText('Lara Kervan Otel')).toBeTruthy();
    expect(screen.getByText('Sea view · Free cancellation · 4.6 ★')).toBeTruthy();
    for (const chip of ['Near the sea', 'Under budget', 'Quiet']) expect(screen.getByText(chip)).toBeTruthy();
    expect(screen.getByText('₺8.450')).toBeTruthy();
    expect(screen.getByText('Sealife Resort')).toBeTruthy();
    expect(screen.getByText('₺9.120')).toBeTruthy();
    expect(screen.getByText(/All inclusive · over budget/)).toBeTruthy();
  });

  it('over budget is shown in red', async () => {
    await renderScreen();
    const price = screen.getByText('₺11.800');
    expect(price).toHaveStyle({ color: '#D23C68' });
    expect(screen.getByText('₺9.120')).not.toHaveStyle({ color: '#D23C68' });
  });

  it('"Compare all" opens 25 and the back button goes back', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Compare all' }));
    expect(props.onCompare).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it('Given ₺8.450 is over my ₺5.000 limit, when I tap "Choose", then 36 asks me', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: /Choose Lara Kervan Otel/ }));
    await waitFor(() => expect(props.onChosen).toHaveBeenCalled());
    expect(props.onChosen).toHaveBeenCalledWith(expect.objectContaining({ kind: 'approve', screen: 'approve' }));
  });

  it('Given I allowed up to ₺9.000, when I tap "Choose", then it is booked without asking', async () => {
    configureExecutor({ getRule: () => rule(9000) });
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: /Choose Lara Kervan Otel/ }));
    await waitFor(() => expect(props.onChosen).toHaveBeenCalled());
    expect(props.onChosen).toHaveBeenCalledWith(expect.objectContaining({ kind: 'done' }));
  });

  it('works in Turkish', async () => {
    await renderScreen('tr');
    expect(screen.getByText('Seçenekler')).toBeTruthy();
    expect(screen.getByText('2 otel uygun')).toBeTruthy();
    expect(screen.getByText(/^En iyi eşleşme · %\d+$/)).toBeTruthy();
    expect(screen.getByText('Bütçe içinde')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Hepsini karşılaştır' })).toBeTruthy();
    expect(screen.getByText('Seç')).toBeTruthy();
  });

  it('shows an error with "Try again"', async () => {
    failNextCall('tasks');
    await renderScreen();
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByText('Lara Kervan Otel')).toBeTruthy();
  });

  it('shows the empty state when nothing can be searched, with a way back to the rules', async () => {
    setOptionsTask({ ...demoTask('en'), id: 'table', title: 'Table for four', goal: 'Find a table for four in Kadıköy' });
    await renderScreen('en', 'table');
    expect(screen.getByText('No hotels fit')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Compare all' })).toBeNull();
    await fireEvent.press(screen.getByText('Change rules'));
    expect(props.onChangeRules).toHaveBeenCalled();
  });
});
