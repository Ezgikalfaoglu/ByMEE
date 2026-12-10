import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import { configureExecutor, resetExecutor } from '@/execution';
import { resetCondition, ruleFromAuthority, setCondition } from '@/execution/policy';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { sim } from '@/sim';
import { fromLocal } from '@/tools/calendar';
import { addTripToCalendar, resetTravelMock } from '../data/travel.mock';
import { TravelPlanScreen } from './TravelPlanScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const now = new Date('2026-06-01T10:00:00+03:00');
const props = { onBack: jest.fn(), onCalendar: jest.fn() };
const tripRule = () => ruleFromAuthority({ taskId: 'demo', allowedActions: ['search', 'book', 'calendar_add'], amountCap: 12000 });

async function renderScreen(lang: 'en' | 'tr' = 'en') {
  await render(
    <I18nProvider initialLang={lang}>
      <TravelPlanScreen taskId="demo" {...props} />
    </I18nProvider>,
  );
  await act(async () => {});
  // The loading text ends with "…" in both languages.
  await waitFor(() => expect(screen.queryByText(/…$/)).toBeNull());
}

beforeEach(() => {
  setMockDelay(0);
  sim.reset(1);
  resetTravelMock();
  resetExecutor();
  resetCondition();
  configureExecutor({ now: () => now, getRule: () => null });
  Object.values(props).forEach((f) => f.mockClear());
});

describe('26 · Travel plan (BM-053)', () => {
  it('shows the title, the tabs, the first day and the money cards of frame 26', async () => {
    await renderScreen();
    expect(screen.getByText('Trip plan')).toBeTruthy();
    expect(screen.getByText('Antalya · 3 nights')).toBeTruthy();
    expect(screen.getByText('Jun 12–15 · 2 adults')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Fri 12, 4 items' }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByText('08:40 Flight TK 2412')).toBeTruthy();
    expect(screen.getByText('19:30 Dinner')).toBeTruthy();
    expect(screen.getByText('₺10.790')).toBeTruthy();
    expect(screen.getByText('Under budget by')).toBeTruthy();
    expect(screen.getByText('₺1.210')).toBeTruthy();
  });

  it('a day tab shows that day', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('tab', { name: /^Mon 15/ }));
    expect(screen.getByText('15:20 Flight TK 2415')).toBeTruthy();
    expect(screen.queryByText('08:40 Flight TK 2412')).toBeNull();
  });

  it('"Share" shares the whole plan as text', async () => {
    const spy = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
    expect(spy.mock.calls[0][0]).toMatchObject({ title: 'Antalya · 3 nights' });
    expect((spy.mock.calls[0][0] as { message: string }).message).toContain('Total: ₺10.790');
    spy.mockRestore();
  });

  it('Given no permission, "Add to calendar" asks on 36 with one proposal for the whole trip', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add to calendar' }));
    await waitFor(() => expect(props.onCalendar).toHaveBeenCalled());
    expect(props.onCalendar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'approve', actionId: 'cal-demo-trip', count: 11 }));
  });

  it('Given the trip delegates the calendar (B), the events are added and the button says so', async () => {
    configureExecutor({ getRule: () => tripRule() });
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add to calendar' }));
    expect(await screen.findByText('Added 11 events to your calendar.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'In your calendar' }).props.accessibilityState.disabled).toBe(true);
  });

  it('in condition A it still asks', async () => {
    configureExecutor({ getRule: () => tripRule() });
    setCondition('A');
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add to calendar' }));
    await waitFor(() => expect(props.onCalendar).toHaveBeenCalledWith(expect.objectContaining({ kind: 'approve' })));
  });

  it('an item that clashes with the calendar is left out and named', async () => {
    configureExecutor({ getRule: () => tripRule() });
    const busy = { id: 'cal-x', title: 'Video call', start: fromLocal('2026-06-12', '19:00'), end: fromLocal('2026-06-12', '20:00') };
    const { data } = await addTripToCalendar('demo', 'en', [busy]);
    expect(data).toMatchObject({ kind: 'added', count: 10 });
    expect(data.clashes.map((c) => c.item.id)).toEqual(['i4']);
  });

  it('works in Turkish', async () => {
    await renderScreen('tr');
    expect(screen.getByText('Antalya · 3 gece')).toBeTruthy();
    expect(screen.getByText('12–15 Haz · 2 yetişkin')).toBeTruthy();
    expect(screen.getByText('Bütçenin altında')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Takvime ekle' })).toBeTruthy();
  });

  it('shows an error with "Try again"', async () => {
    failNextCall('tasks');
    await renderScreen();
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByText('Antalya · 3 nights')).toBeTruthy();
  });

  it('back button', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });
});
