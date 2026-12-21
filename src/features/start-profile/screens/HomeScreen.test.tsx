import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ToastProvider } from '@/components';
import { I18nProvider } from '@/i18n';
import { resetMockConfig, setMockDelay } from '@/services';
import { createMemoryBackend, setStorageBackend } from '@/storage/settings';
import { approveAction, resetActionsMock } from '@/features/authority/data/actions.mock';
import { resetQuestionsMock } from '@/features/authority/data/questions.mock';
import { resetExecutor } from '@/execution/executor';
import { setMyTasks } from '@/features/task-tools/data/myTasks.mock';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from '../app-context';
import { HomeScreen } from './HomeScreen';

const mockPush = jest.fn();
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual<typeof import('react')>('react');
  return { router: { push: (href: string) => mockPush(href), back: jest.fn() }, useFocusEffect: (cb: () => void) => useEffect(cb, [cb]) };
});

async function renderHome() {
  await render(<SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}><I18nProvider initialLang="en"><AppProvider><ToastProvider><HomeScreen /></ToastProvider></AppProvider></I18nProvider></SafeAreaProvider>);
  await act(async () => {});
}

beforeEach(() => {
  setStorageBackend(createMemoryBackend());
  resetMockConfig();
  setMockDelay(0);
  resetExecutor();
  resetActionsMock();
  resetQuestionsMock();
  setMyTasks(null);
  mockPush.mockClear();
});
afterEach(async () => {
  try {
    await screen.unmount();
  } catch {
    // nothing rendered
  }
});

describe('Home "Other tasks" follows the v5 Tasks tab (audit 22 Dec)', () => {
  it('says how many things wait for you and opens Tasks', async () => {
    await renderHome();
    expect(await screen.findByText(/^Other tasks · (\d+ things? waits? for your OK|Nothing is waiting for you)$/)).toBeTruthy();
    expect(screen.queryByText(/Antalya/)).toBeNull();
    expect(screen.getByText("I'm on your holiday.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId('home-done'));
    expect(mockPush).toHaveBeenCalledWith('/done');
    await fireEvent.press(screen.getByRole('button', { name: 'Other tasks' }));
    expect(mockPush).toHaveBeenCalledWith('/tasks');
  });
});
