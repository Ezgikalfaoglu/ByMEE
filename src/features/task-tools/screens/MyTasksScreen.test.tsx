import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { setMyTasks } from '../data/myTasks.mock';
import { MyTasksScreen } from './MyTasksScreen';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush }),
  useFocusEffect: () => undefined,
}));
jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

async function renderScreen(lang: 'en' | 'tr' = 'en') {
  await render(
    <I18nProvider initialLang={lang}>
      <MyTasksScreen />
    </I18nProvider>,
  );
  // Let the mock service answer.
  await act(async () => {});
}

beforeEach(() => {
  setMockDelay(0);
  setMyTasks(null);
  mockPush.mockClear();
});

describe('20 · My tasks (BM-028)', () => {
  it('shows the header, tabs with counts and the cards that need me', async () => {
    await renderScreen();
    expect(screen.getByText('My tasks')).toBeTruthy();
    expect(screen.getByText('2 need you, 3 running')).toBeTruthy();
    expect(screen.getByText('Needs you · 2')).toBeTruthy();
    expect(screen.getByText('Running · 3')).toBeTruthy();
    expect(screen.getByText('Done · 12')).toBeTruthy();
    expect(screen.getByText('Approve')).toBeTruthy();
    expect(screen.getByText('Antalya hotel')).toBeTruthy();
    expect(screen.getByText('₺8.450')).toBeTruthy();
    expect(screen.getByText('Answer')).toBeTruthy();
    expect(screen.getByText('Step 2 of 5')).toBeTruthy();
  });

  it('Given one task waits for approval, when I tap it, then 36 Approval before action opens', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: /Antalya hotel/ }));
    expect(mockPush).toHaveBeenCalledWith('/task/task-antalya/approve?actionId=book-antalya');
  });

  it('"Answer" opens 39 Voice question and "+" opens 18 Voice assistant', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('button', { name: /Internship application/ }));
    expect(mockPush).toHaveBeenCalledWith('/task/task-internship/question');
    await fireEvent.press(screen.getByRole('button', { name: 'New task' }));
    expect(mockPush).toHaveBeenCalledWith('/voice');
  });

  it('Running tab shows running tasks with a step bar', async () => {
    await renderScreen();
    await fireEvent.press(screen.getByRole('tab', { name: 'Running · 3' }));
    expect(screen.getByText('Table in Kadıköy')).toBeTruthy();
    expect(screen.getAllByRole('progressbar').length).toBe(3);
    expect(screen.queryByText('Antalya hotel')).toBeNull();
  });

  it('works in Turkish', async () => {
    await renderScreen('tr');
    expect(screen.getByText('Görevlerim')).toBeTruthy();
    expect(screen.getByText('2 seni bekliyor, 3 sürüyor')).toBeTruthy();
    expect(screen.getByText('Onayla')).toBeTruthy();
    expect(screen.getByText('Antalya oteli')).toBeTruthy();
  });

  it('shows the empty state when there are no tasks', async () => {
    setMyTasks([]);
    await renderScreen();
    expect(screen.getByText('All done')).toBeTruthy();
    expect(screen.getByText('No finished tasks yet.')).toBeTruthy();
  });

  it('shows the error state and loads again with "Try again"', async () => {
    failNextCall('tasks', 'Tasks are not available.');
    await renderScreen();
    expect(screen.getByText('Tasks are not available.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    await act(async () => {});
    expect(screen.getByText('2 need you, 3 running')).toBeTruthy();
  });
});
