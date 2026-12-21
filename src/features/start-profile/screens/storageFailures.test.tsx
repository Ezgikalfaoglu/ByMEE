import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { I18nProvider } from '@/i18n';
import { createMemoryBackend, setStorageBackend } from '@/storage/settings';
import { AppProvider } from '../app-context';
import { authService } from '../auth/auth-service';
import { AuthScreen } from './AuthFlowScreen';
import LanguageScreen from './LanguageScreen';
import SettingsAndAccountScreen from './SettingsAndAccountScreen';
import VoiceIntroductionScreen from './VoiceIntroductionScreen';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}), router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true, replace: jest.fn() } }));
jest.mock('@/components', () => ({ ...jest.requireActual('@/components'), useToast: () => jest.fn() }));

function failingStorage() {
  const backend = createMemoryBackend();
  const setItem = jest.fn().mockRejectedValueOnce(new Error('Storage unavailable')).mockImplementation(backend.setItem);
  setStorageBackend({ ...backend, setItem });
  return setItem;
}
async function mount(node: React.ReactNode, lang: 'en' | 'tr') {
  return await render(<I18nProvider initialLang={lang}><AppProvider>{node}</AppProvider></I18nProvider>);
}
beforeEach(() => { jest.clearAllMocks(); });
afterEach(() => { jest.restoreAllMocks(); setStorageBackend(createMemoryBackend()); });

describe('BM-065 local persistence failures', () => {
  it.each(['en', 'tr'] as const)('retries language selection in %s', async (lang) => {
    failingStorage();
    await mount(<LanguageScreen />, lang);
    await fireEvent.press(screen.getByRole('button', { name: 'Türkçe' }));
    expect(await screen.findByText('Dil tercihi bu cihaza kaydedilemedi.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Devam' }).props.accessibilityState.disabled).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'Tekrar dene' }));
    await waitFor(() => expect(screen.queryByText('Dil tercihi bu cihaza kaydedilemedi.')).toBeNull());
  });
  it('reports and retries a settings language save', async () => {
    failingStorage();
    await mount(<SettingsAndAccountScreen />, 'en');
    await fireEvent.press(screen.getByRole('tab', { name: 'Türkçe' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Tekrar dene' }));
    await waitFor(() => expect(screen.queryByText('Dil tercihi bu cihaza kaydedilemedi.')).toBeNull());
  });
  it('keeps onboarding on screen until setup is saved', async () => {
    failingStorage();
    await mount(<VoiceIntroductionScreen />, 'en');
    await fireEvent.press(screen.getByRole('button', { name: 'Skip' }));
    expect(await screen.findByText('Setup could not be saved on this device.')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/home'));
  });
  it('keeps provider login on screen and offers provider retry after a save failure', async () => {
    jest.spyOn(authService, 'signInWithProvider').mockResolvedValue({ ok: true });
    failingStorage();
    await mount(<AuthScreen kind="login" />, 'en');
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    expect(await screen.findByText('Setup could not be saved on this device. Please sign in again.')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Continue with Google' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/home'));
  });
  it('keeps login on screen and retries when setup persistence fails', async () => {
    jest.spyOn(authService, 'logIn').mockResolvedValue({ ok: true });
    failingStorage();
    await mount(<AuthScreen kind="login" />, 'en');
    await fireEvent.changeText(screen.getByLabelText('Email'), 'elif@example.test');
    await fireEvent.changeText(screen.getByLabelText('Password'), 'password123');
    await fireEvent.press(screen.getByRole('button', { name: 'Log in' }));
    expect(await screen.findByText('Setup could not be saved on this device.')).toBeTruthy();
    expect(router.push).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/home'));
  });
});
