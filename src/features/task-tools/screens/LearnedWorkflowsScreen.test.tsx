import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { ToastProvider } from '@/components';
import { resetLog } from '@/execution';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import type { SpeechEngine, SpeechEngineListeners, SpeechResult } from '@/voice';
import { readWorkflow, resetWorkflowsMock, triggerWorkflow } from '../data/workflows.mock';
import { LearnedWorkflowsScreen } from './LearnedWorkflowsScreen';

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
    return { transcript: this.heard, language: 'en' };
  }
  cancel() {
    this.listeners = null;
  }
  say(text: string) {
    this.heard = text;
    this.listeners?.onPartial(text, text);
  }
}

const props = { onBack: jest.fn(), onTeach: jest.fn() };

async function renderScreen(lang: 'en' | 'tr' = 'en', speechEngine?: SpeechEngine) {
  await render(
    <I18nProvider initialLang={lang}>
      <ToastProvider>
        <LearnedWorkflowsScreen {...props} speechEngine={speechEngine} />
      </ToastProvider>
    </I18nProvider>,
  );
  await act(async () => {});
  await waitFor(() => expect(screen.queryByText(/…$/)).toBeNull());
}

beforeEach(() => {
  setMockDelay(0);
  resetWorkflowsMock();
  resetLog();
  Object.values(props).forEach((f) => f.mockClear());
});

describe('49 · Learned workflows (BM-080)', () => {
  it('shows the three workflows of Figma 49 with triggers, switches and tags', async () => {
    await renderScreen();
    expect(screen.getByText('Workflows')).toBeTruthy();
    expect(screen.getByRole('header', { name: '3 learned workflows' })).toBeTruthy();
    expect(screen.getByText('They run only the way you allowed.')).toBeTruthy();
    expect(screen.getByText('Fridays 18:45 · suggests your order')).toBeTruthy();
    expect(screen.getByText('When the 1 kg bag is almost empty')).toBeTruthy();
    expect(screen.getByText('1st of each month')).toBeTruthy();
    for (const tag of ['Ran 6 times', 'Asks before paying', 'Ran 2 times', 'Under ₺700', 'Paused']) expect(screen.getByText(tag)).toBeTruthy();
    expect(screen.getByLabelText('Friday dinner on').props.value).toBe(true);
    expect(screen.getByLabelText('Monthly bill check on').props.value).toBe(false);
  });

  it('switching off Coffee restock: "Paused." and the Paused tag; its trigger does not run', async () => {
    await renderScreen();
    await fireEvent(screen.getByLabelText('Coffee restock on'), 'valueChange', false);
    expect(await screen.findByText('Paused.')).toBeTruthy();
    expect(screen.getAllByText('Paused')).toHaveLength(2);
    expect(readWorkflow('wf-coffee-restock')?.on).toBe(false);
    expect(triggerWorkflow('wf-coffee-restock', { amount: 450, to: 'Trendyol' })).toEqual({ ran: false });
    await fireEvent(screen.getByLabelText('Coffee restock on'), 'valueChange', true);
    expect(await screen.findByText('On.')).toBeTruthy();
  });

  it('if switching fails, the switch goes back', async () => {
    await renderScreen();
    failNextCall('tools');
    await fireEvent(screen.getByLabelText('Friday dinner on'), 'valueChange', false);
    expect(await screen.findByText('Could not change it. Try again.')).toBeTruthy();
    expect(screen.getByLabelText('Friday dinner on').props.value).toBe(true);
    expect(readWorkflow('wf-friday-dinner')?.on).toBe(true);
  });

  it('tapping a card shows its steps', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: /^Coffee restock, When the 1 kg bag/ }));
    expect(screen.getByText('Searched “filter coffee 1 kg”')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
  });

  it('"Teach a new one" → 48; the mic passes what the user said', async () => {
    const engine = new ManualEngine();
    await renderScreen('en', engine);
    await fireEvent.press(screen.getByRole('button', { name: 'Teach a new one' }));
    expect(props.onTeach).toHaveBeenCalledWith();
    await fireEvent.press(screen.getByRole('button', { name: 'Describe a workflow by voice' }));
    await act(async () => engine.say('Water order'));
    await fireEvent.press(screen.getByRole('button', { name: 'Stop listening' }));
    await waitFor(() => expect(props.onTeach).toHaveBeenLastCalledWith('Water order'));
  });

  it('no workflows → "No workflows yet. Teach me one."', async () => {
    resetWorkflowsMock([]);
    await renderScreen();
    expect(screen.getByText('No workflows yet. Teach me one.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Teach a new one' })).toBeTruthy();
  });

  it('error → Try again', async () => {
    failNextCall('tools');
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Friday dinner')).toBeTruthy();
  });

  it('works in Turkish', async () => {
    await renderScreen('tr');
    expect(screen.getByText('İş akışları')).toBeTruthy();
    expect(screen.getByText('3 öğrenilmiş iş akışı')).toBeTruthy();
    expect(screen.getByText('Cuma akşam yemeği')).toBeTruthy();
    expect(screen.getByText('Cumaları 18:45 · siparişini önerir')).toBeTruthy();
    expect(screen.getByText('Ödemeden önce sorar')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Yenisini öğret' })).toBeTruthy();
  });
});
