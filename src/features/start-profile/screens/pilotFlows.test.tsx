import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { renderRouter } from 'expo-router/testing-library';
import { ToastProvider } from '@/components';
import { I18nProvider } from '@/i18n';
import { createMemoryBackend, isSetupCompleted, setStorageBackend } from '@/storage/settings';
import { AppProvider } from '../app-context';
import Welcome from '../../../../app/onboarding';
import Language from '../../../../app/onboarding/language';
import SignUp from '../../../../app/auth/sign-up';
import Verify from '../../../../app/auth/verify';
import Permissions from '../../../../app/onboarding/permissions';
import About from '../../../../app/onboarding/about-you';
import Home from '../../../../app/(tabs)/home';

jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));
beforeEach(() => setStorageBackend(createMemoryBackend()));

describe('BM-063 automated Melike onboarding pilot', () => {
  it.each(['en', 'tr'] as const)('runs the simulated onboarding route in %s', async (lang) => {
    const tr = lang === 'tr';
    const app = await renderRouter({
      'onboarding/index': Welcome, 'onboarding/language': Language,
      'auth/sign-up': SignUp, 'auth/verify': Verify,
      'onboarding/permissions': Permissions, 'onboarding/about-you': About, home: Home,
    }, {
      initialUrl: '/onboarding',
      wrapper: ({ children }) => <SafeAreaProvider initialMetrics={{ frame: { x: 0, y: 0, width: 375, height: 844 }, insets: { top: 44, bottom: 34, left: 0, right: 0 } }}><I18nProvider initialLang={lang}><AppProvider><ToastProvider>{children}</ToastProvider></AppProvider></I18nProvider></SafeAreaProvider>,
    });
    await fireEvent.press(await screen.findByRole('button', { name: tr ? 'Başlayın' : 'Get started' }));
    await waitFor(() => expect(app).toHavePathname('/onboarding/language'));
    await fireEvent.press(screen.getByRole('button', { name: tr ? 'Devam' : 'Continue' }));
    await waitFor(() => expect(app).toHavePathname('/auth/sign-up'));
    await fireEvent.changeText(screen.getByLabelText(tr ? 'Ad soyad' : 'Full name'), 'Elif Yılmaz');
    await fireEvent.changeText(screen.getByLabelText(tr ? 'E-posta' : 'Email'), `elif-${lang}@example.test`);
    await fireEvent.changeText(screen.getByLabelText(tr ? 'Şifre' : 'Password'), 'password123');
    await fireEvent.press(screen.getByRole('checkbox', { name: tr ? 'Kullanım Koşulları ve Gizlilik Politikası’nı kabul ediyorum' : 'I agree to the Terms and Privacy Policy' }));
    await fireEvent.press(screen.getByRole('button', { name: tr ? 'Hesap oluştur' : 'Create account' }));
    await waitFor(() => expect(app).toHavePathname('/auth/verify'));
    await fireEvent.changeText(screen.getByLabelText(tr ? 'Doğrulama kodu' : 'Verification code'), '123456');
    await fireEvent.press(screen.getByRole('button', { name: tr ? 'Doğrula' : 'Verify' }));
    await waitFor(() => expect(app).toHavePathname('/onboarding/permissions'));
    await fireEvent.press(screen.getByRole('button', { name: tr ? 'Devam' : 'Continue' }));
    await waitFor(() => expect(app).toHavePathname('/onboarding/about-you'));
    expect(screen.queryByText(tr ? 'Seçimler bu oturum için kaydedildi.' : 'Choices saved for this session.')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: tr ? 'Profili kaydet' : 'Skip' }));
    await waitFor(() => expect(app).toHavePathname('/home'));
    expect(screen.queryByText(tr ? 'Bu oturum için kaydedildi.' : 'Saved for this session.')).toBeNull();
    await expect(isSetupCompleted()).resolves.toBe(true);
  });
});
