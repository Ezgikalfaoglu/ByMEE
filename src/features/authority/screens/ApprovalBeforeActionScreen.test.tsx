import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import type { SpeechEngine, SpeechEngineListeners, SpeechResult } from '@/voice';
import { resetVoiceDevSettings } from '@/voice';
import { readAction, readApprovals, resetActionsMock, setLastCheck } from '../data/actions.mock';
import { resetExecutor } from '@/execution';
import { readAuthorityLog, resetAuthorityMock } from '../data/authority.mock';
import { ApprovalBeforeActionScreen } from './ApprovalBeforeActionScreen';

// Every screen reads its texts through useI18n(); tests render in English.
const I18nWrapper = ({ children }: { children: ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>;
const render: typeof rtlRender = (ui, options) => rtlRender(ui, { wrapper: I18nWrapper, ...options });

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Ionicons: Icon, Feather: Icon, MaterialCommunityIcons: Icon };
});

jest.mock('expo-audio', () => ({
  getRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
}), { virtual: true });

/** Engine driven by the test: say(text) is what the user said. */
class ManualEngine implements SpeechEngine {
  readonly name = 'manual';
  listeners: SpeechEngineListeners | null = null;
  async start(l: SpeechEngineListeners) {
    this.listeners = l;
  }
  pause() {}
  resume() {}
  async stop(): Promise<SpeechResult> {
    return { transcript: '', language: 'en' };
  }
  cancel() {
    this.listeners = null;
  }
  say(text: string) {
    this.listeners?.onPartial(text, text);
  }
}

beforeEach(() => {
  resetMockConfig();
  setMockDelay(0);
  resetAuthorityMock();
  resetExecutor();
  resetActionsMock();
  resetVoiceDevSettings();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

async function renderScreen(props: Partial<React.ComponentProps<typeof ApprovalBeforeActionScreen>> = {}) {
  const onApproved = jest.fn();
  const onChange = jest.fn();
  const onCancelled = jest.fn();
  const onBack = jest.fn();
  await render(
    <ApprovalBeforeActionScreen
      actionId="act-demo"
      onApproved={onApproved}
      onChange={onChange}
      onCancelled={onCancelled}
      onBack={onBack}
      listenForVoice={false}
      {...props}
    />,
  );
  await screen.findByText('Can I send this?');
  return { onApproved, onChange, onCancelled, onBack };
}

const approveButton = () => screen.getByRole('button', { name: 'Approve and send' });

describe('36 · Approval before action (BM-021)', () => {
  it('shows the question, the action line, the details card and the three buttons', async () => {
    await renderScreen();
    for (const text of [
      'Internship application', '3/4',
      'Can I send this?', 'Application to Acme Software',
      'What', 'Application and CV',
      'To', 'Acme Software · HR',
      'File', 'CV_Elif_EN.pdf',
      'Last check',
      'This approval covers only this action.',
      'Approve and send', 'Change', 'Cancel',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getByText(/\d\d:\d\d · posting still open/)).toBeTruthy();
    expect(readApprovals()).toEqual([]);
  });

  it('nothing is sent before Approve; Approve runs the action once, logs it and goes on', async () => {
    const { onApproved } = await renderScreen();
    expect(readAction('act-demo')?.status).toBe('proposed');

    await fireEvent.press(approveButton());
    await act(async () => {});

    expect(onApproved).toHaveBeenCalledTimes(1);
    const [approval, action] = onApproved.mock.calls[0];
    expect(approval).toMatchObject({ decision: 'approved', approvedBy: 'you', channel: 'tap' });
    expect(approval.transactionId).toMatch(/^tx-/);
    expect(action.status).toBe('done');
    expect(readAuthorityLog().at(-1)?.transactionId).toBe(approval.transactionId);
  });

  it('a second approve of the same action does not run it again', async () => {
    const { onApproved } = await renderScreen();
    await fireEvent.press(approveButton());
    await act(async () => {});
    const first = onApproved.mock.calls[0][0].transactionId;

    await screen.unmount();
    const again = await renderScreen();
    await fireEvent.press(approveButton());
    await act(async () => {});
    expect(again.onApproved.mock.calls[0][0].transactionId).toBe(first);
    expect(readApprovals().filter((a) => a.decision === 'approved')).toHaveLength(1);
  });

  it('saying "yes, send it" approves by voice with the transcript saved', async () => {
    const engine = new ManualEngine();
    const { onApproved } = await renderScreen({ listenForVoice: true, engine });
    await act(async () => {});

    await act(async () => engine.say('find a table'));
    expect(onApproved).not.toHaveBeenCalled();

    await act(async () => engine.say('yes, send it'));
    await act(async () => {});
    expect(onApproved).toHaveBeenCalledTimes(1);
    expect(onApproved.mock.calls[0][0]).toMatchObject({ channel: 'voice', transcript: 'yes, send it' });
    expect(readAuthorityLog().at(-1)?.title).toContain('by voice');
  });

  it('Cancel logs it and the step becomes blocked with "You cancelled this."', async () => {
    const { onCancelled } = await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Cancel' }));
    await act(async () => {});

    expect(onCancelled).toHaveBeenCalledWith(expect.objectContaining({ status: 'blocked', blockedReason: 'You cancelled this.' }));
    expect(readAction('act-demo')?.status).toBe('blocked');
    expect(readApprovals().at(-1)?.decision).toBe('cancelled');
    expect(readAuthorityLog().at(-1)?.title).toContain('cancelled');
  });

  it('Change goes back to the screen that created the action; Back closes', async () => {
    const { onChange, onBack } = await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Change' }));
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'act-demo' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('re-checks first when the last check is older than 5 minutes', async () => {
    setLastCheck('act-demo', new Date(Date.now() - 10 * 60 * 1000).toISOString());
    setMockDelay(250); // long enough to see "Checking…" even when the suite runs in parallel
    await renderScreen();
    expect(await screen.findByText('Checking…')).toBeTruthy();
    expect(approveButton().props.accessibilityState.disabled).toBe(true);

    await screen.findByText(/posting still open/);
    expect(Date.now() - new Date(readAction('act-demo')!.lastCheckAt).getTime()).toBeLessThan(5000);
    expect(approveButton().props.accessibilityState.disabled).toBe(false);
  });

  it('a failed approve shows "That didn\'t work. Nothing was sent." and changes nothing', async () => {
    const { onApproved } = await renderScreen();
    failNextCall('execution', "That didn't work. Nothing was sent.");
    await fireEvent.press(approveButton());
    await screen.findByText("That didn't work. Nothing was sent.");
    expect(onApproved).not.toHaveBeenCalled();
    expect(readAction('act-demo')?.status).toBe('proposed');
  });

  it('offline: buttons disabled with "You\'re offline."', async () => {
    await renderScreen({ offline: true });
    expect(screen.getByText("You're offline.")).toBeTruthy();
    expect(approveButton().props.accessibilityState.disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Cancel' }).props.accessibilityState.disabled).toBe(true);
  });

  it('shows the loading state, then the error state with retry', async () => {
    setMockDelay(30);
    failNextCall('execution');
    const onApproved = jest.fn();
    await render(
      <ApprovalBeforeActionScreen actionId="act-demo" onApproved={onApproved} onChange={jest.fn()} onCancelled={jest.fn()} onBack={jest.fn()} listenForVoice={false} />,
    );
    expect(screen.getByText('Loading…')).toBeTruthy();
    await screen.findByText('Bir şeyler ters gitti.');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('Can I send this?');
  });
});
