import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/components';
import { I18nProvider } from '@/i18n';
import { resetExecutor } from '@/execution/executor';
import { resetMode } from '@/execution/mode';
import { resetActionsMock } from '@/features/authority/data/actions.mock';
import { AppProvider } from '@/features/start-profile/app-context';
import { resetPersonalization } from '@/features/start-profile/data/personalization';
import { createMemoryBackend, setStorageBackend } from '@/storage/settings';
import { resetBrief } from '../data/brief';
import { readAgent, resetVacationAgent, restartVacationAgent, setMandate } from '../data/vacation';
import { MessagesScreen, StageHome, stageLine, whyLine } from './StageScreens';

const mockPush = jest.fn();
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { push: (href: string) => mockPush(href), back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));
jest.mock('@/features/start-profile/components/BeemyIllustration', () => ({ BeemyIllustration: () => null }));
jest.mock('@/voice/speak', () => ({ speak: jest.fn(async () => undefined), stopSpeaking: jest.fn(async () => undefined) }));

const wrap = (ui: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <I18nProvider initialLang="tr"><AppProvider><ToastProvider>{ui}</ToastProvider></AppProvider></I18nProvider>
  </SafeAreaProvider>
);

beforeEach(() => {
  setStorageBackend(createMemoryBackend());
  resetMode();
  resetExecutor();
  resetActionsMock();
  resetPersonalization();
  resetVacationAgent();
  resetBrief();
  mockPush.mockClear();
});

it('v3 · the stage: Beemy says one sentence; the answer under it is "keep it", with undo next to it', async () => {
  await restartVacationAgent({ instant: true });
  await render(wrap(<StageHome />));
  expect(screen.getByText("Kaş'ta otelini ayırdım.")).toBeTruthy();
  expect(screen.getByText('Beğenmezsen 7 Haziran tarihine kadar ücretsiz geri alırım.')).toBeTruthy();
  expect(screen.getByText('Bugün 4 iş bitti')).toBeTruthy();
  expect(screen.getByText('Harika, kalsın')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId('stage-undo')); });
  expect(readAgent().phase).toBe('ready');
  expect(stageLine(readAgent(), true).title).toBe("Kaş'ta sana uygun bir otel buldum.");
});

it('v3 · without the advance OK the stage brings the one decision', async () => {
  setMandate({ on: false });
  await restartVacationAgent({ instant: true });
  await render(wrap(<StageHome />));
  await fireEvent.press(screen.getByTestId('stage-primary'));
  expect(mockPush).toHaveBeenCalledWith('/plan/decide');
});

it('v3 · messages: what Beemy did with undo, the trip, and "Why this hotel?" answered in its own words', async () => {
  await restartVacationAgent({ instant: true });
  await render(wrap(<MessagesScreen />));
  expect(screen.getByText('Sınırlarının içindeydi, ayırdım')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('msg-undo-meeting'));
  expect(screen.getByTestId('msg-meeting-undone')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId('quick-why')); });
  expect(screen.getByText(whyLine(readAgent(), true))).toBeTruthy();
  expect(whyLine(readAgent(), true)).toContain('deniz manzaralı, ücretsiz iptal var, direkt uçuşla gidiyorsun');
  await act(async () => { fireEvent.changeText(screen.getByTestId('msg-input'), 'Annemin doğum günü hediyesine bakar mısın?'); });
  await act(async () => { fireEvent(screen.getByTestId('msg-input'), 'submitEditing'); });
  expect(screen.getAllByTestId('msg-me')).toHaveLength(2);
});
