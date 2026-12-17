import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { approveNow, configureExecutor, resetExecutor } from '@/execution';
import { resetCondition } from '@/execution/policy';
import { resetPersonalization, setRuleEnabled } from '@/features/start-profile/data/personalization';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { watchlist } from '@/tools/tracking';
import { resetWatchMock } from '../data/watch.mock';
import { PriceTrackingScreen } from './PriceTrackingScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const noon = () => new Date(2026, 11, 16, 12, 0);
const props = { onBack: jest.fn(), onBooked: jest.fn() };

async function renderScreen(lang: 'en' | 'tr' = 'en', now = noon) {
  await render(
    <I18nProvider initialLang={lang}>
      <PriceTrackingScreen {...props} now={now} />
    </I18nProvider>,
  );
  await act(async () => {});
  // The loading text ends with "…" in both languages.
  await waitFor(() => expect(screen.queryByText(/…$/)).toBeNull());
}

beforeEach(() => {
  setMockDelay(0);
  resetExecutor();
  resetCondition();
  resetPersonalization();
  watchlist.clear();
  resetWatchMock();
  configureExecutor({ getRule: () => null });
  Object.values(props).forEach((f) => f.mockClear());
});

describe('27 · Price tracking (BM-066)', () => {
  it('shows the title, the top item with price, pill, bars and advice, and the other items', async () => {
    await renderScreen();
    expect(screen.getByText('Watching 4 prices')).toBeTruthy();
    expect(screen.getByText("I'll tell you when it's time.")).toBeTruthy();
    expect(screen.getByText('Ankara → İzmir bus')).toBeTruthy();
    expect(screen.getByText('₺620')).toBeTruthy();
    expect(screen.getByLabelText('down 12 percent since I started watching')).toBeTruthy();
    expect(screen.getByLabelText('Last 30 days: ₺705 at the start, ₺620 today, lowest ₺620')).toBeTruthy();
    expect(screen.getByText('Lowest in 30 days. Book now?')).toBeTruthy();
    expect(screen.getByText('Trendyol · −6% this week')).toBeTruthy();
    expect(screen.getByText('Booking · +3% this week')).toBeTruthy();
    expect(screen.getByText('Same as last week')).toBeTruthy();
  });

  it('weekly change is green when down and red when up', async () => {
    await renderScreen();
    const style = (text: string) => [screen.getByText(text).props.style].flat(3).reduce((a, s) => ({ ...a, ...s }), {});
    expect(style('₺7.499').color).toBe('#1E9E63');
    expect(style('₺8.450').color).toBe('#D23C68');
    expect(style('₺640').color).toBe('#1B1530');
  });

  it('"Book it" goes through the approval rules: without a rule it asks on 37', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Book Ankara → İzmir bus for ₺620' }));
    await waitFor(() =>
      expect(props.onBooked).toHaveBeenCalledWith({ kind: 'approve', actionId: 'pay-watch-watch-bus-izmir', screen: 'approve-payment' }),
    );
  });

  it('back from 37 after paying: the deal shows as booked and "Book it" is gone (BM-075)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Book Ankara → İzmir bus for ₺620' }));
    await waitFor(() => expect(props.onBooked).toHaveBeenCalled());
    approveNow('pay-watch-watch-bus-izmir', 'slide');
    await screen.rerender(
      <I18nProvider initialLang="en">
        <PriceTrackingScreen {...props} now={noon} refreshKey={1} />
      </I18nProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Book Ankara → İzmir bus for ₺620' })).toBeNull();
    expect(screen.getByText('Done: Ankara → İzmir bus for ₺620.')).toBeTruthy();
  });

  it('"Keep watching" closes the advice; the card stays (and stays closed when the screen opens again)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Keep watching' }));
    expect(screen.queryByText('Lowest in 30 days. Book now?')).toBeNull();
    expect(screen.getByText("OK, I'll keep watching.")).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Keep watching' })).toBeNull();
    expect(screen.getByText('₺620')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Book Ankara → İzmir bus for ₺620' })).toBeTruthy();
    expect(props.onBooked).not.toHaveBeenCalled();
    await screen.unmount();
    await renderScreen();
    expect(screen.getByText("OK, I'll keep watching.")).toBeTruthy();
  });

  it('rows are read with the change in words', async () => {
    await renderScreen();
    expect(screen.getByLabelText('AirPods Pro, ₺7.499, Trendyol, down 6 percent this week')).toBeTruthy();
  });

  it('alerts follow the rules on 15: quiet hours, and the price rule off', async () => {
    await renderScreen('en', () => new Date(2026, 11, 16, 23, 30));
    expect(screen.getByText("Quiet hours: I'll tell you at 08:00.")).toBeTruthy();
    await screen.unmount();
    setRuleEnabled('price', false);
    await renderScreen();
    expect(screen.getByText('Price alerts are off in your rules.')).toBeTruthy();
  });

  it('shows an error with Try again', async () => {
    failNextCall('tasks');
    await renderScreen();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Watching 4 prices')).toBeTruthy();
  });

  it('back', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it('works in Turkish', async () => {
    await renderScreen('tr');
    expect(screen.getByText('4 fiyatı izliyorum')).toBeTruthy();
    expect(screen.getByText('Zamanı gelince haber veririm.')).toBeTruthy();
    expect(screen.getByText('Ankara → İzmir otobüsü')).toBeTruthy();
    expect(screen.getByText('−%12')).toBeTruthy();
    expect(screen.getByText('Trendyol · bu hafta −%6')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Takipte kal' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ankara → İzmir otobüsü, ₺620 ile rezerve et' })).toBeTruthy();
  });
});
