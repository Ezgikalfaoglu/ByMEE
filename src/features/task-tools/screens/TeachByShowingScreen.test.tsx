import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { resetLog } from '@/execution';
import { I18nProvider } from '@/i18n';
import { failNextCall, setMockDelay } from '@/services';
import { resetTeachMock } from '../data/teach.mock';
import { listWorkflowsNow, resetWorkflowsMock } from '../data/workflows.mock';
import { TeachByShowingScreen } from './TeachByShowingScreen';

jest.mock('@expo/vector-icons/Ionicons', () => () => null);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('expo-audio', () => ({
  getRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ status: 'granted', granted: true })),
}), { virtual: true });

const props = { onSaved: jest.fn(), onDiscarded: jest.fn() };

/** Lets the recording run for `n` seconds, one second at a time. */
async function seconds(n: number) {
  for (let i = 0; i < n; i += 1) {
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
  }
}

async function renderScreen(lang: 'en' | 'tr' = 'en', extra: { initialName?: string } = {}) {
  await render(
    <I18nProvider initialLang={lang}>
      <TeachByShowingScreen {...props} {...extra} />
    </I18nProvider>,
  );
  await act(async () => {
    jest.advanceTimersByTime(0);
  });
}

jest.setTimeout(15000);

beforeEach(() => {
  jest.useFakeTimers();
  setMockDelay(0);
  resetTeachMock();
  resetWorkflowsMock([]);
  resetLog();
  Object.values(props).forEach((f) => f.mockClear());
});

afterEach(() => {
  jest.useRealTimers();
});

describe('48 · Teach by showing (BM-079)', () => {
  it('at 00:42 it looks like Figma 48', async () => {
    await renderScreen();
    expect(screen.getByText('Recording 00:00')).toBeTruthy();
    expect(screen.getByText('Waiting for your first step…')).toBeTruthy();
    await seconds(42);
    expect(screen.getByText('Recording 00:42')).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Show me once' })).toBeTruthy();
    expect(screen.getByText('Do it as usual. I watch the steps, never your passwords.')).toBeTruthy();
    expect(screen.getByText('What I saw')).toBeTruthy();
    for (const s of ['Opened Trendyol', 'Searched “filter coffee 1 kg”', 'Sorted by price', 'Picking the cheapest with 4+ stars', 'now']) expect(screen.getByText(s)).toBeTruthy();
    expect(screen.getByText('Password fields are hidden from me.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Finish' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Discard' })).toBeTruthy();
  });

  it('each step shows within a second; the password the user typed at 00:07 makes no step', async () => {
    await renderScreen();
    await seconds(2);
    expect(screen.getByText('Opening Trendyol')).toBeTruthy();
    await seconds(9); // 00:11, after the password field
    expect(screen.getByText('Opening Trendyol')).toBeTruthy();
    expect(screen.queryByText(/Typed|secret/i)).toBeNull();
    await seconds(1); // 00:12
    expect(screen.getByText('Opened Trendyol')).toBeTruthy();
    expect(screen.getByText('Searching “filter coffee 1 kg”')).toBeTruthy();
  });

  it('Pause stops the clock and capture; Resume goes on', async () => {
    await renderScreen();
    await seconds(5);
    await fireEvent.press(screen.getByRole('button', { name: 'Pause' }));
    await seconds(20);
    expect(screen.getByText('Paused 00:05')).toBeTruthy();
    expect(screen.queryByText(/filter coffee/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Resume' }));
    await seconds(7);
    expect(screen.getByText('Recording 00:12')).toBeTruthy();
    expect(screen.getByText('Searching “filter coffee 1 kg”')).toBeTruthy();
  });

  it('Finish → "Name this workflow" → Save → 49, with the steps (no password, no card)', async () => {
    await renderScreen();
    await seconds(70);
    await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByText('Name this workflow')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Give it a name.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Workflow name'), 'Coffee restock');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    expect(props.onSaved).toHaveBeenCalled();
    const wf = props.onSaved.mock.calls[0][0];
    expect(wf).toMatchObject({ name: { en: 'Coffee restock' }, source: 'taught', on: true, pays: true, trigger: { kind: 'manual' } });
    expect(wf.steps.map((s: { en: string }) => s.en)).toEqual(['Opened Trendyol', 'Searched “filter coffee 1 kg”', 'Sorted by price', 'Picked the cheapest with 4+ stars', 'Added it to the cart']);
    expect(listWorkflowsNow()).toHaveLength(1);
  });

  it('the name the user said on 49 is already filled in', async () => {
    await renderScreen('en', { initialName: 'Water order' });
    await seconds(3);
    await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
    expect(screen.getByLabelText('Workflow name').props.value).toBe('Water order');
  });

  it('Discard asks first; "Keep recording" goes on, "Discard" saves nothing', async () => {
    await renderScreen();
    await seconds(3);
    await fireEvent.press(screen.getByRole('button', { name: 'Discard and close' }));
    expect(screen.getByText('Discard these steps?')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Keep recording' }));
    await seconds(2);
    expect(screen.getByText('Recording 00:05')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Discard' }));
    await fireEvent.press(screen.getAllByRole('button', { name: 'Discard' }).at(-1)!);
    expect(props.onDiscarded).toHaveBeenCalled();
    expect(listWorkflowsNow()).toHaveLength(0);
  });

  it('if the recording fails: "Recording stopped. Your steps are saved." and Finish still saves them', async () => {
    await renderScreen();
    await seconds(25);
    failNextCall('tools');
    await seconds(1);
    expect(screen.getAllByText('Recording stopped. Your steps are saved.').length).toBeGreaterThan(0);
    expect(screen.getByText('Sorted by price')).toBeTruthy();
    await seconds(10);
    expect(screen.queryByText(/Picking/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Finish' }));
    await fireEvent.changeText(screen.getByLabelText('Workflow name'), 'Coffee');
    await fireEvent.press(screen.getByRole('button', { name: 'Save' }));
    await act(async () => {
      jest.advanceTimersByTime(0);
    });
    expect(props.onSaved.mock.calls[0][0].steps).toHaveLength(3);
  });

  it('works in Turkish', async () => {
    await renderScreen('tr');
    await seconds(42);
    expect(screen.getByText('Kaydediliyor 00:42')).toBeTruthy();
    expect(screen.getByText('Bir kez göster')).toBeTruthy();
    expect(screen.getByText('Gördüklerim')).toBeTruthy();
    expect(screen.getByText('Trendyol açıldı')).toBeTruthy();
    expect(screen.getByText('4+ yıldızlı en ucuz ürün seçiliyor')).toBeTruthy();
    expect(screen.getByText('Şifre alanları benden gizlenir.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Bitir' })).toBeTruthy();
  });
});
