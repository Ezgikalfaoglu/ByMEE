import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nProvider } from '@/i18n';
import { Alert, Linking } from 'react-native';
import {
  detectLanguage,
  resetVoiceDevSettings,
  setVoiceDevSettings,
  type SpeechEngine,
  type SpeechEngineListeners,
  type SpeechResult,
} from '@/voice';
import { VoiceAssistantScreen } from './VoiceAssistantScreen';

// Every screen reads its texts through useI18n(); tests render in English.
const I18nWrapper = ({ children }: { children: ReactNode }) => <I18nProvider initialLang="en">{children}</I18nProvider>;
const render: typeof rtlRender = (ui, options) => rtlRender(ui, { wrapper: I18nWrapper, ...options });

// Jest cannot load the icon fonts; the icons are decorative.
jest.mock('@expo/vector-icons', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  const Icon = ({ name }: { name: string }) => <View testID={`icon-${name}`} />;
  return { Feather: Icon, MaterialCommunityIcons: Icon, Ionicons: Icon };
});

jest.mock('expo-audio', () => ({
  getRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
}), { virtual: true });

/**
 * Engine driven by the test: say(n) "speaks" the first n words of the text
 * (the last one unconfirmed). The timing itself is covered by the useSpeech
 * and SimulatedSpeechEngine tests.
 */
class ManualEngine implements SpeechEngine {
  readonly name = 'manual';
  listeners: SpeechEngineListeners | null = null;
  spoken = 0;
  paused = false;
  readonly words: string[];
  readonly start = jest.fn(async (l: SpeechEngineListeners) => {
    this.listeners = l;
  });
  readonly cancel = jest.fn(() => {
    this.listeners = null;
  });
  constructor(readonly text: string) {
    this.words = text.split(/\s+/).filter(Boolean);
  }
  pause() {
    this.paused = true;
    this.listeners?.onLevel(0);
  }
  resume() {
    this.paused = false;
  }
  /** stop() waits until the test calls finishStop(), so "Thinking" can be checked. */
  finishStop: () => void = () => {};
  stop(): Promise<SpeechResult> {
    const transcript = this.words.slice(0, this.spoken).join(' ');
    this.listeners = null;
    return new Promise((resolve) => {
      this.finishStop = () => resolve({ transcript, language: detectLanguage(this.text) });
    });
  }
  say(count: number) {
    if (this.paused || !this.listeners) return;
    this.spoken = Math.min(count, this.words.length);
    const partial = this.words.slice(0, this.spoken).join(' ');
    const confirmed = this.words.slice(0, Math.max(this.spoken - 1, 0)).join(' ');
    this.listeners.onPartial(partial, confirmed);
    this.listeners.onLevel(0.6);
  }
}

const FIGMA_TEXT = 'Find a table for four in Kadıköy on Saturday evening, under ₺600 per person';

beforeEach(() => resetVoiceDevSettings());
// Unmount explicitly so a test that answered a dialog does not leave an open act() scope.
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

const say = (engine: ManualEngine, count: number) => act(async () => engine.say(count));

async function renderScreen(text = FIGMA_TEXT, props: Partial<React.ComponentProps<typeof VoiceAssistantScreen>> = {}) {
  const onDone = jest.fn();
  const onKeyboard = jest.fn();
  const onClose = jest.fn();
  const engine = new ManualEngine(text);
  await render(
    <VoiceAssistantScreen onDone={onDone} onKeyboard={onKeyboard} onClose={onClose} engine={engine} {...props} />,
  );
  await act(async () => {}); // start() resolves
  return { onDone, onKeyboard, onClose, engine };
}

