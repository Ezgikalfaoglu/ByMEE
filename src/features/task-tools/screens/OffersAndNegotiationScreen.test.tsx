import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { approveNow, configureExecutor, readProposal, resetExecutor } from '@/execution';
import { resetCondition } from '@/execution/policy';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { resetOffersMock, setNegotiation } from '../data/offers.mock';
import { OffersAndNegotiationScreen } from './OffersAndNegotiationScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const props = { onBack: jest.fn(), onAccepted: jest.fn(), onRaiseLimit: jest.fn() };

async function renderScreen(lang: 'en' | 'tr' = 'en', taskId = 'demo', refreshMs = 0) {
  await render(
    <I18nProvider initialLang={lang}>
      <OffersAndNegotiationScreen taskId={taskId} {...props} refreshMs={refreshMs} />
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
  resetOffersMock();
  configureExecutor({ getRule: () => null });
  Object.values(props).forEach((f) => f.mockClear());
});

describe('28 · Offers and negotiation (BM-067)', () => {
  it('shows the title, the item with my limit, the offer history, the best offer and the note', async () => {
    await renderScreen();
    expect(screen.getByText('Talking to 2 sellers')).toBeTruthy();
    expect(screen.getByText('Used iPad Air · your limit ₺4.000')).toBeTruthy();
    expect(screen.getByText('TeknoBazaar')).toBeTruthy();
    expect(screen.getByText('Waiting')).toBeTruthy();
    expect(screen.getByText('They asked')).toBeTruthy();
    expect(screen.getAllByText('I offered')).toHaveLength(2);
    expect(screen.getByText('They came back with')).toBeTruthy();
    expect(screen.getByText('₺4.050')).toBeTruthy();
    expect(screen.getByText('Ayşe K.')).toBeTruthy();
    expect(screen.getByText('Best so far')).toBeTruthy();
    expect(screen.getByText("I won't go above ₺4.000 without asking you.")).toBeTruthy();
    expect(screen.getByText('Accept ₺3.950')).toBeTruthy();
  });

  it('the best offer card is mint', async () => {
    await renderScreen();
    const card = screen.getByLabelText('Ayşe K., Best so far');
    const style = [card.props.style].flat(3).reduce((a, s) => ({ ...a, ...s }), {});
    expect(style.backgroundColor).toBe('#E4F6ED');
  });

  it('"Accept ₺3.950" goes through the approval rules: it asks on 37', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Accept ₺3.950 from Ayşe K.' }));
    await waitFor(() =>
      expect(props.onAccepted).toHaveBeenCalledWith({ kind: 'approve', actionId: 'pay-offer-demo-seller-ayse', screen: 'approve-payment' }),
    );
  });

  it('back from 37 after paying: the offer shows as accepted and "Accept" is gone (BM-075)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Accept ₺3.950 from Ayşe K.' }));
    await waitFor(() => expect(props.onAccepted).toHaveBeenCalled());
    approveNow('pay-offer-demo-seller-ayse', 'slide');
    await screen.rerender(
      <I18nProvider initialLang="en">
        <OffersAndNegotiationScreen taskId="demo" {...props} refreshMs={0} refreshKey={1} />
      </I18nProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Accept ₺3.950 from Ayşe K.' })).toBeNull();
    expect(screen.getByText('Done: bought from Ayşe K. for ₺3.950.')).toBeTruthy();
  });

  it('"Stop" asks first: "Keep talking" changes nothing', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Stop talking to the sellers' }));
    expect(screen.getByText('Stop negotiating?')).toBeTruthy();
    expect(screen.getByText('Sellers will get a polite no.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Keep talking'));
    expect(screen.queryByText('Stop negotiating?')).toBeNull();
    expect(screen.getByText('Waiting')).toBeTruthy();
  });

  it('"Stop" ends the talk after the confirm: nothing bought, the buttons go away', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Accept ₺3.950 from Ayşe K.' }));
    await waitFor(() => expect(props.onAccepted).toHaveBeenCalled());
    await fireEvent.press(screen.getByRole('button', { name: 'Stop talking to the sellers' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Stop' }));
    expect(await screen.findByText('I stopped talking to the sellers. Nothing was bought.')).toBeTruthy();
    expect(screen.getByText('Stopped')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Accept/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Stop talking to the sellers' })).toBeNull();
    expect(readProposal('pay-offer-demo-seller-ayse')?.status).toBe('cancelled');
  });

  it('without an accepted price under the limit there is no Accept, only Stop', async () => {
    setNegotiation({
      taskId: 'x',
      item: { en: 'Bike', tr: 'Bisiklet' },
      limit: 3000,
      stopped: false,
      sellers: [{ id: 's', name: 'Ali', status: 'waiting', history: [{ kind: 'asked', amount: 3600 }] }],
    });
    await renderScreen('en', 'x');
    expect(screen.getByText('Talking to 1 seller')).toBeTruthy();
    expect(screen.getByText('No seller has accepted a price under your limit yet.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Accept/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Stop talking to the sellers' })).toBeTruthy();
  });

  it('a seller above the limit that Beemy cannot meet: "Needs higher limit" with a link to 43', async () => {
    setNegotiation({
      taskId: 'h',
      item: { en: 'Used iPad Air', tr: 'İkinci el iPad Air' },
      limit: 4000,
      stopped: false,
      sellers: [
        {
          id: 's',
          name: 'TeknoBazaar',
          status: 'waiting',
          history: [
            { kind: 'asked', amount: 4400 },
            { kind: 'offered', amount: 4000 },
            { kind: 'counter', amount: 4100 },
          ],
        },
      ],
    });
    await renderScreen('en', 'h');
    expect(screen.getByText('Needs higher limit')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Raise my limit: TeknoBazaar wants ₺4.100' }));
    expect(props.onRaiseLimit).toHaveBeenCalledWith(4100);
  });

  it('live updates every 5 s', async () => {
    jest.useFakeTimers();
    try {
      await renderScreen('en', 'demo', 5000);
      expect(screen.getByText('Waiting')).toBeTruthy();
      setNegotiation({
        taskId: 'demo',
        item: { en: 'Used iPad Air', tr: 'İkinci el iPad Air' },
        limit: 4000,
        stopped: false,
        sellers: [{ id: 'seller-teknobazaar', name: 'TeknoBazaar', status: 'accepted', history: [{ kind: 'accepted', amount: 3900 }] }],
      });
      await act(async () => {
        jest.advanceTimersByTime(5000);
      });
      await act(async () => {});
      expect(await screen.findByText('Accept ₺3.900')).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('empty: no sellers yet', async () => {
    setNegotiation({ taskId: 'e', item: { en: 'Bike', tr: 'Bisiklet' }, limit: 3000, stopped: false, sellers: [] });
    await renderScreen('en', 'e');
    expect(screen.getByText("No sellers yet. I'll tell you when one answers.")).toBeTruthy();
  });

  it('shows an error with Try again', async () => {
    failNextCall('tasks');
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Talking to 2 sellers')).toBeTruthy();
  });

  it('back', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it('works in Turkish', async () => {
    await renderScreen('tr');
    expect(screen.getByText('2 satıcıyla görüşüyorum')).toBeTruthy();
    expect(screen.getByText('İkinci el iPad Air · limitin ₺4.000')).toBeTruthy();
    expect(screen.getByText('Bekliyor')).toBeTruthy();
    expect(screen.getByText('₺4.000 üstüne sana sormadan çıkmam.')).toBeTruthy();
    expect(screen.getByText('₺3.950 kabul et')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Satıcılarla görüşmeyi durdur' })).toBeTruthy();
  });
});
