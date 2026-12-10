import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { resetInboxMock, sampleMails } from '../data/inbox.mock';
import { InboxScreen } from './InboxScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const props = { onBack: jest.fn(), onOpen: jest.fn(), onDraftAll: jest.fn() };

async function renderScreen(lang: 'en' | 'tr' = 'en') {
  await render(
    <I18nProvider initialLang={lang}>
      <InboxScreen {...props} />
    </I18nProvider>,
  );
  await act(async () => {});
  // The loading text ends with "…" in both languages.
  await waitFor(() => expect(screen.queryByText(/…$/)).toBeNull());
}

beforeEach(() => {
  setMockDelay(0);
  resetInboxMock();
  Object.values(props).forEach((f) => f.mockClear());
});

describe('29 · Inbox summary (BM-054)', () => {
  it('shows the title, the three cards and what can wait', async () => {
    await renderScreen();
    expect(screen.getByText('Inbox')).toBeTruthy();
    expect(screen.getByText('3 emails need a reply')).toBeTruthy();
    expect(screen.getByText('I read 42 new emails. 39 can wait.')).toBeTruthy();
    expect(screen.getByText('Prof. Hakan · Report deadline')).toBeTruthy();
    expect(screen.getByText('Due Friday')).toBeTruthy();
    expect(screen.getByText('Acme HR · Interview time')).toBeTruthy();
    expect(screen.getByText('Duppt · Invoice question')).toBeTruthy();
    expect(screen.getByText('39 can wait: newsletters, receipts, notifications')).toBeTruthy();
  });

  it('the urgent card is pink and the today card amber', async () => {
    await renderScreen();
    expect(screen.getByRole('button', { name: /^Urgent, Due Friday/ })).toHaveStyle({ backgroundColor: '#FDE8EF' });
    expect(screen.getByRole('button', { name: /^Reply, Today/ })).toHaveStyle({ backgroundColor: '#FFF5D6' });
  });

  it('a card opens its reply draft (30)', async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByRole('button', { name: /Acme HR · Interview time/ }));
    expect(props.onOpen).toHaveBeenCalledWith('mail-acme');
  });

  it('"Draft all 3 replies" opens 30 for all three, most urgent first; nothing is sent from here', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Draft all 3 replies' }));
    expect(props.onDraftAll).toHaveBeenCalledWith(['mail-hakan', 'mail-acme', 'mail-duppt']);
    expect(screen.getByRole('button', { name: 'Draft all 3 replies' }).props.accessibilityHint).toBe(
      'I only read your email here. Nothing is sent without you.',
    );
  });

  it('works in Turkish', async () => {
    await renderScreen('tr');
    expect(screen.getByText('3 e-posta cevap bekliyor')).toBeTruthy();
    expect(screen.getByText('Son gün Cuma')).toBeTruthy();
    expect(screen.getByRole('button', { name: '3 cevabın taslağını hazırla' })).toBeTruthy();
  });

  it('shows an error with "Try again"', async () => {
    failNextCall('tools');
    await renderScreen();
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByText('3 emails need a reply')).toBeTruthy();
  });

  it('empty state when nothing needs a reply', async () => {
    resetInboxMock(sampleMails.filter((m) => !m.asks));
    await renderScreen();
    expect(screen.getByText('Nothing needs a reply')).toBeTruthy();
    expect(screen.getByText("Nothing needs a reply right now. I'll tell you when something does.")).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Draft/ })).toBeNull();
  });

  it('back button', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });
});