describe('18 · Voice assistant (BM-016)', () => {
  it('opens listening with the quoted texts and the live transcript', async () => {
    const { engine } = await renderScreen();
    expect(engine.start).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Listening')).toBeTruthy();
    expect(screen.getByText('Pause')).toBeTruthy();
    expect(screen.getByText('Done')).toBeTruthy();
    expect(screen.getByText('Attach')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Type instead' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Finish and review' })).toBeTruthy();

    await say(engine, 4);
    expect(screen.getByTestId('transcript')).toHaveTextContent('Find a table for');
  });

  it('shows the understood facts as chips while speaking, duplicates merged', async () => {
    const { engine } = await renderScreen();
    await say(engine, 20);
    const chips = ['4 people', 'Kadıköy', 'Sat 20:00', '≤ ₺600 / person'];
    for (const chip of chips) expect(screen.getByText(chip)).toBeTruthy();
    expect(screen.getAllByText(/people/)).toHaveLength(1);
  });

  it('Done stops, shows Thinking and opens 21 with the draft', async () => {
    const { onDone, engine } = await renderScreen();
    await say(engine, 20);

    await fireEvent.press(screen.getByTestId('done'));
    expect(screen.getByText('Thinking')).toBeTruthy();
    expect(screen.getByTestId('status-spinner')).toBeTruthy();
    await act(async () => engine.finishStop());

    expect(onDone).toHaveBeenCalledTimes(1);
    const [draft, attachments] = onDone.mock.calls[0];
    expect(draft).toMatchObject({
      goal: FIGMA_TEXT,
      when: 'Sat 20:00',
      who: '4 people',
      place: 'Kadıköy',
      budget: '≤ ₺600 / person',
      language: 'en',
    });
    expect(attachments).toEqual([]);
  });

  it('stays on the screen with the hint when no goal was caught', async () => {
    const { onDone, engine } = await renderScreen('Um hello');
    await say(engine, 2);
    await fireEvent.press(screen.getByTestId('done'));
    await act(async () => engine.finishStop());

    expect(onDone).not.toHaveBeenCalled();
    expect(screen.getByText("I didn't catch the goal. What should I do?")).toBeTruthy();
  });

  it('the keyboard button opens 19 with the words so far', async () => {
    const { onKeyboard, engine } = await renderScreen();
    await say(engine, 3);
    await fireEvent.press(screen.getByTestId('keyboard'));
    expect(onKeyboard).toHaveBeenCalledWith('Find a table');
  });

  it('Pause keeps the text and shows Paused; pressing again resumes', async () => {
    const { engine } = await renderScreen();
    await say(engine, 2);
    await fireEvent.press(screen.getByTestId('pause'));
    await act(async () => {});
    expect(screen.getByText('Paused')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy();
    expect(engine.paused).toBe(true);

    await say(engine, 5);
    expect(screen.getByTestId('transcript')).toHaveTextContent(/^Find a$/);

    await fireEvent.press(screen.getByTestId('pause'));
    await act(async () => {});
    expect(screen.getByText('Listening')).toBeTruthy();
    await say(engine, 3);
    expect(screen.getByTestId('transcript')).toHaveTextContent('Find a table');
  });

  it('Close with speech captured asks "Discard this request?"', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { onClose, engine } = await renderScreen();
    await say(engine, 2);

    // The press waits for the dialog's answer, so it is awaited after "Discard"
    // below; the answer itself is given outside act() to avoid nested scopes.
    const pressed = fireEvent.press(screen.getByTestId('close'));
    expect(alert).toHaveBeenCalledWith(
      'Discard this request?',
      undefined,
      expect.arrayContaining([
        expect.objectContaining({ text: 'Keep talking' }),
        expect.objectContaining({ text: 'Discard' }),
      ]),
      expect.anything(),
    );
    expect(onClose).not.toHaveBeenCalled();

    const buttons = alert.mock.calls[0][2] as Array<{ text: string; onPress: () => void }>;
    buttons.find((b) => b.text === 'Discard')?.onPress();
    await pressed;
    expect(onClose).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });

  it('Close without speech leaves right away', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    alert.mockClear();
    const { onClose } = await renderScreen();
    await fireEvent.press(screen.getByTestId('close'));
    await act(async () => {});
    expect(alert).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
    alert.mockRestore();
  });

  it('with the microphone off shows "Microphone is off." with Turn on and Type instead', async () => {
    setVoiceDevSettings({ simulateDeniedPermission: true });
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined);
    const { onKeyboard } = await renderScreen();

    expect(screen.getByText('Microphone is off.')).toBeTruthy();
    expect(screen.queryByText('Listening')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Turn on' }));
    expect(openSettings).toHaveBeenCalled();

    await fireEvent.press(screen.getAllByRole('button', { name: 'Type instead' })[1]);
    expect(onKeyboard).toHaveBeenCalledWith('');
    openSettings.mockRestore();
  });

  it('Attach adds the file as a chip and passes it on with Done', async () => {
    const onAttach = jest.fn(async () => ({ name: 'menu.pdf', uri: 'file:///menu.pdf' }));
    const { onDone, engine } = await renderScreen(FIGMA_TEXT, { onAttach });
    await say(engine, 20);

    await fireEvent.press(screen.getByTestId('attach'));
    await act(async () => {});
    expect(screen.getByText('menu.pdf')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('done'));
    await act(async () => engine.finishStop());
    expect(onDone.mock.calls[0][1]).toEqual([{ name: 'menu.pdf', uri: 'file:///menu.pdf' }]);
  });

  it('shows the standard error when no speech engine is available', async () => {
    setVoiceDevSettings({ useSampleTranscript: false });
    await render(<VoiceAssistantScreen onDone={jest.fn()} onKeyboard={jest.fn()} onClose={jest.fn()} />);
    await act(async () => {});
    expect(screen.getByText("That didn't work. Try again.")).toBeTruthy();
  });

  it('labels the chips in Turkish when the app language is Turkish', async () => {
    const { engine } = await renderScreen(
      "Kadıköy'de cumartesi akşamı dört kişi için masa bul, kişi başı 600 lira altında",
      { appLanguage: 'tr' },
    );
    await say(engine, 20);
    expect(screen.getByText('Cmt 20:00')).toBeTruthy();
    expect(screen.getByText('4 kişi')).toBeTruthy();
    expect(screen.getByText('≤ ₺600 / kişi')).toBeTruthy();
  });
});
