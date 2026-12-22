import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ToastProvider } from '@/components';
import { I18nProvider } from '@/i18n';
import { AppProvider } from '@/features/start-profile/app-context';
import { createMemoryBackend, setStorageBackend } from '@/storage/settings';
import { guessHelper, readTasks, resetBrief, setPerm } from '../data/brief';
import { resetVacationAgent, restartVacationAgent } from '../data/vacation';
import { HelpersScreen } from './HelpersScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => false } }));

const wrap = (ui: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <I18nProvider initialLang="tr"><AppProvider><ToastProvider>{ui}</ToastProvider></AppProvider></I18nProvider>
  </SafeAreaProvider>
);

beforeEach(() => {
  setStorageBackend(createMemoryBackend());
  resetBrief();
  resetVacationAgent();
});

it('v5.4 · Tasks is one coloured card per helper Beemy; opening one shows what it did, and undo is an icon', async () => {
  await restartVacationAgent({ instant: true });
  await render(wrap(<HelpersScreen />));
  for (const h of ['travel', 'love', 'work', 'personal', 'shopping']) expect(screen.getByTestId(`helper-${h}`)).toBeTruthy();
  expect(screen.getByText('Aşk Beemy’n')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('helper-open-love'));
  expect(screen.getByTestId('helper-row-love-done')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('helper-undo-love'));
  expect(screen.getByTestId('helper-row-love-off')).toBeTruthy();
  expect(screen.queryByText('Geri al')).toBeNull();
});

it('v5.4 · a question waits on its helper card with yes / no icons', async () => {
  setPerm('meetings', false);
  await render(wrap(<HelpersScreen />));
  await fireEvent.press(screen.getByTestId('helper-open-work'));
  expect(screen.getByTestId('helper-row-meeting-asks')).toBeTruthy();
  await fireEvent.press(screen.getByTestId('helper-yes-meeting'));
  expect(screen.getByTestId('helper-row-meeting-done')).toBeTruthy();
});

it('v5.4 · a new job goes to the helper it fits', async () => {
  expect(guessHelper('Sevgilime çiçek gönder')).toBe('love');
  expect(guessHelper('Cuma toplantısını hazırla')).toBe('work');
  expect(guessHelper('Kulaklık sipariş et')).toBe('shopping');
  expect(guessHelper('Bayram için otel bak')).toBe('travel');
  expect(guessHelper('Spor salonuna yazıl')).toBe('personal');
  await render(wrap(<HelpersScreen />));
  await act(async () => { fireEvent.changeText(screen.getByTestId('helpers-give'), 'Cuma toplantısını hazırla'); });
  await act(async () => { fireEvent(screen.getByTestId('helpers-give'), 'submitEditing'); });
  expect(readTasks()).toContain('Cuma toplantısını hazırla');
  // 22 Dec (Hakan Hoca): no questions; the job opens already done, and its row shows it done.
  const { router } = jest.requireMock<{ router: { push: jest.Mock } }>('expo-router');
  expect(router.push).toHaveBeenCalledWith(expect.stringMatching(/^\/task\/task-\d+\/done$/));
  expect(screen.getByTestId('helper-row-task-0-done')).toBeTruthy();
});
