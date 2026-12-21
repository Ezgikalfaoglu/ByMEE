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

describe('Home "Other tasks" follows My tasks (phone test 17 Dec; Beemy\'s own work comes first since 21 Dec)', () => {
  it('shows the first task that needs you and opens it like My tasks does', async () => {
    await renderHome();
    expect(await screen.findByText('Other tasks · Approve: Antalya hotel')).toBeTruthy();
    // v3: Home is the stage; Beemy says what it is on in its speech bubble, and tapping it opens its messages.
    expect(screen.getByText("I'm working on your June holiday.")).toBeTruthy();
    await fireEvent.press(screen.getByTestId('stage-bubble'));
    expect(mockPush).toHaveBeenCalledWith('/beemy');
    await fireEvent.press(screen.getByRole('button', { name: 'Other tasks' }));
    expect(mockPush).toHaveBeenCalledWith('/task/task-antalya/approve?actionId=book-antalya');
  });

  it('moves on to the internship question once the hotel is approved', async () => {
    await approveAction('book-antalya', 'tap');
    await renderHome();
    expect(await screen.findByText('Other tasks · Answer: Internship application')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Other tasks' }));
    expect(mockPush).toHaveBeenCalledWith('/task/task-internship/question');
  });
});
