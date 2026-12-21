import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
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
import { DoneScreen, homeHeadline, MessagesScreen, StageHome, stageLine, whyLine } from './StageScreens';

const mockPush = jest.fn();
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { push: (href: string) => mockPush(href), back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));
jest.mock('@/features/start-profile/components/BeemyIllustration', () => ({ BeemyIllustration: () => null }));
jest.mock('@/voice/speak', () => ({ speak: jest.fn(async () => undefined), speakAll: jest.fn(async () => undefined), stopSpeaking: jest.fn(async () => undefined) }));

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

it('v4 · Home: one headline, one card; inside the limits it says it booked, with Great and Undo', async () => {
  await restartVacationAgent({ instant: true });
  await render(wrap(<StageHome />));
  expect(screen.getByText('Otelini ayırdım.')).toBeTruthy();
  expect(screen.getByText('Mavi Koy, Kaş')).toBeTruthy();
  expect(screen.getByText('5 iş bitti')).toBeTruthy();
  expect(screen.getByText('7 Haziran tarihine kadar ücretsiz geri alabilirsin.')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId('stage-undo')); });
  expect(readAgent().phase).toBe('ready');
  expect(homeHeadline(readAgent(), true)).toBe('Bir kararın var.');
  expect(stageLine(readAgent(), true).title).toBe("Kaş'ta sana uygun bir otel buldum.");
});

it('v4 · without the advance OK the card asks once: Approve goes to the payment OK, Other to the choice', async () => {
  setMandate({ on: false });
  await restartVacationAgent({ instant: true });
  await render(wrap(<StageHome />));
  expect(screen.getByText('Bir kararın var.')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('home-other'));
  expect(mockPush).toHaveBeenCalledWith('/plan/decide');
  await act(async () => { fireEvent.press(screen.getByTestId('home-approve')); });
  await waitFor(() => expect(mockPush).toHaveBeenCalledWith('/task/task-vacation/approve-payment?actionId=vacation-book-mavi-koy'));
});

it('v4 · "Give Beemy a job" takes a job without opening a chat', async () => {
  await render(wrap(<StageHome />));
  await act(async () => { fireEvent.changeText(screen.getByTestId('home-give'), 'Annemin doğum günü hediyesine bak'); });
  await act(async () => { fireEvent(screen.getByTestId('home-give'), 'submitEditing'); });
  expect(screen.getByText('Üzerinde çalışıyorum: Annemin doğum günü hediyesine bak')).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalledWith('/beemy');
});

it('v4 · done list: what Beemy did, each with Undo', async () => {
  await render(wrap(<DoneScreen />));
  await fireEvent.press(screen.getByTestId('done-undo-subscription'));
  expect(screen.getByTestId('done-subscription-undone')).toBeTruthy();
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

it('v5.2 · on opening, what waits for you comes as cards from Beemy’s helpers; swiping (or the card’s two actions) answers them one by one', async () => {
  await render(wrap(<StageHome deck />));
  expect(screen.getByTestId('deck-card-love')).toBeTruthy();
  expect(screen.getAllByText('Aşk Beemy’n').length).toBeGreaterThan(0);
  await act(async () => { screen.getByTestId('deck-card-love').props.onAccessibilityAction({ nativeEvent: { actionName: 'no' } }); await new Promise((r) => setTimeout(r, 300)); });
  expect(screen.getByTestId('deck-card-meeting')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId('deck-close')); });
  expect(screen.queryByTestId('deck')).toBeNull();
  // the first card was answered "Undo"
  expect(screen.getByTestId('home-job-love-undone')).toBeTruthy();
});

it('v5.2 · Home shows what Beemy did today as three helper cards, each with Undo', async () => {
  await render(wrap(<StageHome />));
  expect(screen.getByText('Sevgiline günaydın yazdım')).toBeTruthy();
  expect(screen.getByText('İş Beemy’n')).toBeTruthy();
  expect(screen.getByText('Kişisel Beemy’n')).toBeTruthy();
  expect(screen.queryByTestId('home-job-delivery-done')).toBeNull(); // the fourth is on the done list
  await fireEvent.press(screen.getByTestId('home-undo-subscription'));
  expect(screen.getByTestId('home-job-subscription-undone')).toBeTruthy();
});
