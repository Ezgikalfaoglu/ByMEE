import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { readLog, readProposal, resetExecutor } from '@/execution';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import { readAction, resetActionsMock } from '../../authority/data/actions.mock';
import { resetAuthorityMock, saveRule } from '../../authority/data/authority.mock';
import { createDefaultRule, setLimit, setSwitch } from '../../authority/lib/authority';
import { readHistory, resetChatMock, sampleHistory, seedHistory } from '../data/chat.mock';
import { TypeModeScreen } from './TypeModeScreen';

// Every screen reads its texts through useI18n(); tests render in English.
const I18nWrapper = ({ children }: { children: ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>;
const render: typeof rtlRender = (ui, options) => rtlRender(ui, { wrapper: I18nWrapper, ...options });

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, Ionicons: Icon, MaterialCommunityIcons: Icon };
});

const task = { id: 'demo', title: 'Bus to İzmir', shareRecipients: [], endsAt: null };

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetAuthorityMock();
  resetExecutor();
  resetActionsMock();
  resetChatMock();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

async function renderScreen(props: Partial<React.ComponentProps<typeof TypeModeScreen>> = {}) {
  const onBack = jest.fn();
  const onMic = jest.fn();
  const onNeedsApproval = jest.fn();
  const onBooked = jest.fn();
  await render(
    <TypeModeScreen chatId="demo" onBack={onBack} onMic={onMic} onNeedsApproval={onNeedsApproval} onBooked={onBooked} {...props} />,
  );
  await screen.findByTestId('messages'); // history loaded
  return { onBack, onMic, onNeedsApproval, onBooked };
}

const input = () => screen.getByTestId('input');
const sendButton = () => screen.getByTestId('send');

