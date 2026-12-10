import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { configureExecutor, resetExecutor } from '@/execution';
import { resetCondition, ruleFromAuthority, setCondition } from '@/execution/policy';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { INBOX_NOW, INBOX_TASK_ID, readInbox, resetInboxMock, sampleMails } from '../data/inbox.mock';
import { ReplyDraftScreen } from './ReplyDraftScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const props = { onBack: jest.fn(), onSent: jest.fn() };

async function renderScreen(mailId = 'mail-hakan', lang: 'en' | 'tr' = 'en', extra: Record<string, unknown> = {}) {
  await render(
    <I18nProvider initialLang={lang}>
      <ReplyDraftScreen mailId={mailId} {...props} {...extra} />
    </I18nProvider>,
  );
  await act(async () => {});
  // The loading text ends with "…" in both languages.
  await waitFor(() => expect(screen.queryByText(/…$/)).toBeNull());
}

/** The inbox task delegates replies to the three senders (condition B). */
const delegated = () =>
  ruleFromAuthority({
    taskId: INBOX_TASK_ID,
    allowedActions: ['search', 'draft_document', 'send_email'],
    amountCap: 0,
    parties: sampleMails.filter((m) => m.asks).map((m) => m.from),
  });

beforeEach(() => {
  setMockDelay(0);
  resetInboxMock();
  resetExecutor();
  resetCondition();
  configureExecutor({ now: () => INBOX_NOW, getRule: () => null });
  Object.values(props).forEach((f) => f.mockClear());
});

const DRAFT =
  "Dear Prof. Hakan,\n\nThank you for the reminder. I'll send the draft report on Thursday evening so you have time to review it.\n\nBest regards,\nElif";

describe('30 · Reply draft (BM-055)', () => {
  it('shows their email, my draft, the tone chips and the attachment of frame 30', async () => {
    await renderScreen();
    expect(screen.getByText('Reply draft')).toBeTruthy();
    expect(screen.getByText('To Prof. Hakan')).toBeTruthy();
    expect(screen.getByText('Could you send the draft report by Friday 17:00?')).toBeTruthy();
    expect(screen.getByLabelText('Reply text, you can edit it').props.value).toBe(DRAFT);
    expect(screen.getByRole('radio', { name: 'Tone: Formal' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByText('Report_draft_v2.pdf')).toBeTruthy();
  });

  it('a tone chip re-writes the draft', async () => {
    await renderScreen();
    const value = () => screen.getByLabelText('Reply text, you can edit it').props.value as string;
    await fireEvent.press(screen.getByRole('radio', { name: 'Tone: Shorter' }));
    await waitFor(() => expect(value()).toBe("Hi Prof. Hakan,\nI'll send the draft report on Thursday evening.\nElif"));
    await fireEvent.press(screen.getByRole('radio', { name: 'Tone: Friendly' }));
    await waitFor(() => expect(value()).toMatch(/^Hi Prof\. Hakan,\n\n.*\n\nThanks,\nElif$/s));
    expect(screen.getByRole('radio', { name: 'Tone: Friendly' }).props.accessibilityState.checked).toBe(true);
  });

  it('Given no permission for this task, "Approve and send" goes to the approval sheet (36)', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Approve and send the reply to Prof. Hakan' }));
    await waitFor(() => expect(props.onSent).toHaveBeenCalled());
    expect(props.onSent).toHaveBeenCalledWith({ kind: 'approve', actionId: `reply-${INBOX_TASK_ID}-mail-hakan` });
  });

  it('Given the task delegates replies to its senders (B), the edited reply is sent and leaves the inbox', async () => {
    configureExecutor({ getRule: () => delegated() });
    await renderScreen();
    await fireEvent.changeText(screen.getByLabelText('Reply text, you can edit it'), `${DRAFT}\nP.S. Thanks!`);
    await fireEvent.press(screen.getByRole('button', { name: /Approve and send/ }));
    await waitFor(() => expect(props.onSent).toHaveBeenCalled());
    expect(props.onSent).toHaveBeenCalledWith({ kind: 'sent', actionId: `reply-${INBOX_TASK_ID}-mail-hakan` });
    expect(screen.getByText('Sent to Prof. Hakan.')).toBeTruthy();
    expect(readInbox('en').needReply.map((x) => x.mail.id)).toEqual(['mail-acme', 'mail-duppt']);
  });

  it('in condition A the same reply still asks first', async () => {
    configureExecutor({ getRule: () => delegated() });
    setCondition('A');
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: /Approve and send/ }));
    await waitFor(() => expect(props.onSent).toHaveBeenCalled());
    expect(props.onSent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'approve' }));
  });

  it('a draft without an answer cannot be sent until the user writes one', async () => {
    resetInboxMock(sampleMails.map((m) => (m.id === 'mail-acme' ? { ...m, answer: undefined } : m)));
    await renderScreen('mail-acme');
    const input = screen.getByLabelText('Reply text, you can edit it');
    expect(input.props.value).toContain('[your answer]');
    await fireEvent.press(screen.getByRole('button', { name: /Approve and send/ }));
    expect(screen.getByText('Write your answer where it says [your answer], then send.')).toBeTruthy();
    expect(props.onSent).not.toHaveBeenCalled();
    await fireEvent.changeText(input, 'Hi Acme HR,\n\nWednesday 14:00 works.\n\nElif');
    await fireEvent.press(screen.getByRole('button', { name: /Approve and send/ }));
    await waitFor(() => expect(props.onSent).toHaveBeenCalled());
    expect(props.onSent).toHaveBeenCalledWith(expect.objectContaining({ kind: 'approve' }));
  });

  it('the draft stays in the language of the email when the app is in Turkish', async () => {
    await renderScreen('mail-hakan', 'tr');
    expect(screen.getByText('Alıcı: Prof. Hakan')).toBeTruthy();
    expect(screen.getByText('Gelen e-posta')).toBeTruthy();
    expect(screen.getByLabelText('Cevap metni, düzenleyebilirsin').props.value).toBe(DRAFT);
    expect(screen.getByRole('radio', { name: 'Ton: Resmî' })).toBeTruthy();
  });

  it('the mic says voice editing is not available when no voice handler is set', async () => {
    await renderScreen();
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit by voice' }));
    expect(screen.getByText('Voice editing is not available here. You can type in the draft.')).toBeTruthy();
  });

  it('the mic starts voice editing when a voice handler is set', async () => {
    const onVoice = jest.fn();
    await renderScreen('mail-hakan', 'en', { onVoice });
    await fireEvent.press(await screen.findByRole('button', { name: 'Edit by voice' }));
    expect(onVoice).toHaveBeenCalled();
  });

  it('shows "Reply 1 of 3" when drafting all', async () => {
    await renderScreen('mail-hakan', 'en', { progress: { index: 1, total: 3 } });
    expect(screen.getByText('Reply 1 of 3')).toBeTruthy();
  });

  it('a phishing or unknown mail cannot be answered here', async () => {
    resetInboxMock([...sampleMails, { id: 'p', from: 'x@unv-mail-support.net', subject: 'Password', receivedAt: INBOX_NOW.toISOString(), phishing: true }]);
    await renderScreen('p');
    expect(screen.getByText("This email can't be answered here.")).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Approve and send/ })).toBeNull();
  });

  it('shows an error with "Try again"', async () => {
    failNextCall('tools');
    await renderScreen();
    await fireEvent.press(await screen.findByText('Try again'));
    expect(await screen.findByText('To Prof. Hakan')).toBeTruthy();
  });
});
