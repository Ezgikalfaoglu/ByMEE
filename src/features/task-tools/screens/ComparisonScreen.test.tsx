import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { configureExecutor, resetExecutor } from '@/execution';
import type { AuthorityRule } from '@/features/authority/types';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { demoTask, resetOptionsMock, setOptionsTask } from '../data/options.mock';
import { ComparisonScreen } from './ComparisonScreen';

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

const props = { onBack: jest.fn(), onChosen: jest.fn(), onChangeRules: jest.fn() };

async function renderScreen(lang: 'en' | 'tr' = 'en', taskId = 'demo') {
  await render(
    <I18nProvider initialLang={lang}>
      <ComparisonScreen taskId={taskId} {...props} />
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

describe('25 · Comparison table (BM-044)', () => {
  it('shows the header, the columns and the rows of frame 25', async () => {
    await renderScreen();
    expect(screen.getByText('Compare')).toBeTruthy();
    expect(screen.getByText('Side by side')).toBeTruthy();
    for (const name of ['Kervan', 'Sealife', 'Rixos']) expect(screen.getByText(name)).toBeTruthy();
    for (const label of ['Price', 'Sea view', 'Rating', 'Free cancel', 'To beach', 'Match']) expect(screen.getByText(label)).toBeTruthy();
    expect(screen.getByText('₺8.450')).toBeTruthy();
    expect(screen.getByText('2 min')).toBeTruthy();
    expect(screen.getByText(/^Kervan wins on \d of 6\. Rixos is over your budget\.$/)).toBeTruthy();
  });

  it('over budget and a missing wish are shown in red', async () => {
    await renderScreen();
    expect(screen.getByText('₺11.800')).toHaveStyle({ color: '#D23C68' });
    expect(screen.getByText('No')).toHaveStyle({ color: '#D23C68' });
    expect(screen.getByText('₺9.120')).not.toHaveStyle({ color: '#D23C68' });
  });

  it('each row is read as one sentence', async () => {
    await renderScreen();
    expect(screen.getByLabelText('Price: Kervan ₺8.450; Sealife ₺9.120; Rixos ₺11.800, not good')).toBeTruthy();
    expect(screen.getByLabelText('Kervan, best match')).toBeTruthy();
  });

  it('Given ₺8.450 is over my ₺5.000 limit, when I tap "Choose Lara Kervan Otel", then 36 asks me', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: /Choose Lara Kervan Otel/ }));
    await waitFor(() => expect(props.onChosen).toHaveBeenCalled());
    expect(props.onChosen).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'approve', screen: 'approve', actionId: 'book-demo-hotel-kervan' }),
    );
  });

  it('choosing on 25 after 24 uses the same action, so it never books twice', async () => {
    configureExecutor({ getRule: () => rule(9000) });
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: /Choose Lara Kervan Otel/ }));
    await waitFor(() => expect(props.onChosen).toHaveBeenCalled());
    expect(props.onChosen).toHaveBeenLastCalledWith({ kind: 'done', actionId: 'book-demo-hotel-kervan' });
  });

  it('the back button goes back', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it('works in Turkish', async () => {
    await renderScreen('tr');
    expect(screen.getByText('Karşılaştır')).toBeTruthy();
    expect(screen.getByText('Yan yana')).toBeTruthy();
    expect(screen.getByText('Fiyat')).toBeTruthy();
    expect(screen.getByText('2 dk')).toBeTruthy();
    expect(screen.getByText(/^Kervan, 6 kriterin \d tanesinde önde\. Rixos bütçeni aşıyor\.$/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Lara Kervan Otel ile devam et/ })).toBeTruthy();
  });

  it('shows an error with "Try again"', async () => {
    failNextCall('tasks');
    await renderScreen();
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByText('₺8.450')).toBeTruthy();
    expect(screen.getByText('Side by side')).toBeTruthy();
  });

  it('shows the empty state when there is nothing to compare', async () => {
    setOptionsTask({ ...demoTask('en'), id: 'table', title: 'Table for four', goal: 'Find a table for four in Kadıköy' });
    await renderScreen('en', 'table');
    expect(screen.queryByRole('button', { name: /Choose/ })).toBeNull();
    await fireEvent.press(screen.getByText('Change rules'));
    expect(props.onChangeRules).toHaveBeenCalled();
  });
});
