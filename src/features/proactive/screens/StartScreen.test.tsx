import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { I18nProvider } from '@/i18n';
import { AppProvider } from '@/features/start-profile/app-context';
import { createMemoryBackend, getStoredProfile, setStorageBackend } from '@/storage/settings';
import { StartScreen } from './StartScreen';

let mockParams: Record<string, string> = {};
const mockReplace = jest.fn();
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ router: { replace: (...a: unknown[]) => mockReplace(...a) }, useLocalSearchParams: () => mockParams }));
const mockConnect = jest.fn();
jest.mock('@/features/start-profile/lib/liveMode', () => ({ connectLiveMode: (...a: unknown[]) => mockConnect(...a) }));
const mockStart = jest.fn();
const mockFinish = jest.fn();
jest.mock('@/features/start-profile/auth/socialSignIn', () => ({
  startSocialSignIn: (...a: unknown[]) => mockStart(...a),
  finishSocialSignIn: (...a: unknown[]) => mockFinish(...a),
  signInErrorText: (code: string) => `error:${code}`,
}));

const wrap = (ui: React.ReactElement) => (
  <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } }}>
    <I18nProvider initialLang="tr"><AppProvider>{ui}</AppProvider></I18nProvider>
  </SafeAreaProvider>
);

beforeEach(() => {
  setStorageBackend(createMemoryBackend());
  mockParams = {};
  mockReplace.mockClear();
  mockConnect.mockReset();
  mockStart.mockReset();
  mockFinish.mockReset();
});

it('the working app: the access code signs you in and opens Home (22 Dec)', async () => {
  mockConnect.mockResolvedValue({ token: 't' });
  await render(wrap(<StartScreen />));
  await act(async () => { fireEvent.changeText(screen.getByTestId('start-name'), 'Ezgi'); });
  await act(async () => { fireEvent.changeText(screen.getByTestId('start-code'), 'kod'); });
  await act(async () => { fireEvent.press(screen.getByTestId('start-code-go')); });
  expect(mockConnect).toHaveBeenCalledWith('kod');
  expect((await getStoredProfile())?.name).toBe('Ezgi');
  expect(mockReplace).toHaveBeenCalledWith('/home');
});

it('Google sends you back to this screen; Apple says when it is not set up', async () => {
  mockStart.mockImplementation(async (provider: string) => (provider === 'google' ? { ok: false, reason: 'redirecting' } : { ok: false, reason: 'not_set_up' }));
  await render(wrap(<StartScreen />));
  await act(async () => { fireEvent.press(screen.getByTestId('start-google')); });
  expect(mockStart).toHaveBeenCalledWith('google', undefined, undefined, undefined, '/start');
  // While Google's page opens the buttons wait; a fresh screen for Apple.
  await screen.unmount();
  await render(wrap(<StartScreen />));
  await act(async () => { fireEvent.press(screen.getByTestId('start-apple')); });
  expect(screen.getByText(/Apple ile giriş sunucuda henüz ayarlanmadı/)).toBeTruthy();
});

it('back from Google with a ticket: finishes the sign-in and opens Home', async () => {
  mockParams = { beemy_ticket: 'abc' };
  mockFinish.mockResolvedValue({ email: 'e@x.com', name: 'E', provider: 'google' });
  await render(wrap(<StartScreen />));
  await act(async () => { await Promise.resolve(); });
  expect(mockFinish).toHaveBeenCalledWith('abc');
  expect(mockReplace).toHaveBeenCalledWith('/home');
});
