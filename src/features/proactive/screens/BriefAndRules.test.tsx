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
import { AgentCard, BriefCard } from '../components/AgentParts';
import { askingItems, doneItems, resetBrief } from '../data/brief';
import { readAgent, readMandate, resetVacationAgent, restartVacationAgent } from '../data/vacation';
import { briefLine } from '../speech';
import { RulesScreen } from './AgentScreens';

const mockPush = jest.fn();
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { push: (href: string) => mockPush(href), back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));
jest.mock('@/features/start-profile/components/BeemyIllustration', () => ({ BeemyIllustration: () => null }));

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

it('v2 · Home brief: what Beemy did while you were away, one line each, and each can be undone', async () => {
  await restartVacationAgent({ instant: true });
  await render(wrap(<BriefCard agent={readAgent()} tr />));
  expect(screen.getByText('Salı toplantını 11:30’a aldım')).toBeTruthy();
  expect(screen.getByText('~2 sa 17 dk kazandın')).toBeTruthy(); // 2 + 15 + 10 + 20 + 90 for the holiday
  await fireEvent.press(screen.getByTestId('brief-undo-subscription'));
  expect(screen.getByTestId('brief-subscription-undone')).toBeTruthy();
  expect(doneItems().map((i) => i.id)).toEqual(['love', 'meeting', 'delivery']);
  await fireEvent.press(screen.getByTestId('brief-rules'));
  expect(mockPush).toHaveBeenCalledWith('/plan/rules');
});

it('v2 · Limits: turning one off makes Beemy ask instead of doing it; the holiday limit is the advance OK', async () => {
  await render(wrap(<RulesScreen />));
  expect(screen.getByText('Bunlar için her zaman sana sorarım')).toBeTruthy();
  await act(async () => { fireEvent(screen.getByTestId('perm-switch-meetings'), 'valueChange', false); });
  expect(askingItems().map((i) => i.id)).toEqual(['meeting']);
  await act(async () => { fireEvent(screen.getByTestId('perm-switch-holiday'), 'valueChange', false); });
  expect(readMandate().on).toBe(false);
});

it('v2 · a question in the brief gets a yes in one tap', async () => {
  await render(wrap(<RulesScreen />));
  await act(async () => { fireEvent(screen.getByTestId('perm-switch-deliveries'), 'valueChange', false); });
  await render(wrap(<BriefCard agent={readAgent()} tr />));
  expect(screen.getByText('Kargon 3 gün gecikti. Satıcıya yazayım mı?')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('brief-yes-delivery'));
  expect(screen.getByTestId('brief-delivery-done')).toBeTruthy();
});

it('v2 · Home card after an auto booking: says it was inside your limits, with an undo until the free-cancel date', async () => {
  await restartVacationAgent({ instant: true });
  await render(wrap(<AgentCard agent={readAgent()} tr />));
  expect(screen.getByText('Sana sormadan rezerve ettim')).toBeTruthy();
  expect(screen.getByText('Mavi Koy Butik Otel, Kaş. Sınırlarının içindeydi, rezerve ettim.')).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId('agent-undo')); });
  expect(readAgent().phase).toBe('ready');
});

it('v2 · Beemy tells the brief the way a person would', async () => {
  await restartVacationAgent({ instant: true });
  const line = briefLine(readAgent(), true, 'Günaydın Elif');
  expect(line.startsWith('Günaydın Elif. Sen yokken dört iş hallettim: sevgiline her sabahki gibi günaydın yazdım, Salı toplantın dersinle çakışıyordu')).toBe(true);
  expect(line).toContain('Haziran tatilini senin sınırlarının içinde rezerve ettim: Mavi Koy Butik Otel, Kaş, toplam 12.200 lira.');
  expect(line).toContain('İstemezsen');
});