describe('19 · Type mode (BM-024)', () => {
  it('shows the history: your bubbles, Beemy bubbles, the result card and the input', async () => {
    await renderScreen();
    await screen.findByText('Find a cheap bus to İzmir on Friday evening');
    for (const text of [
      'Got it. Friday after 17:00, under ₺700, one seat. Anything else?',
      'Window seat please',
      'Done. I found 3 buses. The cheapest is ₺620 at 18:30.',
      'Kamil Koç · Fri 18:30', 'Seat 14 · window · ₺620', 'Book',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByPlaceholderText('Message Beemy…')).toBeTruthy();
    expect(screen.getByLabelText('You: Window seat please')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Attach' })).toBeTruthy();
    // The chips of an already answered question are not shown.
    expect(screen.queryByText('Window seat')).toBeNull();
  });

  it('Send is disabled for empty or space-only text and enabled when typing', async () => {
    await renderScreen();
    expect(sendButton().props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(input(), '   ');
    expect(sendButton().props.accessibilityState.disabled).toBe(true);
    await fireEvent.changeText(input(), 'Hello');
    expect(sendButton().props.accessibilityState.disabled).toBe(false);
  });

  it('typing a request and sending shows Beemy typing, then the answer with quick replies', async () => {
    setMockDelay(30);
    await renderScreen({ chatId: 'fresh' });
    await fireEvent.changeText(input(), 'Find a bus to İzmir');
    await fireEvent.press(sendButton());

    expect(screen.getByText('Find a bus to İzmir')).toBeTruthy();
    expect(screen.getByTestId('typing')).toBeTruthy();
    expect(input().props.value).toBe('');

    await screen.findByText('Got it. Friday after 17:00, under ₺700, one seat. Anything else?');
    expect(screen.queryByTestId('typing')).toBeNull();
    for (const chip of ['Window seat', 'Under ₺600', 'Return Sunday']) expect(screen.getByText(chip)).toBeTruthy();
  });

  it('tapping a quick reply sends it as my message and the chips disappear', async () => {
    await renderScreen({ chatId: 'fresh' });
    await fireEvent.changeText(input(), 'bus please');
    await fireEvent.press(sendButton());
    await screen.findByText('Window seat');

    await fireEvent.press(screen.getByRole('button', { name: 'Window seat' }));
    await act(async () => {});
    expect(screen.getByLabelText('You: Window seat')).toBeTruthy();
    expect(screen.queryByTestId('quick-replies')).toBeNull();
    await screen.findByText('Done. I found 3 buses. The cheapest is ₺620 at 18:30.');
    expect(readHistory('fresh').map((m) => m.text)).toContain('Window seat');
  });

  it('quick replies disappear as soon as the user types', async () => {
    await renderScreen({ chatId: 'fresh' });
    await fireEvent.changeText(input(), 'bus');
    await fireEvent.press(sendButton());
    await screen.findByText('Window seat');
    await fireEvent.changeText(input(), 'A');
    expect(screen.queryByTestId('quick-replies')).toBeNull();
  });

  it('Book under the auto limit books without 37 and shows "Booked."', async () => {
    await saveRule(setSwitch(setLimit(createDefaultRule(task), 1000), 'autoBook', true), task.title);
    const { onBooked, onNeedsApproval } = await renderScreen();
    await screen.findByText('Book');

    await fireEvent.press(screen.getByRole('button', { name: 'Book' }));
    await act(async () => {});

    expect(onNeedsApproval).not.toHaveBeenCalled();
    expect(onBooked).toHaveBeenCalledTimes(1);
    expect(onBooked.mock.calls[0][0].transactionId).toMatch(/^tx-/);
    expect(readLog().at(-1)).toMatchObject({ status: 'auto', amount: 620, actor: 'booking' });
  });

  it('Book over the limit goes to 37 with a payment request', async () => {
    await saveRule(setLimit(createDefaultRule(task), 500), task.title);
    const { onNeedsApproval, onBooked } = await renderScreen();
    await screen.findByText('Book');
    await fireEvent.press(screen.getByRole('button', { name: 'Book' }));
    await act(async () => {});

    expect(onBooked).not.toHaveBeenCalled();
    expect(onNeedsApproval).toHaveBeenCalledTimes(1);
    const actionId = onNeedsApproval.mock.calls[0][0];
    expect(readProposal(actionId)?.status).toBe('waiting');
    expect(readAction(actionId)?.payment).toMatchObject({ amount: 620, cardLast4: '4821', autoLimit: 500 });
  });

  it('without a rule Book asks for approval, never books by itself', async () => {
    const { onNeedsApproval, onBooked } = await renderScreen();
    await screen.findByText('Book');
    await fireEvent.press(screen.getByRole('button', { name: 'Book' }));
    expect(onNeedsApproval).toHaveBeenCalledTimes(1);
    expect(onBooked).not.toHaveBeenCalled();
  });

  it('a blocked booking shows the reason in a pink note under the card', async () => {
    await saveRule(setLimit(createDefaultRule(task), 1000), task.title);
    // The executor blocks an invalid amount; the card itself comes from the planner.
    const broken = sampleHistory.map((m) => (m.card ? { ...m, card: { ...m.card, amount: Number.NaN } } : m));
    seedHistory('demo', broken);
    const { onNeedsApproval, onBooked } = await renderScreen();
    await screen.findByText('Book');
    await fireEvent.press(screen.getByRole('button', { name: 'Book' }));
    await act(async () => {});

    expect(screen.getByText("I can't do that: Invalid amount.")).toBeTruthy();
    expect(onNeedsApproval).not.toHaveBeenCalled();
    expect(onBooked).not.toHaveBeenCalled();
    expect(readLog().at(-1)?.status).toBe('blocked');
  });

  it('a failed send shows "Not sent. Tap to retry." and retrying sends it', async () => {
    await renderScreen({ chatId: 'fresh' });
    failNextCall('tasks');
    await fireEvent.changeText(input(), 'Hello there');
    await fireEvent.press(sendButton());
    await screen.findByText('Not sent. Tap to retry.');

    await fireEvent.press(screen.getByRole('button', { name: 'Not sent. Tap to retry.' }));
    await screen.findByText(/What should I do for you\?/);
    expect(screen.queryByText('Not sent. Tap to retry.')).toBeNull();
  });

  it('offline: messages wait in the queue and go out when back online', async () => {
    const onBack = jest.fn();
    const props = { chatId: 'fresh', onBack, onMic: jest.fn(), onNeedsApproval: jest.fn() };
    const view = await render(<TypeModeScreen {...props} offline />);
    await screen.findByTestId('messages');
    await fireEvent.changeText(input(), 'Hello');
    await fireEvent.press(sendButton());
    expect(screen.getByText('Queued · sends when you are back online')).toBeTruthy();
    expect(readHistory('fresh')).toHaveLength(0);

    await view.rerender(<TypeModeScreen {...props} offline={false} />);
    await screen.findByText(/What should I do for you\?/);
    expect(readHistory('fresh').map((m) => m.text)).toContain('Hello');
  });

  it('the mic opens 18 with the draft and Back returns', async () => {
    const { onMic, onBack } = await renderScreen({ initialText: 'Find a table' });
    expect(input().props.value).toBe('Find a table');
    await fireEvent.press(screen.getByTestId('mic'));
    expect(onMic).toHaveBeenCalledWith('Find a table');
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('shows the loading state, then the error state with retry', async () => {
    setMockDelay(30);
    failNextCall('tasks');
    await render(<TypeModeScreen chatId="demo" onBack={jest.fn()} onMic={jest.fn()} onNeedsApproval={jest.fn()} />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    await screen.findByText('Bir şeyler ters gitti.');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('Find a cheap bus to İzmir on Friday evening');
  });
});

describe('19 · Attach (BM-024)', () => {
  it('an attached file shows as a chip and goes out with the message', async () => {
    const onAttach = jest.fn(async () => ({ name: 'menu.pdf' }));
    await renderScreen({ chatId: 'fresh', onAttach });
    await fireEvent.press(screen.getByTestId('attach'));
    await act(async () => {});
    expect(screen.getByText('menu.pdf')).toBeTruthy();
    expect(sendButton().props.accessibilityState.disabled).toBe(false);

    await fireEvent.changeText(input(), 'Here is the menu');
    await fireEvent.press(sendButton());
    await act(async () => {});
    expect(screen.getByLabelText('You: Here is the menu (+ menu.pdf)')).toBeTruthy();
    expect(screen.queryByTestId('attachments')).toBeNull();
  });
});

describe('19 · any request, not only the bus (phone test, 17 Dec)', () => {
  it('a Turkish appointment request is understood and "Start" hands the draft to 21', async () => {
    const onStartTask = jest.fn();
    await render(
      <I18nProvider initialLang="tr">
        <TypeModeScreen chatId="dentist" onBack={jest.fn()} onMic={jest.fn()} onNeedsApproval={jest.fn()} onStartTask={onStartTask} />
      </I18nProvider>,
    );
    await screen.findByTestId('messages');
    await fireEvent.changeText(screen.getByPlaceholderText(/Beemy/), 'Yarın 14:00 için diş hekiminden randevu al');
    await fireEvent.press(screen.getByRole('button', { name: 'Gönder' }));
    await screen.findByText(/Anladım: Yarın 14:00 için diş hekiminden randevu al\./);
    await fireEvent.press(screen.getByRole('button', { name: 'Başlat' }));
    expect(onStartTask).toHaveBeenCalledWith(expect.objectContaining({ goal: 'Yarın 14:00 için diş hekiminden randevu al', when: 'Yarın 14:00', language: 'tr' }));
  });
});
