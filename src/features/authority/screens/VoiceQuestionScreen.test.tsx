import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { Alert } from 'react-native';
import { failNextCall, resetMockConfig, setMockDelay } from '@/services';
import type { SpeechEngine, SpeechEngineListeners, SpeechResult } from '@/voice';
import { resetVoiceDevSettings } from '@/voice';
import { readAuthorityLog, resetAuthorityMock } from '../data/authority.mock';
import { matchSpokenOption, readAnswers, readQuestion, resetQuestionsMock, sampleQuestion } from '../data/questions.mock';
import { VoiceQuestionScreen } from './VoiceQuestionScreen';

// Every screen reads its texts through useI18n(); tests render in English.
const I18nWrapper = ({ children }: { children: ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>;
const render: typeof rtlRender = (ui, options) => rtlRender(ui, { wrapper: I18nWrapper, ...options });

jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, Ionicons: Icon, MaterialCommunityIcons: Icon };
});

jest.mock('expo-audio', () => ({
  getRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
}), { virtual: true });

class ManualEngine implements SpeechEngine {
  readonly name = 'manual';
  listeners: SpeechEngineListeners | null = null;
  readonly start = jest.fn(async (l: SpeechEngineListeners) => {
    this.listeners = l;
  });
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
  resetQuestionsMock();
  resetVoiceDevSettings();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

async function renderScreen(props: Partial<React.ComponentProps<typeof VoiceQuestionScreen>> = {}) {
  const onAnswered = jest.fn();
  const onClose = jest.fn();
  await render(<VoiceQuestionScreen taskId="demo" onAnswered={onAnswered} onClose={onClose} offerToRemember={false} {...props} />);
  await screen.findByText('Window or aisle?');
  return { onAnswered, onClose };
}

describe('39 · Voice question (BM-022)', () => {
  it('shows the pill, the question, the reason, the answer cards and the mic', async () => {
    await renderScreen();
    for (const text of [
      'Quick question',
      'Window or aisle?',
      'For your İzmir bus on Friday. You picked window the last 7 times.',
      'Window', 'Your usual', 'Aisle', "Doesn't matter",
      'Or just say it',
    ]) {
      expect(screen.getByText(text)).toBeTruthy();
    }
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'Window, Your usual' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Answer by voice' })).toBeTruthy();
  });

  it('the task does nothing until answered; tapping Window saves, logs and resumes', async () => {
    const { onAnswered } = await renderScreen();
    expect(readQuestion('demo')?.status).toBe('open');
    expect(readAnswers()).toEqual([]);

    await fireEvent.press(screen.getByTestId('option-window'));
    await act(async () => {});

    expect(onAnswered).toHaveBeenCalledTimes(1);
    expect(onAnswered.mock.calls[0][0]).toMatchObject({ optionId: 'window', label: 'Window', channel: 'tap', remember: false });
    expect(readQuestion('demo')?.status).toBe('answered');
    expect(readAuthorityLog().at(-1)?.title).toBe('Question answered: Window · by tap');
  });

  it('saying "window" answers by voice with the transcript saved', async () => {
    const engine = new ManualEngine();
    const { onAnswered } = await renderScreen({ engine });

    await fireEvent.press(screen.getByTestId('mic'));
    await act(async () => {});
    expect(engine.start).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Listening')).toBeTruthy();

    await act(async () => engine.say('hmm'));
    expect(onAnswered).not.toHaveBeenCalled();

    await act(async () => engine.say('window please'));
    await act(async () => {});
    expect(onAnswered.mock.calls[0][0]).toMatchObject({ optionId: 'window', channel: 'voice', transcript: 'window please' });
    expect(readAuthorityLog().at(-1)?.title).toContain('by voice');
  });

  it('matches Turkish and "doesn\'t matter" answers by voice', () => {
    expect(matchSpokenOption(sampleQuestion, 'koridor olsun')?.id).toBe('aisle');
    expect(matchSpokenOption(sampleQuestion, 'fark etmez')?.id).toBe('any');
    expect(matchSpokenOption(sampleQuestion, 'cam kenarı')?.id).toBe('window');
    expect(matchSpokenOption(sampleQuestion, 'ne?')).toBeNull();
  });

  it('asks to remember the answer as a learned fact and records the consent', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
      (buttons as Array<{ text: string; onPress: () => void }>).find((b) => b.text === 'Remember')?.onPress();
    });
    const { onAnswered } = await renderScreen({ offerToRemember: true });
    await fireEvent.press(screen.getByTestId('option-aisle'));
    await act(async () => {});

    expect(alert).toHaveBeenCalledWith('Remember this for next time?', undefined, expect.anything(), expect.anything());
    expect(onAnswered.mock.calls[0][0]).toMatchObject({ optionId: 'aisle', remember: true });
    expect(readAuthorityLog().at(-1)?.title).toContain('remembered');
    alert.mockRestore();
  });

  it('Close keeps the question open', async () => {
    const { onClose } = await renderScreen();
    await fireEvent.press(screen.getByTestId('close'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(readQuestion('demo')?.status).toBe('open');
  });

  it('a failed answer shows the standard message and changes nothing', async () => {
    const { onAnswered } = await renderScreen();
    failNextCall('tasks', "That didn't work. Nothing was changed.");
    await fireEvent.press(screen.getByTestId('option-window'));
    await screen.findByText("That didn't work. Nothing was changed.");
    expect(onAnswered).not.toHaveBeenCalled();
    expect(readQuestion('demo')?.status).toBe('open');
  });

  it('offline: cards disabled with "You\'re offline."', async () => {
    await renderScreen({ offline: true });
    expect(screen.getByText("You're offline.")).toBeTruthy();
    expect(screen.getByTestId('option-window').props.accessibilityState.disabled).toBe(true);
  });

  it('shows the loading state, then the error state with retry', async () => {
    setMockDelay(30);
    failNextCall('tasks');
    await render(<VoiceQuestionScreen taskId="demo" onAnswered={jest.fn()} onClose={jest.fn()} offerToRemember={false} />);
    expect(screen.getByText('Loading…')).toBeTruthy();
    await screen.findByText('Bir şeyler ters gitti.');
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await screen.findByText('Window or aisle?');
  });
});
