import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { configureExecutor, resetExecutor } from '@/execution';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import type { SpeechEngine, SpeechEngineListeners, SpeechResult } from '@/voice';
import { resetSearchMock, setSearchMailbox } from '../data/messageSearch.mock';
import { MessageSearchScreen } from './MessageSearchScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-audio', () => ({
  getRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
}), { virtual: true });

class ManualEngine implements SpeechEngine {
  readonly name = 'manual';
  listeners: SpeechEngineListeners | null = null;
  heard = '';
  async start(l: SpeechEngineListeners) {
    this.listeners = l;
  }
  pause() {}
  resume() {}
  async stop(): Promise<SpeechResult> {
    return { transcript: this.heard, language: 'tr' };
  }
  cancel() {
    this.listeners = null;
  }
  say(text: string) {
    this.heard = text;
    this.listeners?.onPartial(text, text);
  }
}

const props = { onBack: jest.fn(), onAdded: jest.fn(), onOpenEmail: jest.fn() };

async function renderScreen(lang: 'en' | 'tr' = 'en', extra: Partial<React.ComponentProps<typeof MessageSearchScreen>> = {}) {
  await render(
    <I18nProvider initialLang={lang}>
      <MessageSearchScreen {...props} {...extra} />
    </I18nProvider>,
  );
  await act(async () => {});
  await waitFor(() => expect(screen.queryByLabelText(lang === 'tr' ? 'Arıyorum…' : 'Searching…')).toBeNull());
}

beforeEach(() => {
  setMockDelay(0);
  resetExecutor();
  resetSearchMock();
  configureExecutor({ getRule: () => null });
  Object.values(props).forEach((f) => f.mockClear());
});

describe('31 · Message search (BM-076)', () => {
  it('opens with frame 31: the question, the filters, the answer card and 3 matching emails', async () => {
    await renderScreen();
    expect(screen.getByText('Search messages')).toBeTruthy();
    expect(screen.getByLabelText('Search your e-mails').props.value).toBe('When is my interview?');
    for (const chip of ['Last 30 days', 'Gmail', 'With files']) expect(screen.getByRole('switch', { name: chip })).toBeTruthy();
    expect(screen.getByText('Answer')).toBeTruthy();
    expect(screen.getByText('Your interview with Acme HR is on Tuesday at 10:00, online.')).toBeTruthy();
    expect(screen.getByText('From Acme HR · Nov 18')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Add to calendar' })).toBeTruthy();
    expect(screen.getByText('3 matching emails')).toBeTruthy();
    expect(screen.getByText('Interview confirmed: Tue 10:00…')).toBeTruthy();
    expect(screen.getByText('Nov 2')).toBeTruthy();
  });

  it('the answer card is announced', async () => {
    await renderScreen();
    expect(screen.getByLabelText('Answer: Your interview with Acme HR is on Tuesday at 10:00, online. From Acme HR, Nov 18.').props.accessibilityLiveRegion).toBe('polite');
  });

  it('a filter chip narrows the list', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('switch', { name: 'Last 30 days' }));
    expect(await screen.findByText('2 matching emails')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Last 30 days' }).props.accessibilityState.checked).toBe(true);
  });

  it('a new question: no clear answer → the note and the closest emails; nothing → "No emails match."', async () => {
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText('Search your e-mails'), 'When is my application?');
    await fireEvent(screen.getByLabelText('Search your e-mails'), 'submitEditing');
    expect(await screen.findByText("I couldn't find a clear answer. Here are the closest emails.")).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Add to calendar' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search your e-mails'), 'When is my flight to Paris?');
    await fireEvent(screen.getByLabelText('Search your e-mails'), 'submitEditing');
    expect(await screen.findByText('No emails match.')).toBeTruthy();
  });

  it('"Add to calendar" proposes the event: with no rule it goes to approval (36)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Add to calendar' }));
    await waitFor(() => expect(props.onAdded).toHaveBeenCalledWith({ kind: 'approve', actionId: 'calendar-mail-acme-confirmed' }));
  });

  it('tapping an e-mail opens it outside Beemy', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'LinkedIn, Acme Software is hiring…, Nov 2' }));
    expect(props.onOpenEmail).toHaveBeenCalledWith('mail-linkedin');
  });

  it('asking by voice: the words fill the field and the search runs when the mic stops', async () => {
    const engine = new ManualEngine();
    await renderScreen('tr', { speechEngine: engine });
    await fireEvent.press(screen.getByRole('button', { name: 'Sesle sor' }));
    await act(async () => engine.say('Mülakatım ne zaman?'));
    expect(screen.getByLabelText('E-postalarında ara').props.value).toBe('Mülakatım ne zaman?');
    await fireEvent.press(screen.getByRole('button', { name: 'Dinlemeyi durdur' }));
    expect(await screen.findByText('Acme HR ile mülakatın salı saat 10:00, çevrim içi.')).toBeTruthy();
    expect(screen.getByText('3 eşleşen e-posta')).toBeTruthy();
  });

  it('an empty mailbox → "No emails match."; an error → Try again', async () => {
    setSearchMailbox([]);
    await renderScreen();
    expect(screen.getByText('No emails match.')).toBeTruthy();
    resetSearchMock();
    failNextCall('tools');
    await fireEvent(screen.getByLabelText('Search your e-mails'), 'submitEditing');
    await fireEvent.press(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('3 matching emails')).toBeTruthy();
  });

  it('back', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it('works in Turkish (Turkish question by default)', async () => {
    await renderScreen('tr');
    expect(screen.getByText('Mesajlarda ara')).toBeTruthy();
    expect(screen.getByLabelText('E-postalarında ara').props.value).toBe('Mülakatım ne zaman?');
    expect(screen.getByText('Cevap')).toBeTruthy();
    expect(screen.getByText('Acme HR · 18 Kas')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Takvime ekle' })).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Son 30 gün' })).toBeTruthy();
  });
});
